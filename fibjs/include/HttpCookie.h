/*
 * HttpCookie.h
 *
 *  Created on: Aug 23, 2014
 *      Author: lion
 */

#pragma once

#include "ifs/HttpCookie.h"

#include <exlib/include/utils.h>
#include <mutex>

namespace fibjs {

class HttpCookie : public HttpCookie_base {
public:
    HttpCookie()
        : m_path("/")
        , m_httpOnly(false)
        , m_secure(false)
    {
    }

public:
    // HttpCookie_base
    virtual result_t parse(exlib::string header);
    virtual result_t parseRaw(exlib::string header);
    virtual result_t match(exlib::string url, bool& retVal);
    virtual result_t get_name(exlib::string& retVal);
    virtual result_t set_name(exlib::string newVal);
    virtual result_t get_value(exlib::string& retVal);
    virtual result_t set_value(exlib::string newVal);
    virtual result_t get_domain(exlib::string& retVal);
    virtual result_t set_domain(exlib::string newVal);
    virtual result_t get_path(exlib::string& retVal);
    virtual result_t set_path(exlib::string newVal);
    virtual result_t get_expires(date_t& retVal);
    virtual result_t set_expires(date_t newVal);
    virtual result_t get_httpOnly(bool& retVal);
    virtual result_t set_httpOnly(bool newVal);
    virtual result_t get_secure(bool& retVal);
    virtual result_t set_secure(bool newVal);

public:
    // object_base
    virtual result_t toString(exlib::string& retVal);

public:
    result_t fill(HttpCookieOptions* opts, bool bBase);

private:
    // Shared implementation of parse/parseRaw; bDecode=true keeps the round-trip
    // decoding semantics of the public parse and toString (historical, test-locked).
    result_t parse_ex(exlib::string header, bool bDecode);

private:
    exlib::string m_name;
    exlib::string m_value;
    exlib::string m_domain;
    exlib::string m_path;
    date_t m_expires;
    bool m_httpOnly;
    bool m_secure;
    // A response cookie object is shared with JS callers via get_cookies();
    // serialize field reads/writes against a worker thread serializing it in
    // HttpResponse::prepareHeaders().
    mutable exlib::spinlock m_lock;
};

} /* namespace fibjs */
