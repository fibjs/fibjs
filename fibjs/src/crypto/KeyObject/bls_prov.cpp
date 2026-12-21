/*
 * bls_prov.cpp
 *
 * BLS12-381 G1/G2 provider for OpenSSL 4.x.
 *
 * OpenSSL 4 removed the ENGINE and legacy EVP_PKEY_METHOD APIs, so the BLS
 * support that used to live in bls_eng.cpp is now a built-in provider.  The
 * provider is registered under the name "fibjs_bls" and exposes two key
 * types, "Bls12381G1" and "Bls12381G2", plus matching signature and key
 * exchange implementations.
 *
 * The signature and key exchange implementations keep the historical fibjs
 * behaviour: the caller (fibjs/src/crypto/sign.cpp) hashes the message with
 * the requested digest and passes the digest to EVP_PKEY_sign/verify, so the
 * provider signs the already hashed bytes directly with blst.  The digest
 * parameter is accepted and ignored.
 */

#include "crypto_util.h"

#include <openssl/core_dispatch.h>
#include <openssl/core_names.h>
#include <openssl/params.h>
#include <openssl/param_build.h>
#include <openssl/provider.h>
#include <openssl/rand.h>
#include <openssl/err.h>
#include <openssl/proverr.h>

#include <blst/include/blst.h>

#include <string.h>

