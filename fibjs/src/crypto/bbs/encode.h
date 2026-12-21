/*
 * encode.h
 *
 *  Created on: Jul 1, 2023
 *      Author: lion
 */

#pragma once

#include "defs.h"
#include <stdint.h>
#include <string.h>
#include <span>
#include <utility>
#include <vector>
#include <blst/include/blst.h>

namespace fibjs {

namespace codec_impl {
    // uint64_t
    inline size_t codec_length(uint64_t v)
    {
        return sizeof(uint64_t);
    }

    inline void encode_one(uint8_t*& out, uint64_t v)
    {
        out[0] = (uint8_t)(v >> 56);
        out[1] = (uint8_t)(v >> 48);
        out[2] = (uint8_t)(v >> 40);
        out[3] = (uint8_t)(v >> 32);
        out[4] = (uint8_t)(v >> 24);
        out[5] = (uint8_t)(v >> 16);
        out[6] = (uint8_t)(v >> 8);
        out[7] = (uint8_t)(v);
        out += sizeof(uint64_t);
    }

    // blst_scalar
    inline size_t codec_length(const blst_scalar& v)
    {
        return FR_BYTE_SIZE;
    }

    inline void encode_one(uint8_t*& out, const blst_scalar& v)
    {
        blst_bendian_from_scalar(out, &v);
        out += FR_BYTE_SIZE;
    }

    // blst_p1
    inline size_t codec_length(const blst_p1& v)
    {
        return G1_COMPRESSED_SIZE;
    }

    inline void encode_one(uint8_t*& out, const blst_p1& v)
    {
        blst_p1_affine a;

        blst_p1_to_affine(&a, &v);
        blst_p1_affine_compress(out, &a);
        out += G1_COMPRESSED_SIZE;
    }

    // blst_p2
    inline size_t codec_length(const blst_p2& v)
    {
        return G2_COMPRESSED_SIZE;
    }

    inline void encode_one(uint8_t*& out, const blst_p2& v)
    {
        blst_p2_affine a;

        blst_p2_to_affine(&a, &v);
        blst_p2_affine_compress(out, &a);
        out += G2_COMPRESSED_SIZE;
    }

    // std::pair
    template <typename T1, typename T2>
    size_t codec_length(const std::pair<T1, T2>& v)
    {
        return codec_length(v.first) + codec_length(v.second);
    }

    template <typename T1, typename T2>
    void encode_one(uint8_t*& out, const std::pair<T1, T2>& v)
    {
        encode_one(out, v.first);
        encode_one(out, v.second);
    }

    // std::vector
    template <typename T>
    size_t codec_length(const std::vector<T>& v)
    {
        if (v.empty())
            return 0;
        return codec_length(v.front()) * v.size();
    }

    inline size_t codec_length(const std::vector<uint8_t>& v)
    {
        return v.size();
    }

    template <typename T>
    void encode_one(uint8_t*& out, const std::vector<T>& v)
    {
        for (const auto& i : v)
            encode_one(out, i);
    }

    inline void encode_one(uint8_t*& out, const std::vector<uint8_t>& v)
    {
        if (!v.empty()) {
            memcpy(out, v.data(), v.size());
            out += v.size();
        }
    }

    // std::span
    template <typename T>
    size_t codec_length(std::span<const T> v)
    {
        if (v.empty())
            return 0;
        return codec_length(v.front()) * v.size();
    }

    inline size_t codec_length(std::span<const uint8_t> v)
    {
        return v.size();
    }

    template <typename T>
    void encode_one(uint8_t*& out, std::span<const T> v)
    {
        for (const auto& i : v)
            encode_one(out, i);
    }

    inline void encode_one(uint8_t*& out, std::span<const uint8_t> v)
    {
        if (!v.empty()) {
            memcpy(out, v.data(), v.size());
            out += v.size();
        }
    }
}

template <typename... Ts>
size_t encode_length(const Ts&... ts)
{
    return (codec_impl::codec_length(ts) + ...);
}

template <typename... Ts>
void encode_to(std::span<uint8_t> out, const Ts&... ts)
{
    uint8_t* p = out.data();

    (codec_impl::encode_one(p, ts), ...);
}

template <typename... Ts>
std::vector<uint8_t> encode(const Ts&... ts)
{
    size_t len = encode_length(ts...);
    std::vector<uint8_t> result(len);

    encode_to(std::span<uint8_t>(result.data(), len), ts...);

    return result;
}

}
