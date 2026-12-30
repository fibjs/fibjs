/*
 * encoding_msgpack.cpp
 *
 *  Created on: Apr 26, 2020
 *      Author: lion
 */

#include "object.h"
#include "ifs/encoding.h"
#include "Buffer.h"
#include <cmath>
#include <msgpack.h>

namespace fibjs {

DECLARE_MODULE(msgpack);

static result_t msgpack_too_large()
{
    return result_t::make(CALL_E_OVERFLOW)
        .with_type_name(errtype::kRangeError)
        .with_code("ERR_OUT_OF_RANGE")
        .with_message("msgpack: data is too large.");
}

result_t msgpack_base::encode(v8::Local<v8::Value> data, obj_ptr<Buffer_base>& retVal)
{
    class MsgpackPacker {
    public:
        MsgpackPacker()
        {
            isolate = Isolate::current();
            msgpack_sbuffer_init(&sbuf);
            msgpack_packer_init(&pk, &sbuf, msgpack_sbuffer_write);
        }

        ~MsgpackPacker()
        {
            msgpack_sbuffer_destroy(&sbuf);
        }

        result_t pack(v8::Local<v8::Value> element)
        {
            if (element.IsEmpty() || element->IsFunction())
                return result_t::bad_vartype();
            else if (element->IsNull() || element->IsUndefined())
                msgpack_pack_nil(&pk);
            else if (element->IsBoolean() || element->IsBooleanObject()) {
                if (isolate->toBoolean(element))
                    msgpack_pack_true(&pk);
                else
                    msgpack_pack_false(&pk);
            } else if (element->IsNumber() || element->IsNumberObject()) {
                double num = isolate->toNumber(element);

                // The integral form is the compact one, but the conversion to
                // int64_t is undefined for NaN/+-Infinity and for values
                // outside the int64 range. Recent clang folds the round-trip
                // comparison to true under that UB and packs +-Infinity as
                // int64 (the x86 conversion result, INT64_MIN), so the range
                // has to be checked before casting. -2^63 is representable;
                // 2^63 is excluded because the largest double below it is
                // still inside the int64 range.
                if (std::isfinite(num) && std::trunc(num) == num
                    && num >= -9223372036854775808.0
                    && num < 9223372036854775808.0) {
                    msgpack_pack_int64(&pk, (int64_t)num);
                } else {
                    msgpack_pack_double(&pk, num);
                }
            } else if (element->IsBigInt() || element->IsBigIntObject()) {
                v8::Local<v8::BigInt> mv;
                bool less;

                mv = element->ToBigInt(isolate->context()).FromMaybe(v8::Local<v8::BigInt>());
                msgpack_pack_int64(&pk, mv->Int64Value(&less));
            } else if (element->IsDate()) {
                date_t d = isolate->toNumber(element);
                msgpack_timestamp _d;

                d.get_timestamp(_d);
                msgpack_pack_timestamp(&pk, &_d);
            } else if (element->IsArray()) {
                return pack(element.As<v8::Array>());
            } else if (element->IsSet()) {
                return pack(element.As<v8::Set>()->AsArray());
            } else if (element->IsMap()) {
                return pack(element.As<v8::Map>());
            } else if (element->IsObject() && !element->IsStringObject()) {
                return pack(element.As<v8::Object>());
            } else {
                v8::String::Utf8Value v(isolate->m_isolate, element);

                msgpack_pack_str(&pk, v.length());
                msgpack_pack_str_body(&pk, ToCString(v), v.length());
            }

            return result_t();
        }

        result_t pack(v8::Local<v8::Object> element)
        {
            obj_ptr<Buffer> buf;
            v8::Local<v8::Context> context = isolate->context();

            if (element->IsUint8Array())
                buf = new Buffer(element.As<v8::Uint8Array>());
            else
                buf = Buffer::getInstance(element);

            if (buf) {
                msgpack_pack_bin(&pk, buf->length());
                msgpack_pack_bin_body(&pk, buf->data(), buf->length());

                return result_t();
            }

            JSValue jsonFun = element->Get(context, isolate->NewString("toJSON", 6));
            if (!IsEmpty(jsonFun) && jsonFun->IsFunction()) {
                JSValue p = isolate->NewString("");
                JSValue element1 = jsonFun.As<v8::Function>()->Call(context, element, 1, &p);

                if (!IsEmpty(element1)) {
                    if (element1->IsArray())
                        return pack(element1.As<v8::Array>());

                    if (!element1->IsObject())
                        return pack(element1);

                    element = element1.As<v8::Object>();
                }
            }

            JSArray ks = element->GetPropertyNames(context);
            int32_t len = ks->Length();
            int32_t i;
            result_t hr;

            std::vector<JSValue> ka;
            std::vector<JSValue> va;

            for (i = 0; i < len; i++) {
                JSValue k = ks->Get(context, i);
                JSValue v = element->Get(context, k);

                if (!v->IsFunction()) {
                    ka.push_back(k);
                    va.push_back(v);
                }
            }

            msgpack_pack_map(&pk, ka.size());
            for (i = 0; i < (int32_t)ka.size(); i++) {
                hr = pack(ka[i]);
                if (hr.failed())
                    return hr;

                hr = pack(va[i]);
                if (hr.failed())
                    return hr;
            }

            return result_t();
        }

        result_t pack(v8::Local<v8::Array> element)
        {
            v8::Local<v8::Context> context = isolate->context();
            int32_t len = element->Length();
            int32_t i;
            result_t hr;

            msgpack_pack_array(&pk, len);
            for (i = 0; i < len; i++) {
                hr = pack((JSValue)element->Get(context, i));
                if (hr.failed())
                    return hr;
            }

            return result_t();
        }

        result_t pack(v8::Local<v8::Map> element)
        {
            v8::Local<v8::Context> context = isolate->context();

            v8::Local<v8::Array> arr = element->AsArray();
            uint32_t size = element->Size();
            uint32_t len = arr->Length();

            uint32_t i;
            result_t hr;

            msgpack_pack_map(&pk, size);
            for (i = 0; i < len; i++) {
                hr = pack((JSValue)arr->Get(context, i));
                if (hr.failed())
                    return hr;
            }

            return result_t();
        }

    public:
        Isolate* isolate;
        msgpack_sbuffer sbuf;
        msgpack_packer pk;
    };

    MsgpackPacker mp;
    result_t hr = mp.pack(data);
    if (hr.failed())
        return hr;

    retVal = new Buffer(mp.sbuf.data, mp.sbuf.size);

    return result_t();
}

// the buffer form of the merged decode below
static result_t msgpack_decode_buffer(Buffer_base* data, v8::Local<v8::Value>& retVal);

result_t msgpack_base::decode(Union_decode_data data, v8::Local<v8::Value>& retVal)
{
    if (std::holds_alternative<exlib::string>(data)) {
        obj_ptr<Buffer_base> buf;

        result_t hr = Buffer_base::from(std::get<exlib::string>(data), "utf8", buf);
        if (hr.failed())
            return hr;

        return msgpack_decode_buffer(buf, retVal);
    }

    return msgpack_decode_buffer(std::get<obj_ptr<Buffer_base>>(data), retVal);
}

static result_t msgpack_decode_buffer(Buffer_base* data, v8::Local<v8::Value>& retVal)
{
    class MsgpackUnPacker {
    public:
        MsgpackUnPacker()
        {
            isolate = Isolate::current();
            msgpack_zone_init(&mempool, 2048);
        }

        ~MsgpackUnPacker()
        {
            msgpack_zone_destroy(&mempool);
        }

        result_t unpack(Buffer_base* data)
        {
            Buffer* buf = Buffer::Cast(data);
            msgpack_unpack_return ret = msgpack_unpack((const char*)buf->data(), buf->length(), NULL, &mempool, &deserialized);
            if (ret != 2)
                return result_t(-1);

            return result_t();
        }

        v8::Local<v8::Value> map_js_value(msgpack_object* o)
        {
            v8::Local<v8::Context> context = isolate->context();
            v8::Local<v8::Value> v;

            if (m_hr.failed())
                return v8::Undefined(isolate->m_isolate);

            switch (o->type) {
            case MSGPACK_OBJECT_NIL:
                v = v8::Null(isolate->m_isolate);
                break;
            case MSGPACK_OBJECT_BOOLEAN:
                v = o->via.boolean ? v8::True(isolate->m_isolate) : v8::False(isolate->m_isolate);
                break;
            case MSGPACK_OBJECT_FLOAT32:
            case MSGPACK_OBJECT_FLOAT64:
                v = v8::Number::New(isolate->m_isolate, o->via.f64);
                break;
            case MSGPACK_OBJECT_NEGATIVE_INTEGER:
                if (o->via.i64 <= 9007199254740992 && o->via.i64 >= -9007199254740992)
                    v = v8::Number::New(isolate->m_isolate, (double)o->via.i64);
                else
                    v = v8::BigInt::New(isolate->m_isolate, o->via.i64);
                break;
            case MSGPACK_OBJECT_POSITIVE_INTEGER:
                if (o->via.u64 <= 9007199254740992)
                    v = v8::Number::New(isolate->m_isolate, (double)o->via.u64);
                else
                    v = v8::BigInt::New(isolate->m_isolate, o->via.u64);
                break;
            case MSGPACK_OBJECT_STR:
                if (o->via.str.size > (uint32_t)v8::String::kMaxLength) {
                    m_hr = msgpack_too_large();
                    v = v8::Undefined(isolate->m_isolate);
                    break;
                }
                v = isolate->NewString(o->via.str.ptr, (int32_t)o->via.str.size);
                break;
            case MSGPACK_OBJECT_BIN: {
                obj_ptr<Buffer_base> buf = new Buffer(o->via.bin.ptr, (size_t)o->via.bin.size);
                v = buf->wrap();
                break;
            }
            case MSGPACK_OBJECT_ARRAY: {
                if (o->via.array.size > (uint32_t)INT32_MAX) {
                    m_hr = msgpack_too_large();
                    v = v8::Undefined(isolate->m_isolate);
                    break;
                }
                uint32_t count = o->via.array.size;
                v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate, (int32_t)count);

                for (uint32_t i = 0; i < count && m_hr.ok(); i++)
                    arr->Set(context, i, map_js_value(o->via.array.ptr + i)).IsJust();
                v = arr;
                break;
            }
            case MSGPACK_OBJECT_MAP: {
                if (o->via.map.size > (uint32_t)INT32_MAX) {
                    m_hr = msgpack_too_large();
                    v = v8::Undefined(isolate->m_isolate);
                    break;
                }
                v8::Local<v8::Object> obj = v8::Object::New(isolate->m_isolate);
                uint32_t count = o->via.map.size;

                for (uint32_t i = 0; i < count && m_hr.ok(); i++) {
                    msgpack_object_kv* p = o->via.map.ptr + i;

                    if (p->key.type == MSGPACK_OBJECT_STR) {
                        if (p->key.via.str.size > (uint32_t)v8::String::kMaxLength) {
                            m_hr = msgpack_too_large();
                            break;
                        }
                        obj->Set(context, isolate->NewString(p->key.via.str.ptr, (int32_t)p->key.via.str.size),
                               map_js_value(&p->val))
                            .IsJust();
                    }
                }
                if (m_hr.failed())
                    v = v8::Undefined(isolate->m_isolate);
                else
                    v = obj;
                break;
            }
            case MSGPACK_OBJECT_EXT: {
                if (o->via.ext.type == -1) {
                    msgpack_timestamp _d = { 0 };
                    date_t d;

                    msgpack_object_to_timestamp(o, &_d);
                    d.set_timestamp(_d);
                    v = d.value(isolate->m_isolate);
                } else {
                    obj_ptr<Buffer_base> buf = new Buffer(o->via.ext.ptr, (size_t)o->via.ext.size);
                    v = buf->wrap();
                }
                break;
            }
            default:
                v = v8::Null(isolate->m_isolate);
                break;
            }

            return v;
        }

        v8::Local<v8::Value> jsValue()
        {
            return map_js_value(&deserialized);
        }

    public:
        Isolate* isolate;
        msgpack_zone mempool;
        msgpack_object deserialized;
        result_t m_hr;
    };

    MsgpackUnPacker mu;

    result_t hr = mu.unpack(data);
    if (hr.failed())
        return result_t();

    retVal = mu.jsValue();
    if (mu.m_hr.failed())
        return mu.m_hr;

    return result_t();
}
}