namespace fibjs {

static const unsigned char DST_G1_POP[] = "BLS_SIG_BLS12381G2_XMD:SHA-256_SSWU_RO_POP_";
static const unsigned char DST_G2_POP[] = "BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_POP_";

#define BLS_KEY_LEN 32
#define BLS_G1_PUB_LEN 48
#define BLS_G2_PUB_LEN 96
#define BLS_G1_SIG_LEN 96
#define BLS_G2_SIG_LEN 48

static int bls_pub_len(int group)
{
    return group == 1 ? BLS_G1_PUB_LEN : BLS_G2_PUB_LEN;
}

static int bls_sig_len(int group)
{
    return group == 1 ? BLS_G1_SIG_LEN : BLS_G2_SIG_LEN;
}

struct BLS_KEY {
    int group;
    unsigned char priv[BLS_KEY_LEN];
    size_t priv_len;
    unsigned char pub[BLS_G2_PUB_LEN];
    size_t pub_len;
    int has_priv;
    int has_pub;
};

static BLS_KEY* bls_key_new(int group)
{
    BLS_KEY* key = (BLS_KEY*)OPENSSL_zalloc(sizeof(BLS_KEY));
    if (key != NULL)
        key->group = group;
    return key;
}

static void bls_key_free(void* keydata)
{
    BLS_KEY* key = (BLS_KEY*)keydata;
    if (key == NULL)
        return;
    OPENSSL_cleanse(key, sizeof(*key));
    OPENSSL_free(key);
}

static int bls_derive_public(BLS_KEY* key)
{
    blst_scalar sk;
    blst_scalar_from_bendian(&sk, key->priv);

    if (key->group == 1) {
        blst_p1 pk;
        blst_sk_to_pk_in_g1(&pk, &sk);
        blst_p1_compress(key->pub, &pk);
        key->pub_len = BLS_G1_PUB_LEN;
    } else {
        blst_p2 pk;
        blst_sk_to_pk_in_g2(&pk, &sk);
        blst_p2_compress(key->pub, &pk);
        key->pub_len = BLS_G2_PUB_LEN;
    }
    key->has_pub = 1;
    return 1;
}

// --------------------------------------------------------------------------
// key management
// --------------------------------------------------------------------------

static void* bls_g1_new(void* provctx)
{
    return bls_key_new(1);
}

static void* bls_g2_new(void* provctx)
{
    return bls_key_new(2);
}

static int bls_has(const void* keydata, int selection)
{
    const BLS_KEY* key = (const BLS_KEY*)keydata;
    int ok = 1;

    if (key == NULL)
        return 0;
    if ((selection & OSSL_KEYMGMT_SELECT_PUBLIC_KEY) != 0)
        ok = ok && key->has_pub;
    if ((selection & OSSL_KEYMGMT_SELECT_PRIVATE_KEY) != 0)
        ok = ok && key->has_priv;
    return ok;
}

static int bls_match(const void* keydata1, const void* keydata2, int selection)
{
    const BLS_KEY* key1 = (const BLS_KEY*)keydata1;
    const BLS_KEY* key2 = (const BLS_KEY*)keydata2;
    int ok = 1;

    if (key1 == NULL || key2 == NULL)
        return 0;
    if ((selection & OSSL_KEYMGMT_SELECT_DOMAIN_PARAMETERS) != 0)
        ok = ok && key1->group == key2->group;
    if ((selection & OSSL_KEYMGMT_SELECT_KEYPAIR) == 0)
        return ok;

    if ((selection & OSSL_KEYMGMT_SELECT_PUBLIC_KEY) != 0) {
        if (!key1->has_pub || !key2->has_pub)
            return 0;
        ok = ok && key1->pub_len == key2->pub_len
            && CRYPTO_memcmp(key1->pub, key2->pub, key1->pub_len) == 0;
    }
    if ((selection & OSSL_KEYMGMT_SELECT_PRIVATE_KEY) != 0) {
        if (!key1->has_priv || !key2->has_priv)
            return 0;
        ok = ok && key1->priv_len == key2->priv_len
            && CRYPTO_memcmp(key1->priv, key2->priv, key1->priv_len) == 0;
    }
    return ok;
}

static int bls_validate(const void* keydata, int selection, int checktype)
{
    const BLS_KEY* key = (const BLS_KEY*)keydata;

    if (key == NULL)
        return 0;

    if ((selection & OSSL_KEYMGMT_SELECT_PUBLIC_KEY) != 0) {
        if (!key->has_pub)
            return 0;
        if (key->group == 1) {
            blst_p1_affine pk;
            if (blst_p1_uncompress(&pk, key->pub) != BLST_SUCCESS)
                return 0;
        } else {
            blst_p2_affine pk;
            if (blst_p2_uncompress(&pk, key->pub) != BLST_SUCCESS)
                return 0;
        }
    }

    if ((selection & OSSL_KEYMGMT_SELECT_PRIVATE_KEY) != 0) {
        blst_scalar sk;
        bool zero = true;

        if (!key->has_priv)
            return 0;
        for (size_t i = 0; i < BLS_KEY_LEN; i++)
            if (key->priv[i] != 0)
                zero = false;
        if (zero)
            return 0;
        blst_scalar_from_bendian(&sk, key->priv);
        if (!blst_scalar_fr_check(&sk))
            return 0;
    }

    return 1;
}

static const OSSL_PARAM bls_import_types_list[] = {
    OSSL_PARAM_octet_string(OSSL_PKEY_PARAM_PRIV_KEY, NULL, 0),
    OSSL_PARAM_octet_string(OSSL_PKEY_PARAM_PUB_KEY, NULL, 0),
    OSSL_PARAM_END
};

static const OSSL_PARAM* bls_import_types(int selection)
{
    if ((selection & OSSL_KEYMGMT_SELECT_KEYPAIR) != 0)
        return bls_import_types_list;
    return NULL;
}

static const OSSL_PARAM* bls_export_types(int selection)
{
    if ((selection & OSSL_KEYMGMT_SELECT_KEYPAIR) != 0)
        return bls_import_types_list;
    return NULL;
}

static int bls_import(void* keydata, int selection, const OSSL_PARAM params[])
{
    BLS_KEY* key = (BLS_KEY*)keydata;
    const OSSL_PARAM* p;
    void* ptr;
    size_t len;

    if (key == NULL || (selection & OSSL_KEYMGMT_SELECT_KEYPAIR) == 0)
        return 0;

    p = OSSL_PARAM_locate_const(params, OSSL_PKEY_PARAM_PRIV_KEY);
    if (p != NULL) {
        unsigned char priv[BLS_KEY_LEN];

        ptr = priv;
        len = 0;
        if (!OSSL_PARAM_get_octet_string(p, &ptr, sizeof(priv), &len)
            || len != BLS_KEY_LEN)
            return 0;
        memcpy(key->priv, priv, BLS_KEY_LEN);
        key->priv_len = BLS_KEY_LEN;
        key->has_priv = 1;
    }

    p = OSSL_PARAM_locate_const(params, OSSL_PKEY_PARAM_PUB_KEY);
    if (p != NULL) {
        unsigned char pub[BLS_G2_PUB_LEN];
        size_t want = (size_t)bls_pub_len(key->group);

        ptr = pub;
        len = 0;
        if (!OSSL_PARAM_get_octet_string(p, &ptr, sizeof(pub), &len)
            || len != want)
            return 0;
        memcpy(key->pub, pub, len);
        key->pub_len = len;
        key->has_pub = 1;
    }

    if (key->has_priv && !key->has_pub)
        return bls_derive_public(key);

    if (key->has_priv && key->has_pub) {
        unsigned char pub[BLS_G2_PUB_LEN];
        blst_scalar sk;

        blst_scalar_from_bendian(&sk, key->priv);
        if (key->group == 1) {
            blst_p1 pk;
            blst_sk_to_pk_in_g1(&pk, &sk);
            blst_p1_compress(pub, &pk);
        } else {
            blst_p2 pk;
            blst_sk_to_pk_in_g2(&pk, &sk);
            blst_p2_compress(pub, &pk);
        }

        if (key->pub_len != (size_t)bls_pub_len(key->group)
            || CRYPTO_memcmp(key->pub, pub, key->pub_len) != 0)
            return 0;
    }

    return key->has_priv || key->has_pub;
}

static int bls_export(void* keydata, int selection, OSSL_CALLBACK* param_cb,
    void* cbarg)
{
    BLS_KEY* key = (BLS_KEY*)keydata;
    OSSL_PARAM_BLD* bld = NULL;
    OSSL_PARAM* params = NULL;
    int ret = 0;

    if (key == NULL || (selection & OSSL_KEYMGMT_SELECT_KEYPAIR) == 0)
        return 0;

    bld = OSSL_PARAM_BLD_new();
    if (bld == NULL)
        return 0;

    if ((selection & OSSL_KEYMGMT_SELECT_PUBLIC_KEY) != 0 && key->has_pub) {
        if (!OSSL_PARAM_BLD_push_octet_string(bld, OSSL_PKEY_PARAM_PUB_KEY,
                key->pub, key->pub_len))
            goto err;
    }
    if ((selection & OSSL_KEYMGMT_SELECT_PRIVATE_KEY) != 0 && key->has_priv) {
        if (!OSSL_PARAM_BLD_push_octet_string(bld, OSSL_PKEY_PARAM_PRIV_KEY,
                key->priv, key->priv_len))
            goto err;
    }

    params = OSSL_PARAM_BLD_to_param(bld);
    if (params == NULL)
        goto err;

    ret = param_cb(params, cbarg);

err:
    OSSL_PARAM_free(params);
    OSSL_PARAM_BLD_free(bld);
    return ret;
}

static int bls_get_params(void* keydata, OSSL_PARAM params[])
{
    BLS_KEY* key = (BLS_KEY*)keydata;
    OSSL_PARAM* p;

    if (key == NULL)
        return 0;

    p = OSSL_PARAM_locate(params, OSSL_PKEY_PARAM_BITS);
    if (p != NULL && !OSSL_PARAM_set_int(p, 256))
        return 0;
    p = OSSL_PARAM_locate(params, OSSL_PKEY_PARAM_SECURITY_BITS);
    if (p != NULL && !OSSL_PARAM_set_int(p, 128))
        return 0;
    p = OSSL_PARAM_locate(params, OSSL_PKEY_PARAM_MAX_SIZE);
    if (p != NULL && !OSSL_PARAM_set_int(p, bls_sig_len(key->group)))
        return 0;
    p = OSSL_PARAM_locate(params, OSSL_PKEY_PARAM_DEFAULT_DIGEST);
    if (p != NULL && !OSSL_PARAM_set_utf8_string(p, "SHA256"))
        return 0;
    p = OSSL_PARAM_locate(params, OSSL_PKEY_PARAM_PUB_KEY);
    if (p != NULL && key->has_pub
        && !OSSL_PARAM_set_octet_string(p, key->pub, key->pub_len))
        return 0;
    p = OSSL_PARAM_locate(params, OSSL_PKEY_PARAM_PRIV_KEY);
    if (p != NULL && key->has_priv
        && !OSSL_PARAM_set_octet_string(p, key->priv, key->priv_len))
        return 0;

    return 1;
}

static const OSSL_PARAM bls_gettable_params_list[] = {
    OSSL_PARAM_int(OSSL_PKEY_PARAM_BITS, NULL),
    OSSL_PARAM_int(OSSL_PKEY_PARAM_SECURITY_BITS, NULL),
    OSSL_PARAM_int(OSSL_PKEY_PARAM_MAX_SIZE, NULL),
    OSSL_PARAM_utf8_string(OSSL_PKEY_PARAM_DEFAULT_DIGEST, NULL, 0),
    OSSL_PARAM_octet_string(OSSL_PKEY_PARAM_PUB_KEY, NULL, 0),
    OSSL_PARAM_octet_string(OSSL_PKEY_PARAM_PRIV_KEY, NULL, 0),
    OSSL_PARAM_END
};

static const OSSL_PARAM* bls_gettable_params(void* provctx)
{
    return bls_gettable_params_list;
}

struct BLS_GEN_CTX {
    int group;
    int selection;
};

static void* bls_gen_init(void* provctx, int selection, int group)
{
    BLS_GEN_CTX* gctx = (BLS_GEN_CTX*)OPENSSL_zalloc(sizeof(BLS_GEN_CTX));
    if (gctx == NULL)
        return NULL;
    gctx->group = group;
    gctx->selection = selection;
    return gctx;
}

static void* bls_g1_gen_init(void* provctx, int selection,
    const OSSL_PARAM params[])
{
    return bls_gen_init(provctx, selection, 1);
}

static void* bls_g2_gen_init(void* provctx, int selection,
    const OSSL_PARAM params[])
{
    return bls_gen_init(provctx, selection, 2);
}

static int bls_gen_set_params(void* genctx, const OSSL_PARAM params[])
{
    return 1;
}

static const OSSL_PARAM* bls_gen_settable_params(void* genctx, void* provctx)
{
    static const OSSL_PARAM params[] = { OSSL_PARAM_END };
    return params;
}

static void* bls_gen(void* genctx, OSSL_CALLBACK* cb, void* cbarg)
{
    BLS_GEN_CTX* gctx = (BLS_GEN_CTX*)genctx;
    BLS_KEY* key;
    unsigned char ikm[BLS_KEY_LEN];
    blst_scalar sk;

    if (gctx == NULL)
        return NULL;

    key = bls_key_new(gctx->group);
    if (key == NULL)
        return NULL;

    if ((gctx->selection & OSSL_KEYMGMT_SELECT_KEYPAIR) == 0)
        return key;

    if (RAND_priv_bytes_ex(NULL, ikm, sizeof(ikm), 0) <= 0)
        goto err;

    blst_keygen(&sk, ikm, sizeof(ikm), NULL, 0);
    blst_bendian_from_scalar(key->priv, &sk);
    key->priv_len = BLS_KEY_LEN;
    key->has_priv = 1;

    if (!bls_derive_public(key))
        goto err;

    return key;

err:
    bls_key_free(key);
    return NULL;
}

static void bls_gen_cleanup(void* genctx)
{
    OPENSSL_free(genctx);
}

static void* bls_dup(const void* keydata_from, int selection)
{
    const BLS_KEY* src = (const BLS_KEY*)keydata_from;
    BLS_KEY* dst;

    if (src == NULL)
        return NULL;

    dst = bls_key_new(src->group);
    if (dst == NULL)
        return NULL;

    if ((selection & OSSL_KEYMGMT_SELECT_PRIVATE_KEY) != 0 && src->has_priv) {
        memcpy(dst->priv, src->priv, BLS_KEY_LEN);
        dst->priv_len = BLS_KEY_LEN;
        dst->has_priv = 1;
    }
    if ((selection & OSSL_KEYMGMT_SELECT_PUBLIC_KEY) != 0 && src->has_pub) {
        memcpy(dst->pub, src->pub, src->pub_len);
        dst->pub_len = src->pub_len;
        dst->has_pub = 1;
    }

    return dst;
}

static const char* bls_g1_query_operation_name(int operation_id)
{
    return BLS12_381_G1_NAME;
}

static const char* bls_g2_query_operation_name(int operation_id)
{
    return BLS12_381_G2_NAME;
}

static const OSSL_DISPATCH bls_g1_keymgmt_functions[] = {
    { OSSL_FUNC_KEYMGMT_NEW, (void (*)(void))bls_g1_new },
    { OSSL_FUNC_KEYMGMT_FREE, (void (*)(void))bls_key_free },
    { OSSL_FUNC_KEYMGMT_HAS, (void (*)(void))bls_has },
    { OSSL_FUNC_KEYMGMT_MATCH, (void (*)(void))bls_match },
    { OSSL_FUNC_KEYMGMT_VALIDATE, (void (*)(void))bls_validate },
    { OSSL_FUNC_KEYMGMT_IMPORT, (void (*)(void))bls_import },
    { OSSL_FUNC_KEYMGMT_IMPORT_TYPES, (void (*)(void))bls_import_types },
    { OSSL_FUNC_KEYMGMT_EXPORT, (void (*)(void))bls_export },
    { OSSL_FUNC_KEYMGMT_EXPORT_TYPES, (void (*)(void))bls_export_types },
    { OSSL_FUNC_KEYMGMT_GET_PARAMS, (void (*)(void))bls_get_params },
    { OSSL_FUNC_KEYMGMT_GETTABLE_PARAMS, (void (*)(void))bls_gettable_params },
    { OSSL_FUNC_KEYMGMT_GEN_INIT, (void (*)(void))bls_g1_gen_init },
    { OSSL_FUNC_KEYMGMT_GEN_SET_PARAMS, (void (*)(void))bls_gen_set_params },
    { OSSL_FUNC_KEYMGMT_GEN_SETTABLE_PARAMS, (void (*)(void))bls_gen_settable_params },
    { OSSL_FUNC_KEYMGMT_GEN, (void (*)(void))bls_gen },
    { OSSL_FUNC_KEYMGMT_GEN_CLEANUP, (void (*)(void))bls_gen_cleanup },
    { OSSL_FUNC_KEYMGMT_DUP, (void (*)(void))bls_dup },
    { OSSL_FUNC_KEYMGMT_QUERY_OPERATION_NAME, (void (*)(void))bls_g1_query_operation_name },
    OSSL_DISPATCH_END
};

static const OSSL_DISPATCH bls_g2_keymgmt_functions[] = {
    { OSSL_FUNC_KEYMGMT_NEW, (void (*)(void))bls_g2_new },
    { OSSL_FUNC_KEYMGMT_FREE, (void (*)(void))bls_key_free },
    { OSSL_FUNC_KEYMGMT_HAS, (void (*)(void))bls_has },
    { OSSL_FUNC_KEYMGMT_MATCH, (void (*)(void))bls_match },
    { OSSL_FUNC_KEYMGMT_VALIDATE, (void (*)(void))bls_validate },
    { OSSL_FUNC_KEYMGMT_IMPORT, (void (*)(void))bls_import },
    { OSSL_FUNC_KEYMGMT_IMPORT_TYPES, (void (*)(void))bls_import_types },
    { OSSL_FUNC_KEYMGMT_EXPORT, (void (*)(void))bls_export },
    { OSSL_FUNC_KEYMGMT_EXPORT_TYPES, (void (*)(void))bls_export_types },
    { OSSL_FUNC_KEYMGMT_GET_PARAMS, (void (*)(void))bls_get_params },
    { OSSL_FUNC_KEYMGMT_GETTABLE_PARAMS, (void (*)(void))bls_gettable_params },
    { OSSL_FUNC_KEYMGMT_GEN_INIT, (void (*)(void))bls_g2_gen_init },
    { OSSL_FUNC_KEYMGMT_GEN_SET_PARAMS, (void (*)(void))bls_gen_set_params },
    { OSSL_FUNC_KEYMGMT_GEN_SETTABLE_PARAMS, (void (*)(void))bls_gen_settable_params },
    { OSSL_FUNC_KEYMGMT_GEN, (void (*)(void))bls_gen },
    { OSSL_FUNC_KEYMGMT_GEN_CLEANUP, (void (*)(void))bls_gen_cleanup },
    { OSSL_FUNC_KEYMGMT_DUP, (void (*)(void))bls_dup },
    { OSSL_FUNC_KEYMGMT_QUERY_OPERATION_NAME, (void (*)(void))bls_g2_query_operation_name },
    OSSL_DISPATCH_END
};

// --------------------------------------------------------------------------
// signature
// --------------------------------------------------------------------------

struct BLS_SIG_CTX {
    BLS_KEY* key;
    EVP_MD_CTX* mdctx;
    EVP_MD* md;
    int op; // 1 = sign, 2 = verify
};

static void* bls_sig_newctx(void* provctx, const char* propq)
{
    return OPENSSL_zalloc(sizeof(BLS_SIG_CTX));
}

static int bls_sign_init(void* ctx, void* provkey, const OSSL_PARAM params[])
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;

