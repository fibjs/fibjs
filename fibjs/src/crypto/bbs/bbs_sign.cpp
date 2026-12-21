/*
 * bbs_sign.cpp
 *
 *  Created on: Aug 4, 2024
 *      Author: lion
 */

#include "object.h"
#include "crypto_util.h"
#include "ifs/crypto.h"
#include "Buffer.h"
#include "KeyObject.h"

#include "defs.h"
#include "args.h"
#include "encode.h"
#include "validate.h"
#include "Generators.h"
#include "Signature.h"
#include "Proof.h"

namespace fibjs {

result_t get_index(std::vector<int32_t>& index, size_t msg_len, std::vector<int32_t>& idx_i, std::vector<int32_t>& idx_j)
{
    if (index.size() > msg_len)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("crypto: index array length must be less than or equal to messages length");

    idx_i.reserve(index.size());
    idx_j.reserve(msg_len - index.size());

    size_t pos_j = 0;

    for (size_t i = 0; i < index.size(); i++) {
        int32_t n = index[i];
        if (n < 0 || (size_t)n < pos_j)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("crypto: index array must be sorted");
        if ((size_t)n >= msg_len)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("crypto: index array must be less than messages length");

        while (pos_j < (size_t)n)
            idx_j.push_back((int32_t)pos_j++);
        pos_j++;

        idx_i.push_back(n);
    }

    while (pos_j < msg_len)
        idx_j.push_back(pos_j++);

    return result_t();
}

static void bbs_hash_to_g1(blst_p1* out, const byte* msg, size_t msg_len,
    const byte* DST, size_t DST_len)
{
    blst_hash_to_g1(out, msg, msg_len, DST, DST_len);
}

static void bbs_expand_message(unsigned char* bytes, size_t len_in_bytes, const unsigned char* msg, size_t msg_len,
    const unsigned char* DST, size_t DST_len)
{
    blst_expand_message_xmd(bytes, len_in_bytes, msg, msg_len, DST, DST_len);
}

static void blst_hash_to_scalar(blst_scalar* out, const byte* msg, size_t msg_len,
    const byte* DST, size_t DST_len)
{
    byte buf[G1_COMPRESSED_SIZE];

    bbs_expand_message(buf, G1_COMPRESSED_SIZE, msg, msg_len, DST, DST_len);
    blst_scalar_from_be_bytes(out, buf, G1_COMPRESSED_SIZE);
}

static std::vector<blst_scalar> messagesToFr(std::vector<obj_ptr<Buffer_base>>& messages)
{
    size_t sz = messages.size();
    std::vector<blst_scalar> fr_messages;

    fr_messages.resize(sz);

    for (size_t i = 0; i < sz; i++) {
        Buffer* buf = messages[i].As<Buffer>();
        blst_hash_to_scalar(&fr_messages[i], buf->data(), buf->length(), DST(MSG_TO_SCALAR));
    }

    return fr_messages;
}

static std::span<const uint8_t> buffer_span(Buffer_base* b)
{
    Buffer* buf = Buffer::Cast(b);

    if (!buf)
        return {};

    return std::span<const uint8_t>(buf->data(), buf->length());
}

static blst_scalar calculate_domain(const blst_p2& pk, const Generators& gens, Buffer_base* header)
{
    blst_scalar s;
    std::span<const uint8_t> header_span = buffer_span(header);

    std::vector<uint8_t> data = encode(pk,
        gens.size, gens.q1, std::span<const blst_p1>(gens.h, gens.size),
        std::span<const uint8_t>(DST(SUITE)),
        header_span.size(), header_span);
    blst_hash_to_scalar(&s, data.data(), data.size(), DST(H2S));

    return s;
}

static result_t invalid_key(const char* msg)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_code("ERR_CRYPTO_INVALID_KEY")
        .with_message(msg);
}

static bool get_pk(object_base* key, blst_p2& pk)
{
    unsigned char buf[G2_COMPRESSED_SIZE];
    size_t len = G2_COMPRESSED_SIZE;

    EVP_PKEY* pkey = static_cast<KeyObject*>(key)->pkey();
    if (EVP_PKEY_get_raw_public_key(pkey, buf, &len) <= 0 || len != G2_COMPRESSED_SIZE)
        return false;

    return g2_from_octets_checked(pk, std::span<const uint8_t>(buf, len));
}

