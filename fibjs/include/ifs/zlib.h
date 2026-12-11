/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"

namespace fibjs {

class zlib_constants_base;
class Gzip_base;
class Gunzip_base;
class Deflate_base;
class Inflate_base;
class DeflateRaw_base;
class InflateRaw_base;
class Unzip_base;
class ZstdCompress_base;
class ZstdDecompress_base;
class BrotliCompress_base;
class BrotliDecompress_base;
class Stream_base;
class Buffer_base;
class ZlibOptions;
class ZstdOptions;
class BrotliOptions;

class zlib_base : public object_base {
    DECLARE_CLASS(zlib_base);

public:
    using Union_deflate_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_deflate_level = std::variant<int32_t, obj_ptr<ZlibOptions>>;
    using Union_deflateTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_inflate_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_inflate_maxSize = std::variant<int32_t, obj_ptr<ZlibOptions>>;
    using Union_inflateTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_gzip_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_gzipTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_gunzip_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_gunzip_maxSize = std::variant<int32_t, obj_ptr<ZlibOptions>>;
    using Union_gunzipTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_deflateRaw_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_deflateRaw_level = std::variant<int32_t, obj_ptr<ZlibOptions>>;
    using Union_deflateRawTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_inflateRaw_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_inflateRaw_maxSize = std::variant<int32_t, obj_ptr<ZlibOptions>>;
    using Union_inflateRawTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_zip_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_zip_level = std::variant<int32_t, obj_ptr<ZlibOptions>>;
    using Union_zipTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_unzip_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_unzip_maxSize = std::variant<int32_t, obj_ptr<ZlibOptions>>;
    using Union_unzipTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_crc32_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_zstdCompress_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_zstdDecompress_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_zstdCompressTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_zstdDecompressTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_brotliCompress_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_brotliDecompress_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_brotliCompressTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;
    using Union_brotliDecompressTo_data = std::variant<obj_ptr<Buffer_base>, obj_ptr<Stream_base>, exlib::string>;

public:
    enum {
        C_NO_COMPRESSION = 0,
        C_BEST_SPEED = 1,
        C_BEST_COMPRESSION = 9,
        C_DEFAULT_COMPRESSION = -1
    };

public:
    // zlib_base
    static result_t createDeflate(Stream_base* to, obj_ptr<Stream_base>& retVal);
    static result_t createDeflateRaw(Stream_base* to, obj_ptr<Stream_base>& retVal);
    static result_t createGunzip(Stream_base* to, int32_t maxSize, obj_ptr<Stream_base>& retVal);
    static result_t createGzip(Stream_base* to, obj_ptr<Stream_base>& retVal);
    static result_t createInflate(Stream_base* to, int32_t maxSize, obj_ptr<Stream_base>& retVal);
    static result_t createInflateRaw(Stream_base* to, int32_t maxSize, obj_ptr<Stream_base>& retVal);
    static result_t deflate(Union_deflate_data data, Union_deflate_level level, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t deflateTo(Union_deflateTo_data data, Stream_base* stm, int32_t level, AsyncHandle ac);
    static result_t inflate(Union_inflate_data data, Union_inflate_maxSize maxSize, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t inflateTo(Union_inflateTo_data data, Stream_base* stm, int32_t maxSize, AsyncHandle ac);
    static result_t gzip(Union_gzip_data data, ZlibOptions* options, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t gzipTo(Union_gzipTo_data data, Stream_base* stm, AsyncHandle ac);
    static result_t gunzip(Union_gunzip_data data, Union_gunzip_maxSize maxSize, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t gunzipTo(Union_gunzipTo_data data, Stream_base* stm, int32_t maxSize, AsyncHandle ac);
    static result_t deflateRaw(Union_deflateRaw_data data, Union_deflateRaw_level level, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t deflateRawTo(Union_deflateRawTo_data data, Stream_base* stm, int32_t level, AsyncHandle ac);
    static result_t inflateRaw(Union_inflateRaw_data data, Union_inflateRaw_maxSize maxSize, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t inflateRawTo(Union_inflateRawTo_data data, Stream_base* stm, int32_t maxSize, AsyncHandle ac);
    static result_t createZip(Stream_base* to, int32_t level, obj_ptr<Stream_base>& retVal);
    static result_t createUnzip(Stream_base* to, int32_t maxSize, obj_ptr<Stream_base>& retVal);
    static result_t zip(Union_zip_data data, Union_zip_level level, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t zipTo(Union_zipTo_data data, Stream_base* stm, int32_t level, AsyncHandle ac);
    static result_t unzip(Union_unzip_data data, Union_unzip_maxSize maxSize, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t unzipTo(Union_unzipTo_data data, Stream_base* stm, int32_t maxSize, AsyncHandle ac);
    static result_t crc32(Union_crc32_data data, double value, int64_t& retVal);
    static result_t createZstdCompress(Stream_base* to, ZstdOptions* options, obj_ptr<Stream_base>& retVal);
    static result_t createZstdDecompress(Stream_base* to, int32_t maxSize, ZstdOptions* options, obj_ptr<Stream_base>& retVal);
    static result_t zstdCompress(Union_zstdCompress_data data, ZstdOptions* options, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t zstdDecompress(Union_zstdDecompress_data data, ZstdOptions* options, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t zstdCompressTo(Union_zstdCompressTo_data data, Stream_base* stm, ZstdOptions* options, AsyncHandle ac);
    static result_t zstdDecompressTo(Union_zstdDecompressTo_data data, Stream_base* stm, int32_t maxSize, ZstdOptions* options, AsyncHandle ac);
    static result_t createBrotliCompress(Stream_base* to, BrotliOptions* options, obj_ptr<Stream_base>& retVal);
    static result_t createBrotliDecompress(Stream_base* to, int32_t maxSize, BrotliOptions* options, obj_ptr<Stream_base>& retVal);
    static result_t brotliCompress(Union_brotliCompress_data data, BrotliOptions* options, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t brotliDecompress(Union_brotliDecompress_data data, BrotliOptions* options, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t brotliCompressTo(Union_brotliCompressTo_data data, Stream_base* stm, BrotliOptions* options, AsyncHandle ac);
    static result_t brotliDecompressTo(Union_brotliDecompressTo_data data, Stream_base* stm, int32_t maxSize, BrotliOptions* options, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<zlib_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_createDeflate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createDeflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createGunzip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createGzip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createInflate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createInflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deflate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deflateTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_inflate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_inflateTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_gzip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_gzipTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_gunzip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_gunzipTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deflateRawTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_inflateRaw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_inflateRawTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createZip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createUnzip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_zip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_zipTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_unzip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_unzipTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_crc32(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createZstdCompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createZstdDecompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_zstdCompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_zstdDecompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_zstdCompressTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_zstdDecompressTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createBrotliCompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createBrotliDecompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_brotliCompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_brotliDecompress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_brotliCompressTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_brotliDecompressTo(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(zlib_base, deflate, Union_deflate_data, Union_deflate_level, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, deflateTo, Union_deflateTo_data, Stream_base*, int32_t);
    ASYNC_STATICVALUE3(zlib_base, inflate, Union_inflate_data, Union_inflate_maxSize, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, inflateTo, Union_inflateTo_data, Stream_base*, int32_t);
    ASYNC_STATICVALUE3(zlib_base, gzip, Union_gzip_data, obj_ptr<ZlibOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATIC2(zlib_base, gzipTo, Union_gzipTo_data, Stream_base*);
    ASYNC_STATICVALUE3(zlib_base, gunzip, Union_gunzip_data, Union_gunzip_maxSize, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, gunzipTo, Union_gunzipTo_data, Stream_base*, int32_t);
    ASYNC_STATICVALUE3(zlib_base, deflateRaw, Union_deflateRaw_data, Union_deflateRaw_level, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, deflateRawTo, Union_deflateRawTo_data, Stream_base*, int32_t);
    ASYNC_STATICVALUE3(zlib_base, inflateRaw, Union_inflateRaw_data, Union_inflateRaw_maxSize, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, inflateRawTo, Union_inflateRawTo_data, Stream_base*, int32_t);
    ASYNC_STATICVALUE3(zlib_base, zip, Union_zip_data, Union_zip_level, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, zipTo, Union_zipTo_data, Stream_base*, int32_t);
    ASYNC_STATICVALUE3(zlib_base, unzip, Union_unzip_data, Union_unzip_maxSize, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, unzipTo, Union_unzipTo_data, Stream_base*, int32_t);
    ASYNC_STATICVALUE3(zlib_base, zstdCompress, Union_zstdCompress_data, obj_ptr<ZstdOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE3(zlib_base, zstdDecompress, Union_zstdDecompress_data, obj_ptr<ZstdOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, zstdCompressTo, Union_zstdCompressTo_data, Stream_base*, obj_ptr<ZstdOptions>);
    ASYNC_STATIC4(zlib_base, zstdDecompressTo, Union_zstdDecompressTo_data, Stream_base*, int32_t, obj_ptr<ZstdOptions>);
    ASYNC_STATICVALUE3(zlib_base, brotliCompress, Union_brotliCompress_data, obj_ptr<BrotliOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE3(zlib_base, brotliDecompress, Union_brotliDecompress_data, obj_ptr<BrotliOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATIC3(zlib_base, brotliCompressTo, Union_brotliCompressTo_data, Stream_base*, obj_ptr<BrotliOptions>);
    ASYNC_STATIC4(zlib_base, brotliDecompressTo, Union_brotliDecompressTo_data, Stream_base*, int32_t, obj_ptr<BrotliOptions>);
};
}

#include "ifs/zlib_constants.h"
#include "ifs/Gzip.h"
#include "ifs/Gunzip.h"
#include "ifs/Deflate.h"
#include "ifs/Inflate.h"
#include "ifs/DeflateRaw.h"
#include "ifs/InflateRaw.h"
#include "ifs/Unzip.h"
#include "ifs/ZstdCompress.h"
#include "ifs/ZstdDecompress.h"
#include "ifs/BrotliCompress.h"
#include "ifs/BrotliDecompress.h"
#include "ifs/Stream.h"
#include "ifs/Buffer.h"
#include "ifs/ZlibOptions.h"
#include "ifs/ZstdOptions.h"
#include "ifs/BrotliOptions.h"
#include "zlib.inl.h"
