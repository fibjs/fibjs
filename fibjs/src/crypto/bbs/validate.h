/*
 * validate.h
 *
 *  Created on: Dec 21, 2026
 *      Author: lion
 */

#pragma once

#include "defs.h"
#include <blst/include/blst.h>
#include <stdint.h>
#include <span>

namespace fibjs {

// octets_to_point_E1 + identity and subgroup checks
static inline bool g1_from_octets_checked(blst_p1& out, std::span<const uint8_t> in)
{
    if (in.size() != G1_COMPRESSED_SIZE)
        return false;

    blst_p1_affine a;

    if (blst_p1_uncompress(&a, in.data()) != BLST_SUCCESS)
        return false;

    if (blst_p1_affine_is_inf(&a))
        return false;

    if (!blst_p1_affine_in_g1(&a))
        return false;

    blst_p1_from_affine(&out, &a);
    return true;
}

// octets_to_point_E2 + identity and subgroup checks
static inline bool g2_from_octets_checked(blst_p2& out, std::span<const uint8_t> in)
{
    if (in.size() != G2_COMPRESSED_SIZE)
        return false;

    blst_p2_affine a;

    if (blst_p2_uncompress(&a, in.data()) != BLST_SUCCESS)
        return false;

    if (blst_p2_affine_is_inf(&a))
        return false;

    if (!blst_p2_affine_in_g2(&a))
        return false;

    blst_p2_from_affine(&out, &a);
    return true;
}

// OS2IP (big endian) with the 0 < s < r scalar range check
static inline bool scalar_from_bendian_checked(blst_scalar& out, std::span<const uint8_t> in)
{
    if (in.size() != FR_BYTE_SIZE)
        return false;

    blst_scalar_from_bendian(&out, in.data());
    return blst_sk_check(&out);
}

}