static result_t get_sk(object_base* key, blst_scalar& sk)
{
    unsigned char buf[FR_BYTE_SIZE];
    size_t len = FR_BYTE_SIZE;

    EVP_PKEY* pkey = static_cast<KeyObject*>(key)->pkey();
    if (EVP_PKEY_get_raw_private_key(pkey, buf, &len) <= 0 || len != FR_BYTE_SIZE)
        return invalid_key("crypto: invalid private key");

    if (!scalar_from_bendian_checked(sk, std::span<const uint8_t>(buf, len)))
        return invalid_key("crypto: invalid private key");

    return result_t();
}

static blst_scalar calculate_challenge(const blst_p1& abar, const blst_p1& bbar,
    const blst_p1& d, const blst_p1& T1, const blst_p1& T2,
    const std::vector<int32_t>& idx_i, const std::vector<blst_scalar>& fr_messages,
    const blst_scalar& domain, Buffer_base* ph)
{
    blst_scalar s;
    std::span<const uint8_t> ph_span = buffer_span(ph);
    std::vector<std::pair<int32_t, blst_scalar>> idx_i_fr;

    idx_i_fr.reserve(idx_i.size());
    for (size_t i = 0; i < idx_i.size(); i++)
        idx_i_fr.emplace_back(idx_i[i], fr_messages[i]);

    std::vector<uint8_t> data = encode(idx_i.size(), idx_i_fr, abar, bbar, d, T1, T2, domain,
        ph_span.size(), ph_span);
    blst_hash_to_scalar(&s, data.data(), data.size(), DST(H2S));

    return s;
}

static result_t generate_random_scalar(blst_scalar& s)
{
    byte buf[48];

    do {
        result_t hr = randomBytes(buf, (int32_t)sizeof(buf));
        if (hr.failed())
            return hr;
    } while (!blst_scalar_from_be_bytes(&s, buf, sizeof(buf)));

    return result_t();
}

static result_t bbsSign_(std::vector<obj_ptr<Buffer_base>>& messages, obj_ptr<Buffer_base>& retVal, const bbs_args& args)
{
    blst_p2 pk;
    if (!get_pk(args.key.get(), pk))
        return invalid_key("crypto: invalid public key");

    blst_scalar sk;
    result_t hr = get_sk(args.key.get(), sk);
    if (hr.failed())
        return hr;

    std::vector<blst_scalar> fr_messages = messagesToFr(messages);
    Generators gens(fr_messages.size());

    blst_scalar domain = calculate_domain(pk, gens, args.header);
    blst_p1 b = gens.compute_b(fr_messages.data(), domain);

    // e = hash_to_scalar(serialize((SK, ...messages, domain)), hash_to_scalar_dst)
    std::vector<uint8_t> data = encode(sk,
        std::span<const blst_scalar>(fr_messages.data(), fr_messages.size()), domain);
    blst_scalar e;
    blst_hash_to_scalar(&e, data.data(), data.size(), DST(H2S));

    Signature s;
    if (!s.sign(sk, e, b))
        return invalid_key("crypto: failed to generate signature");
    s.serialize(retVal);

    return result_t();
}


static result_t bbsVerify_(std::vector<obj_ptr<Buffer_base>>& messages, Buffer_base* signature, bool& retVal, const bbs_args& args)
{
    blst_p2 pk;
    if (!get_pk(args.key.get(), pk)) {
        retVal = false;
        return result_t();
    }

    std::vector<blst_scalar> fr_messages = messagesToFr(messages);

    Signature s;
    if (!s.parse(signature)) {
        retVal = false;
        return result_t();
    }

    Generators gens(fr_messages.size());
    blst_scalar domain = calculate_domain(pk, gens, args.header);
    blst_p1 b = gens.compute_b(fr_messages.data(), domain);

    retVal = s.verify(pk, b);

    return result_t();
}


