/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Buffer.h"


namespace fibjs {
inline ClassInfo& Buffer_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "alloc", s_static_alloc, true, ClassData::ASYNC_SYNC },
        { "allocUnsafe", s_static_allocUnsafe, true, ClassData::ASYNC_SYNC },
        { "allocUnsafeSlow", s_static_allocUnsafeSlow, true, ClassData::ASYNC_SYNC },
        { "from", s_static_from, true, ClassData::ASYNC_SYNC },
        { "concat", s_static_concat, true, ClassData::ASYNC_SYNC },
        { "isBuffer", s_static_isBuffer, true, ClassData::ASYNC_SYNC },
        { "isEncoding", s_static_isEncoding, true, ClassData::ASYNC_SYNC },
        { "byteLength", s_static_byteLength, true, ClassData::ASYNC_SYNC },
        { "compare", s_static_compare, true, ClassData::ASYNC_SYNC },
        { "write", s_write, false, ClassData::ASYNC_SYNC },
        { "fill", s_fill, false, ClassData::ASYNC_SYNC },
        { "copy", s_copy, false, ClassData::ASYNC_SYNC },
        { "set", s_set, false, ClassData::ASYNC_SYNC },
        { "readUInt8", s_readUInt8, false, ClassData::ASYNC_SYNC },
        { "readUInt16LE", s_readUInt16LE, false, ClassData::ASYNC_SYNC },
        { "readUInt16BE", s_readUInt16BE, false, ClassData::ASYNC_SYNC },
        { "readUInt32LE", s_readUInt32LE, false, ClassData::ASYNC_SYNC },
        { "readUInt32BE", s_readUInt32BE, false, ClassData::ASYNC_SYNC },
        { "readUIntLE", s_readUIntLE, false, ClassData::ASYNC_SYNC },
        { "readUIntBE", s_readUIntBE, false, ClassData::ASYNC_SYNC },
        { "readInt64LE", s_readInt64LE, false, ClassData::ASYNC_SYNC },
        { "readInt64BE", s_readInt64BE, false, ClassData::ASYNC_SYNC },
        { "readInt8", s_readInt8, false, ClassData::ASYNC_SYNC },
        { "readInt16LE", s_readInt16LE, false, ClassData::ASYNC_SYNC },
        { "readInt16BE", s_readInt16BE, false, ClassData::ASYNC_SYNC },
        { "readInt32LE", s_readInt32LE, false, ClassData::ASYNC_SYNC },
        { "readInt32BE", s_readInt32BE, false, ClassData::ASYNC_SYNC },
        { "readIntLE", s_readIntLE, false, ClassData::ASYNC_SYNC },
        { "readIntBE", s_readIntBE, false, ClassData::ASYNC_SYNC },
        { "readFloatLE", s_readFloatLE, false, ClassData::ASYNC_SYNC },
        { "readFloatBE", s_readFloatBE, false, ClassData::ASYNC_SYNC },
        { "readDoubleLE", s_readDoubleLE, false, ClassData::ASYNC_SYNC },
        { "readDoubleBE", s_readDoubleBE, false, ClassData::ASYNC_SYNC },
        { "writeUInt8", s_writeUInt8, false, ClassData::ASYNC_SYNC },
        { "writeUInt16LE", s_writeUInt16LE, false, ClassData::ASYNC_SYNC },
        { "writeUInt16BE", s_writeUInt16BE, false, ClassData::ASYNC_SYNC },
        { "writeUInt32LE", s_writeUInt32LE, false, ClassData::ASYNC_SYNC },
        { "writeUInt32BE", s_writeUInt32BE, false, ClassData::ASYNC_SYNC },
        { "writeUIntLE", s_writeUIntLE, false, ClassData::ASYNC_SYNC },
        { "writeUIntBE", s_writeUIntBE, false, ClassData::ASYNC_SYNC },
        { "writeInt8", s_writeInt8, false, ClassData::ASYNC_SYNC },
        { "writeInt16LE", s_writeInt16LE, false, ClassData::ASYNC_SYNC },
        { "writeInt16BE", s_writeInt16BE, false, ClassData::ASYNC_SYNC },
        { "writeInt32LE", s_writeInt32LE, false, ClassData::ASYNC_SYNC },
        { "writeInt32BE", s_writeInt32BE, false, ClassData::ASYNC_SYNC },
        { "writeInt64LE", s_writeInt64LE, false, ClassData::ASYNC_SYNC },
        { "writeInt64BE", s_writeInt64BE, false, ClassData::ASYNC_SYNC },
        { "writeIntLE", s_writeIntLE, false, ClassData::ASYNC_SYNC },
        { "writeIntBE", s_writeIntBE, false, ClassData::ASYNC_SYNC },
        { "writeFloatLE", s_writeFloatLE, false, ClassData::ASYNC_SYNC },
        { "writeFloatBE", s_writeFloatBE, false, ClassData::ASYNC_SYNC },
        { "writeDoubleLE", s_writeDoubleLE, false, ClassData::ASYNC_SYNC },
        { "writeDoubleBE", s_writeDoubleBE, false, ClassData::ASYNC_SYNC },
        { "indexOf", s_indexOf, false, ClassData::ASYNC_SYNC },
        { "lastIndexOf", s_lastIndexOf, false, ClassData::ASYNC_SYNC },
        { "slice", s_slice, false, ClassData::ASYNC_SYNC },
        { "equals", s_equals, false, ClassData::ASYNC_SYNC },
        { "compare", s_compare, false, ClassData::ASYNC_SYNC },
        { "toString", s_toString, false, ClassData::ASYNC_SYNC },
        { "toArray", s_toArray, false, ClassData::ASYNC_SYNC },
        { "hex", s_hex, false, ClassData::ASYNC_SYNC },
        { "base32", s_base32, false, ClassData::ASYNC_SYNC },
        { "base58", s_base58, false, ClassData::ASYNC_SYNC },
        { "base64", s_base64, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Buffer", Buffer_base::class_info }
    };

    static ClassData::ClassProperty s_property[] = {
        { "length", s_get_length, block_set, false }
    };

    static ClassData s_cd = {
        "Buffer", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Buffer_base::s_static_alloc(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "size");

    ARG_NAMED(int32_t, 0, "size");
    OPT_ARG_NAMED(Union_alloc_fill, 1, 0, "fill");

    hr = alloc(v0, v1, vr);

    METHOD_OVER_NAMED(3, 1, "size");

    ARG_NAMED(int32_t, 0, "size");
    OPT_ARG_NAMED(exlib::string, 1, "", "fill");
    OPT_ARG_NAMED(exlib::string, 2, "utf8", "codec");

    hr = alloc(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_allocUnsafe(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "size");

    ARG_NAMED(int32_t, 0, "size");

    hr = allocUnsafe(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_allocUnsafeSlow(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "size");

    ARG_NAMED(int32_t, 0, "size");

    hr = allocUnsafeSlow(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_from(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "datas");

    ARG_NAMED(std::vector<int32_t>, 0, "datas");

    hr = from(v0, vr);

    METHOD_OVER_NAMED(3, 1, "buffer");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "buffer");
    OPT_ARG_NAMED(int32_t, 1, 0, "byteOffset");
    OPT_ARG_NAMED(int32_t, 2, -1, "length");

    hr = from(v0.get(), v1, v2, vr);

    METHOD_OVER_NAMED(3, 1, "datas");

    ARG(Union_from_datas, 0);
    OPT_ARG_NAMED(int32_t, 1, 0, "byteOffset");
    OPT_ARG_NAMED(int32_t, 2, -1, "length");

    hr = from(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = from(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_concat(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "buflist");

    ARG_NAMED(std::vector<v8::Local<v8::Uint8Array>>, 0, "buflist");
    OPT_ARG_NAMED(int32_t, 1, -1, "cutLength");

    hr = concat(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_isBuffer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "v");

    ARG_NAMED(v8::Local<v8::Value>, 0, "v");

    hr = isBuffer(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_isEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "codec");

    ARG_NAMED(exlib::string, 0, "codec");

    hr = isEncoding(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_byteLength(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "str");

    ARG(Union_byteLength_str, 0);

    hr = byteLength(v0, vr);

    METHOD_OVER_NAMED(2, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = byteLength(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_static_compare(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "buf2");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "buf1");
    ARG_NAMED(obj_ptr<Buffer_base>, 1, "buf2");

    hr = compare(v0.get(), v1.get(), vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_length(vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_write(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, -1, "length");
    OPT_ARG_NAMED(exlib::string, 3, "utf8", "codec");

    hr = pInst->write(v0, v1, v2, v3, vr);

    METHOD_OVER_NAMED(3, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(exlib::string, 2, "utf8", "codec");

    hr = pInst->write(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = pInst->write(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_fill(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "v");

    ARG(Union_fill_v, 0);
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, -1, "end");

    hr = pInst->fill(v0, v1, v2, vr);

    METHOD_OVER_NAMED(4, 1, "v");

    ARG_NAMED(exlib::string, 0, "v");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, -1, "end");
    OPT_ARG_NAMED(exlib::string, 3, "utf8", "codec");

    hr = pInst->fill(v0, v1, v2, v3, vr);

    METHOD_OVER_NAMED(3, 3, "codec");

    ARG_NAMED(exlib::string, 0, "v");
    ARG_NAMED(int32_t, 1, "offset");
    ARG_NAMED(exlib::string, 2, "codec");

    hr = pInst->fill(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "codec");

    ARG_NAMED(exlib::string, 0, "v");
    ARG_NAMED(exlib::string, 1, "codec");

    hr = pInst->fill(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_copy(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 1, "targetBuffer");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "targetBuffer");
    OPT_ARG_NAMED(int32_t, 1, 0, "targetStart");
    OPT_ARG_NAMED(int32_t, 2, 0, "sourceStart");
    OPT_ARG_NAMED(int32_t, 3, -1, "sourceEnd");

    hr = pInst->copy(v0.get(), v1, v2, v3, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_set(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "start");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "src");
    ARG_NAMED(int32_t, 1, "start");

    hr = pInst->set(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readUInt8(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readUInt8(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readUInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readUInt16LE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readUInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readUInt16BE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readUInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readUInt32LE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readUInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readUInt32BE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readUIntLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");
    OPT_ARG_NAMED(int32_t, 1, 6, "byteLength");

    hr = pInst->readUIntLE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readUIntBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");
    OPT_ARG_NAMED(int32_t, 1, 6, "byteLength");

    hr = pInst->readUIntBE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readInt64LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readInt64LE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readInt64BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readInt64BE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readInt8(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readInt8(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readInt16LE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readInt16BE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readInt32LE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readInt32BE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readIntLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");
    OPT_ARG_NAMED(int32_t, 1, 6, "byteLength");

    hr = pInst->readIntLE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readIntBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");
    OPT_ARG_NAMED(int32_t, 1, 6, "byteLength");

    hr = pInst->readIntBE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readFloatLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readFloatLE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readFloatBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readFloatBE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readDoubleLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readDoubleLE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_readDoubleBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "offset");

    hr = pInst->readDoubleBE(v0, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeUInt8(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeUInt8(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeUInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeUInt16LE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeUInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeUInt16BE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeUInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeUInt32LE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeUInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeUInt32BE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeUIntLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, 6, "byteLength");

    hr = pInst->writeUIntLE(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeUIntBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, 6, "byteLength");

    hr = pInst->writeUIntBE(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeInt8(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeInt8(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeInt16LE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeInt16BE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeInt32LE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int32_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeInt32BE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeInt64LE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeInt64LE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeInt64BE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->writeInt64BE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeIntLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, 6, "byteLength");

    hr = pInst->writeIntLE(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeIntBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "value");

    ARG_NAMED(int64_t, 0, "value");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, 6, "byteLength");

    hr = pInst->writeIntBE(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeFloatLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "offset");

    ARG_NAMED(double, 0, "value");
    ARG_NAMED(int32_t, 1, "offset");

    hr = pInst->writeFloatLE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeFloatBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "offset");

    ARG_NAMED(double, 0, "value");
    ARG_NAMED(int32_t, 1, "offset");

    hr = pInst->writeFloatBE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeDoubleLE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "offset");

    ARG_NAMED(double, 0, "value");
    ARG_NAMED(int32_t, 1, "offset");

    hr = pInst->writeDoubleLE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_writeDoubleBE(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "offset");

    ARG_NAMED(double, 0, "value");
    ARG_NAMED(int32_t, 1, "offset");

    hr = pInst->writeDoubleBE(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_indexOf(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "v");

    ARG(Union_indexOf_v, 0);
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->indexOf(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_lastIndexOf(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "v");

    ARG(Union_lastIndexOf_v, 0);
    OPT_ARG_NAMED(int32_t, 1, -1, "offset");

    hr = pInst->lastIndexOf(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_slice(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "start");

    hr = pInst->slice(v0, vr);

    METHOD_OVER_NAMED(2, 2, "end");

    ARG_NAMED(int32_t, 0, "start");
    ARG_NAMED(int32_t, 1, "end");

    hr = pInst->slice(v0, v1, vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_equals(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "expected");

    ARG_NAMED(obj_ptr<object_base>, 0, "expected");

    hr = pInst->equals(v0.get(), vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_compare(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "buf");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "buf");

    hr = pInst->compare(v0.get(), vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_toString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "offset");

    ARG_NAMED(exlib::string, 0, "codec");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    ARG_NAMED(int32_t, 2, "end");

    hr = pInst->toString(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "codec");

    ARG_NAMED(exlib::string, 0, "codec");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = pInst->toString(v0, v1, vr);

    METHOD_OVER(0, 0);

    hr = pInst->toString(vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_toArray(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<int32_t> vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->toArray(vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_hex(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->hex(vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_base32(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->base32(vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_base58(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->base58(vr);

    METHOD_RETURN();
}

inline void Buffer_base::s_base64(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Buffer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->base64(vr);

    METHOD_RETURN();
}

}
