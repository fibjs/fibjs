/*
 * object.cpp
 *
 *  Created on: May 21, 2023
 *      Author: lion
 */

#include "object.h"
#include "Buffer.h"
#include "ifs/Stream.h"
#include "ifs/SeekableStream.h"

namespace fibjs {

v8::Local<v8::Object> object_base::wrap(Isolate* isolate, v8::Local<v8::Object> o)
{
    if (!m_isolate)
        m_isolate = isolate;
    v8::Isolate* v8_isolate = isolate->m_isolate;

    if (!(m_isJSObject & JSOBJECT_JSHANDLE)) {
        if (o.IsEmpty()) {
            o = Classinfo().CreateInstance(isolate);
        }
        handle_.Reset(v8_isolate, o);
        o->SetAlignedPointerInInternalField(0, this);
        v8_isolate->AdjustAmountOfExternalAllocatedMemory(m_nExtMemory);

        internalRef();
        handle_.SetWeak(this, WeakCallback, v8::WeakCallbackType::kParameter);

        m_isJSObject |= JSOBJECT_JSHANDLE;
        isolate->registerHandleObject(this);
    } else
        o = v8::Local<v8::Object>::New(v8_isolate, handle_);

    return o;
}

void* object_base::unwrap(v8::Local<v8::Value> o)
{
    if (o.IsEmpty() || !o->IsObject())
        return NULL;

    v8::Local<v8::Object> obj = o.As<v8::Object>();
    if (obj->InternalFieldCount() == 1)
        return obj->GetAlignedPointerFromInternalField(0);

    return NULL;
}

bool IsNativeObject(v8::Local<v8::Value> v)
{
    return object_base::getInstance(v) != NULL;
}

result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v, obj_ptr<object_base>& vr, bool bStrict)
{
    vr = (object_base*)object_base::unwrap(v);
    if (vr != NULL)
        return result_t();

    if (IsJSBuffer(v)) {
        vr = Buffer::getInstance(v);
        return result_t();
    }

    return result_t::type_mismatch();
}

result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v, obj_ptr<NObject>& vr, bool bStrict)
{
    vr = NObject::getInstance(v);
    if (vr != NULL)
        return result_t();

    // A plain object is copied into the owned NObject form: its values are
    // Variants, so the key parser can consume it in the native phase.
    if (v.IsEmpty() || !IsJSObject(v))
        return result_t::type_mismatch();

    obj_ptr<NObject> obj = new NObject();
    obj->add(v.As<v8::Object>());
    vr = obj;
    return result_t();
}

result_t getNativeStreamValue(Isolate* isolate, v8::Local<v8::Value> v,
    v8::Local<v8::Value>& native)
{
    native = v8::Local<v8::Value>();
    if (v.IsEmpty() || !v->IsObject())
        return result_t();

    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Symbol> key = v8::Symbol::For(isolate->m_isolate,
        isolate->NewString("fibjs.internal.nativeStream"));
    v8::Local<v8::Value> value;
    if (!v.As<v8::Object>()->Get(context, key).ToLocal(&value))
        return result_t(CALL_E_JAVASCRIPT);
    if (value.IsEmpty() || value->IsNull() || value->IsUndefined())
        return result_t();

    native = value;
    return result_t();
}

namespace {

template <class T>
result_t getStreamArgument(Isolate* isolate, v8::Local<v8::Value> v,
    obj_ptr<T>& vr, bool bStrict)
{
    vr = T::getInstance(v);
    if (vr)
        return result_t();

    v8::Local<v8::Value> native;
    result_t hr = getNativeStreamValue(isolate, v, native);
    if (hr.failed())
        return hr;

    if (!native.IsEmpty()) {
        vr = T::getInstance(native);
        if (vr)
            return result_t();
    }

    if (bStrict)
        return result_t::type_mismatch();
    return T::load(v, vr);
}

}

result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v,
    obj_ptr<Stream_base>& vr, bool bStrict)
{
    return getStreamArgument(isolate, v, vr, bStrict);
}

result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v,
    obj_ptr<SeekableStream_base>& vr, bool bStrict)
{
    return getStreamArgument(isolate, v, vr, bStrict);
}

}