static result_t proofGen_(Buffer_base* signature, std::vector<obj_ptr<Buffer_base>>& messages, std::vector<int32_t>& index, obj_ptr<Buffer_base>& retVal, const bbs_args& args)
{
    blst_p2 pk;
    if (!get_pk(args.key.get(), pk))
        return invalid_key("crypto: invalid public key");

    Signature s;
    if (!s.parse(signature))
        return result_t::make(CALL_E_INVALID_DATA)
            .with_code("ERR_CRYPTO_INVALID_SIGNATURE")
            .with_message("crypto: invalid signature");

    std::vector<blst_scalar> fr_messages = messagesToFr(messages);
    size_t msg_len = fr_messages.size();

    std::vector<int32_t> idx_i;
    std::vector<int32_t> idx_j;

    result_t hr = get_index(index, msg_len, idx_i, idx_j);
    if (hr.failed())
        return hr;

    Generators gens(msg_len);
    blst_scalar domain = calculate_domain(pk, gens, args.header);
    blst_p1 b = gens.compute_b(fr_messages.data(), domain);

    // CoreProofGen requires a valid signature of the issuer
    if (!s.verify(pk, b))
        return result_t::make(CALL_E_INVALID_DATA)
            .with_code("ERR_CRYPTO_INVALID_SIGNATURE")
            .with_message("crypto: invalid signature");

    blst_scalar r1, r2, eTilda, r1Tilda, r3Tilda;
    hr = generate_random_scalar(r1);
    if (hr.failed())
        return hr;
    hr = generate_random_scalar(r2);
    if (hr.failed())
        return hr;
    hr = generate_random_scalar(eTilda);
    if (hr.failed())
        return hr;
    hr = generate_random_scalar(r1Tilda);
    if (hr.failed())
        return hr;
    hr = generate_random_scalar(r3Tilda);
    if (hr.failed())
        return hr;

    std::vector<blst_scalar> mTilda;
    mTilda.reserve(idx_j.size());
    for (size_t i = 0; i < idx_j.size(); i++) {
        blst_scalar s;
        hr = generate_random_scalar(s);
        if (hr.failed())
            return hr;
        mTilda.push_back(s);
    }

    Proof p;

    // D = B * r2
    blst_p1_mult(&p.d, &b, (const byte*)&r2, 256);

    // Abar = A * (r1 * r2)
    blst_fr fr1, fr2, fr3;
    blst_scalar r3;
    blst_fr_from_scalar(&fr1, &r1);
    blst_fr_from_scalar(&fr2, &r2);
    blst_fr_mul(&fr3, &fr1, &fr2);
    blst_scalar_from_fr(&r3, &fr3);
    blst_p1_mult(&p.abar, &s.a, (const byte*)&r3, 256);

    // Bbar = D * r1 - Abar * e
    blst_p1_mult(&p.bbar, &p.d, (const byte*)&r1, 256);
    sub_mul(p.bbar, p.abar, s.e);

    // T1 = Abar * e~ + D * r1~
    blst_p1 T1;
    blst_p1_mult(&T1, &p.abar, (const byte*)&eTilda, 256);
    add_mul(T1, p.d, r1Tilda);

    // T2 = D * r3~ + H_j1 * m~_j1 + ... + H_jU * m~_jU
    blst_p1 T2;
    blst_p1_mult(&T2, &p.d, (const byte*)&r3Tilda, 256);
    for (size_t i = 0; i < idx_j.size(); i++)
        add_mul(T2, gens.h[idx_j[i]], mTilda[i]);

    std::vector<blst_scalar> fr_messages_i;

    fr_messages_i.reserve(idx_i.size());
    for (size_t i = 0; i < idx_i.size(); i++)
        fr_messages_i.push_back(fr_messages[idx_i[i]]);

    p.c = calculate_challenge(p.abar, p.bbar, p.d, T1, T2,
        idx_i, fr_messages_i, domain, args.proof_header);

    // r3 = r2^-1 (mod r)
    blst_fr_inverse(&fr3, &fr2);
    blst_scalar_from_fr(&r3, &fr3);

    // e^ = e~ + e_value * challenge
    scalar_add_mul(p.ehat, eTilda, s.e, p.c);

    // r1^ = r1~ - r1 * challenge
    scalar_sub_mul(p.r1hat, r1Tilda, r1, p.c);

    // r3^ = r3~ - r3 * challenge
    scalar_sub_mul(p.r3hat, r3Tilda, r3, p.c);

    blst_fr fr4, fr5, frc;
    blst_fr_from_scalar(&frc, &p.c);

    // m^_j = m~_j + m_j * c (mod r)
    p.mhat.resize(idx_j.size());
    for (size_t i = 0; i < idx_j.size(); i++) {
        blst_fr_from_scalar(&fr4, &fr_messages[idx_j[i]]);
        blst_fr_mul(&fr4, &fr4, &frc);

        blst_fr_from_scalar(&fr5, &mTilda[i]);
        blst_fr_add(&fr4, &fr4, &fr5);
        blst_scalar_from_fr(&p.mhat[i], &fr4);
    }

    p.serialize(retVal);

    return result_t();
}