    if (sctx == NULL || provkey == NULL)
        return 0;
    sctx->key = (BLS_KEY*)provkey;
    return 1;
}

static int bls_sign(void* ctx, unsigned char* sig, size_t* siglen,
    size_t sigsize, const unsigned char* tbs, size_t tbslen)
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;
    BLS_KEY* key = sctx != NULL ? sctx->key : NULL;
    blst_scalar sk;
    size_t need;

    if (key == NULL || !key->has_priv) {
        ERR_raise(ERR_LIB_PROV, PROV_R_NOT_A_PRIVATE_KEY);
        return 0;
    }

    need = (size_t)bls_sig_len(key->group);
    if (sig == NULL) {
        *siglen = need;
        return 1;
    }
    if (sigsize < need) {
        ERR_raise(ERR_LIB_PROV, PROV_R_OUTPUT_BUFFER_TOO_SMALL);
        return 0;
    }

    blst_scalar_from_bendian(&sk, key->priv);

    if (key->group == 1) {
        blst_p2 hash;
        blst_hash_to_g2(&hash, tbs, tbslen, DST_G1_POP,
            sizeof(DST_G1_POP) - 1, NULL, 0);
        blst_sign_pk_in_g1(&hash, &hash, &sk);
        blst_p2_compress(sig, &hash);
    } else {
        blst_p1 hash;
        blst_hash_to_g1(&hash, tbs, tbslen, DST_G2_POP,
            sizeof(DST_G2_POP) - 1, NULL, 0);
        blst_sign_pk_in_g2(&hash, &hash, &sk);
        blst_p1_compress(sig, &hash);
    }

    *siglen = need;
    return 1;
}

