#pragma once

#include <string>
#include <list>

#include "ifs/Buffer.h"

namespace fibjs {

class Buffer : public Buffer_base {
public:
    class store {
    public:
        store(const void* _data, size_t _length, bool _zero = false)
            : m_length(_length)
        {
            m_store = _zero ? NewBackingStore(_length, true) : NewBackingStore(_length);
            if (_data)
                memcpy(data(), _data, _length);
        }

        store(store& s)
            : m_store(s.m_store)
            , m_offset(s.m_offset)
            , m_length(s.m_length)
        {
        }

        store(v8::Local<v8::Uint8Array> ui)
            : m_store(ui->Buffer()->GetBackingStore())
            , m_offset(ui->ByteOffset())
            , m_length(ui->ByteLength())
        {
        }

        store(v8::Local<v8::TypedArray> ui)
            : m_store(ui->Buffer()->GetBackingStore())
            , m_offset(ui->ByteOffset())
            , m_length(ui->ByteLength())
        {
        }

        store(v8::Local<v8::ArrayBuffer> ab)
            : m_store(ab->GetBackingStore())
            , m_offset(0)
            , m_length(ab->ByteLength())
        {
        }

        store(std::shared_ptr<v8::BackingStore> _store, size_t offset, size_t length)
            : m_store(_store)
            , m_offset(offset)
            , m_length(length)
        {
        }

    public:
        uint8_t* data()
        {
            // 0 长度的 backing store（如 Buffer.alloc(0)）在 V8 里 Data() 可能是 nullptr，
            // 直接透传给 OpenSSL 等 API 会被拒绝（实测 aes-256-ccm 的 setAAD(Buffer.alloc(0)) 会报
            // "cipher operation failed"），这里统一给一个可用的非空指针。
            uint8_t* _data = (uint8_t*)m_store->Data();
            return _data ? _data + m_offset : empty_data();
        }

        static uint8_t* empty_data()
        {
            static uint8_t s_empty = 0;
            return &s_empty;
        }

        size_t length()
        {
            return m_length;
        }

        void resize(size_t length)
        {
            if (length < m_length)
                m_length = length;
        }

    public:
        std::shared_ptr<v8::BackingStore> m_store;
        size_t m_offset = 0;
        size_t m_length = 0;
    };

public:
    Buffer(const void* data = NULL, size_t length = 0, bool zero = false)
        : m_store(data, length, zero)
    {
        extMemory(length);
    }

    Buffer(Buffer* buf)
        : m_store(buf->m_store)
    {
    }

    Buffer(v8::Local<v8::Uint8Array> ui)
        : m_store(ui)
    {
    }

    Buffer(v8::Local<v8::TypedArray> ui)
        : m_store(ui)
    {
    }

    Buffer(v8::Local<v8::ArrayBuffer> ab)
        : m_store(ab)
    {
    }

    Buffer(std::shared_ptr<v8::BackingStore> _store, size_t offset, size_t length)
        : m_store(_store, offset, length)
    {
    }

public:
    uint8_t* data()
    {
        return m_store.data();
    }

    size_t length()
    {
        return m_store.length();
    }

    void resize(size_t length)
    {
        m_store.resize(length);
    }

    std::shared_ptr<v8::BackingStore> backingStore()
    {
        return m_store.m_store;
    }

    static Buffer* Cast(Buffer_base* buf)
    {
        return static_cast<Buffer*>(buf);
    }

    static Buffer* getInstance(object_base* o)
    {
        return static_cast<Buffer*>(Buffer_base::getInstance(o));
    }

    static Buffer* getInstance(v8::Local<v8::Value> o);

    result_t toVariant(exlib::string codec, Variant& retVal)
    {
        if (codec == "buffer") {
            retVal = this;
            return result_t();
        }

        exlib::string str;
        result_t hr = toString(codec, 0, str);
        if (hr.failed())
            return hr;

        retVal = str;
        return result_t();
    }

    result_t toValue(exlib::string codec, v8::Local<v8::Value>& retVal)
    {
        if (codec == "buffer") {
            retVal = wrap(holder());
            return result_t();
        }

        exlib::string str;
        result_t hr = toString(codec, 0, str);
        if (hr.failed())
            return hr;

        retVal = holder()->NewString(str);
        return result_t();
    }

