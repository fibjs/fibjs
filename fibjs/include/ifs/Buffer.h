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

class Buffer_base : public object_base {
    DECLARE_CLASS(Buffer_base);

public:
    using Union_alloc_fill = std::variant<obj_ptr<Buffer_base>, int32_t>;
    using Union_from_datas = std::variant<std::shared_ptr<v8::BackingStore>, v8::Local<v8::Uint8Array>>;
    using Union_byteLength_str = std::variant<std::shared_ptr<v8::BackingStore>, v8::Local<v8::Uint8Array>, obj_ptr<Buffer_base>>;
    using Union_fill_v = std::variant<obj_ptr<Buffer_base>, int32_t>;
    using Union_indexOf_v = std::variant<obj_ptr<Buffer_base>, exlib::string, int32_t>;
    using Union_lastIndexOf_v = std::variant<obj_ptr<Buffer_base>, exlib::string, int32_t>;

public:
    using object_base::toString;

public:
    // Buffer_base
    static result_t alloc(int32_t size, Union_alloc_fill fill, obj_ptr<Buffer_base>& retVal);
    static result_t alloc(int32_t size, exlib::string fill, exlib::string codec, obj_ptr<Buffer_base>& retVal);
    static result_t allocUnsafe(int32_t size, obj_ptr<Buffer_base>& retVal);
    static result_t allocUnsafeSlow(int32_t size, obj_ptr<Buffer_base>& retVal);
    static result_t from(std::vector<int32_t>& datas, obj_ptr<Buffer_base>& retVal);
    static result_t from(Buffer_base* buffer, int32_t byteOffset, int32_t length, obj_ptr<Buffer_base>& retVal);
    static result_t from(Union_from_datas datas, int32_t byteOffset, int32_t length, obj_ptr<Buffer_base>& retVal);
    static result_t from(exlib::string str, exlib::string codec, obj_ptr<Buffer_base>& retVal);
    static result_t concat(std::vector<v8::Local<v8::Uint8Array>>& buflist, int32_t cutLength, obj_ptr<Buffer_base>& retVal);
    static result_t isBuffer(v8::Local<v8::Value> v, bool& retVal);
    static result_t isEncoding(exlib::string codec, bool& retVal);
    static result_t byteLength(Union_byteLength_str str, int32_t& retVal);
    static result_t byteLength(exlib::string str, exlib::string codec, int32_t& retVal);
    static result_t compare(Buffer_base* buf1, Buffer_base* buf2, int32_t& retVal);
    virtual result_t get_length(int32_t& retVal) = 0;
    virtual result_t write(exlib::string str, int32_t offset, int32_t length, exlib::string codec, int32_t& retVal) = 0;
    virtual result_t write(exlib::string str, int32_t offset, exlib::string codec, int32_t& retVal) = 0;
    virtual result_t write(exlib::string str, exlib::string codec, int32_t& retVal) = 0;
    virtual result_t fill(Union_fill_v v, int32_t offset, int32_t end, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t fill(exlib::string v, int32_t offset, int32_t end, exlib::string codec, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t fill(exlib::string v, int32_t offset, exlib::string codec, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t fill(exlib::string v, exlib::string codec, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t copy(Buffer_base* targetBuffer, int32_t targetStart, int32_t sourceStart, int32_t sourceEnd, int32_t& retVal) = 0;
    virtual result_t set(Buffer_base* src, int32_t start, int32_t& retVal) = 0;
    virtual result_t readUInt8(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readUInt16LE(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readUInt16BE(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readUInt32LE(int32_t offset, double& retVal) = 0;
    virtual result_t readUInt32BE(int32_t offset, double& retVal) = 0;
    virtual result_t readUIntLE(int32_t offset, int32_t byteLength, double& retVal) = 0;
    virtual result_t readUIntBE(int32_t offset, int32_t byteLength, double& retVal) = 0;
    virtual result_t readInt64LE(int32_t offset, int64_t& retVal) = 0;
    virtual result_t readInt64BE(int32_t offset, int64_t& retVal) = 0;
    virtual result_t readInt8(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readInt16LE(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readInt16BE(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readInt32LE(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readInt32BE(int32_t offset, int32_t& retVal) = 0;
    virtual result_t readIntLE(int32_t offset, int32_t byteLength, double& retVal) = 0;
    virtual result_t readIntBE(int32_t offset, int32_t byteLength, double& retVal) = 0;
    virtual result_t readFloatLE(int32_t offset, double& retVal) = 0;
    virtual result_t readFloatBE(int32_t offset, double& retVal) = 0;
    virtual result_t readDoubleLE(int32_t offset, double& retVal) = 0;
    virtual result_t readDoubleBE(int32_t offset, double& retVal) = 0;
    virtual result_t writeUInt8(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeUInt16LE(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeUInt16BE(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeUInt32LE(int64_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeUInt32BE(int64_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeUIntLE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal) = 0;
    virtual result_t writeUIntBE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal) = 0;
    virtual result_t writeInt8(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeInt16LE(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeInt16BE(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeInt32LE(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeInt32BE(int32_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeInt64LE(int64_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeInt64BE(int64_t value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeIntLE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal) = 0;
    virtual result_t writeIntBE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal) = 0;
    virtual result_t writeFloatLE(double value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeFloatBE(double value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeDoubleLE(double value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t writeDoubleBE(double value, int32_t offset, int32_t& retVal) = 0;
    virtual result_t indexOf(Union_indexOf_v v, int32_t offset, int32_t& retVal) = 0;
    virtual result_t lastIndexOf(Union_lastIndexOf_v v, int32_t offset, int32_t& retVal) = 0;
    virtual result_t slice(int32_t start, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t slice(int32_t start, int32_t end, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t equals(object_base* expected, bool& retVal) = 0;
    virtual result_t compare(Buffer_base* buf, int32_t& retVal) = 0;
    virtual result_t toString(exlib::string codec, int32_t offset, int32_t end, exlib::string& retVal) = 0;
    virtual result_t toString(exlib::string codec, int32_t offset, exlib::string& retVal) = 0;
    virtual result_t toArray(std::vector<int32_t>& retVal) = 0;
    virtual result_t hex(exlib::string& retVal) = 0;
    virtual result_t base32(exlib::string& retVal) = 0;
    virtual result_t base58(exlib::string& retVal) = 0;
    virtual result_t base64(exlib::string& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Buffer_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_alloc(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_allocUnsafe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_allocUnsafeSlow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_from(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_concat(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_byteLength(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_compare(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fill(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_copy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUInt8(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUIntLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUIntBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readInt64LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readInt64BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readInt8(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readIntLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readIntBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readFloatLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readFloatBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readDoubleLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readDoubleBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeUInt8(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeUInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeUInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeUInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeUInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeUIntLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeUIntBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeInt8(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeInt16LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeInt16BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeInt32LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeInt32BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeInt64LE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeInt64BE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeIntLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeIntBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeFloatLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeFloatBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeDoubleLE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeDoubleBE(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_indexOf(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_lastIndexOf(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_slice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_equals(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_compare(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_toString(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_toArray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hex(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_base32(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_base58(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_base64(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "Buffer.inl.h"
