/*
 * Variant.h
 *
 *  Created on: Jul 26, 2012
 *      Author: lion
 */

#pragma once

#include <v8.h>
#include <string>
#include "date.h"
#include "obj_ptr.h"
#include "result.h"

namespace fibjs {

class TryCatch : public v8::TryCatch {
public:
    TryCatch()
        : v8::TryCatch(Isolate::current()->m_isolate)
    {
    }
};

inline bool IsEmpty(v8::Local<v8::Value> v)
{
    return v.IsEmpty() || v->IsUndefined() || v->IsNull();
}

inline void extend(const v8::Local<v8::Object> src,
    v8::Local<v8::Object>& dest, bool bDataOnly = true)
{
    TryCatch try_catch;

    // NOTE: src may come from another context (sandbox/vm); use its own.
    v8::Local<v8::Context> context;
    if (!src->GetCreationContext().ToLocal(&context))
        return;

    JSArray ks = src->GetPropertyNames(context);
    int32_t len = ks->Length();
    int32_t i;

    for (i = 0; i < len; i++) {
        JSValue k = ks->Get(context, i);
        JSValue v = src->Get(context, k);

        if (!bDataOnly || (!v.IsEmpty() && !v->IsFunction()))
            dest->Set(context, k, v).IsJust();
    }
}

class object_base;

class Variant {
public:
    enum Type {
        VT_Undefined = 0,
        VT_Null,
        VT_Boolean,
        VT_Integer,
        VT_Long,
        VT_Number,
        VT_Date,
        VT_String,
        VT_Object,
        VT_ArrayBuffer,
        VT_JSValue, // raw v8 handle; must not cross the JS thread
        VT_JSON, // deferred JSON text (Message::json), decoded on the JS thread
        VT_MSGPACK, // deferred MessagePack (Message::pack), decoded on the JS thread
        VT_Type = 255
    };

public:
    Variant()
        : m_type(VT_Undefined)
    {
    }