    result_t toValue(exlib::string codec, Variant& retVal)
    {
        if (codec == "buffer") {
            retVal = this;
            return result_t();
        }

        exlib::string str;
        result_t hr = toString(codec, 0, str);
        if (hr.failed())
            return hr;

        retVal = str;
        return result_t();
    }

    // The union flavour of toValue(): the same two answers assigned into the
    // variant a `Buffer|String` method return declares (U is the generated
    // `Union_<member>_ret` alias).
    template <typename U>
    result_t toUnionValue(exlib::string codec, U& retVal)
    {
        if (codec == "buffer") {
            retVal = obj_ptr<Buffer_base>(this);
            return result_t();
        }

        exlib::string str;
        result_t hr = toString(codec, 0, str);
        if (hr.failed())
            return hr;

        retVal = str;
        return result_t();
    }

public:
    // object
    virtual v8::Local<v8::Object> wrap(Isolate* isolate, v8::Local<v8::Object> o = v8::Local<v8::Object>());
    virtual result_t equals(object_base* expected, bool& retVal);

public:
    // Buffer_base
    virtual result_t compare(Buffer_base* buf, int32_t& retVal);
    virtual result_t get_length(int32_t& retVal);
    virtual result_t write(exlib::string str, int32_t offset, int32_t length, exlib::string codec, int32_t& retVal);
    virtual result_t write(exlib::string str, int32_t offset, exlib::string codec, int32_t& retVal);
    virtual result_t write(exlib::string str, exlib::string codec, int32_t& retVal);
    virtual result_t fill(Union_fill_v v, int32_t offset, int32_t end, obj_ptr<Buffer_base>& retVal);
    virtual result_t fill(exlib::string v, int32_t offset, int32_t end, exlib::string codec, obj_ptr<Buffer_base>& retVal);
    virtual result_t fill(exlib::string v, int32_t offset, exlib::string codec, obj_ptr<Buffer_base>& retVal);
    virtual result_t fill(exlib::string v, exlib::string codec, obj_ptr<Buffer_base>& retVal);
    virtual result_t copy(Buffer_base* targetBuffer, int32_t targetStart, int32_t sourceStart, int32_t sourceEnd, int32_t& retVal);
    virtual result_t set(Buffer_base* src, int32_t start, int32_t& retVal);
    virtual result_t readUInt8(int32_t offset, int32_t& retVal);
    virtual result_t readUInt16LE(int32_t offset, int32_t& retVal);
    virtual result_t readUInt16BE(int32_t offset, int32_t& retVal);
    virtual result_t readUInt32LE(int32_t offset, double& retVal);
    virtual result_t readUInt32BE(int32_t offset, double& retVal);
    virtual result_t readUIntLE(int32_t offset, int32_t byteLength, double& retVal);
    virtual result_t readUIntBE(int32_t offset, int32_t byteLength, double& retVal);
    virtual result_t readInt64LE(int32_t offset, int64_t& retVal);
    virtual result_t readInt64BE(int32_t offset, int64_t& retVal);
    virtual result_t readInt8(int32_t offset, int32_t& retVal);
    virtual result_t readInt16LE(int32_t offset, int32_t& retVal);
    virtual result_t readInt16BE(int32_t offset, int32_t& retVal);
    virtual result_t readInt32LE(int32_t offset, int32_t& retVal);
    virtual result_t readInt32BE(int32_t offset, int32_t& retVal);
    virtual result_t readIntLE(int32_t offset, int32_t byteLength, double& retVal);
    virtual result_t readIntBE(int32_t offset, int32_t byteLength, double& retVal);
    virtual result_t readFloatLE(int32_t offset, double& retVal);
    virtual result_t readFloatBE(int32_t offset, double& retVal);
    virtual result_t readDoubleLE(int32_t offset, double& retVal);
    virtual result_t readDoubleBE(int32_t offset, double& retVal);
    virtual result_t writeUInt8(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeUInt16LE(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeUInt16BE(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeUInt32LE(int64_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeUInt32BE(int64_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeUIntLE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal);
    virtual result_t writeUIntBE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal);
    virtual result_t writeInt8(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeInt16LE(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeInt16BE(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeInt32LE(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeInt32BE(int32_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeInt64LE(int64_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeInt64BE(int64_t value, int32_t offset, int32_t& retVal);
    virtual result_t writeIntLE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal);
    virtual result_t writeIntBE(int64_t value, int32_t offset, int32_t byteLength, int32_t& retVal);
    virtual result_t writeFloatLE(double value, int32_t offset, int32_t& retVal);
    virtual result_t writeFloatBE(double value, int32_t offset, int32_t& retVal);
    virtual result_t writeDoubleLE(double value, int32_t offset, int32_t& retVal);
    virtual result_t writeDoubleBE(double value, int32_t offset, int32_t& retVal);
    virtual result_t indexOf(Union_indexOf_v v, int32_t offset, int32_t& retVal);
    // the merged entry dispatches to the per-type implementations: a number
    // is a byte, a string its utf8 bytes, a Buffer a byte sequence
    result_t indexOf(int32_t v, int32_t offset, int32_t& retVal);
    result_t indexOf(Buffer_base* v, int32_t offset, int32_t& retVal);
    result_t indexOf(exlib::string v, int32_t offset, int32_t& retVal);
    virtual result_t lastIndexOf(Union_lastIndexOf_v v, int32_t offset, int32_t& retVal);
    result_t lastIndexOf(int32_t v, int32_t offset, int32_t& retVal);
    result_t lastIndexOf(Buffer_base* v, int32_t offset, int32_t& retVal);
    result_t lastIndexOf(exlib::string v, int32_t offset, int32_t& retVal);
    virtual result_t slice(int32_t start, obj_ptr<Buffer_base>& retVal);
    virtual result_t slice(int32_t start, int32_t end, obj_ptr<Buffer_base>& retVal);
    virtual result_t toString(exlib::string codec, int32_t offset, int32_t end, exlib::string& retVal);
    virtual result_t toString(exlib::string codec, int32_t offset, exlib::string& retVal);
    virtual result_t toString(exlib::string& retVal);
    virtual result_t toArray(std::vector<int32_t>& retVal);
    virtual result_t hex(exlib::string& retVal);
    virtual result_t base32(exlib::string& retVal);
    virtual result_t base58(exlib::string& retVal);
    virtual result_t base64(exlib::string& retVal);

public:
    result_t fill(const uint8_t* buf, size_t sz, int32_t offset, int32_t end);
    result_t readNumber(int32_t offset, char* buf, int32_t size, int32_t value_size, bool le);
    result_t writeNumber(int32_t offset, const char* buf, int32_t size, int32_t value_size, bool le, int32_t& retVal);

public:
    bool is_safe_codec(exlib::string codec);

    // Create a zero-copy slice that shares the backing store
    result_t subarray(int32_t start, int32_t end, obj_ptr<Buffer_base>& retVal);

public:
    static v8::Local<v8::Value> load_module();

public:
    result_t fill(int32_t v, int32_t offset, int32_t end);
    result_t fill(Buffer_base* v, int32_t offset, int32_t end);
    result_t fill(exlib::string v, int32_t offset, int32_t end, exlib::string codec);
    result_t fill(exlib::string v, int32_t offset, exlib::string codec);
    result_t fill(exlib::string v, exlib::string codec);

private:
    static void proto_compare(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void proto_equals(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void proto_indexOf(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void proto_lastIndexOf(const v8::FunctionCallbackInfo<v8::Value>& args);

    static void proto_copy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void proto_fill(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void proto_write(const v8::FunctionCallbackInfo<v8::Value>& args);

    // bytes -> V8 string，不经过 UTF-8：latin1/binary 挂 one-byte，ucs2/utf16 挂 two-byte。
    // 对标 Node 的 StringBytes::Encode(LATIN1/UCS2)（node/src/string_bytes.cc:547/604）。
    // ascii 不走这里 —— 它要掩掉高位，与 latin1 的逐字节映射不同。
    static void proto_encodeString(const v8::FunctionCallbackInfo<v8::Value>& args);

    // string -> bytes，hex/base64 的零绕行入口：用 String::ValueView 直接拿 V8 的
    // one-byte 数据指针交给 simdutf，解码结果直接写进新建 Buffer 的 backing store，
    // 全程不经过 exlib::string，也不做二次拷贝（wrap() 用同一个 backing store 建
    // ArrayBuffer）。返回 undefined 表示该编码不走这里。
    static void class_decodeString(const v8::FunctionCallbackInfo<v8::Value>& args);

private:
    static void class_byteLength(const v8::FunctionCallbackInfo<v8::Value>& args);

private:
    store m_store;
};

}
