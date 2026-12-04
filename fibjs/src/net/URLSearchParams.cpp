/*
 * URLSearchParams.cpp
 *
 *  Created on: Jul 14, 2025
 *      Author: lion
 */

#include "object.h"
#include "URLSearchParams.h"
#include "ifs/encoding.h"
#include "StringBuffer.h"
#include <algorithm>

namespace fibjs {

result_t URLSearchParams_base::_new(obj_ptr<URLSearchParams_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new URLSearchParams();
    return result_t();
}

static result_t url_search_params_init_iterable(Variant init, obj_ptr<URLSearchParams_base>& retVal);

result_t URLSearchParams_base::_new(Union_URLSearchParams_init init, obj_ptr<URLSearchParams_base>& retVal, v8::Local<v8::Object> This)
{
    // a string is the query string itself; an object or an array of pairs
    // appends the given parameters; another container copies its pairs; any
    // other value goes through the iterable path
    if (std::holds_alternative<exlib::string>(init)) {
        exlib::string str = std::get<exlib::string>(init);
        obj_ptr<URLSearchParams> params = new URLSearchParams();
        retVal = params;
        const char* p = str.c_str();
        if (*p == '?')
            str = str.substr(1);
        return params->parse(str);
    }

    if (std::holds_alternative<ValueMap>(init)) {
        retVal = new URLSearchParams();
        return retVal->append(std::get<ValueMap>(init));
    }

    if (std::holds_alternative<v8::Local<v8::Array>>(init)) {
        retVal = new URLSearchParams();

        // an element of the sequence that is not a pair is a type error, the
        // way the DOM and node report it
        result_t hr = retVal->append(std::get<v8::Local<v8::Array>>(init));
        if (hr.is_bad_var_type())
            return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Failed to construct 'URLSearchParams': sequence elements must be pairs.");

        return hr;
    }

    if (std::holds_alternative<obj_ptr<URLSearchParams_base>>(init)) {
        obj_ptr<URLSearchParams> headers = new URLSearchParams();
        retVal = headers;
        return headers->init(std::get<obj_ptr<URLSearchParams_base>>(init).get());
    }

    return url_search_params_init_iterable(std::get<Variant>(init), retVal);
}

static result_t url_search_params_init_iterable(Variant init, obj_ptr<URLSearchParams_base>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    obj_ptr<URLSearchParams> params = new URLSearchParams();
    retVal = params;

    v8::Local<v8::Value> v = init;

    // WebIDL: a nullish init means "no parameters"; without this the value would
    // fall into the string fallback below and turn into a bogus
    // `undefined=`/`null=` parameter.
    if (v->IsNullOrUndefined())
        return result_t();

    // WebIDL: the init argument may be a sequence of pairs. Any JS iterable
    // (FormData, Map, Set, another URLSearchParams ...) is materialized through
    // Array.from and then consumed as [[name, value], ...].
    if (v->IsObject()) {
        v8::Local<v8::Object> o = v.As<v8::Object>();
        v8::Local<v8::Value> iterFn;

        if (o->Get(context, v8::Symbol::GetIterator(isolate->m_isolate)).ToLocal(&iterFn)
            && iterFn->IsFunction()) {
            v8::Local<v8::Value> arrCtor;

            if (context->Global()->Get(context, isolate->NewString("Array")).ToLocal(&arrCtor)
                && arrCtor->IsObject()) {
                v8::Local<v8::Value> fromFn;

                if (arrCtor.As<v8::Object>()->Get(context, isolate->NewString("from")).ToLocal(&fromFn)
                    && fromFn->IsFunction()) {
                    v8::Local<v8::Value> argv[] = { v };
                    v8::Local<v8::Value> entries;

                    if (!fromFn.As<v8::Function>()->Call(context, arrCtor, 1, argv).ToLocal(&entries))
                        return result_t(CALL_E_JAVASCRIPT);

                    if (entries->IsArray()) {
                        result_t hr = params->append(entries.As<v8::Array>());
                        if (hr.is_bad_var_type())
                            return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Failed to construct 'URLSearchParams': sequence elements must be pairs.");
                        return hr;
                    }
                }
            }
        }
    }

    // Fallback: treat the value as a query string (historical loose conversion).
    exlib::string str;
    init.toString(str);
    if (!str.empty() && str[0] == '?')
        str = str.substr(1);
    return params->parse(str);
}

result_t URLSearchParams::get_size(int32_t& retVal)
{
    // WHATWG URL: the number of name-value pairs, duplicates included
    retVal = (int32_t)m_map.size();
    return result_t();
}

result_t URLSearchParams::toString(exlib::string& retVal)
{
    StringBuffer bufs;

    for (size_t i = 0; i < m_map.size(); i++) {
        if (i > 0)
            bufs.append("&");

        pair& _pair = m_map[i];

        exlib::string encodedKey, encodedValue;
        encoding_base::encodeURIComponent(_pair.first, true, encodedKey);
        encoding_base::encodeURIComponent(_pair.second.string(), true, encodedValue);

        bufs.append(encodedKey);
        bufs.append("=");
        bufs.append(encodedValue);
    }

    retVal = bufs.str();
    return result_t();
}

result_t URLSearchParams::has(exlib::string name, v8::Local<v8::Value> value, bool& retVal)
{
    if (value.IsEmpty() || value->IsUndefined())
        return HttpCollectionTmpl<URLSearchParams_base, true>::has(name, retVal);

    exlib::string expected = Isolate::current()->toString(value);

    retVal = false;
    for (size_t i = 0; i < m_map.size(); i++) {
        pair& entry = m_map[i];

        if (entry.first == name && entry.second.string() == expected) {
            retVal = true;
            break;
        }
    }

    return result_t();
}

result_t URLSearchParams::_delete(exlib::string name, v8::Local<v8::Value> value)
{
    if (value.IsEmpty() || value->IsUndefined())
        return HttpCollectionTmpl<URLSearchParams_base, true>::_delete(name);

    exlib::string expected = Isolate::current()->toString(value);

    auto it = std::remove_if(m_map.begin(), m_map.end(),
        [&name, &expected](const pair& entry) {
            return entry.first == name && entry.second.string() == expected;
        });
    m_map.erase(it, m_map.end());
    return result_t();
}

result_t URLSearchParams::get(exlib::string name, Union_get_ret& retVal)
{
    Variant v;
    result_t hr = first(name, v);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = v.string();
    return result_t();
}

result_t URLSearchParams::first(exlib::string name, Union_first_ret& retVal)
{
    Variant v;
    result_t hr = HttpCollectionTmpl<URLSearchParams_base, true>::first(name, v);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = v.string();
    return result_t();
}

result_t URLSearchParams::getAll(exlib::string name, std::vector<exlib::string>& retVal)
{
    return HttpCollectionTmpl<URLSearchParams_base, true>::all(name, retVal);
}

result_t URLSearchParams::all(exlib::string name, Union_all_ret& retVal)
{
    if (!name.empty()) {
        std::vector<exlib::string> values;
        result_t hr = HttpCollectionTmpl<URLSearchParams_base, true>::all(name, values);
        if (hr.failed())
            return hr;

        retVal = std::move(values);
        return result_t();
    }

    HeaderMap map;
    result_t hr = HttpCollectionTmpl<URLSearchParams_base, true>::all(map);
    if (hr.failed())
        return hr;

    retVal = std::move(map);
    return result_t();
}

}