static result_t proofVerify_(std::vector<obj_ptr<Buffer_base>>& messages, std::vector<int32_t>& index, Buffer_base* proof, bool& retVal, const bbs_args& args)
{
    blst_p2 pk;
    if (!get_pk(args.key.get(), pk)) {
        retVal = false;
        return result_t();
    }

    Proof p;
    if (!p.parse(proof)) {
        retVal = false;
        return result_t();
    }

    if (messages.size() != index.size()) {
        retVal = false;
        return result_t();
    }

    std::vector<blst_scalar> fr_messages = messagesToFr(messages);
    size_t msg_len = index.size() + p.mhat.size();

    std::vector<int32_t> idx_i;
    std::vector<int32_t> idx_j;

    result_t hr = get_index(index, msg_len, idx_i, idx_j);
    if (hr.failed() || fr_messages.size() != idx_i.size()) {
        retVal = false;
        return result_t();
    }

    Generators gens(msg_len);
    blst_scalar domain = calculate_domain(pk, gens, args.header);

    // T1 = Bbar * c + Abar * e^ + D * r1^
    blst_p1 T1;
    blst_p1_mult(&T1, &p.bbar, (const byte*)&p.c, 256);
    add_mul(T1, p.abar, p.ehat);
    add_mul(T1, p.d, p.r1hat);

    // Bv = P1 + Q_1 * domain + H_i1 * msg_i1 + ... + H_iR * msg_iR
    blst_p1 Bv;
    blst_p1_from_affine(&Bv, &BLS12_381_G1_P1);
    add_mul(Bv, gens.q1, domain);
    for (size_t i = 0; i < idx_i.size(); i++)
        add_mul(Bv, gens.h[idx_i[i]], fr_messages[i]);

    // T2 = Bv * c + D * r3^ + H_j1 * m^_j1 + ... +  H_jU * m^_jU
    blst_p1 T2;
    blst_p1_mult(&T2, &Bv, (const byte*)&p.c, 256);
    add_mul(T2, p.d, p.r3hat);
    for (size_t i = 0; i < idx_j.size(); i++)
        add_mul(T2, gens.h[idx_j[i]], p.mhat[i]);

    blst_scalar cv = calculate_challenge(p.abar, p.bbar, p.d, T1, T2,
        idx_i, fr_messages, domain, args.proof_header);

    if (memcmp(&cv, &p.c, sizeof(blst_scalar))) {
        retVal = false;
        return result_t();
    }

    retVal = p.verify(pk);

    return result_t();
}


// ---- idl String overloads: decode utf8 and forward ----


// ---- idl String[] message overloads: every element is encoded as utf8 ----

template <typename T>
static result_t messages_to_buffers(std::vector<T>& messages, std::vector<obj_ptr<Buffer_base>>& msgs)
{
    msgs.clear();
    msgs.reserve(messages.size());

    for (size_t i = 0; i < messages.size(); i++) {
        // a Buffer message is used as it is, a string message is encoded as
        // utf8
        if (std::holds_alternative<obj_ptr<Buffer_base>>(messages[i])) {
            msgs.push_back(std::get<obj_ptr<Buffer_base>>(messages[i]));
            continue;
        }

        obj_ptr<Buffer_base> buf;

        result_t hr = Buffer_base::from(std::get<exlib::string>(messages[i]), "utf8", buf);
        if (hr.failed())
            return hr;

        msgs.push_back(buf);
    }

    return result_t();
}


result_t crypto_base::bbsSign(std::vector<Union_bbsSign_messages>& messages, BbsOptions* privateKey,
    obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(privateKey, true, args);
    if (hr.failed())
        return hr;

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return bbsSign_(msgs, retVal, args);
}

