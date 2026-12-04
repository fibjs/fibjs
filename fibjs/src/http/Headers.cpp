/*
 * Headers.cpp
 *
 *  Created on: Jul 11, 2025
 *      Author: lion
 */

#include "object.h"
#include "Headers.h"

namespace fibjs {

result_t Headers_base::_new(obj_ptr<Headers_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new Headers();
    return result_t();
}

result_t Headers_base::_new(Union_Headers_init init, obj_ptr<Headers_base>& retVal, v8::Local<v8::Object> This)
{
    if (std::holds_alternative<v8::Local<v8::Array>>(init)) {
        retVal = new Headers();

        // an element of the sequence that is not a pair is a type error, the way
        // the DOM and node report it
        result_t hr = retVal->append(std::get<v8::Local<v8::Array>>(init));
        if (hr.is_bad_var_type())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Failed to construct 'Headers': sequence elements must be pairs.").with_result(result_t::type_mismatch());

        return hr;
    }

    if (std::holds_alternative<obj_ptr<Headers_base>>(init)) {
        obj_ptr<Headers> headers = new Headers();
        retVal = headers;
        return headers->init(std::get<obj_ptr<Headers_base>>(init).get());
    }

    retVal = new Headers();
    static_cast<Headers*>(retVal.get())->append(std::get<HeaderMap>(init));
    return result_t();
}

result_t Headers::get(exlib::string name, Union_get_ret& retVal)
{
    // the inherited form joins every value with ", " (Fetch semantics)
    Variant v;
    result_t hr = get(name, v);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = v.string();
    return result_t();
}

result_t Headers::first(exlib::string name, Union_first_ret& retVal)
{
    Variant v;
    result_t hr = HttpCollectionTmpl<Headers_base>::first(name, v);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = v.string();
    return result_t();
}

result_t Headers::getAll(exlib::string name, std::vector<exlib::string>& retVal)
{
    return HttpCollectionTmpl<Headers_base>::all(name, retVal);
}

result_t Headers::all(exlib::string name, Union_all_ret& retVal)
{
    if (!name.empty()) {
        std::vector<exlib::string> values;
        result_t hr = HttpCollectionTmpl<Headers_base>::all(name, values);
        if (hr.failed())
            return hr;

        retVal = std::move(values);
        return result_t();
    }

    HeaderMap map;
    result_t hr = HttpCollectionTmpl<Headers_base>::all(map);
    if (hr.failed())
        return hr;

    retVal = std::move(map);
    return result_t();
}

}