static int bls_verify_init(void* ctx, void* provkey, const OSSL_PARAM params[])
{
    return bls_sign_init(ctx, provkey, params);
}

static int bls_verify(void* ctx, const unsigned char* sig, size_t siglen,
    const unsigned char* tbs, size_t tbslen)
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;
    BLS_KEY* key = sctx != NULL ? sctx->key : NULL;

    if (key == NULL || !key->has_pub)
        return 0;

    if (siglen != (size_t)bls_sig_len(key->group))
        return 0;

    if (key->group == 1) {
        blst_p1_affine pk;
        blst_p2_affine signature;

        if (blst_p1_uncompress(&pk, key->pub) != BLST_SUCCESS
            || blst_p2_uncompress(&signature, sig) != BLST_SUCCESS)
            return 0;

        return blst_core_verify_pk_in_g1(&pk, &signature, 1, tbs, tbslen,
                   DST_G1_POP, sizeof(DST_G1_POP) - 1, NULL, 0)
                == BLST_SUCCESS
            ? 1
            : 0;
    } else {
        blst_p2_affine pk;
        blst_p1_affine signature;

        if (blst_p2_uncompress(&pk, key->pub) != BLST_SUCCESS
            || blst_p1_uncompress(&signature, sig) != BLST_SUCCESS)
            return 0;

        return blst_core_verify_pk_in_g2(&pk, &signature, 1, tbs, tbslen,
                   DST_G2_POP, sizeof(DST_G2_POP) - 1, NULL, 0)
                == BLST_SUCCESS
            ? 1
            : 0;
    }
}

