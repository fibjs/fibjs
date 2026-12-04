/*
 * URLSearchParams.h
 *
 *  Created on: Jul 14, 2025
 *      Author: lion
 */

#pragma once

#include "ifs/URLSearchParams.h"
#include "HttpCollectionTmpl.h"

namespace fibjs {

class URLSearchParams : public HttpCollectionTmpl<URLSearchParams_base, true> {
public:
    URLSearchParams()
        : HttpCollectionTmpl<URLSearchParams_base, true>(true, true, false)
    {
    }

public:
    result_t get_size(int32_t& retVal);
    result_t toString(exlib::string& retVal);
    result_t has(exlib::string name, v8::Local<v8::Value> value, bool& retVal);
    result_t _delete(exlib::string name, v8::Local<v8::Value> value);

    // The typed forms of the inherited HttpCollection members (the IDL
    // re-declares them): the container stores strings, so the value members
    // need no Variant round trip and the map form is a HeaderMap. The typed
    // overloads hide the inherited ones by name, so they are pulled back in for
    // the internal callers that still use the Variant forms.
    using HttpCollectionTmpl<URLSearchParams_base, true>::first;
    using HttpCollectionTmpl<URLSearchParams_base, true>::getAll;
    using HttpCollectionTmpl<URLSearchParams_base, true>::all;

    result_t get(exlib::string name, Union_get_ret& retVal);
    result_t first(exlib::string name, Union_first_ret& retVal);
    result_t getAll(exlib::string name, std::vector<exlib::string>& retVal);
    result_t all(exlib::string name, Union_all_ret& retVal);

public:
    result_t init(URLSearchParams_base* init)
    {
        URLSearchParams* _init = static_cast<URLSearchParams*>(init);
        m_map.insert(m_map.end(), _init->m_map.begin(), _init->m_map.end());

        return result_t();
    }
};

}
