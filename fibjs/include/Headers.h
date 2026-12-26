/*
 * Headers.h
 *
 *  Created on: Jul 11, 2025
 *      Author: lion
 */

#pragma once

#include "ifs/Headers.h"
#include "HeaderMapUtil.h"
#include "HttpCollectionTmpl.h"

namespace fibjs {

class Headers : public HttpCollectionTmpl<Headers_base, false, true> {
public:
    using base_type = HttpCollectionTmpl<Headers_base, false, true>;

    Headers()
        : base_type(true)
    {
        // Fetch API spec: header names must always be stored lowercase
        m_lowercase_keys = true;
    }

    // append(HeaderMap&) below hides the base overloads; keep them visible for
    // append_string() and callers that pass a single name.
    using base_type::append;
    using base_type::set;

public:
    // The typed forms of the inherited HttpCollection members (Headers
    // re-declares them in the IDL): the container stores strings, so the value
    // members need no Variant round trip and the map form is a HeaderMap. The
    // typed overloads hide the inherited ones by name, so they are pulled back
    // in for the internal callers that still use the Variant forms.
    using base_type::first;
    using base_type::getAll;
    using base_type::all;

    result_t get(exlib::string name, exlib::string& retVal);
    result_t first(exlib::string name, exlib::string& retVal);
    result_t getAll(exlib::string name, std::vector<exlib::string>& retVal);
    result_t all(exlib::string name, Union_all_ret& retVal);

public:
    result_t get(exlib::string name, Variant& retVal)
    {
        if (name.empty())
            return result_t::invalid_arg();

        exlib::string result;
        bool found = false;

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];

            if (!qstricmp(_pair.first.c_str(), name.c_str())) {
                if (found)
                    result += ", ";

                exlib::string s;
                _pair.second.toString(s);
                result += s;

                found = true;
            }
        }

        if (!found)
            return result_t::return_null();

        retVal = result;
        return result_t();
    }

    result_t init(Headers_base* init)
    {
        Headers* _init = static_cast<Headers*>(init);
        std::vector<pair> snapshot = _init->map_snapshot();

        lock_t guard(m_lock);
        m_map.insert(m_map.end(), snapshot.begin(), snapshot.end());

        return result_t();
    }

    // Typed IDL HeaderMap input. Values are converted by the same rules as the
    // single-name append: an array appends one line per element and a scalar is
    // stored as its string form (the map holds no arbitrary JS value).
    result_t append(HeaderMap& map)
    {
        result_t hr;

        for_each_header_value(map, [&](const exlib::string& name, const exlib::string& value) {
            if (hr.ok())
                hr = append_pair(name, value);
        });

        return hr;
    }

    result_t set(HeaderMap& map)
    {
        for (auto& item : map)
            remove(item.first);
        return append(map);
    }

    // Deep copy for the cross-thread send/parse boundary: stored casing,
    // order, repeated values and the lowercase policy are preserved, and the
    // result no longer shares mutable state with this collection.
    obj_ptr<Headers> clone_snapshot() const
    {
        obj_ptr<Headers> copied = new Headers();
        lock_t guard(m_lock);
        copied->m_map = m_map;
        copied->m_string_only = m_string_only;
        copied->m_lowercase_keys = m_lowercase_keys;
        copied->m_sorted = m_sorted;
        copied->m_allow_empty_name = m_allow_empty_name;
        copied->m_sort_on_iterate = m_sort_on_iterate;
        return copied;
    }

public:
    void append_string(const char* name, int32_t szName, const char* value, int32_t szValue)
    {
        append_pair(exlib::string(name, szName), exlib::string(value, szValue));
    }

    result_t first_string(exlib::string name, exlib::string& retVal)
    {
        Variant v;
        result_t ret = first(name, v);
        if (ret.has_value()) {
            v.toString(retVal);
        }
        return ret;
    }

public:
    size_t size()
    {
        size_t sz = 0;

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];
            exlib::string& n = _pair.first;

            // skip headers managed by HttpMessage::getData
            if (is_managed_header(n))
                continue;

            sz += n.length() + _pair.second.stringRef().length() + 4;
        }

        return sz;
    }

    void cp(char* buf, size_t sz, size_t& pos, const char* str, size_t szStr)
    {
        buf += pos;

        pos += szStr;
        if (pos > sz) {
            szStr -= pos - sz;
            pos = sz;
        }

        memcpy(buf, str, szStr);
    }

    // Copy one stored value into the wire buffer, replacing the characters that
    // would break the header block. The common case is a plain memcpy.
    static void cp_sanitized(char* buf, size_t sz, size_t& pos, const exlib::string& str)
    {
        size_t len = str.length();

        if (pos >= sz)
            return;
        if (pos + len > sz)
            len = sz - pos;

        const char* src = str.c_str();
        char* dst = buf + pos;

        for (size_t j = 0; j < len; j++) {
            char c = src[j];
            dst[j] = (c == '\r' || c == '\n' || c == '\0') ? ' ' : c;
        }

        pos += len;
    }

    static bool is_managed_header(const exlib::string& n)
    {
        size_t len = n.length();

        // skip headers managed by HttpMessage::getData
        return (len == 14 && !qstricmp(n.c_str(), "content-length"))
            || (len == 10 && !qstricmp(n.c_str(), "connection"));
    }

    size_t getData(char* buf, size_t sz)
    {
        size_t pos = 0;

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];
            exlib::string& n = _pair.first;

            if (is_managed_header(n))
                continue;

            // The public setters reject these characters; sanitize here as a
            // last line of defence for values assembled through internal paths.
            cp_sanitized(buf, sz, pos, n);
            cp(buf, sz, pos, ": ", 2);
            cp_sanitized(buf, sz, pos, _pair.second.stringRef());
            cp(buf, sz, pos, "\r\n", 2);
        }

        return pos;
    }
};

}