static int bls_sig_init_md(BLS_SIG_CTX* sctx, const char* mdname)
{
    if (sctx->mdctx != NULL) {
        EVP_MD_CTX_free(sctx->mdctx);
        sctx->mdctx = NULL;
    }
    if (sctx->md != NULL) {
        EVP_MD_free(sctx->md);
        sctx->md = NULL;
    }

    sctx->mdctx = EVP_MD_CTX_new();
    if (sctx->mdctx == NULL)
        return 0;

    sctx->md = EVP_MD_fetch(NULL, (mdname != NULL && *mdname) ? mdname : "SHA256", NULL);
    if (sctx->md == NULL)
        return 0;

    return EVP_DigestInit_ex(sctx->mdctx, sctx->md, NULL);
}

static int bls_digest_sign_init(void* ctx, const char* mdname, void* provkey,
    const OSSL_PARAM params[])
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;

    if (!bls_sign_init(ctx, provkey, params))
        return 0;
    sctx->op = 1;
    return bls_sig_init_md(sctx, mdname);
}

static int bls_digest_sign_update(void* ctx, const unsigned char* data,
    size_t datalen)
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;

    if (sctx == NULL || sctx->mdctx == NULL)
        return 0;
    return EVP_DigestUpdate(sctx->mdctx, data, datalen);
}

