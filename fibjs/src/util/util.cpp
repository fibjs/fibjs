/*
 * util.cpp
 *
 *  Created on: Dec 10, 2013
 *      Author: lion
 */

#include "object.h"
#include "ifs/util.h"
#include "ifs/ParseArgsResult.h"
#include "ifs/encoding.h"
#include "QuickArray.h"
#include "parse.h"
#include "SimpleObject.h"
#include "ts_strip/ts_strip.h"
#include "util.h"
#include "AbortController.h"
#include "dotenv_parser.h"
#include "ifs/process.h"
#include "v8/src/api/api-inl.h"
#include <unordered_map>
#include <uv/include/uv.h>
#include <errno.h>

namespace fibjs {

DECLARE_MODULE(util);

// The system error table: UV_ERRNO_MAP is expanded once into a static array so
// the three helpers below (and anything else that needs a name or a message)
// share one copy.  This is the same construction Node uses (src/uv.cc), so the
// names and texts agree with err.code / err.errno for the codes libuv reports.
namespace {
struct UVError {
    int value;
    const char* name;
    const char* message;
};

static const struct UVError s_uv_errors[] = {
#define UV_ERRNO_ENTRY(name, message) { UV_##name, #name, message },
    UV_ERRNO_MAP(UV_ERRNO_ENTRY)
#undef UV_ERRNO_ENTRY
// The bundled libuv 1.44.2 list omits three POSIX codes that Node's table (and
// newer libuv) carry.  They are ordinary <errno.h> constants, so add them when
// the platform defines them, which brings the map to the 85 entries Node has on
// Linux.  libuv encodes a POSIX errno as its negative value (UV__ERR in
// uv/errno.h, which is not part of the public headers).
#ifdef ENOEXEC
        { -(ENOEXEC), "ENOEXEC", "exec format error" },
#endif
#ifdef ENODATA
        { -(ENODATA), "ENODATA", "no data available" },
#endif
#ifdef EUNATCH
        { -(EUNATCH), "EUNATCH", "protocol driver not attached" },
#endif
};

// Node rejects zero and positive values: they are not "system errors", and
// accepting them would silently disagree with the libuv table that only holds
// negative numbers.
static result_t check_errno(int32_t err)
{
    if (err >= 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError)
            .with_result(result_t::out_of_range())
            .with_code("ERR_OUT_OF_RANGE")
            .with_format("The value of \"err\" is out of range. It must be < 0. Received %d", err);
    return result_t();
}

// Unknown negative codes keep the libuv placeholder behaviour: they are not an
// error, they simply have no name in the table.
static const char* find_err(int32_t err)
{
    for (size_t i = 0; i < ARRAYSIZE(s_uv_errors); i++)
        if (s_uv_errors[i].value == err)
            return s_uv_errors[i].name;
    return NULL;
}
}

result_t util_base::inherits(v8::Local<v8::Value> constructor,
    v8::Local<v8::Value> superConstructor)
{
    if (!constructor->IsObject() || !superConstructor->IsObject()
        || constructor->IsNullOrUndefined() || superConstructor->IsNullOrUndefined())
        return result_t::type_mismatch();

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    v8::Local<v8::Object> _constructor = constructor->ToObject(context).FromMaybe(v8::Local<v8::Object>());
    v8::Local<v8::Object> _superConstructor = superConstructor->ToObject(context).FromMaybe(v8::Local<v8::Object>());

    v8::Local<v8::Object> constructor_proto = JSValue(_constructor->Get(context, isolate->NewString("prototype")))->ToObject(context).FromMaybe(v8::Local<v8::Object>());

    v8::Local<v8::Value> v_superConstructor_proto = _superConstructor->Get(context, isolate->NewString("prototype")).FromMaybe(v8::Local<v8::Value>());
    if (v_superConstructor_proto.IsEmpty() || v_superConstructor_proto->IsUndefined())
        return result_t::type_mismatch();

    v8::Local<v8::Object> superConstructor_proto = v_superConstructor_proto->ToObject(context).FromMaybe(v8::Local<v8::Object>());

    _constructor->Set(context, isolate->NewString("super_"), _superConstructor).IsJust();
    constructor_proto->Set(context, isolate->NewString("__proto__"), superConstructor_proto).IsJust();
    return result_t();
}

result_t util_base::parseEnv(exlib::string content, StringMap& retVal)
{
    StringMap map;
    dotenv_parser::store_t store;

    // parseEnv is specified as a null-prototype dictionary; the flag survives
    // until GetReturnValue builds the JS object.
    map.set_null_prototype();

    dotenv_parser::parse_content(std::string_view(content.c_str(), content.length()), store);

    for (const auto& entry : store)
        map.set(exlib::string(entry.first.c_str(), entry.first.length()),
            exlib::string(entry.second.c_str(), entry.second.length()));

    retVal = std::move(map);
    return result_t();
}

result_t util_base::has(v8::Local<v8::Value> v, exlib::string key, bool& retVal)
{
    if (v->IsUndefined() || v->IsNull()) {
        retVal = false;
        return result_t();
    }

    if (!v->IsObject())
        return result_t::invalid_arg();

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    v8::Local<v8::Object> obj = v->ToObject(context).FromMaybe(v8::Local<v8::Object>());
    retVal = obj->HasOwnProperty(context, isolate->NewString(key)).FromMaybe(false);
    return result_t();
}

result_t util_base::keys(v8::Local<v8::Value> v, std::vector<exlib::string>& retVal)
{
    Isolate* isolate = Isolate::current();

    if (v->IsObject()) {
        v8::Local<v8::Context> context = isolate->context();

        v8::Local<v8::Object> obj = v->ToObject(context).FromMaybe(v8::Local<v8::Object>());
        v8::Local<v8::Array> names = JSArray(obj->GetPropertyNames(context));
        int32_t len = names->Length();

        for (int32_t i = 0; i < len; i++)
            retVal.push_back(isolate->toString(JSValue(names->Get(context, i))));
    }

    return result_t();
}

result_t util_base::values(v8::Local<v8::Value> v, v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (v->IsObject()) {
        v8::Local<v8::Object> obj = v->ToObject(context).FromMaybe(v8::Local<v8::Object>());

        JSArray keys = obj->GetPropertyNames(context);
        v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate);

        int32_t len = keys->Length();
        int32_t i, n = 0;

        for (i = 0; i < len; i++) {
            JSValue key = keys->Get(context, i);
            v8::Local<v8::Value> v = obj->Get(context, key).FromMaybe(v8::Local<v8::Value>());
            if (v.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            arr->Set(context, n++, v).IsJust();
        }

        retVal = arr;
    } else
        retVal = v8::Array::New(isolate->m_isolate);

    return result_t();
}

// v8::Object::Clone() shallow-copies through Factory::CopyJSObject(), whose
// CHECK only accepts ordinary objects, arrays, errors, regexps, API objects and
// wasm objects. IsJSObject() also accepts null-prototype objects, and an ESM
// module namespace is such an exotic object (it has no prototype), so verify
// the instance type before cloning; other exotic objects (Map, Promise, module
// namespace, ...) are returned unchanged, as documented.
static bool is_clonable_object(v8::Local<v8::Value> v)
{
    v8::internal::DirectHandle<v8::internal::Object> obj = v8::Utils::OpenDirectHandle(*v);
    v8::internal::InstanceType type =
        v8::internal::Cast<v8::internal::JSReceiver>(obj)->map()->instance_type();

    using namespace v8::internal;
    bool is_clonable_js_type =
        type == JS_REG_EXP_TYPE || type == JS_OBJECT_TYPE || type == JS_ERROR_TYPE
        || type == JS_ARRAY_TYPE || type == JS_SPECIAL_API_OBJECT_TYPE
        || InstanceTypeChecker::IsJSApiObject(type);
    bool is_clonable_wasm_type = false;
#if V8_ENABLE_WEBASSEMBLY
    is_clonable_wasm_type = type == WASM_GLOBAL_OBJECT_TYPE
        || type == WASM_INSTANCE_OBJECT_TYPE || type == WASM_MEMORY_OBJECT_TYPE
        || type == WASM_MODULE_OBJECT_TYPE || type == WASM_TABLE_OBJECT_TYPE;
#endif
    return is_clonable_js_type || is_clonable_wasm_type;
}

result_t util_base::clone(v8::Local<v8::Value> v, v8::Local<v8::Value>& retVal)
{
    if (v.IsEmpty())
        return result_t(CALL_E_JAVASCRIPT);

    if (!v->IsProxy() && v->IsObject() && !object_base::getInstance(v)) {
        Isolate* isolate = Isolate::current();
        v8::Local<v8::Context> _context = isolate->context();

        if (v->IsFunction() || v->IsArgumentsObject() || v->IsSymbolObject())
            retVal = v;
        else if (v->IsDate()) {
            if (!v8::Date::New(_context, isolate->toNumber(v)).ToLocal(&retVal))
                return result_t(CALL_E_JAVASCRIPT);
        }
        else if (v->IsBooleanObject())
            retVal = v8::BooleanObject::New(isolate->m_isolate, isolate->toBoolean(v));
        else if (v->IsNumberObject())
            retVal = v8::NumberObject::New(isolate->m_isolate, isolate->toNumber(v));
        else if (v->IsStringObject()) {
            v8::Local<v8::StringObject> so = v.As<v8::StringObject>();
            retVal = v8::StringObject::New(isolate->m_isolate, so->ValueOf());
        } else if (v->IsRegExp()) {
            v8::Local<v8::RegExp> re = v.As<v8::RegExp>();
            if (!v8::RegExp::New(_context, re->GetSource(), re->GetFlags()).ToLocal(&retVal))
                return result_t(CALL_E_JAVASCRIPT);
        } else if (v->IsArray()
            || (IsJSObject(v) && is_clonable_object(v)))
            retVal = v.As<v8::Object>()->Clone();
        else
            retVal = v;
    } else
        retVal = v;

    return result_t();
}

static result_t _deepFreeze(Isolate* isolate, v8::Local<v8::Value> v)
{
    if (v.IsEmpty() || !v->IsObject())
        return result_t();

    v8::Local<v8::Object> obj = v.As<v8::Object>();

    if (!isFrozen(isolate->m_isolate, obj)) {
        v8::Local<v8::Context> _context = isolate->context();
        if (obj->SetIntegrityLevel(_context, v8::IntegrityLevel::kFrozen).IsNothing())
            return result_t(CALL_E_JAVASCRIPT);

        JSArray names = obj->GetPropertyNames(_context);
        for (int32_t i = 0; i < (int32_t)names->Length(); i++) {
            result_t hr = _deepFreeze(isolate, JSValue(obj->Get(_context, JSValue(names->Get(_context, i)))));
            if (hr.failed())
                return hr;
        }
    }

    return result_t();
}

result_t util_base::deepFreeze(v8::Local<v8::Value> v)
{
    Isolate* isolate = Isolate::current();
    return _deepFreeze(isolate, v);
}

result_t util_base::extend(v8::Local<v8::Value> v, OptArgs objs,
    v8::Local<v8::Value>& retVal)
{
    if (v->IsUndefined() || v->IsNull()) {
        retVal = v;
        return result_t();
    }

    if (!v->IsObject())
        return result_t::invalid_arg();

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    v8::Local<v8::Object> obj = v->ToObject(context).FromMaybe(v8::Local<v8::Object>());

    int32_t argc = objs.Length();
    int32_t i, j;

    for (i = 0; i < argc; i++) {
        v8::Local<v8::Value> val = objs[i];

        if (val->IsUndefined() || val->IsNull())
            continue;

        if (!val->IsObject())
            return result_t::invalid_arg();

        v8::Local<v8::Object> obj1 = val.As<v8::Object>();
        JSArray keys = obj1->GetPropertyNames(context);
        int32_t len = keys->Length();

        for (j = 0; j < len; j++) {
            JSValue key = keys->Get(context, j);
            v8::Local<v8::Value> v = obj1->Get(context, key).FromMaybe(v8::Local<v8::Value>());
            if (v.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            obj->Set(context, key, v).IsJust();
        }
    }

    retVal = obj;

    return result_t();
}

result_t util_base::_extend(v8::Local<v8::Value> v, OptArgs objs,
    v8::Local<v8::Value>& retVal)
{
    return extend(v, objs, retVal);
}

result_t util_base::pick(v8::Local<v8::Value> v, OptArgs objs,
    v8::Local<v8::Object>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (v->IsUndefined() || v->IsNull()) {
        retVal = v8::Object::New(isolate->m_isolate);
        return result_t();
    }

    if (!v->IsObject())
        return result_t::invalid_arg();

    v8::Local<v8::Object> obj = v->ToObject(context).FromMaybe(v8::Local<v8::Object>());
    v8::Local<v8::Object> obj1 = v8::Object::New(isolate->m_isolate);

    int32_t argc = objs.Length();
    int32_t i, j;

    for (i = 0; i < argc; i++) {
        v8::Local<v8::Value> o = objs[i];
        if (o->IsArray()) {
            v8::Local<v8::Array> arr = o.As<v8::Array>();
            int32_t len = arr->Length();

            for (j = 0; j < len; j++) {
                JSValue k = arr->Get(context, j);
                v8::Local<v8::Value> v = obj->Get(context, k).FromMaybe(v8::Local<v8::Value>());
                if (v.IsEmpty())
                    return result_t(CALL_E_JAVASCRIPT);

                if (obj->Has(context, k).FromMaybe(false))
                    obj1->Set(context, k, v).IsJust();
            }
        } else {
            JSValue k = o;
            v8::Local<v8::Value> v = obj->Get(context, k).FromMaybe(v8::Local<v8::Value>());
            if (v.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            if (obj->Has(context, k).FromMaybe(false))
                obj1->Set(context, k, v).IsJust();
        }
    }

    retVal = obj1;

    return result_t();
}

result_t util_base::omit(v8::Local<v8::Value> v, OptArgs keys,
    v8::Local<v8::Object>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (v->IsUndefined() || v->IsNull()) {
        retVal = v8::Object::New(isolate->m_isolate);
        return result_t();
    }

    if (!v->IsObject())
        return result_t::invalid_arg();

    v8::Local<v8::Object> obj = v->ToObject(context).FromMaybe(v8::Local<v8::Object>());

    std::unordered_map<exlib::string, bool> _map;
    int32_t argc = keys.Length();
    int32_t i, j;
    result_t hr;

    for (i = 0; i < argc; i++) {
        v8::Local<v8::Value> o = keys[i];
        if (o->IsArray()) {
            v8::Local<v8::Array> arr = o.As<v8::Array>();
            int32_t len = arr->Length();

            for (j = 0; j < len; j++) {
                // a key is rendered, not converted: omit(['a', 'b'], 0) names
                // the property '0'
                _map.insert(std::pair<exlib::string, bool>(isolate->toString(JSValue(arr->Get(context, j))), true));
            }
        } else
            _map.insert(std::pair<exlib::string, bool>(isolate->toString(o), true));
    }

    JSArray keys1 = obj->GetPropertyNames(context);
    int32_t len = keys1->Length();
    v8::Local<v8::Object> obj1 = v8::Object::New(isolate->m_isolate);

    for (i = 0; i < len; i++) {
        JSValue key = keys1->Get(context, i);

        if (_map.find(isolate->toString(key)) == _map.end()) {
            v8::Local<v8::Value> value = obj->Get(context, key).FromMaybe(v8::Local<v8::Value>());
            if (value.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            obj1->Set(context, key, value).IsJust();
        }
    }

    retVal = obj1;

    return result_t();
}

result_t util_base::intersection(OptArgs arrs,
    v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate);
    int32_t argc = arrs.Length();
    int32_t i, j, k, n = 0;

    if (argc > 0) {
        JSValue v0 = arrs[0];

        if (v0->IsUndefined() || v0->IsNull()) {
            retVal = arr;
            return result_t();
        }

        if (!v0->IsArray())
            return result_t::invalid_arg();

        v8::Local<v8::Array> base = v0.As<v8::Array>();
        int32_t len = base->Length();
        int32_t left = len;
        QuickArray<JSValue> erase;

        erase.resize(len);
        for (i = 0; i < len; i++)
            erase[i] = base->Get(context, i);

        for (i = 1; left > 0 && i < argc; i++) {
            v0 = arrs[i];
            if (!v0->IsArray())
                return result_t::invalid_arg();

            v8::Local<v8::Array> other = v0.As<v8::Array>();
            int32_t len1 = other->Length();

            for (j = 0; left > 0 && j < len; j++)
                if (!erase[j].IsEmpty()) {
                    for (k = 0; k < len1; k++)
                        if (erase[j]->StrictEquals(JSValue(other->Get(context, k))))
                            break;

                    if (k == len1) {
                        erase[j] = v8::Local<v8::Value>();
                        left--;
                    }
                }
        }

        if (left) {
            for (i = 0; i < len; i++)
                if (!erase[i].IsEmpty()) {
                    for (j = 0; j < i; j++)
                        if (!erase[j].IsEmpty() && erase[i]->StrictEquals(erase[j]))
                            break;

                    if (j == i)
                        arr->Set(context, n++, erase[i]).IsJust();
                }
        }
    }

    retVal = arr;

    return result_t();
}

result_t util_base::first(v8::Local<v8::Value> v, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (v->IsUndefined() || v->IsNull()) {
        retVal = v8::Undefined(isolate->m_isolate);
        return result_t();
    }

    if (!v->IsArray())
        return result_t::invalid_arg();

    v8::Local<v8::Array> arr = v.As<v8::Array>();
    int32_t len = arr->Length();

    if (len == 0) {
        retVal = v8::Undefined(isolate->m_isolate);
        return result_t();
    }

    retVal = JSValue(arr->Get(context, 0));

    return result_t();
}

result_t util_base::first(v8::Local<v8::Value> v, int32_t n, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (v->IsUndefined() || v->IsNull() || n <= 0) {
        retVal = v8::Array::New(isolate->m_isolate);
        return result_t();
    }

    if (!v->IsArray())
        return result_t::invalid_arg();

    v8::Local<v8::Array> arr = v.As<v8::Array>();
    int32_t len = arr->Length();
    int32_t i;

    if (n > len)
        n = len;

    v8::Local<v8::Array> arr1 = v8::Array::New(isolate->m_isolate);

    for (i = 0; i < n; i++)
        arr1->Set(context, i, JSValue(arr->Get(context, i))).IsJust();

    retVal = arr1;

    return result_t();
}

result_t util_base::last(v8::Local<v8::Value> v, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (v->IsUndefined() || v->IsNull()) {
        retVal = v8::Undefined(isolate->m_isolate);
        return result_t();
    }

    if (!v->IsArray())
        return result_t::invalid_arg();

    v8::Local<v8::Array> arr = v.As<v8::Array>();
    int32_t len = arr->Length();

    if (len == 0) {
        retVal = v8::Undefined(isolate->m_isolate);
        return result_t();
    }

    retVal = JSValue(arr->Get(context, len - 1));
    return result_t();
}

result_t util_base::last(v8::Local<v8::Value> v, int32_t n, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    if (v->IsUndefined() || v->IsNull() || n <= 0) {
        retVal = v8::Array::New(isolate->m_isolate);
        return result_t();
    }

    if (!v->IsArray())
        return result_t::invalid_arg();

    v8::Local<v8::Array> arr = v.As<v8::Array>();
    int32_t len = arr->Length();
    int32_t i;

    if (n > len)
        n = len;

    v8::Local<v8::Array> arr1 = v8::Array::New(isolate->m_isolate);

    for (i = 0; i < n; i++)
        arr1->Set(context, i, JSValue(arr->Get(context, len - n + i))).IsJust();

    retVal = arr1;

    return result_t();
}

result_t util_base::unique(v8::Local<v8::Value> v, bool sorted, v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    if (v->IsUndefined() || v->IsNull()) {
        retVal = v8::Array::New(isolate->m_isolate);
        return result_t();
    }

    if (!v->IsArray())
        return result_t::invalid_arg();

    v8::Local<v8::Array> arr1 = v8::Array::New(isolate->m_isolate);
    v8::Local<v8::Array> arr = v.As<v8::Array>();
    int32_t len = arr->Length();
    QuickArray<JSValue> vals;
    int32_t i, j, n = 0;

    vals.resize(len);
    for (i = 0; i < len; i++) {
        JSValue val = arr->Get(context, i);

        for (j = i - 1; j >= 0; j--)
            if (!vals[j].IsEmpty()) {
                if (val->StrictEquals(vals[j]))
                    break;

                if (sorted) {
                    j = -1;
                    break;
                }
            }

        if (j < 0)
            vals[i] = val;
    }

    for (i = 0; i < len; i++)
        if (!vals[i].IsEmpty())
            arr1->Set(context, n++, vals[i]).IsJust();

    retVal = arr1;

    return result_t();
}

result_t util_base::_union(OptArgs arrs,
    v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate);
    int32_t argc = arrs.Length();
    int32_t i, j, k, n = 0;

    for (i = 0; i < argc; i++) {
        v8::Local<v8::Value> a = arrs[i];

        if (!a->IsArray())
            return result_t::invalid_arg();

        v8::Local<v8::Array> arr1 = a.As<v8::Array>();
        int32_t len = arr1->Length();

        for (j = 0; j < len; j++) {
            JSValue v = arr1->Get(context, j);

            for (k = 0; k < n; k++)
                if (v->StrictEquals(JSValue(arr->Get(context, k))))
                    break;

            if (k == n)
                arr->Set(context, n++, v).IsJust();
        }
    }

    retVal = arr;

    return result_t();
}

static result_t util_flatten(v8::Local<v8::Value> list, bool shallow,
    v8::Local<v8::Array>& retVal, QuickArray<JSValue>& flatten_list)
{
    if (!list->IsObject())
        return result_t::invalid_arg();

    flatten_list.append(list);

    bool bNext = true;

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (retVal.IsEmpty())
        retVal = v8::Array::New(isolate->m_isolate);
    else if (shallow)
        bNext = false;

    v8::Local<v8::Object> o = list.As<v8::Object>();
    JSValue v = o->Get(context, isolate->NewString("length"));
    if (IsEmpty(v))
        return result_t::invalid_arg();

    int32_t len = isolate->toInt32Value(v);
    int32_t cnt = retVal->Length();
    int32_t i, j;

    for (i = 0; i < len; i++) {
        v = o->Get(context, i);
        if (bNext && v->IsObject()) {
            v8::Local<v8::Object> o1 = v.As<v8::Object>();
            v = o->Get(context, isolate->NewString("length"));
            if (IsEmpty(v))
                retVal->Set(context, cnt++, JSValue(o->Get(context, i))).IsJust();
            else {
                for (j = 0; j < (int32_t)flatten_list.size(); j++)
                    if (flatten_list[j]->StrictEquals(o1))
                        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("util: circular reference object.");

                result_t hr = util_flatten(o1, shallow, retVal, flatten_list);
                if (hr.failed())
                    return hr;

                cnt = retVal->Length();
            }
        } else
            retVal->Set(context, cnt++, JSValue(o->Get(context, i))).IsJust();
    }

    return result_t();
}

result_t util_base::flatten(v8::Local<v8::Value> list, bool shallow,
    v8::Local<v8::Array>& retVal)
{
    QuickArray<JSValue> flatten_list;
    return util_flatten(list, shallow, retVal, flatten_list);
}

result_t util_base::without(v8::Local<v8::Value> arr, OptArgs els,
    v8::Local<v8::Array>& retVal)
{
    if (!arr->IsObject())
        return result_t::invalid_arg();

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    v8::Local<v8::Object> o = arr.As<v8::Object>();
    JSValue v = o->Get(context, isolate->NewString("length"));
    if (IsEmpty(v))
        return result_t::invalid_arg();

    int32_t len = isolate->toInt32Value(v);

    v8::Local<v8::Array> arr1 = v8::Array::New(isolate->m_isolate);
    int32_t argc = els.Length();
    int32_t i, j, n = 0;

    for (i = 0; i < len; i++) {
        JSValue v = o->Get(context, i);

        for (j = 0; j < argc; j++)
            if (v->StrictEquals(els[j]))
                break;

        if (j == argc)
            arr1->Set(context, n++, v).IsJust();
    }

    retVal = arr1;

    return result_t();
}

result_t util_base::difference(v8::Local<v8::Array> arr, OptArgs arrs,
    v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Array> arr1 = v8::Array::New(isolate->m_isolate);
    int32_t len = arr->Length();
    int32_t argc = arrs.Length();
    int32_t i, j, k, n = 0, len1;

    for (i = 0; i < len; i++) {
        JSValue v = arr->Get(context, i);

        for (j = 0; j < argc; j++) {
            v8::Local<v8::Value> o = arrs[j];
            if (!o->IsArray())
                return result_t::invalid_arg();

            v8::Local<v8::Array> without = o.As<v8::Array>();
            len1 = without->Length();

            for (k = 0; k < len1; k++)
                if (v->StrictEquals(JSValue(without->Get(context, k))))
                    break;

            if (k < len1)
                break;
        }

        if (j == argc)
            arr1->Set(context, n++, v).IsJust();
    }

    retVal = arr1;

    return result_t();
}

result_t util_base::each(v8::Local<v8::Value> list, v8::Local<v8::Function> iterator,
    v8::Local<v8::Value> context, v8::Local<v8::Value>& retVal)
{
    if (!list->IsObject()) {
        retVal = list;
        return result_t();
    }

    v8::Local<v8::Value> args[3];
    args[2] = list;

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> _context = isolate->context();
    v8::Local<v8::Object> o = list.As<v8::Object>();
    JSValue v = o->Get(_context, isolate->NewString("length"));

    if (IsEmpty(v)) {
        int32_t len = 0;
        JSArray keys = o->GetPropertyNames(_context);
        if (!keys.IsEmpty())
            len = keys->Length();

        int32_t i;

        for (i = 0; i < len; i++) {
            if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
                break;

            v8::EscapableHandleScope handle_scope(isolate->m_isolate);
            args[1] = JSValue(keys->Get(_context, i));
            if (!o->Get(_context, args[1]).ToLocal(&args[0]))
                return result_t(CALL_E_JAVASCRIPT);
            if (args[0].IsEmpty() || args[1].IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            if (!iterator->Call(_context, context, 3, args).ToLocal(&v))
                return result_t(CALL_E_JAVASCRIPT);
            v = handle_scope.Escape(v);
        }
    } else {
        int32_t len = isolate->toInt32Value(v);

        int32_t i;

        for (i = 0; i < len; i++) {
            if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
                break;

            v8::EscapableHandleScope handle_scope(isolate->m_isolate);
            args[1] = v8::Int32::New(isolate->m_isolate, i);
            if (!o->Get(_context, args[1]).ToLocal(&args[0]))
                return result_t(CALL_E_JAVASCRIPT);
            if (args[0].IsEmpty() || args[1].IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            if (!iterator->Call(_context, context, 3, args).ToLocal(&v))
                return result_t(CALL_E_JAVASCRIPT);
            v = handle_scope.Escape(v);
        }
    }

    retVal = list;

    return result_t();
}

result_t util_base::map(v8::Local<v8::Value> list, v8::Local<v8::Function> iterator,
    v8::Local<v8::Value> context, v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> _context = isolate->context();
    v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate);

    if (!list->IsObject()) {
        retVal = arr;
        return result_t();
    }

    v8::Local<v8::Value> args[3];
    args[2] = list;

    v8::Local<v8::Object> o = list.As<v8::Object>();
    JSValue v = o->Get(_context, isolate->NewString("length"));
    int32_t cnt = 0;

    if (IsEmpty(v)) {
        int32_t len = 0;
        JSArray keys = o->GetPropertyNames(_context);
        if (!keys.IsEmpty())
            len = keys->Length();
        int32_t i;

        for (i = 0; i < len; i++) {
            if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
                break;

            v8::EscapableHandleScope handle_scope(isolate->m_isolate);
            args[1] = JSValue(keys->Get(_context, i));
            if (!o->Get(_context, args[1]).ToLocal(&args[0]))
                return result_t(CALL_E_JAVASCRIPT);
            if (args[0].IsEmpty() || args[1].IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            if (!iterator->Call(_context, context, 3, args).ToLocal(&v))
                return result_t(CALL_E_JAVASCRIPT);

            arr->Set(_context, cnt++, handle_scope.Escape(v)).IsJust();
        }
    } else {
        int32_t len = isolate->toInt32Value(v);

        int32_t i;

        for (i = 0; i < len; i++) {
            if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
                break;

            v8::EscapableHandleScope handle_scope(isolate->m_isolate);
            args[1] = v8::Int32::New(isolate->m_isolate, i);
            if (!o->Get(_context, args[1]).ToLocal(&args[0]))
                return result_t(CALL_E_JAVASCRIPT);
            if (args[0].IsEmpty() || args[1].IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            if (!iterator->Call(_context, context, 3, args).ToLocal(&v))
                return result_t(CALL_E_JAVASCRIPT);

            arr->Set(_context, cnt++, handle_scope.Escape(v)).IsJust();
        }
    }

    retVal = arr;

    return result_t();
}

result_t util_base::reduce(v8::Local<v8::Value> list, v8::Local<v8::Function> iterator,
    v8::Local<v8::Value> memo, v8::Local<v8::Value> context,
    v8::Local<v8::Value>& retVal)
{
    if (!list->IsObject()) {
        retVal = memo;
        return result_t();
    }

    v8::Local<v8::Value> args[4];
    args[3] = list;

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> _context = isolate->context();
    v8::Local<v8::Object> o = list.As<v8::Object>();
    JSValue v = o->Get(_context, isolate->NewString("length"));

    if (IsEmpty(v)) {
        int32_t len = 0;
        JSArray keys = o->GetPropertyNames(_context);
        if (!keys.IsEmpty())
            len = keys->Length();

        int32_t i;

        for (i = 0; i < len; i++) {
            if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
                break;

            v8::EscapableHandleScope handle_scope(isolate->m_isolate);
            args[2] = JSValue(keys->Get(_context, i));
            if (!o->Get(_context, args[2]).ToLocal(&args[1]))
                return result_t(CALL_E_JAVASCRIPT);
            if (args[1].IsEmpty() || args[2].IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            args[0] = memo;

            if (!iterator->Call(_context, context, 4, args).ToLocal(&memo))
                return result_t(CALL_E_JAVASCRIPT);
            memo = handle_scope.Escape(memo);
        }
    } else {
        int32_t len = isolate->toInt32Value(v);

        int32_t i;

        for (i = 0; i < len; i++) {
            if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
                break;

            v8::EscapableHandleScope handle_scope(isolate->m_isolate);
            args[2] = v8::Int32::New(isolate->m_isolate, i);
            if (!o->Get(_context, args[2]).ToLocal(&args[1]))
                return result_t(CALL_E_JAVASCRIPT);
            if (args[1].IsEmpty() || args[2].IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            args[0] = memo;

            if (!iterator->Call(_context, context, 4, args).ToLocal(&memo))
                return result_t(CALL_E_JAVASCRIPT);
            memo = handle_scope.Escape(memo);
        }
    }

    retVal = memo;

    return result_t();
}

result_t util_base::deprecate(v8::Local<v8::Function> fn, exlib::string msg,
    exlib::string code, v8::Local<v8::Function>& retVal)
{
    retVal = fn;
    return result_t();
}

result_t util_base::parseArgs(exlib::string command, std::vector<exlib::string>& retVal)
{
    _parser p(command);

    while (!p.end()) {
        exlib::string s;

        if (p.want('\"')) {
            while (!p.end()) {
                exlib::string s1;

                p.getString(s1, '\"', '\\');
                s.append(s1);

                if (p.get() == '\\') {
                    p.skip();
                    if (!p.end())
                        s.append(1, p.getChar());
                } else {
                    p.skip();
                    if (qisspace(p.get()))
                        break;
                }
            }
        } else {
            while (!p.end() && !qisspace(p.get())) {
                exlib::string s1;

                p.getWord(s1, '\\');
                s.append(s1);

                if (p.get() == '\\') {
                    p.skip();
                    if (!p.end())
                        s.append(1, p.getChar());
                }
            }
        }

        retVal.push_back(s);
    }

    return result_t();
}

namespace {

static result_t parse_args_error(const char* code, const exlib::string& message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code(code)
        .with_message(message);
}

static result_t parse_args_type_error(const exlib::string& message)
{
    return parse_args_error("ERR_INVALID_ARG_TYPE", message);
}

struct ParseArgsDef {
    exlib::string name;
    bool is_bool = false;
    bool multiple = false;
    bool has_short = false;
    char short_name = 0;
    bool has_default = false;
    bool default_bool = false;
    exlib::string default_string;
    std::vector<bool> default_bools;
    std::vector<exlib::string> default_strings;
};

static void set_js_prop(Isolate* isolate, v8::Local<v8::Object> obj,
    const char* key, v8::Local<v8::Value> value)
{
    obj->Set(isolate->context(), isolate->NewString(key), value).IsJust();
}

static bool get_js_prop(Isolate* isolate, v8::Local<v8::Object> obj,
    const char* key, v8::Local<v8::Value>& out)
{
    if (!obj->Get(isolate->context(), isolate->NewString(key)).ToLocal(&out))
        return false;
    return !out->IsUndefined();
}

static bool read_js_string(Isolate* isolate, v8::Local<v8::Object> obj,
    const char* key, exlib::string& out, bool& present)
{
    v8::Local<v8::Value> value;
    present = get_js_prop(isolate, obj, key, value);
    if (!present)
        return true;
    if (!value->IsString() && !value->IsStringObject())
        return false;
    out = isolate->toString(value);
    return true;
}

static result_t build_parse_args_tokens(Isolate* isolate,
    const std::vector<ParseArgsDef>& defs,
    const std::vector<exlib::string>& args, bool strict, bool allow_positionals,
    bool collect_tokens, v8::Local<v8::Object>& values,
    std::vector<exlib::string>& positionals,
    std::vector<v8::Local<v8::Object>>& tokens)
{
    v8::Local<v8::Context> context = isolate->context();
    std::unordered_map<std::string, size_t> by_name;
    std::unordered_map<char, size_t> by_short;

    for (size_t i = 0; i < defs.size(); i++) {
        by_name[defs[i].name] = i;
        if (defs[i].has_short && by_short.find(defs[i].short_name) == by_short.end())
            by_short[defs[i].short_name] = i;
    }

    std::unordered_map<size_t, v8::Local<v8::Array>> multi_values;

    auto fail = [](const char* code, const exlib::string& message) {
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code(code)
            .with_message(message);
    };

    auto add_token = [&](const char* kind, const exlib::string* name,
                         const exlib::string& raw_name, int32_t index,
                         const exlib::string* value, bool has_inline,
                         bool inline_value) {
        if (!collect_tokens)
            return;
        v8::Local<v8::Object> token = v8::Object::New(isolate->m_isolate);
        set_js_prop(isolate, token, "kind", isolate->NewString(kind));
        if (name)
            set_js_prop(isolate, token, "name", isolate->NewString(*name));
        if (!raw_name.empty())
            set_js_prop(isolate, token, "rawName", isolate->NewString(raw_name));
        set_js_prop(isolate, token, "index", v8::Integer::New(isolate->m_isolate, index));
        if (value)
            set_js_prop(isolate, token, "value", isolate->NewString(*value));
        if (has_inline)
            set_js_prop(isolate, token, "inlineValue",
                inline_value ? v8::True(isolate->m_isolate) : v8::False(isolate->m_isolate));
        tokens.push_back(token);
    };

    auto set_value = [&](size_t idx, bool bool_value, const exlib::string& str_value) -> result_t {
        const ParseArgsDef& def = defs[idx];

        if (def.multiple) {
            auto it = multi_values.find(idx);
            v8::Local<v8::Array> arr;
            if (it == multi_values.end()) {
                arr = v8::Array::New(isolate->m_isolate);
                multi_values[idx] = arr;
                values->Set(context, isolate->NewString(def.name), arr).IsJust();
            } else {
                arr = it->second;
            }

            v8::Local<v8::Value> item;
            if (def.is_bool)
                item = bool_value ? v8::True(isolate->m_isolate) : v8::False(isolate->m_isolate);
            else
                item = isolate->NewString(str_value);
            arr->Set(context, arr->Length(), item).IsJust();
            return result_t();
        }

        v8::Local<v8::Value> value;
        if (def.is_bool)
            value = bool_value ? v8::True(isolate->m_isolate) : v8::False(isolate->m_isolate);
        else
            value = isolate->NewString(str_value);
        values->Set(context, isolate->NewString(def.name), value).IsJust();
        return result_t();
    };

    auto ambiguous = [&](const exlib::string& raw_name, const exlib::string& long_name) {
        exlib::string msg = "Option '" + raw_name + "' argument is ambiguous.\n"
                            "Did you forget to specify the option argument for '" + raw_name + "'?\n"
                            "To specify an option argument starting with a dash use '--" + long_name + "=-XYZ'";
        if (raw_name.length() == 2 && raw_name[0] == '-')
            msg += " or '-" + long_name + "-XYZ'";
        msg += ".";
        return fail("ERR_PARSE_ARGS_INVALID_OPTION_VALUE", msg);
    };

    bool stop_options = false;
    int32_t arg_count = (int32_t)args.size();

    for (int32_t i = 0; i < arg_count; i++) {
        const exlib::string& arg = args[i];

        if (!stop_options && arg == "--") {
            stop_options = true;
            if (collect_tokens)
                add_token("option-terminator", nullptr, "", i, nullptr, false, false);
            continue;
        }

        if (!stop_options && arg.length() > 2 && arg[0] == '-' && arg[1] == '-') {
            size_t eq = arg.find('=');
            bool has_eq = eq != exlib::string::npos;
            exlib::string raw_name = has_eq ? arg.substr(0, eq) : arg;
            exlib::string name = raw_name.substr(2);
            exlib::string inline_val = has_eq ? arg.substr(eq + 1) : "";

            auto it = by_name.find(std::string(name.c_str(), name.length()));
            if (it == by_name.end()) {
                if (strict)
                    return fail("ERR_PARSE_ARGS_UNKNOWN_OPTION",
                        "Unknown option '" + raw_name + "'");

                // In non-strict mode an unknown long option behaves as a
                // boolean switch named after the option.
                if (has_eq) {
                    // Node still assigns true and keeps the value out of values;
                    // token records the inline value only for known options.
                }
                v8::Local<v8::Value> one = v8::True(isolate->m_isolate);
                values->Set(context, isolate->NewString(name), one).IsJust();
                add_token("option", &name, raw_name, i, nullptr, false, false);
                continue;
            }

            const ParseArgsDef& def = defs[it->second];
            exlib::string token_value;
            bool has_value = false;
            bool inline_value = false;

            if (def.is_bool) {
                if (has_eq)
                    return fail("ERR_PARSE_ARGS_INVALID_OPTION_VALUE",
                        "Option '" + raw_name + "' does not take an argument");
                result_t hr = set_value(it->second, true, "");
                if (hr.failed())
                    return hr;
            } else {
                if (has_eq) {
                    token_value = inline_val;
                    has_value = true;
                    inline_value = true;
                } else {
                    if (i + 1 >= arg_count)
                        return fail("ERR_PARSE_ARGS_INVALID_OPTION_VALUE",
                            "Option '" + raw_name + " <value>' argument missing");
                    const exlib::string& next = args[i + 1];
                    if (next.length() > 1 && next[0] == '-')
                        return ambiguous(raw_name, name);
                    token_value = next;
                    has_value = true;
                    inline_value = false;
                    i++;
                }
                result_t hr = set_value(it->second, false, token_value);
                if (hr.failed())
                    return hr;
            }

            add_token("option", &def.name, raw_name, i - (has_value && !inline_value ? 1 : 0),
                has_value ? &token_value : nullptr, has_value, inline_value);
            continue;
        }

        if (!stop_options && arg.length() > 1 && arg[0] == '-' && arg[1] != '-') {
            int32_t token_index = i;
            for (size_t pos = 1; pos < arg.length(); pos++) {
                char ch = arg[pos];
                exlib::string raw_name(1, '-');
                raw_name.append(1, ch);

                auto it = by_short.find(ch);
                if (it == by_short.end()) {
                    if (strict)
                        return fail("ERR_PARSE_ARGS_UNKNOWN_OPTION",
                            "Unknown option '" + raw_name + "'");

                    exlib::string name(1, ch);
                    values->Set(context, isolate->NewString(name),
                        v8::True(isolate->m_isolate)).IsJust();
                    add_token("option", &name, raw_name, token_index,
                        nullptr, false, false);
                    continue;
                }

                const ParseArgsDef& def = defs[it->second];
                if (def.is_bool) {
                    result_t hr = set_value(it->second, true, "");
                    if (hr.failed())
                        return hr;
                    add_token("option", &def.name, raw_name, token_index,
                        nullptr, false, false);
                    continue;
                }

                exlib::string token_value;
                bool inline_value = false;
                if (pos + 1 < arg.length()) {
                    token_value = arg.substr(pos + 1);
                    inline_value = true;
                } else {
                    if (i + 1 >= arg_count)
                        return fail("ERR_PARSE_ARGS_INVALID_OPTION_VALUE",
                            "Option '" + raw_name + " <value>' argument missing");
                    const exlib::string& next = args[i + 1];
                    if (next.length() > 1 && next[0] == '-')
                        return ambiguous(raw_name, def.name);
                    token_value = next;
                    i++;
                }

                result_t hr = set_value(it->second, false, token_value);
                if (hr.failed())
                    return hr;
                add_token("option", &def.name, raw_name, token_index,
                    &token_value, true, inline_value);
                goto next_arg;
            }
        next_arg:
            continue;
        }

        // Positional argument (including a lone "-" and everything after --).
        if (!allow_positionals)
            return fail("ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL",
                "Unexpected argument '" + arg + "'. This command does not take positional arguments");
        positionals.push_back(arg);
        add_token("positional", nullptr, "", i, &arg, false, false);
    }

    return result_t();
}

} // namespace

result_t util_base::parseArgs(ParseArgsOptions* config, obj_ptr<ParseArgsResult>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    bool strict = config && config->strict.has_value() ? *config->strict : true;
    bool allow_positionals = config && config->allowPositionals.has_value()
        ? *config->allowPositionals
        : false;
    bool collect_tokens = config && config->tokens.has_value() ? *config->tokens : false;

    std::vector<exlib::string> args;
    if (config && config->args.has_value()) {
        args = *config->args;
    } else {
        v8::Local<v8::Array> argv;
        if (process_base::get_argv(argv).ok() && !argv.IsEmpty()) {
            uint32_t len = argv->Length();
            for (uint32_t i = 2; i < len; i++) {
                v8::Local<v8::Value> v;
                if (!argv->Get(context, i).ToLocal(&v))
                    return result_t::invalid_arg();
                args.push_back(isolate->toString(v));
            }
        }
    }

    std::vector<ParseArgsDef> defs;
    v8::Local<v8::Object> options_obj;

    if (config && config->options.has_value()) {
        options_obj = *config->options;
        if (!options_obj.IsEmpty()) {
            v8::Local<v8::Array> names;
            if (!options_obj->GetOwnPropertyNames(context).ToLocal(&names))
                return result_t::invalid_arg();

            uint32_t n = names->Length();
            for (uint32_t i = 0; i < n; i++) {
                v8::Local<v8::Value> key;
                if (!names->Get(context, i).ToLocal(&key))
                    return result_t::invalid_arg();
                exlib::string long_name = isolate->toString(key);

                v8::Local<v8::Value> desc_v;
                if (!options_obj->Get(context, key).ToLocal(&desc_v)
                    || !desc_v->IsObject())
                    return parse_args_type_error("The \"options." + long_name
                        + "\" property must be an object");

                v8::Local<v8::Object> desc = desc_v.As<v8::Object>();
                ParseArgsDef def;
                def.name = long_name;

                v8::Local<v8::Value> type_v;
                if (!desc->Get(context, isolate->NewString("type")).ToLocal(&type_v)
                    || !type_v->IsString())
                    return parse_args_type_error("The \"options." + long_name
                        + ".type\" property must be 'string' or 'boolean'");
                exlib::string type = isolate->toString(type_v);
                if (type == "boolean")
                    def.is_bool = true;
                else if (type == "string")
                    def.is_bool = false;
                else
                    return parse_args_type_error("The \"options." + long_name
                        + ".type\" property must be 'string' or 'boolean'. Received '"
                        + type + "'");

                v8::Local<v8::Value> multiple_v;
                if (desc->Get(context, isolate->NewString("multiple")).ToLocal(&multiple_v)
                    && !multiple_v->IsUndefined()) {
                    if (!multiple_v->IsBoolean())
                        return parse_args_type_error("The \"options." + long_name
                            + ".multiple\" property must be of type boolean");
                    def.multiple = multiple_v->IsTrue();
                }

                v8::Local<v8::Value> short_v;
                if (desc->Get(context, isolate->NewString("short")).ToLocal(&short_v)
                    && !short_v->IsUndefined()) {
                    if (!short_v->IsString())
                        return parse_args_type_error("The \"options." + long_name
                            + ".short\" property must be of type string");
                    exlib::string sh = isolate->toString(short_v);
                    if (sh.length() != 1)
                        return parse_args_error("ERR_INVALID_ARG_VALUE",
                            "The property 'options." + long_name
                                + ".short' must be a single character. Received '"
                                + sh + "'");
                    def.has_short = true;
                    def.short_name = sh[0];
                }

                v8::Local<v8::Value> default_v;
                if (desc->Get(context, isolate->NewString("default")).ToLocal(&default_v)
                    && !default_v->IsUndefined()) {
                    def.has_default = true;
                    if (def.multiple) {
                        if (!default_v->IsArray())
                            return parse_args_type_error("The \"options." + long_name
                                + ".default\" property must be an instance of Array");
                        v8::Local<v8::Array> arr = default_v.As<v8::Array>();
                        for (uint32_t j = 0; j < arr->Length(); j++) {
                            v8::Local<v8::Value> item;
                            if (!arr->Get(context, j).ToLocal(&item))
                                return result_t::invalid_arg();
                            if (def.is_bool) {
                                if (!item->IsBoolean())
                                    return parse_args_type_error("The \"options." + long_name
                                        + ".default\" property must be of type boolean");
                                def.default_bools.push_back(item->IsTrue());
                            } else {
                                if (!item->IsString())
                                    return parse_args_type_error("The \"options." + long_name
                                        + ".default\" property must be of type string");
                                def.default_strings.push_back(isolate->toString(item));
                            }
                        }
                    } else {
                        if (def.is_bool) {
                            if (!default_v->IsBoolean())
                                return parse_args_type_error("The \"options." + long_name
                                    + ".default\" property must be of type boolean");
                            def.default_bool = default_v->IsTrue();
                        } else {
                            if (!default_v->IsString())
                                return parse_args_type_error("The \"options." + long_name
                                    + ".default\" property must be of type string");
                            def.default_string = isolate->toString(default_v);
                        }
                    }
                }

                defs.push_back(std::move(def));
            }
        }
    }

    v8::Local<v8::Object> values = v8::Object::New(isolate->m_isolate);

    // Seed defaults before parsing; an explicit occurrence replaces a default.
    for (const ParseArgsDef& def : defs) {
        if (!def.has_default)
            continue;

        if (def.multiple) {
            v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate);
            if (def.is_bool) {
                for (size_t j = 0; j < def.default_bools.size(); j++)
                    arr->Set(context, (uint32_t)j,
                        def.default_bools[j] ? v8::True(isolate->m_isolate)
                                             : v8::False(isolate->m_isolate)).IsJust();
            } else {
                for (size_t j = 0; j < def.default_strings.size(); j++)
                    arr->Set(context, (uint32_t)j,
                        isolate->NewString(def.default_strings[j])).IsJust();
            }
            values->Set(context, isolate->NewString(def.name), arr).IsJust();
        } else {
            values->Set(context, isolate->NewString(def.name),
                def.is_bool
                    ? (def.default_bool ? v8::True(isolate->m_isolate)
                                        : v8::False(isolate->m_isolate))
                    : (v8::Local<v8::Value>)isolate->NewString(def.default_string))
                .IsJust();
        }
    }

    std::vector<exlib::string> positionals;
    std::vector<v8::Local<v8::Object>> tokens;
    result_t hr = build_parse_args_tokens(isolate, defs, args, strict,
        allow_positionals, collect_tokens, values, positionals, tokens);
    if (hr.failed())
        return hr;

    obj_ptr<ParseArgsResult> result = new ParseArgsResult();
    result->values = values;
    result->positionals = std::move(positionals);
    if (collect_tokens)
        result->tokens = std::move(tokens);
    retVal = result;
    return result_t();
}

result_t util_base::stripTypeScript(exlib::string code, exlib::string& retVal)
{
    try {
        retVal = ts_strip::strip(code);
        return result_t();
    } catch (const std::exception& e) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message(e.what());
    }
}

static int32_t getCharWidth(int32_t ch)
{
    const int eaw = u_getIntPropertyValue(ch, UCHAR_EAST_ASIAN_WIDTH);
    switch (eaw) {
    case U_EA_FULLWIDTH:
    case U_EA_WIDE:
        return 2;
    case U_EA_AMBIGUOUS:
    case U_EA_NEUTRAL:
        if (u_hasBinaryProperty(ch, UCHAR_EMOJI_PRESENTATION)) {
            return 2;
        }
    case U_EA_HALFWIDTH:
    case U_EA_NARROW:
    default:
        const auto zero_width_mask = U_GC_CC_MASK | U_GC_CF_MASK | U_GC_ME_MASK | U_GC_MN_MASK;
        if (ch != 0x00AD && ((U_MASK(u_charType(ch)) & zero_width_mask) || u_hasBinaryProperty(ch, UCHAR_EMOJI_MODIFIER))) {
            return 0;
        }
        return 1;
    }
}

result_t util_base::getStringWidth(exlib::string str, int32_t& retVal)
{
    exlib::wstring32 str32 = utf8to32String(str);
    int32_t sz = 0;
    size_t len = str32.length();
    const char32_t* ptr = str32.c_str();

    for (size_t i = 0; i < len; i++) {
        char32_t ch = ptr[i];

        if (ch == 0x1b) {
            for (i++; i < len && ptr[i] != 'm'; i++)
                ;
        } else
            sz += getCharWidth(ptr[i]);
    }

    retVal = sz;
    return result_t();
}

result_t util_base::stripVTControlCharacters(exlib::string str, exlib::string& retVal)
{
    exlib::string result;
    result.reserve(str.length());

    const char* ptr = str.c_str();
    size_t len = str.length();

    for (size_t i = 0; i < len; i++) {
        if (ptr[i] == 0x1b) {
            // Skip ESC sequences
            if (i + 1 < len && ptr[i + 1] == '[') {
                // CSI sequence: ESC [ params... final_byte (0x40-0x7E)
                i += 2;
                while (i < len && (unsigned char)ptr[i] < 0x40) {
                    i++;
                }
            } else if (i + 1 < len && ptr[i + 1] == ']') {
                // OSC sequence: ESC ] ... ST(ESC \) or BEL(0x07)
                i += 2;
                while (i < len) {
                    if (ptr[i] == 0x07)
                        break;
                    if (ptr[i] == 0x1b && i + 1 < len && ptr[i + 1] == '\\') {
                        i++;
                        break;
                    }
                    i++;
                }
            } else if (i + 1 < len) {
                // ESC sequence with intermediate bytes (e.g., ESC ( B for character set)
                if (ptr[i + 1] == '(' || ptr[i + 1] == ')' || ptr[i + 1] == '*' || ptr[i + 1] == '+') {
                    i += 2; // skip ESC + intermediate + final byte
                } else {
                    i++; // Two-byte ESC sequence
                }
            }
        } else {
            result.append(1, ptr[i]);
        }
    }

    retVal = result;
    return result_t();
}

result_t util_base::getSystemErrorName(int32_t err, exlib::string& retVal)
{
    result_t hr = check_errno(err);
    if (hr.failed())
        return hr;

    const char* name = find_err(err);
    if (name)
        retVal = name;
    else {
        char buf[64];
        snprintf(buf, sizeof(buf), "Unknown system error %d", err);
        retVal = buf;
    }
    return result_t();
}

result_t util_base::getSystemErrorMessage(int32_t err, exlib::string& retVal)
{
    result_t hr = check_errno(err);
    if (hr.failed())
        return hr;

    for (size_t i = 0; i < ARRAYSIZE(s_uv_errors); i++)
        if (s_uv_errors[i].value == err) {
            retVal = s_uv_errors[i].message;
            return result_t();
        }

    char buf[64];
    snprintf(buf, sizeof(buf), "Unknown system error %d", err);
    retVal = buf;
    return result_t();
}

result_t util_base::getSystemErrorMap(v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Map> map = v8::Map::New(isolate->m_isolate);

    for (size_t i = 0; i < ARRAYSIZE(s_uv_errors); i++) {
        const struct UVError& e = s_uv_errors[i];

        v8::Local<v8::Value> pair[2] = {
            isolate->NewString(e.name),
            isolate->NewString(e.message)
        };

        map->Set(context,
             v8::Integer::New(isolate->m_isolate, e.value),
             v8::Array::New(isolate->m_isolate, pair, 2))
            .IsEmpty();
    }

    retVal = map;
    return result_t();
}

result_t util_base::aborted(AbortSignal_base* signal, v8::Local<v8::Object> resource, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    // The promise settles when the signal aborts, with no value and no
    // rejection: the caller reads the reason from the signal, which is what
    // Node does. There is no fiber form - a synchronous caller has nothing to
    // wait for - so only the promise flavor exists.
    AbortSignal* pSignal = static_cast<AbortSignal*>(signal);

    // `AsyncHandle` is move-only and `addAbortCallback` takes a copyable
    // std::function, so the handle travels inside a shared holder. Exactly one
    // of the two paths below runs, and `post()` empties the handle, so the
    // delivery happens once even if the abort races with this call.
    auto held = std::make_shared<AsyncHandle>(std::move(ac));

    // `addAbortCallback` is atomic against a concurrent abort: it invokes the
    // callback inline when the signal is already aborted, so there is no window
    // between checking and subscribing. The callback also keeps the signal
    // reachable for as long as the promise is pending.
    pSignal->addAbortCallback([held]() {
        held->post(result_t());
    });

    // `resource` exists in Node so a signal owned only by this call is not
    // collected while observed; the callback above already holds it, so the
    // argument is accepted for signature compatibility and needs no retention.
    return result_t::pending();
}
}
