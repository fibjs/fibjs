/*
 * Signature.h
 *
 *  Created on: Jun 29, 2023
 *      Author: lion
 */

#pragma once

#include "defs.h"
#include "validate.h"
#include "bls_func.h"
#include "Buffer.h"
#include <blst/include/blst.h>
#include <vector>

namespace fibjs {

class Signature {
public:
    bool parse(Buffer_base* sig)
    {
        Buffer* buf = Buffer::Cast(sig);
        std::span<const uint8_t> data(buf->data(), buf->length());

        if (data.size() != G1_COMPRESSED_SIZE + FR_BYTE_SIZE)
            return false;

        if (!g1_from_octets_checked(a, data.first(G1_COMPRESSED_SIZE)))
            return false;

        if (!scalar_from_bendian_checked(e, data.subspan(G1_COMPRESSED_SIZE)))
            return false;

        return true;
    }

    void serialize(obj_ptr<Buffer_base>& retVal)
    {
        Buffer* buf = new Buffer(NULL, G1_COMPRESSED_SIZE + FR_BYTE_SIZE);

        blst_p1_compress(buf->data(), &a);
        blst_bendian_from_scalar(buf->data() + G1_COMPRESSED_SIZE, &e);

        retVal = buf;
    }

    bool verify(const blst_p2& pk, const blst_p1& b)
    {
        blst_p1 p2 = b;
        blst_p1_affine p2a;

        blst_p1_cneg(&p2, 1);
        blst_p1_to_affine(&p2a, &p2);

        blst_p2 q1;
        blst_p2_affine q1a;

        blst_p2_from_affine(&q1, &BLS12_381_G2);
        blst_p2_mult(&q1, &q1, (const byte*)&e, 256);

        blst_p2_add(&q1, &q1, &pk);

        blst_p2_to_affine(&q1a, &q1);

        blst_p1_affine aa;
        blst_p1_to_affine(&aa, &a);

        std::vector<uint8_t> pairing_storage(blst_pairing_sizeof());
        blst_pairing* pairing = (blst_pairing*)pairing_storage.data();

        blst_pairing_init(pairing, false);

        blst_pairing_raw_aggregate(pairing, &q1a, &aa);
        blst_pairing_raw_aggregate(pairing, &BLS12_381_G2, &p2a);

        blst_pairing_commit(pairing);
        return blst_pairing_finalverify(pairing);
    }

    bool sign(const blst_scalar& sk, const blst_scalar& e_scalar, const blst_p1& b)
    {
        if (!blst_sk_check(&e_scalar))
            return false;

        blst_fr e1;
        blst_fr_from_scalar(&e1, &e_scalar);

        blst_fr exp;
        blst_fr_from_scalar(&exp, &sk);
        blst_fr_add(&exp, &exp, &e1);

        blst_fr inv;
        blst_fr_eucl_inverse(&inv, &exp);

        blst_scalar s;
        blst_scalar_from_fr(&s, &inv);

        if (!blst_sk_check(&s))
            return false;

        blst_sign_pk_in_g2(&a, &b, &s);
        e = e_scalar;

        return !blst_p1_is_inf(&a);
    }

public:
    blst_p1 a;
    blst_scalar e;
};

}
