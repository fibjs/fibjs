/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "zlib.h"


namespace fibjs {
inline ClassInfo& zlib_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createDeflate", s_static_createDeflate, true, ClassData::ASYNC_SYNC },
        { "createDeflateRaw", s_static_createDeflateRaw, true, ClassData::ASYNC_SYNC },
        { "createGunzip", s_static_createGunzip, true, ClassData::ASYNC_SYNC },
        { "createGzip", s_static_createGzip, true, ClassData::ASYNC_SYNC },
        { "createInflate", s_static_createInflate, true, ClassData::ASYNC_SYNC },
        { "createInflateRaw", s_static_createInflateRaw, true, ClassData::ASYNC_SYNC },
        { "deflate", s_static_deflate, true, ClassData::ASYNC_ASYNC },
        { "deflateTo", s_static_deflateTo, true, ClassData::ASYNC_ASYNC },
        { "inflate", s_static_inflate, true, ClassData::ASYNC_ASYNC },
        { "inflateTo", s_static_inflateTo, true, ClassData::ASYNC_ASYNC },
        { "gzip", s_static_gzip, true, ClassData::ASYNC_ASYNC },
        { "gzipTo", s_static_gzipTo, true, ClassData::ASYNC_ASYNC },
        { "gunzip", s_static_gunzip, true, ClassData::ASYNC_ASYNC },
        { "gunzipTo", s_static_gunzipTo, true, ClassData::ASYNC_ASYNC },
        { "deflateRaw", s_static_deflateRaw, true, ClassData::ASYNC_ASYNC },
        { "deflateRawTo", s_static_deflateRawTo, true, ClassData::ASYNC_ASYNC },
        { "inflateRaw", s_static_inflateRaw, true, ClassData::ASYNC_ASYNC },
        { "inflateRawTo", s_static_inflateRawTo, true, ClassData::ASYNC_ASYNC },
        { "createZip", s_static_createZip, true, ClassData::ASYNC_SYNC },
        { "createUnzip", s_static_createUnzip, true, ClassData::ASYNC_SYNC },
        { "zip", s_static_zip, true, ClassData::ASYNC_ASYNC },
        { "zipTo", s_static_zipTo, true, ClassData::ASYNC_ASYNC },
        { "unzip", s_static_unzip, true, ClassData::ASYNC_ASYNC },
        { "unzipTo", s_static_unzipTo, true, ClassData::ASYNC_ASYNC },
        { "crc32", s_static_crc32, true, ClassData::ASYNC_SYNC },
        { "createZstdCompress", s_static_createZstdCompress, true, ClassData::ASYNC_SYNC },
        { "createZstdDecompress", s_static_createZstdDecompress, true, ClassData::ASYNC_SYNC },
        { "zstdCompress", s_static_zstdCompress, true, ClassData::ASYNC_ASYNC },
        { "zstdDecompress", s_static_zstdDecompress, true, ClassData::ASYNC_ASYNC },
        { "zstdCompressTo", s_static_zstdCompressTo, true, ClassData::ASYNC_ASYNC },
        { "zstdDecompressTo", s_static_zstdDecompressTo, true, ClassData::ASYNC_ASYNC },
        { "createBrotliCompress", s_static_createBrotliCompress, true, ClassData::ASYNC_SYNC },
        { "createBrotliDecompress", s_static_createBrotliDecompress, true, ClassData::ASYNC_SYNC },
        { "brotliCompress", s_static_brotliCompress, true, ClassData::ASYNC_ASYNC },
        { "brotliDecompress", s_static_brotliDecompress, true, ClassData::ASYNC_ASYNC },
        { "brotliCompressTo", s_static_brotliCompressTo, true, ClassData::ASYNC_ASYNC },
        { "brotliDecompressTo", s_static_brotliDecompressTo, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "constants", zlib_constants_base::class_info },
        { "Gzip", Gzip_base::class_info },
        { "Gunzip", Gunzip_base::class_info },
        { "Deflate", Deflate_base::class_info },
        { "Inflate", Inflate_base::class_info },
        { "DeflateRaw", DeflateRaw_base::class_info },
        { "InflateRaw", InflateRaw_base::class_info },
        { "Unzip", Unzip_base::class_info },
        { "ZstdCompress", ZstdCompress_base::class_info },
        { "ZstdDecompress", ZstdDecompress_base::class_info },
        { "BrotliCompress", BrotliCompress_base::class_info },
        { "BrotliDecompress", BrotliDecompress_base::class_info }
    };

    static ClassData::ClassConst s_const[] = {
        { "NO_COMPRESSION", ClassData::CONST_Integer, { .intValue = C_NO_COMPRESSION } },
        { "BEST_SPEED", ClassData::CONST_Integer, { .intValue = C_BEST_SPEED } },
        { "BEST_COMPRESSION", ClassData::CONST_Integer, { .intValue = C_BEST_COMPRESSION } },
        { "DEFAULT_COMPRESSION", ClassData::CONST_Integer, { .intValue = C_DEFAULT_COMPRESSION } }
    };

    static ClassData s_cd = {
        "zlib", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void zlib_base::s_static_createDeflate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");

    hr = createDeflate(v0.get(), vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createDeflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");

    hr = createDeflateRaw(v0.get(), vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createGunzip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(int32_t, 1, -1, "maxSize");

    hr = createGunzip(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createGzip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");

    hr = createGzip(v0.get(), vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createInflate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(int32_t, 1, -1, "maxSize");

    hr = createInflate(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createInflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(int32_t, 1, -1, "maxSize");

    hr = createInflateRaw(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_deflate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.deflate");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_deflate_data, 0);
    OPT_ARG_NAMED(Union_deflate_level, 1, C_DEFAULT_COMPRESSION, "level");

    if (!cb.IsEmpty())
        hr = async_static_callback_value<obj_ptr<Buffer_base>>(cb, args, static_cast<result_t (*)(Union_deflate_data, Union_deflate_level, obj_ptr<Buffer_base>&, AsyncHandle)>(&zlib_base::deflate), v0, v1);
    else
        hr = async_static_value(static_cast<result_t (*)(Union_deflate_data, Union_deflate_level, obj_ptr<Buffer_base>&, AsyncHandle)>(&zlib_base::deflate), vr, v0, v1);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_deflateTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.deflateTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_deflateTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, C_DEFAULT_COMPRESSION, "level");

    if (!cb.IsEmpty())
        hr = acb_deflateTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_deflateTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_inflate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.inflate");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_inflate_data, 0);
    OPT_ARG_NAMED(Union_inflate_maxSize, 1, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_inflate(v0, v1, cb, args);
    else
        hr = ac_inflate(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_inflateTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.inflateTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_inflateTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_inflateTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_inflateTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_gzip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.gzip");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_gzip_data, 0);
    OPT_ARG_NAMED(obj_ptr<ZlibOptions>, 1, new ZlibOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_gzip(v0, v1, cb, args);
    else
        hr = ac_gzip(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_gzipTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.gzipTo");

    METHOD_OVER_NAMED(2, 2, "stm");

    ARG(Union_gzipTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");

    if (!cb.IsEmpty())
        hr = acb_gzipTo(v0, v1.get(), cb, args);
    else
        hr = ac_gzipTo(v0, v1.get());

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_gunzip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.gunzip");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_gunzip_data, 0);
    OPT_ARG_NAMED(Union_gunzip_maxSize, 1, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_gunzip(v0, v1, cb, args);
    else
        hr = ac_gunzip(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_gunzipTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.gunzipTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_gunzipTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_gunzipTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_gunzipTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_deflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.deflateRaw");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_deflateRaw_data, 0);
    OPT_ARG_NAMED(Union_deflateRaw_level, 1, C_DEFAULT_COMPRESSION, "level");

    if (!cb.IsEmpty())
        hr = acb_deflateRaw(v0, v1, cb, args);
    else
        hr = ac_deflateRaw(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_deflateRawTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.deflateRawTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_deflateRawTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, C_DEFAULT_COMPRESSION, "level");

    if (!cb.IsEmpty())
        hr = acb_deflateRawTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_deflateRawTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_inflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.inflateRaw");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_inflateRaw_data, 0);
    OPT_ARG_NAMED(Union_inflateRaw_maxSize, 1, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_inflateRaw(v0, v1, cb, args);
    else
        hr = ac_inflateRaw(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_inflateRawTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.inflateRawTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_inflateRawTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_inflateRawTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_inflateRawTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_createZip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(int32_t, 1, C_DEFAULT_COMPRESSION, "level");

    hr = createZip(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createUnzip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(int32_t, 1, -1, "maxSize");

    hr = createUnzip(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_zip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.zip");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_zip_data, 0);
    OPT_ARG_NAMED(Union_zip_level, 1, C_DEFAULT_COMPRESSION, "level");

    if (!cb.IsEmpty())
        hr = acb_zip(v0, v1, cb, args);
    else
        hr = ac_zip(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_zipTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.zipTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_zipTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, C_DEFAULT_COMPRESSION, "level");

    if (!cb.IsEmpty())
        hr = acb_zipTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_zipTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_unzip(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.unzip");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_unzip_data, 0);
    OPT_ARG_NAMED(Union_unzip_maxSize, 1, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_unzip(v0, v1, cb, args);
    else
        hr = ac_unzip(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_unzipTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.unzipTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_unzipTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, -1, "maxSize");

    if (!cb.IsEmpty())
        hr = acb_unzipTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_unzipTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_crc32(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_crc32_data, 0);
    OPT_ARG_NAMED(double, 1, 0, "value");

    hr = crc32(v0, v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createZstdCompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 1, new ZstdOptions(), "options");

    hr = createZstdCompress(v0.get(), (ZstdOptions*)v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createZstdDecompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(3, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(int32_t, 1, -1, "maxSize");
    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 2, new ZstdOptions(), "options");

    hr = createZstdDecompress(v0.get(), v1, (ZstdOptions*)v2, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_zstdCompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.zstdCompress");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_zstdCompress_data, 0);
    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 1, new ZstdOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_zstdCompress(v0, v1, cb, args);
    else
        hr = ac_zstdCompress(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_zstdDecompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.zstdDecompress");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_zstdDecompress_data, 0);
    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 1, new ZstdOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_zstdDecompress(v0, v1, cb, args);
    else
        hr = ac_zstdDecompress(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_zstdCompressTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.zstdCompressTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_zstdCompressTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 2, new ZstdOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_zstdCompressTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_zstdCompressTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_zstdDecompressTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.zstdDecompressTo");

    METHOD_OVER_NAMED(4, 2, "stm");

    ARG(Union_zstdDecompressTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, -1, "maxSize");
    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 3, new ZstdOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_zstdDecompressTo(v0, v1.get(), v2, v3, cb, args);
    else
        hr = ac_zstdDecompressTo(v0, v1.get(), v2, v3);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_createBrotliCompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 1, new BrotliOptions(), "options");

    hr = createBrotliCompress(v0.get(), (BrotliOptions*)v1, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_createBrotliDecompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(3, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "to");
    OPT_ARG_NAMED(int32_t, 1, -1, "maxSize");
    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 2, new BrotliOptions(), "options");

    hr = createBrotliDecompress(v0.get(), v1, (BrotliOptions*)v2, vr);

    METHOD_RETURN();
}

inline void zlib_base::s_static_brotliCompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.brotliCompress");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_brotliCompress_data, 0);
    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 1, new BrotliOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_brotliCompress(v0, v1, cb, args);
    else
        hr = ac_brotliCompress(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_brotliDecompress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("zlib.brotliDecompress");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_brotliDecompress_data, 0);
    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 1, new BrotliOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_brotliDecompress(v0, v1, cb, args);
    else
        hr = ac_brotliDecompress(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void zlib_base::s_static_brotliCompressTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.brotliCompressTo");

    METHOD_OVER_NAMED(3, 2, "stm");

    ARG(Union_brotliCompressTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 2, new BrotliOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_brotliCompressTo(v0, v1.get(), v2, cb, args);
    else
        hr = ac_brotliCompressTo(v0, v1.get(), v2);

    ASYNC_METHOD_VOID();
}

inline void zlib_base::s_static_brotliDecompressTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("zlib.brotliDecompressTo");

    METHOD_OVER_NAMED(4, 2, "stm");

    ARG(Union_brotliDecompressTo_data, 0);
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm");
    OPT_ARG_NAMED(int32_t, 2, -1, "maxSize");
    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 3, new BrotliOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_brotliDecompressTo(v0, v1.get(), v2, v3, cb, args);
    else
        hr = ac_brotliDecompressTo(v0, v1.get(), v2, v3);

    ASYNC_METHOD_VOID();
}

}