static int bls_digest_sign_final(void* ctx, unsigned char* sig, size_t* siglen,
    size_t sigsize)
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;
    unsigned char md[EVP_MAX_MD_SIZE];
    unsigned int mdlen;

    if (sctx == NULL || sctx->key == NULL || sctx->mdctx == NULL)
        return 0;

    // EVP_DigestSignFinal() calls this once with sig == NULL to ask for the
    // maximum signature size; do not consume the digest on that call.
    if (sig == NULL) {
        *siglen = (size_t)bls_sig_len(sctx->key->group);
        return 1;
    }

    if (!EVP_DigestFinal_ex(sctx->mdctx, md, &mdlen))
        return 0;

    return bls_sign(ctx, sig, siglen, sigsize, md, mdlen);
}

static int bls_digest_verify_init(void* ctx, const char* mdname, void* provkey,
    const OSSL_PARAM params[])
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;

    if (!bls_verify_init(ctx, provkey, params))
        return 0;
    sctx->op = 2;
    return bls_sig_init_md(sctx, mdname);
}

static int bls_digest_verify_update(void* ctx, const unsigned char* data,
    size_t datalen)
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;

    if (sctx == NULL || sctx->mdctx == NULL)
        return 0;
    return EVP_DigestUpdate(sctx->mdctx, data, datalen);
}

static int bls_digest_verify_final(void* ctx, const unsigned char* sig,
    size_t siglen)
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;
    unsigned char md[EVP_MAX_MD_SIZE];
    unsigned int mdlen;

    if (sctx == NULL || sctx->mdctx == NULL)
        return 0;

    if (!EVP_DigestFinal_ex(sctx->mdctx, md, &mdlen))
        return 0;

    return bls_verify(ctx, sig, siglen, md, mdlen);
}

static void bls_sig_freectx(void* ctx)
{
    BLS_SIG_CTX* sctx = (BLS_SIG_CTX*)ctx;

    if (sctx == NULL)
        return;
    if (sctx->mdctx != NULL)
        EVP_MD_CTX_free(sctx->mdctx);
    if (sctx->md != NULL)
        EVP_MD_free(sctx->md);
    OPENSSL_clear_free(sctx, sizeof(*sctx));
}

static void* bls_sig_dupctx(void* ctx)
{
    BLS_SIG_CTX* src = (BLS_SIG_CTX*)ctx;
    BLS_SIG_CTX* dst;

    if (src == NULL)
        return NULL;
    dst = (BLS_SIG_CTX*)OPENSSL_zalloc(sizeof(BLS_SIG_CTX));
    if (dst == NULL)
        return NULL;

    dst->key = src->key;
    dst->op = src->op;
    if (src->md != NULL) {
        dst->md = src->md;
        if (!EVP_MD_up_ref(dst->md))
            goto err;
    }
    if (src->mdctx != NULL) {
        dst->mdctx = EVP_MD_CTX_new();
        if (dst->mdctx == NULL
            || !EVP_MD_CTX_copy_ex(dst->mdctx, src->mdctx))
            goto err;
    }
    return dst;

err:
    bls_sig_freectx(dst);
    return NULL;
}

static int bls_sig_set_ctx_params(void* ctx, const OSSL_PARAM params[])
{
    // The digest parameter is accepted for compatibility with
    // EVP_PKEY_CTX_set_signature_md(); the digest itself is handled by the
    // digest_sign/digest_verify callbacks or by the caller.
    return 1;
}

