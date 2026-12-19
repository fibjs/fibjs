/*
 * HttpCookie.cpp
 *
 *  Created on: Aug 23, 2014
 *      Author: lion
 */

#include "object.h"
#include "HttpCookie.h"
#include "parse.h"
#include "Url.h"

#include <cmath>
#include <cctype>
#include <cstdlib>

namespace fibjs {

static date_t cookie_option_expires(const std::variant<date_t, exlib::string, double>& value)
{
    if (std::holds_alternative<date_t>(value))
        return std::get<date_t>(value);
    if (std::holds_alternative<exlib::string>(value)) {
        const exlib::string& str = std::get<exlib::string>(value);
        const char* start = str.c_str();
        while (*start && std::isspace((unsigned char)*start))
            start++;
        if (*start == '\0')
            return date_t(0);

        char* end = NULL;
        double n = std::strtod(start, &end);
        if (end == start)
            return date_t();
        while (std::isspace((unsigned char)*end))
            end++;
        return *end == '\0' ? date_t(n) : date_t();
    }
    return date_t(std::get<double>(value));
}

result_t HttpCookie_base::_new(HttpCookieOptions* opts,
    obj_ptr<HttpCookie_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<HttpCookie> cookie = new HttpCookie();
    result_t hr = cookie->fill(opts, true);
    if (hr.failed())
        return hr;

    retVal = cookie;
    return result_t();
}

result_t HttpCookie_base::_new(exlib::string name, exlib::string value,
    HttpCookieOptions* opts,
    obj_ptr<HttpCookie_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<HttpCookie> cookie = new HttpCookie();

    cookie->set_name(name);
    cookie->set_value(value);

    result_t hr = cookie->fill(opts, false);
    if (hr.failed())
        return hr;

    retVal = cookie;
    return result_t();
}

// Public API: parse a cookie string with URL-decoding of name/value, keeping
// the round-trip semantics with toString() (historical, test-locked).
// Note: for raw remote Set-Cookie values use parseRaw (no decoding).
result_t HttpCookie::parse(exlib::string header)
{
    return parse_ex(header, true);
}

result_t HttpCookie::parseRaw(exlib::string header)
{
    return parse_ex(header, false);
}

result_t HttpCookie::parse_ex(exlib::string header, bool bDecode)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    _parser p(header);
    exlib::string key, value;
    exlib::string tmp;

    p.skipSpace();
    p.getWord(tmp, '=');
    if (!p.want('=') || tmp.empty())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpCookie: bad cookie format.");
    if (bDecode)
        Url::decodeURI(tmp, m_name);
    else
        m_name = tmp;

    p.getWord(tmp, ';');
    if (bDecode)
        Url::decodeURI(tmp, m_value);
    else
        m_value = tmp;

    while (p.want(';')) {
        p.skipSpace();
        p.getWord(key, ';', '=');

        if (p.want('=')) {
            p.getString(value, ';');

            if (!qstricmp(key.c_str(), "expires"))
                m_expires.parse(value);
            else if (!qstricmp(key.c_str(), "domain"))
                m_domain = value;
            else if (!qstricmp(key.c_str(), "path"))
                m_path = value;
        } else {
            if (!qstricmp(key.c_str(), "secure"))
                m_secure = true;
            else if (!qstricmp(key.c_str(), "HttpOnly"))
                m_httpOnly = true;
        }
    }

    return result_t();
}

result_t HttpCookie::fill(HttpCookieOptions* opts, bool bBase)
{
    if (opts == nullptr)
        return result_t();

    std::lock_guard<exlib::spinlock> lock(m_lock);

    if (bBase) {
        if (opts->name)
            m_name = *opts->name;
        if (opts->value)
            m_value = *opts->value;
    }

    if (opts->expires)
        m_expires = cookie_option_expires(*opts->expires);
    if (opts->domain)
        m_domain = *opts->domain;
    if (opts->path)
        m_path = *opts->path;
    if (opts->secure)
        m_secure = *opts->secure;
    if (opts->httpOnly)
        m_httpOnly = *opts->httpOnly;

    return result_t();
}

