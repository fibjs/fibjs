/*
 * Proof.h
 *
 *  Created on: Jul 3, 2023
 *      Author: lion
 */

#pragma once

#include "defs.h"
#include "validate.h"
#include "encode.h"
#include <blst/include/blst.h>
#include <vector>

namespace fibjs {

class Proof {
public:
    bool parse(Buffer_base* sig)
    {
        Buffer* buf = Buffer::Cast(sig);
        std::span<const uint8_t> data(buf->data(), buf->length());
        size_t floor_len = 3 * G1_COMPRESSED_SIZE + 4 * FR_BYTE_SIZE;

        if (data.size() < floor_len)
            return false;

        if ((data.size() - floor_len) % FR_BYTE_SIZE != 0)
            return false;

        size_t pos = 0;

        if (!g1_from_octets_checked(abar, data.subspan(pos, G1_COMPRESSED_SIZE)))
            return false;
        pos += G1_COMPRESSED_SIZE;

        if (!g1_from_octets_checked(bbar, data.subspan(pos, G1_COMPRESSED_SIZE)))
            return false;
        pos += G1_COMPRESSED_SIZE;

        if (!g1_from_octets_checked(d, data.subspan(pos, G1_COMPRESSED_SIZE)))
            return false;
        pos += G1_COMPRESSED_SIZE;

        if (!scalar_from_bendian_checked(ehat, data.subspan(pos, FR_BYTE_SIZE)))
            return false;
        pos += FR_BYTE_SIZE;

        if (!scalar_from_bendian_checked(r1hat, data.subspan(pos, FR_BYTE_SIZE)))
            return false;
        pos += FR_BYTE_SIZE;

        if (!scalar_from_bendian_checked(r3hat, data.subspan(pos, FR_BYTE_SIZE)))
            return false;
        pos += FR_BYTE_SIZE;

        size_t mlen = (data.size() - floor_len) / FR_BYTE_SIZE;
        mhat.resize(mlen);
        for (size_t i = 0; i < mlen; i++) {
            if (!scalar_from_bendian_checked(mhat[i], data.subspan(pos, FR_BYTE_SIZE)))
                return false;
            pos += FR_BYTE_SIZE;
        }

        if (!scalar_from_bendian_checked(c, data.subspan(pos, FR_BYTE_SIZE)))
            return false;
        pos += FR_BYTE_SIZE;

        return pos == data.size();
    }

    void serialize(obj_ptr<Buffer_base>& retVal)
    {
        size_t len = encode_length(abar, bbar, d, ehat, r1hat, r3hat, mhat, c);
        Buffer* buf = new Buffer(NULL, len);

        encode_to(std::span<uint8_t>(buf->data(), len), abar, bbar, d, ehat, r1hat, r3hat, mhat, c);
        retVal = buf;
    }

    bool verify(const blst_p2& pk)
    {
        blst_p1 p2 = bbar;
        blst_p1_affine p2a;

        blst_p1_cneg(&p2, 1);
        blst_p1_to_affine(&p2a, &p2);

        blst_p2_affine q1a;
        blst_p2_to_affine(&q1a, &pk);

        blst_p1_affine aa;
        blst_p1_to_affine(&aa, &abar);

        std::vector<uint8_t> pairing_storage(blst_pairing_sizeof());
        blst_pairing* pairing = (blst_pairing*)pairing_storage.data();

        blst_pairing_init(pairing, false);

        blst_pairing_raw_aggregate(pairing, &q1a, &aa);
        blst_pairing_raw_aggregate(pairing, &BLS12_381_G2, &p2a);

        blst_pairing_commit(pairing);
        return blst_pairing_finalverify(pairing);
    }

public:
    blst_p1 abar;
    blst_p1 bbar;
    blst_p1 d;
    blst_scalar ehat;
    blst_scalar r1hat;
    blst_scalar r3hat;
    std::vector<blst_scalar> mhat;
    blst_scalar c;
};

}