static const OSSL_PARAM bls_sig_settable_ctx_params_list[] = {
    OSSL_PARAM_utf8_string(OSSL_SIGNATURE_PARAM_DIGEST, NULL, 0),
    OSSL_PARAM_utf8_string(OSSL_SIGNATURE_PARAM_PROPERTIES, NULL, 0),
    OSSL_PARAM_END
};

static const OSSL_PARAM* bls_sig_settable_ctx_params(void* ctx, void* provctx)
{
    return bls_sig_settable_ctx_params_list;
}

static int bls_sig_get_ctx_params(void* ctx, OSSL_PARAM params[])
{
    return 1;
}

static const OSSL_PARAM bls_sig_gettable_ctx_params_list[] = {
    OSSL_PARAM_END
};

static const OSSL_PARAM* bls_sig_gettable_ctx_params(void* ctx, void* provctx)
{
    return bls_sig_gettable_ctx_params_list;
}

static const OSSL_DISPATCH bls_signature_functions[] = {
    { OSSL_FUNC_SIGNATURE_NEWCTX, (void (*)(void))bls_sig_newctx },
    { OSSL_FUNC_SIGNATURE_SIGN_INIT, (void (*)(void))bls_sign_init },
    { OSSL_FUNC_SIGNATURE_SIGN, (void (*)(void))bls_sign },
    { OSSL_FUNC_SIGNATURE_VERIFY_INIT, (void (*)(void))bls_verify_init },
    { OSSL_FUNC_SIGNATURE_VERIFY, (void (*)(void))bls_verify },
    { OSSL_FUNC_SIGNATURE_DIGEST_SIGN_INIT, (void (*)(void))bls_digest_sign_init },
    { OSSL_FUNC_SIGNATURE_DIGEST_SIGN_UPDATE, (void (*)(void))bls_digest_sign_update },
    { OSSL_FUNC_SIGNATURE_DIGEST_SIGN_FINAL, (void (*)(void))bls_digest_sign_final },
    { OSSL_FUNC_SIGNATURE_DIGEST_VERIFY_INIT, (void (*)(void))bls_digest_verify_init },
    { OSSL_FUNC_SIGNATURE_DIGEST_VERIFY_UPDATE, (void (*)(void))bls_digest_verify_update },
    { OSSL_FUNC_SIGNATURE_DIGEST_VERIFY_FINAL, (void (*)(void))bls_digest_verify_final },
    { OSSL_FUNC_SIGNATURE_FREECTX, (void (*)(void))bls_sig_freectx },
    { OSSL_FUNC_SIGNATURE_DUPCTX, (void (*)(void))bls_sig_dupctx },
    { OSSL_FUNC_SIGNATURE_SET_CTX_PARAMS, (void (*)(void))bls_sig_set_ctx_params },
    { OSSL_FUNC_SIGNATURE_SETTABLE_CTX_PARAMS, (void (*)(void))bls_sig_settable_ctx_params },
    { OSSL_FUNC_SIGNATURE_GET_CTX_PARAMS, (void (*)(void))bls_sig_get_ctx_params },
    { OSSL_FUNC_SIGNATURE_GETTABLE_CTX_PARAMS, (void (*)(void))bls_sig_gettable_ctx_params },
    OSSL_DISPATCH_END
};

// --------------------------------------------------------------------------
// key exchange
// --------------------------------------------------------------------------

struct BLS_EXCH_CTX {
    BLS_KEY* key;
    BLS_KEY* peer;
};

static void* bls_exch_newctx(void* provctx)
{
    return OPENSSL_zalloc(sizeof(BLS_EXCH_CTX));
}

static int bls_exch_init(void* ctx, void* provkey, const OSSL_PARAM params[])
{
    BLS_EXCH_CTX* ectx = (BLS_EXCH_CTX*)ctx;

    if (ectx == NULL || provkey == NULL)
        return 0;
    ectx->key = (BLS_KEY*)provkey;
    return 1;
}

static int bls_exch_set_peer(void* ctx, void* provkey)
{
    BLS_EXCH_CTX* ectx = (BLS_EXCH_CTX*)ctx;
    BLS_KEY* peer = (BLS_KEY*)provkey;

    if (ectx == NULL || peer == NULL || ectx->key == NULL)
        return 0;
    if (peer->group != ectx->key->group)
        return 0;
    ectx->peer = peer;
    return 1;
}