    Variant(const Variant& v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(Variant&& v) noexcept
        : m_type(VT_Undefined)
    {
        move_from(std::move(v));
    }

    Variant(const exlib::string& v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(exlib::string&& v)
        : m_type(VT_Undefined)
    {
        set_type(VT_String);
        new (m_Val.strVal) exlib::string(std::move(v));
    }

    Variant(const std::string& v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(const std::string_view& v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(const char* v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(obj_base* v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(int32_t v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(int64_t v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(double v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(date_t v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(bool v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    Variant(std::shared_ptr<v8::BackingStore> v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    template <typename T>
    Variant(obj_ptr<T>& v)
        : m_type(VT_Undefined)
    {
        operator=((T*)v);
    }

    Variant(v8::Local<v8::Value> v)
        : m_type(VT_Undefined)
    {
        operator=(v);
    }

    ~Variant()
    {
        clear();
    }

    void clear()
    {
        Type _t = type();

        if (_t == VT_String || _t == VT_JSON || _t == VT_MSGPACK)
            strVal().~basic_string();
        else if (_t == VT_Object && m_Val.objVal)
            m_Val.objVal->Unref();
        else if (_t == VT_JSValue) {
            v8::Local<v8::Value>& jsobj = jsVal();
            jsobj.~Local();
        } else if (_t == VT_ArrayBuffer) {
            reinterpret_cast<std::shared_ptr<v8::BackingStore>*>(m_Val.arrayBuffer)->~shared_ptr();
        }

        set_type(VT_Undefined);
    }

    Variant& operator=(Variant&& v) noexcept
    {
        if (this != &v) {
            clear();
            move_from(std::move(v));
        }

        return *this;
    }

    Variant& operator=(const Variant& v)
    {
        Type _t = v.type();

        if (_t == VT_String)
            return operator=(v.strVal());

        if (_t == VT_JSON) {
            setJSON(v.strVal());
            return *this;
        }

        if (_t == VT_MSGPACK) {
            setMsgpack(v.strVal());
            return *this;
        }

        if (_t == VT_Object)
            return operator=(v.m_Val.objVal);

        if (_t == VT_JSValue)
            return operator=(v.jsVal());

        if (_t == VT_ArrayBuffer) {
            clear();
            set_type(VT_ArrayBuffer);
            new (m_Val.arrayBuffer) std::shared_ptr<v8::BackingStore>(*reinterpret_cast<const std::shared_ptr<v8::BackingStore>*>(v.m_Val.arrayBuffer));
            return *this;
        }

        clear();
        set_type(_t);
        m_Val.longVal = v.m_Val.longVal;

        return *this;
    }

    bool strictEqual(const Variant& v)
    {
        Type _t = type();

        if (_t != v.type())
            return false;

        switch (_t) {
        case VT_Undefined:
            return true;
        case VT_Null:
            return true;
        case VT_Number:
            return (m_Val.dblVal == v.m_Val.dblVal);
        case VT_Integer:
            return (m_Val.intVal == v.m_Val.intVal);
        case VT_Long:
            return (m_Val.longVal == v.m_Val.longVal);
        case VT_String:
        case VT_JSON:
            return (strVal() == v.strVal());
        case VT_Boolean:
            return (m_Val.boolVal == v.m_Val.boolVal);
        case VT_Object:
            return (object() == v.object());
        case VT_JSValue:
            return jsVal()->StrictEquals(v.jsVal());
        case VT_ArrayBuffer: {
            auto ab1 = reinterpret_cast<const std::shared_ptr<v8::BackingStore>*>(m_Val.arrayBuffer);
            auto ab2 = reinterpret_cast<const std::shared_ptr<v8::BackingStore>*>(v.m_Val.arrayBuffer);
            return *ab1 == *ab2 || (ab1->get() && ab2->get() && (*ab1)->ByteLength() == (*ab2)->ByteLength() && memcmp((*ab1)->Data(), (*ab2)->Data(), (*ab1)->ByteLength()) == 0);
        }
        default:
            return false;
        }
    }

    Variant& operator=(int32_t v)
    {
        clear();

        set_type(VT_Integer);
        m_Val.intVal = v;

        return *this;
    }

    Variant& operator=(int64_t v)
    {
        clear();

        set_type(VT_Long);
        m_Val.longVal = v;

        return *this;
    }

    Variant& operator=(bool v)
    {
        clear();

        set_type(VT_Boolean);
        m_Val.boolVal = v;

        return *this;
    }

    Variant& operator=(double v)
    {
        clear();

        set_type(VT_Number);
        m_Val.dblVal = v;

        return *this;
    }

    Variant& operator=(date_t& v)
    {
        clear();

        set_type(VT_Date);
        dateVal() = v;

        return *this;
    }

    Variant& operator=(const exlib::string& v)
    {
        if (type() != VT_String) {
            clear();
            set_type(VT_String);
            new (m_Val.strVal) exlib::string(v);
        } else
            strVal() = v;

        return *this;
    }

    Variant& operator=(const std::string& v)
    {
        if (type() != VT_String) {
            clear();
            set_type(VT_String);
            new (m_Val.strVal) exlib::string(v);
        } else
            strVal() = v;

        return *this;
    }

    Variant& operator=(const std::string_view& v)
    {
        if (type() != VT_String) {
            clear();
            set_type(VT_String);
            new (m_Val.strVal) exlib::string(v);
        } else
            strVal() = v;

        return *this;
    }

    Variant& operator=(exlib::string&& v)
    {
        if (type() != VT_String) {
            clear();
            set_type(VT_String);
            new (m_Val.strVal) exlib::string(std::move(v));
        } else
            strVal() = std::move(v);

        return *this;
    }

    Variant& operator=(const char* v)
    {
        exlib::string s(v);

        return operator=(s);
    }

    Variant& operator=(object_base* v)
    {
        return operator=((obj_base*)v);
    }

    Variant& operator=(std::shared_ptr<v8::BackingStore> v)
    {
        clear();
        set_type(VT_ArrayBuffer);
        new (m_Val.arrayBuffer) std::shared_ptr<v8::BackingStore>(v);
        return *this;
    }

    template <typename T>
    Variant& operator=(obj_ptr<T>& v)
    {
        return operator=((T*)v);
    }

    Variant& operator=(v8::Local<v8::Value> v);

    Variant& operator=(v8::Local<v8::Function> v)
    {
        return operator=(v8::Local<v8::Value>::Cast(v));
    }

    Variant& operator=(v8::Local<v8::Object> v)
    {
        return operator=(v8::Local<v8::Value>::Cast(v));
    }

    Variant& operator=(v8::Local<v8::Array> v)
    {
        return operator=(v8::Local<v8::Value>::Cast(v));
    }

    Variant& setNull()
    {
        clear();

        set_type(VT_Null);
        return *this;
    }

    Type type() const
    {
        return (Type)(m_type & VT_Type);
    }

    void set_type(Type t)
    {
        m_type = t;
    }

    bool isUndefined()
    {
        return type() == VT_Undefined;
    }

    size_t size() const
    {
        if (type() != VT_String)
            return sizeof(Variant);

        return sizeof(Variant) + strVal().length();
    }

    exlib::string string() const
    {
        if (type() != VT_String)
            return "";
        return strVal();
    }

    std::shared_ptr<v8::BackingStore> arrayBuffer() const
    {
        if (type() != VT_ArrayBuffer)
            return nullptr;
        return *reinterpret_cast<const std::shared_ptr<v8::BackingStore>*>(m_Val.arrayBuffer);
    }

    size_t arrayBufferLength() const
    {
        auto ab = arrayBuffer();
        if (!ab)
            return 0;
        return ab->ByteLength();
    }

    void* arrayBufferData() const
    {
        auto ab = arrayBuffer();
        if (!ab)
            return nullptr;
        return ab->Data();
    }

    bool isArrayBuffer() const
    {
        return type() == VT_ArrayBuffer && arrayBuffer() != nullptr;
    }

    // milliseconds since the epoch for VT_Date, NAN otherwise
    double dateValue() const
    {
        if (type() != VT_Date)
            return NAN;
        return dateVal().date();
    }

    operator v8::Local<v8::Value>() const;

    int32_t intVal() const
    {
        if (type() == VT_Integer)
            return m_Val.intVal;
        if (type() == VT_Long)
            return (int32_t)m_Val.longVal;
        if (type() == VT_Number)
            return (int32_t)m_Val.dblVal;
        return 0;
    }

    int64_t longVal() const
    {
        if (type() == VT_Integer)
            return m_Val.intVal;
        if (type() == VT_Long)
            return m_Val.longVal;
        if (type() == VT_Number)
            return (int64_t)m_Val.dblVal;
        return 0;
    }

    bool boolVal() const
    {
        if (type() != VT_Boolean)
            return 0;
        return m_Val.boolVal;
    }

    double dblVal() const
    {
        if (type() == VT_Integer)
            return m_Val.intVal;
        if (type() == VT_Long)
            return (double)m_Val.longVal;
        if (type() == VT_Number)
            return m_Val.dblVal;
        return 0;
    }

    void parseInt(const char* str, int32_t len = -1);
    void parseNumber(const char* str, int32_t len = -1);
    void parseDate(const char* str, int32_t len = -1)
    {
        set_type(VT_Date);
        dateVal().parse(str, len);
    }

    void toString(exlib::string& retVal) const;

    // Materialize a JS value that would otherwise be stored as VT_JSValue (a
    // v8::Local handle, valid on the JS thread only). Binary views become
    // Buffer, arrays/objects a deep native snapshot (NArray/NObject), and
    // anything else its string form. Used by GetArgumentValue so a Variant
    // can safely cross a fiber.
    result_t setFromJSValue(v8::Local<v8::Value> v);
    // Deferred JSON text: set by Message::json() in a fiber and decoded on
    // the JS thread when the Variant is returned to JS. Kept as a distinct
    // type so the decode happens once, on the right thread.
    void setJSON(const exlib::string& v)
    {
        if (type() != VT_JSON) {
            clear();
            set_type(VT_JSON);
            new (m_Val.strVal) exlib::string(v);
        } else
            strVal() = v;
    }

    void setMsgpack(const exlib::string& v)
    {
        if (type() != VT_MSGPACK) {
            clear();
            set_type(VT_MSGPACK);
            new (m_Val.strVal) exlib::string(v);
        } else
            strVal() = v;
    }

    object_base* object() const
    {
        if (type() != VT_Object)
            return NULL;
        return (object_base*)m_Val.objVal;
    }

    // Read-only view of a string payload. Header collections store strings
    // only; every other type is reported as empty, so the serializers never
    // have to materialize a temporary Variant string.
    const exlib::string& stringRef() const
    {
        if (type() != VT_String) {
            static const exlib::string s_empty;
            return s_empty;
        }

        return strVal();
    }

private:
    Variant& operator=(obj_base* v)
    {
        clear();

        set_type(VT_Object);
        m_Val.objVal = v;
        if (m_Val.objVal)
            m_Val.objVal->Ref();

        return *this;
    }

    exlib::string& strVal() const
    {
        exlib::string* pval = (exlib::string*)m_Val.strVal;
        return *pval;
    }

    date_t& dateVal() const
    {
        date_t* pval = (date_t*)m_Val.dateVal;
        return *pval;
    }

    v8::Global<v8::Value>& jsValEx() const
    {
        v8::Global<v8::Value>* pval = (v8::Global<v8::Value>*)m_Val.jsVal;
        return *pval;
    }

    v8::Local<v8::Value>& jsVal() const
    {
        v8::Local<v8::Value>* pval = (v8::Local<v8::Value>*)m_Val.jsVal;
        return *pval;
    }

private:
    void move_from(Variant&& v) noexcept
    {
        Type t = v.type();

        switch (t) {
        case VT_String:
        case VT_JSON:
        case VT_MSGPACK:
            new (m_Val.strVal) exlib::string(std::move(v.strVal()));
            break;
        case VT_Object:
            m_Val.objVal = v.m_Val.objVal;
            v.m_Val.objVal = nullptr;
            break;
        case VT_ArrayBuffer: {
            auto* src = reinterpret_cast<std::shared_ptr<v8::BackingStore>*>(v.m_Val.arrayBuffer);
            new (m_Val.arrayBuffer) std::shared_ptr<v8::BackingStore>(std::move(*src));
            src->~shared_ptr();
            break;
        }
        case VT_JSValue:
            new (m_Val.jsVal) v8::Local<v8::Value>(v.jsVal());
            v.jsVal().~Local();
            break;
        default:
            m_Val.longVal = v.m_Val.longVal;
            break;
        }

        set_type(t);
        v.set_type(VT_Undefined);
    }

    struct buf {
        int32_t cnt;
        void* data;
    };

    Type m_type;
    union {
        bool boolVal;
        int32_t intVal;
        int64_t longVal;
        double dblVal;
        obj_base* objVal;
        char arrayBuffer[sizeof(std::shared_ptr<v8::BackingStore>)];
        char dateVal[sizeof(date_t)];
        char strVal[sizeof(exlib::string)];
        char jsVal[sizeof(v8::Global<v8::Value>)];
        buf buffer;
    } m_Val;
};

} /* namespace fibjs */