result_t HttpCookie::match(exlib::string url, bool& retVal)
{
    obj_ptr<Url> u = new Url();

    result_t hr = u->parse(url);
    if (hr.failed())
        return hr;

    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = false;

    if (!m_domain.empty()) {
        const char *p1, *p2;
        size_t sz = m_domain.length();

        p1 = m_domain.c_str();
        exlib::string hostname = u->hostname();
        p2 = hostname.c_str();

        while (*p1 == '.') {
            p1++;
            sz--;
        }

        if (*p1) {
            if (qstricmp(p1, "localhost", 9) && !qstrchr(p1, '.'))
                return result_t();

            if (sz > hostname.length())
                return result_t();

            if (sz == hostname.length()) {
                if (qstrcmp(p1, p2))
                    return result_t();
            } else {
                p2 += hostname.length() - sz - 1;
                if (*p2 != '.' || qstrcmp(p1, p2 + 1))
                    return result_t();
            }
        }
    }

    if (!m_path.empty()) {
        const char *p1, *p2;
        size_t sz = m_path.length();

        p1 = m_path.c_str();
        exlib::string pathname = u->pathname();
        p2 = pathname.c_str();

        while (sz && p1[sz - 1] == '/')
            sz--;

        if (sz) {
            if (sz > pathname.length())
                return result_t();

            if (sz == pathname.length()) {
                if (qstrcmp(p1, p2, (int32_t)sz))
                    return result_t();
            } else if (p2[sz] != '/' || qstrcmp(p1, p2, (int32_t)sz))
                return result_t();
        }
    }

    retVal = true;

    return result_t();
}

result_t HttpCookie::get_name(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = m_name;
    return result_t();
}

result_t HttpCookie::set_name(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_name = newVal;
    return result_t();
}

result_t HttpCookie::get_value(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = m_value;
    return result_t();
}

result_t HttpCookie::set_value(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_value = newVal;
    return result_t();
}

result_t HttpCookie::get_domain(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = m_domain;
    return result_t();
}

result_t HttpCookie::set_domain(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_domain = newVal;
    return result_t();
}

result_t HttpCookie::get_path(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = m_path;
    return result_t();
}

result_t HttpCookie::set_path(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_path = newVal;
    return result_t();
}

result_t HttpCookie::get_expires(date_t& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = m_expires;
    return result_t();
}

result_t HttpCookie::set_expires(date_t newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_expires = newVal;
    return result_t();
}

result_t HttpCookie::get_httpOnly(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = m_httpOnly;
    return result_t();
}

result_t HttpCookie::set_httpOnly(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_httpOnly = newVal;
    return result_t();
}

result_t HttpCookie::get_secure(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    retVal = m_secure;
    return result_t();
}

result_t HttpCookie::set_secure(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_secure = newVal;
    return result_t();
}

static const char* CookieNameTable = " ! #$%&'()*+ -./0123456789: < >?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[ ]^_`abcdefghijklmnopqrstuvwxyz{|}~ ";
static const char* CookieTable = " ! #$%&'()*+ -./0123456789: <=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[ ]^_`abcdefghijklmnopqrstuvwxyz{|}~ ";

result_t HttpCookie::toString(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    exlib::string str;
    exlib::string tmp;

    Url::encodeURI(m_name, tmp, CookieNameTable);
    str = tmp;
    str += '=';

    Url::encodeURI(m_value, tmp, CookieTable);
    str.append(tmp);

    if (!m_expires.empty()) {
        m_expires.toGMTString(tmp);

        str.append("; expires=", 10);
        str.append(tmp);
    }

    if (!m_domain.empty()) {
        str.append("; domain=", 9);
        str.append(m_domain);
    }

    if (!m_path.empty()) {
        str.append("; path=", 7);
        str.append(m_path);
    }

    if (m_secure)
        str.append("; secure", 8);

    if (m_httpOnly)
        str.append("; HttpOnly", 10);

    retVal = str;
    return result_t();
}
}