result_t crypto_base::bbsSign(std::vector<Union_bbsSign_messages>& messages, Union_bbsSign_privateKey privateKey,
    obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(privateKey, true, args);
    if (hr.failed())
        return hr;

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return bbsSign_(msgs, retVal, args);
}


result_t crypto_base::bbsVerify(std::vector<Union_bbsVerify_messages>& messages, BbsOptions* publicKey,
    Union_bbsVerify_signature signature, bool& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(publicKey, false, args);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> sigBuf;

    if (std::holds_alternative<exlib::string>(signature)) {
        hr = Buffer_base::from(std::get<exlib::string>(signature), "utf8", sigBuf);
        if (hr.failed())
            return hr;
    } else
        sigBuf = std::get<obj_ptr<Buffer_base>>(signature);

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return bbsVerify_(msgs, sigBuf, retVal, args);
}

result_t crypto_base::bbsVerify(std::vector<Union_bbsVerify_messages>& messages, Union_bbsVerify_publicKey publicKey,
    Union_bbsVerify_signature signature, bool& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(publicKey, false, args);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> sigBuf;

    if (std::holds_alternative<exlib::string>(signature)) {
        hr = Buffer_base::from(std::get<exlib::string>(signature), "utf8", sigBuf);
        if (hr.failed())
            return hr;
    } else
        sigBuf = std::get<obj_ptr<Buffer_base>>(signature);

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return bbsVerify_(msgs, sigBuf, retVal, args);
}


result_t crypto_base::proofGen(Union_proofGen_signature signature, std::vector<Union_proofGen_messages>& messages,
    std::vector<int32_t>& index, BbsOptions* publicKey, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(publicKey, false, args);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> sigBuf;

    if (std::holds_alternative<exlib::string>(signature)) {
        hr = Buffer_base::from(std::get<exlib::string>(signature), "utf8", sigBuf);
        if (hr.failed())
            return hr;
    } else
        sigBuf = std::get<obj_ptr<Buffer_base>>(signature);

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return proofGen_(sigBuf, msgs, index, retVal, args);
}

result_t crypto_base::proofGen(Union_proofGen_signature signature, std::vector<Union_proofGen_messages>& messages,
    std::vector<int32_t>& index, Union_proofGen_publicKey publicKey, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(publicKey, false, args);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> sigBuf;

    if (std::holds_alternative<exlib::string>(signature)) {
        hr = Buffer_base::from(std::get<exlib::string>(signature), "utf8", sigBuf);
        if (hr.failed())
            return hr;
    } else
        sigBuf = std::get<obj_ptr<Buffer_base>>(signature);

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return proofGen_(sigBuf, msgs, index, retVal, args);
}


result_t crypto_base::proofVerify(std::vector<Union_proofVerify_messages>& messages, std::vector<int32_t>& index,
    BbsOptions* publicKey, Union_proofVerify_proof proof, bool& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(publicKey, false, args);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> proofBuf;

    if (std::holds_alternative<exlib::string>(proof)) {
        hr = Buffer_base::from(std::get<exlib::string>(proof), "utf8", proofBuf);
        if (hr.failed())
            return hr;
    } else
        proofBuf = std::get<obj_ptr<Buffer_base>>(proof);

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return proofVerify_(msgs, index, proofBuf, retVal, args);
}

result_t crypto_base::proofVerify(std::vector<Union_proofVerify_messages>& messages, std::vector<int32_t>& index,
    Union_proofVerify_publicKey publicKey, Union_proofVerify_proof proof, bool& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    bbs_args args;
    result_t hr = bbs_prepare_key(publicKey, false, args);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> proofBuf;

    if (std::holds_alternative<exlib::string>(proof)) {
        hr = Buffer_base::from(std::get<exlib::string>(proof), "utf8", proofBuf);
        if (hr.failed())
            return hr;
    } else
        proofBuf = std::get<obj_ptr<Buffer_base>>(proof);

    std::vector<obj_ptr<Buffer_base>> msgs;

    hr = messages_to_buffers(messages, msgs);
    if (hr.failed())
        return hr;

    return proofVerify_(msgs, index, proofBuf, retVal, args);
}


}