static int bls_exch_derive(void* ctx, unsigned char* secret,
    size_t* secretlen, size_t outlen)
{
    BLS_EXCH_CTX* ectx = (BLS_EXCH_CTX*)ctx;
    BLS_KEY* key;
    BLS_KEY* peer;
    size_t need;
    blst_scalar sk;

    if (ectx == NULL || (key = ectx->key) == NULL || !key->has_priv
        || (peer = ectx->peer) == NULL || !peer->has_pub)
        return 0;

    need = (size_t)bls_pub_len(key->group);
    if (secret == NULL) {
        *secretlen = need;
        return 1;
    }
    if (outlen < need) {
        ERR_raise(ERR_LIB_PROV, PROV_R_OUTPUT_BUFFER_TOO_SMALL);
        return 0;
    }

    blst_scalar_from_bendian(&sk, key->priv);

    if (key->group == 1) {
        blst_p1_affine pk;
        blst_p1 point;
        blst_p1 result;

        if (blst_p1_uncompress(&pk, peer->pub) != BLST_SUCCESS)
            return 0;
        blst_p1_from_affine(&point, &pk);
        blst_p1_mult(&result, &point, (const byte*)&sk, 256);
        blst_p1_compress(secret, &result);
    } else {
        blst_p2_affine pk;
        blst_p2 point;
        blst_p2 result;

        if (blst_p2_uncompress(&pk, peer->pub) != BLST_SUCCESS)
            return 0;
        blst_p2_from_affine(&point, &pk);
        blst_p2_mult(&result, &point, (const byte*)&sk, 256);
        blst_p2_compress(secret, &result);
    }

    *secretlen = need;
    return 1;
}

static void bls_exch_freectx(void* ctx)
{
    OPENSSL_free(ctx);
}

static void* bls_exch_dupctx(void* ctx)
{
    BLS_EXCH_CTX* src = (BLS_EXCH_CTX*)ctx;
    BLS_EXCH_CTX* dst;

    if (src == NULL)
        return NULL;
    dst = (BLS_EXCH_CTX*)OPENSSL_zalloc(sizeof(BLS_EXCH_CTX));
    if (dst != NULL)
        *dst = *src;
    return dst;
}

static const OSSL_DISPATCH bls_keyexch_functions[] = {
    { OSSL_FUNC_KEYEXCH_NEWCTX, (void (*)(void))bls_exch_newctx },
    { OSSL_FUNC_KEYEXCH_INIT, (void (*)(void))bls_exch_init },
    { OSSL_FUNC_KEYEXCH_DERIVE, (void (*)(void))bls_exch_derive },
    { OSSL_FUNC_KEYEXCH_SET_PEER, (void (*)(void))bls_exch_set_peer },
    { OSSL_FUNC_KEYEXCH_FREECTX, (void (*)(void))bls_exch_freectx },
    { OSSL_FUNC_KEYEXCH_DUPCTX, (void (*)(void))bls_exch_dupctx },
    OSSL_DISPATCH_END
};

// --------------------------------------------------------------------------
// provider
// --------------------------------------------------------------------------

static const OSSL_ALGORITHM bls_keymgmt_algorithms[] = {
    { BLS12_381_G1_NAME, "provider=fibjs", bls_g1_keymgmt_functions,
        "BLS12-381 G1 key management" },
    { BLS12_381_G2_NAME, "provider=fibjs", bls_g2_keymgmt_functions,
        "BLS12-381 G2 key management" },
    { NULL, NULL, NULL, NULL }
};

static const OSSL_ALGORITHM bls_signature_algorithms[] = {
    { BLS12_381_G1_NAME, "provider=fibjs", bls_signature_functions,
        "BLS12-381 G1 signature" },
    { BLS12_381_G2_NAME, "provider=fibjs", bls_signature_functions,
        "BLS12-381 G2 signature" },
    { NULL, NULL, NULL, NULL }
};

static const OSSL_ALGORITHM bls_keyexch_algorithms[] = {
    { BLS12_381_G1_NAME, "provider=fibjs", bls_keyexch_functions,
        "BLS12-381 G1 key exchange" },
    { BLS12_381_G2_NAME, "provider=fibjs", bls_keyexch_functions,
        "BLS12-381 G2 key exchange" },
    { NULL, NULL, NULL, NULL }
};

static const OSSL_ALGORITHM* bls_query(void* provctx, int operation_id,
    int* no_cache)
{
    *no_cache = 0;
    switch (operation_id) {
    case OSSL_OP_KEYMGMT:
        return bls_keymgmt_algorithms;
    case OSSL_OP_SIGNATURE:
        return bls_signature_algorithms;
    case OSSL_OP_KEYEXCH:
        return bls_keyexch_algorithms;
    default:
        return NULL;
    }
}

static void bls_teardown(void* provctx)
{
}

static const OSSL_DISPATCH bls_provider_functions[] = {
    { OSSL_FUNC_PROVIDER_TEARDOWN, (void (*)(void))bls_teardown },
    { OSSL_FUNC_PROVIDER_QUERY_OPERATION, (void (*)(void))bls_query },
    OSSL_DISPATCH_END
};

extern "C" int bls_provider_init(const OSSL_CORE_HANDLE* handle,
    const OSSL_DISPATCH* in, const OSSL_DISPATCH** out, void** provctx)
{
    (void)handle;
    (void)in;
    (void)provctx;

    *out = bls_provider_functions;
    return 1;
}

void init_bls_provider()
{
    if (OSSL_PROVIDER_add_builtin(NULL, "fibjs_bls", bls_provider_init) != 1)
        return;
    OSSL_PROVIDER_load(NULL, "fibjs_bls");
}

}
