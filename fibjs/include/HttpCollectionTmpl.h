/*
 * HttpCollectionTmpl.h
 *
 *  Created on: Jul 11, 2025
 *      Author: lion
 */

#pragma once

#include "utils.h"
#include <memory>
#include <vector>
#include <set>
#include <utility>
#include <variant>
#include "Iterator.h"
#include "ifs/MapTypes.h"

namespace fibjs {

// Headers is shared between the JS isolate thread (live mutations) and the
// send/parse worker fibers (snapshot clones). Other collections are
// single-threaded, so only the synchronized instantiation installs a real
// lock; the no-op specialization folds away to nothing.
template <bool enabled>
class HttpCollectionLock;

template <>
class HttpCollectionLock<false> {
public:
    explicit HttpCollectionLock(exlib::spinlock&) {}
};

template <>
class HttpCollectionLock<true> {
public:
    explicit HttpCollectionLock(exlib::spinlock& lock)
        : m_lock(lock)
    {
        m_lock.lock();
    }

    ~HttpCollectionLock()
    {
        m_lock.unlock();
    }

    HttpCollectionLock(const HttpCollectionLock&) = delete;
    HttpCollectionLock& operator=(const HttpCollectionLock&) = delete;

private:
    exlib::spinlock& m_lock;
};

template <typename BaseType, bool case_sensitive = false, bool synchronized = false>
class HttpCollectionTmpl : public BaseType {
protected:
    using lock_t = HttpCollectionLock<synchronized>;

public:
    using pair = std::pair<exlib::string, Variant>;

public:
    HttpCollectionTmpl(bool string_only, bool allow_empty_name = false, bool sort_on_iterate = true)
        : m_string_only(string_only)
        , m_lowercase_keys(false)
        , m_sorted(true)
        , m_allow_empty_name(allow_empty_name)
        , m_sort_on_iterate(sort_on_iterate)
    {
        m_map.reserve(16); // reserve space instead of resize
    }

public:
    // HttpCollection_base

    result_t clear()
    {
        lock_t guard(m_lock);
        m_map.clear();
        return result_t();
    }

    result_t first(exlib::string name, Variant& retVal)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];

            if (!cmp_key(_pair.first.c_str(), name.c_str())) {
                retVal = _pair.second;
                return result_t();
            }
        }

        return result_t::return_null();
    }

    result_t get(exlib::string name, Variant& retVal)
    {
        return first(name, retVal);
    }

    result_t all(exlib::string name, obj_ptr<NObject>& retVal)
    {
        if (!name.empty()) {
            obj_ptr<NArray> list;

            all(name, list);
            retVal = list;
        } else
            all(retVal);

        return result_t();
    }

    result_t getAll(exlib::string name, obj_ptr<NArray>& retVal)
    {
        return all(name, retVal);
    }

    result_t getSetCookie(std::vector<exlib::string>& retVal)
    {
        exlib::string str;

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];

            if (!cmp_key(_pair.first.c_str(), "set-cookie")) {
                _pair.second.toString(str);
                retVal.push_back(str);
            }
        }

        return result_t();
    }

    // an array appends every element in order, any other value appends a single
    // entry rendered by the WebIDL DOMString conversion
    result_t append(exlib::string name, typename BaseType::Union_append_value value)
    {
        if (std::holds_alternative<v8::Local<v8::Array>>(value))
            return append_values(name, std::get<v8::Local<v8::Array>>(value));

        return append_variant(std::move(name), std::get<Variant>(std::move(value)));
    }

    // The single-value entry point, and the hook a concrete container uses to
    // keep a value of its own (FormData stores Blob/File entries).
    virtual result_t append_variant(exlib::string name, Variant v)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        if (m_string_only && v.type() != Variant::VT_String) {
            exlib::string s;
            v.toString(s);
            v = std::move(s);
        }

        lock_t guard(m_lock);
        normalize_key(name);
        m_map.emplace_back(std::move(name), std::move(v));
        m_sorted = false;
        return result_t();
    }

    // Fast path for callers that already hold validated strings: the value is
    // moved into the line instead of being converted through a Variant. Used
    // by the HTTP message header setters and by the wire parser.
    result_t append_pair(exlib::string name, exlib::string value)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        lock_t guard(m_lock);
        normalize_key(name);
        m_map.emplace_back(std::move(name), Variant(std::move(value)));
        m_sorted = false;
        return result_t();
    }

    result_t set_pair(exlib::string name, exlib::string value)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        lock_t guard(m_lock);
        normalize_key(name);
        remove_key(name);
        m_map.emplace_back(std::move(name), Variant(std::move(value)));
        m_sorted = false;
        return result_t();
    }

    result_t append(ValueMap& map)
    {
        for (auto& item : map) {
            result_t hr;
            if (item.second->IsArray())
                hr = append_values(item.first, item.second.As<v8::Array>());
            else
                hr = append_variant(item.first, Variant(item.second));

            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    // the array form of append(): every element is appended in order
    result_t append_values(exlib::string name, v8::Local<v8::Array> values)
    {
        v8::Local<v8::Context> context;
        if (!values->GetCreationContext().ToLocal(&context))
            context = Isolate::current(values)->context();

        int32_t len = values->Length();
        int32_t i;

        for (i = 0; i < len; i++) {
            result_t hr = append_variant(name, (Variant)JSValue(values->Get(context, i)));
            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    result_t append(v8::Local<v8::Array> entries)
    {
        Isolate* isolate = Isolate::current(entries);
        v8::Local<v8::Context> context = isolate->context();
        int32_t len = entries->Length();
        int32_t i;

        for (i = 0; i < len; i++) {
            v8::Local<v8::Value> entry;
            if (!entries->Get(context, i).ToLocal(&entry))
                return result_t(CALL_E_JAVASCRIPT);
            if (!entry->IsArray())
                return result_t::bad_vartype();

            v8::Local<v8::Array> pair = entry.As<v8::Array>();
            if (pair->Length() != 2)
                return result_t::bad_vartype();

            v8::Local<v8::Value> keyValue;
            if (!pair->Get(context, 0).ToLocal(&keyValue))
                return result_t(CALL_E_JAVASCRIPT);
            exlib::string key = isolate->toString(keyValue);

            v8::Local<v8::Value> pairValue;
            if (!pair->Get(context, 1).ToLocal(&pairValue))
                return result_t(CALL_E_JAVASCRIPT);
            Variant value = (Variant)pairValue;

            result_t hr = append_variant(key, value);
            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    // an array sets every element in order, any other value sets a single
    // entry rendered by the WebIDL DOMString conversion
    result_t set(exlib::string name, typename BaseType::Union_set_value value)
    {
        if (std::holds_alternative<v8::Local<v8::Array>>(value))
            return set_values(name, std::get<v8::Local<v8::Array>>(value));

        return set_variant(std::move(name), std::get<Variant>(std::move(value)));
    }

    // the single-value entry point used by set(), the map form and the index
    // setter
    result_t set_variant(exlib::string name, Variant v)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        remove(name);
        return append_variant(std::move(name), std::move(v));
    }

    result_t set(ValueMap& map)
    {
        for (auto& item : map) {
            result_t hr;
            if (item.second->IsArray())
                hr = set_values(item.first, item.second.As<v8::Array>());
            else
                hr = set_variant(item.first, Variant(item.second));

            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    result_t has(exlib::string name, bool& retVal)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        retVal = false;
        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++)
            if (!cmp_key(m_map[i].first.c_str(), name.c_str())) {
                retVal = true;
                break;
            }

        return result_t();
    }

    // the array form of set(): the key is replaced by every element in order
    result_t set_values(exlib::string name, v8::Local<v8::Array> values)
    {
        v8::Local<v8::Context> context;
        if (!values->GetCreationContext().ToLocal(&context))
            context = Isolate::current(values)->context();

        int32_t len = values->Length();
        int32_t i;

        remove(name);
        for (i = 0; i < len; i++) {
            result_t hr = append_variant(name, (Variant)JSValue(values->Get(context, i)));
            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    result_t remove(exlib::string name)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        lock_t guard(m_lock);
        remove_key(name);
        return result_t();
    }

    result_t _delete(exlib::string name)
    {
        if (name.empty() && !m_allow_empty_name)
            return result_t::invalid_arg();

        return remove(name);
    }

    result_t sort()
    {
        lock_t guard(m_lock);
        if (!m_sorted) {
            std::stable_sort(m_map.begin(), m_map.end(), [](const pair& a, const pair& b) {
                return a.first < b.first;
            });
            m_sorted = true;
        }

        return result_t();
    }

    result_t forEach(v8::Local<v8::Function> callback)
    {
        return forEach(callback, BaseType::wrap());
    }

    result_t forEach(v8::Local<v8::Function> callback, v8::Local<v8::Value> thisArg)
    {
        Isolate* isolate = Isolate::current();
        v8::Local<v8::Context> context = isolate->context();

        if (m_sort_on_iterate)
            sort();

        std::vector<pair> snapshot;
        const std::vector<pair>& map = read_map(snapshot);
        for (size_t i = 0; i < map.size(); i++) {
            const pair& _pair = map[i];
            v8::Local<v8::Value> key = isolate->NewString(_pair.first);
            v8::Local<v8::Value> value = _pair.second;

            v8::Local<v8::Value> argv[] = { value, key, thisArg };
            v8::Local<v8::Value> result = callback->Call(context, thisArg, 3, argv).FromMaybe(v8::Local<v8::Value>());
            if (result.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);
        }

        return result_t();
    }

    result_t keys(obj_ptr<Iterator_base>& retVal)
    {
        return make_iterator(retVal, [](const pair& p) -> Variant {
            return p.first;
        });
    }

    result_t values(obj_ptr<Iterator_base>& retVal)
    {
        return make_iterator(retVal, [](const pair& p) -> Variant {
            return p.second;
        });
    }

    result_t entries(obj_ptr<Iterator_base>& retVal)
    {
        return make_iterator(retVal, [](const pair& p) -> Variant {
            obj_ptr<NArray> array = new NArray();

            array->append(p.first);
            array->append(p.second);
            return array;
        });
    }

    result_t _named_getter(exlib::string property, Variant& retVal)
    {
        int32_t n = 0;
        Variant v;
        v8::Local<v8::Array> a;
        Isolate* isolate = Isolate::current();
        v8::Local<v8::Context> context = isolate->context();

        std::vector<pair> snapshot;
        const std::vector<pair>& map = read_map(snapshot);
        for (size_t i = 0; i < map.size(); i++) {
            const pair& _pair = map[i];

            if (!cmp_key(_pair.first.c_str(), property.c_str())) {
                if (n == 0) {
                    v = _pair.second;
                    n = 1;
                } else {
                    if (n == 1) {
                        a = v8::Array::New(isolate->m_isolate);
                        a->Set(context, 0, v).IsJust();
                        v = a;
                    }

                    Variant t = _pair.second;
                    a->Set(context, n++, t).IsJust();
                }
            }
        }

        if (n > 0) {
            retVal = v;
            return result_t();
        }

        return result_t::return_null();
    }

    result_t _named_enumerator(v8::Local<v8::Array>& retVal)
    {
        std::set<exlib::string> name_set;
        Isolate* isolate = Isolate::current();
        v8::Local<v8::Context> context = isolate->context();

        std::vector<pair> snapshot;
        const std::vector<pair>& map = read_map(snapshot);
        retVal = v8::Array::New(isolate->m_isolate);
        for (size_t i = 0, n = 0; i < map.size(); i++) {
            const exlib::string& name = map[i].first;
            if (name_set.insert(name).second)
                retVal->Set(context, n++, isolate->NewString(name)).IsJust();
        }

        return result_t();
    }

    result_t _named_setter(exlib::string property, Variant newVal)
    {
        return set_variant(property, newVal);
    }

    result_t _named_deleter(exlib::string property,
        v8::Local<v8::Boolean>& retVal)
    {
        size_t before, after;
        {
            lock_t guard(m_lock);
            before = m_map.size();
            if (!(property.empty() && !m_allow_empty_name))
                remove_key(property);
            after = m_map.size();
        }

        retVal = v8::Boolean::New(Isolate::current()->m_isolate, before > after);
        return result_t();
    }

    result_t symbol_iterator(obj_ptr<Iterator_base>& retVal)
    {
        return entries(retVal);
    }

public:
    result_t all(exlib::string name, obj_ptr<NArray>& retVal)
    {
        obj_ptr<NArray> list = new NArray();

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];

            if (!cmp_key(_pair.first.c_str(), name.c_str()))
                list->append(_pair.second);
        }

        retVal = list;
        return result_t();
    }

    // The typed form of the array result above: the union return of allHeader()
    // carries String[], so the values are stringified once instead of an NArray
    // being built and converted afterwards.
    result_t all(exlib::string name, std::vector<exlib::string>& retVal)
    {
        exlib::string value;

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];

            if (!cmp_key(_pair.first.c_str(), name.c_str())) {
                _pair.second.toString(value);
                retVal.push_back(value);
            }
        }

        return result_t();
    }

    result_t all(obj_ptr<NObject>& retVal)
    {
        obj_ptr<NObject> map = new NObject();

        map->enable_multi_value();

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];
            map->add(_pair.first, _pair.second);
        }

        retVal = map;
        return result_t();
    }

    // The whole container as the typed header map: a name that appears once is
    // a String, a repeated name is a String[]. It is the map form of all('')
    // for the string-only collections (Headers and URLSearchParams re-declare
    // all() with it) and the same shape HttpMessage::getHeaders() returns.
    result_t all(HeaderMap& retVal)
    {
        HeaderMap map;

        lock_t guard(m_lock);
        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];
            exlib::string value = _pair.second.string();
            HeaderMapValue* existing = map.find(_pair.first);

            if (!existing)
                map.set(_pair.first, HeaderMapValue(value));
            else if (auto existing_values = std::get_if<std::vector<exlib::string>>(existing))
                existing_values->push_back(value);
            else {
                std::vector<exlib::string> values;
                values.push_back(std::get<exlib::string>(*existing));
                values.push_back(value);
                *existing = std::move(values);
            }
        }

        retVal = std::move(map);
        return result_t();
    }

    virtual result_t toJSON(exlib::string key, v8::Local<v8::Value>& retVal)
    {
        // Serialize the container entries only. The default object_base::toJSON
        // copies every enumerable property, which would also pick up class
        // getters such as URLSearchParams.size.
        Isolate* isolate = Isolate::current();
        v8::Local<v8::Context> context = isolate->context();
        v8::Local<v8::Object> o = v8::Object::New(isolate->m_isolate);

        std::vector<pair> snapshot;
        const std::vector<pair>& map = read_map(snapshot);
        for (size_t i = 0; i < map.size(); i++) {
            const pair& _pair = map[i];
            v8::Local<v8::Name> name = isolate->NewString(_pair.first);

            JSValue existing = o->Get(context, name);
            if (existing.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            v8::Local<v8::Value> value = _pair.second;

            if (existing->IsUndefined()) {
                o->Set(context, name, value).IsJust();
            } else if (existing->IsArray()) {
                v8::Local<v8::Array> arr = existing.As<v8::Array>();
                arr->Set(context, arr->Length(), value).IsJust();
            } else {
                v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate, 2);
                arr->Set(context, 0, existing).IsJust();
                arr->Set(context, 1, value).IsJust();
                o->Set(context, name, arr).IsJust();
            }
        }

        retVal = o;
        return result_t();
    }

public:
    inline static void decodeURI(const char* url, ssize_t sz, exlib::string& retVal, bool space = false)
    {
        if (sz < 0)
            sz = qstrlen(url);

        if (sz == 0) {
            retVal.resize(0);
            return;
        }

        ssize_t len, l;
        const char* src;
        unsigned char ch;
        char* bstr;
        exlib::string str;

        for (len = 0, src = url, l = sz; l > 0; src++, len++, l--) {
            ch = (unsigned char)*src;
            if (ch == '%' && l > 2 && qisxdigit(src[1]) && qisxdigit(src[2])) {
                src += 2;
                l -= 2;
            } else if ((ch == '%' || ch == '\\') && l > 5
                && (src[1] == 'u' || src[1] == 'U') && qisxdigit(src[2])
                && qisxdigit(src[3]) && qisxdigit(src[4]) && qisxdigit(src[5])) {
                char16_t wch = (qhex(src[2]) << 12) + (qhex(src[3]) << 8)
                    + (qhex(src[4]) << 4) + qhex(src[5]);

                len += utf8_strlen(&wch, 1) - 1;

                src += 5;
                l -= 5;
            }
        }

        str.resize(len);
        bstr = str.data();

        for (len = 0, src = url, l = sz; l > 0; src++, len++, l--) {
            ch = (unsigned char)*src;

            if (ch == '%' && l > 2 && qisxdigit(src[1]) && qisxdigit(src[2])) {
                *bstr++ = (qhex(src[1]) << 4) + qhex(src[2]);
                src += 2;
                l -= 2;
            } else if ((ch == '%' || ch == '\\') && l > 5
                && (src[1] == 'u' || src[1] == 'U') && qisxdigit(src[2])
                && qisxdigit(src[3]) && qisxdigit(src[4]) && qisxdigit(src[5])) {
                char16_t wch = (qhex(src[2]) << 12) + (qhex(src[3]) << 8)
                    + (qhex(src[4]) << 4) + qhex(src[5]);

                bstr += utf_convert(&wch, 1, bstr, 5);

                src += 5;
                l -= 5;
            } else if (space && ch == '+')
                *bstr++ = ' ';
            else
                *bstr++ = ch;
        }

        retVal = str;
    }

    inline static void decodeURI(exlib::string url, exlib::string& retVal, bool space = false)
    {
        decodeURI(url.c_str(), url.length(), retVal, space);
    }

    inline static void encodeURI(const char* url, ssize_t sz, exlib::string& retVal,
        const char* tab)
    {
        static const char* hex = "0123456789ABCDEF";

        if (sz < 0)
            sz = qstrlen(url);

        if (sz == 0) {
            retVal.resize(0);
            return;
        }

        ssize_t len, l;
        const char* src;
        unsigned char ch;
        char* bstr;
        exlib::string str;

        for (len = 0, src = url, l = sz; l > 0; len++, l--) {
            ch = (unsigned char)*src++;
            if (ch < 0x20 || ch >= 0x80 || tab[ch - 0x20] == ' ')
                len += 2;
        }

        str.resize(len);
        bstr = str.data();

        for (src = url, l = sz; l > 0; l--) {
            ch = (unsigned char)*src++;
            if (ch >= 0x20 && ch < 0x80 && tab[ch - 0x20] != ' ')
                *bstr++ = ch;
            else {
                *bstr++ = '%';

                *bstr++ = hex[(ch >> 4) & 15];
                *bstr++ = hex[ch & 15];
            }
        }

        retVal = str;
    }

    inline static void encodeURI(exlib::string url, exlib::string& retVal,
        const char* tab)
    {
        encodeURI(url.c_str(), url.length(), retVal, tab);
    }

public:
    // max_keys bounds the number of pairs that are stored; 0 means "no limit",
    // which is what Node's querystring.parse does with maxKeys: 0.
    result_t parse(exlib::string& str, const char* sep = "&", const char* eq = "=", int32_t max_keys = 0)
    {
        if (str.length() > (size_t)INT32_MAX)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("HttpCollection: string is too large.");

        const char* pstr = str.c_str();
        size_t nSize = str.length();
        const char* pstrTemp;
        exlib::string strKey, strValue;
        int32_t sep_len = (int32_t)qstrlen(sep);
        int32_t eq_len = (int32_t)qstrlen(eq);
        bool found_eq;
        int32_t parsed = 0;

        while (nSize) {
            // WHATWG urlencoded parser: an empty byte sequence between two
            // separators is skipped, while an empty name is kept.
            bool hasSegment = !(nSize >= sep_len && !qstrcmp(pstr, sep, sep_len));

            pstrTemp = pstr;
            found_eq = false;

            while (nSize) {
                if (!qstrcmp(pstr, sep, sep_len))
                    break;

                if (!qstrcmp(pstr, eq, eq_len)) {
                    found_eq = true;
                    break;
                }

                pstr++;
                nSize--;
            }

            if (pstr > pstrTemp)
                decodeURI(pstrTemp, (int32_t)(pstr - pstrTemp), strKey, true);
            else
                strKey.clear();

            if (nSize && found_eq) {
                nSize -= eq_len;
                pstr += eq_len;
            }

            pstrTemp = pstr;
            while (nSize && qstrcmp(pstr, sep, sep_len)) {
                pstr++;
                nSize--;
            }

            if (hasSegment) {
                if (pstr > pstrTemp)
                    decodeURI(pstrTemp, (int32_t)(pstr - pstrTemp), strValue, true);
                else
                    strValue.clear();
            }

            if (nSize) {
                nSize -= sep_len;
                pstr += sep_len;
            }

            if (hasSegment) {
                result_t hr = append(strKey, strValue);
                if (hr.failed())
                    return hr;

                if (max_keys > 0 && ++parsed >= max_keys)
                    break;
            }
        }

        return result_t();
    }

private:
    // Synchronized collections copy under the lock; the other instantiations
    // read the live vector as before.
    const std::vector<pair>& read_map(std::vector<pair>& snapshot) const
    {
        if constexpr (synchronized) {
            snapshot = map_snapshot();
            return snapshot;
        } else
            return m_map;
    }

    template <typename MakeValue>
    result_t make_iterator(obj_ptr<Iterator_base>& retVal, MakeValue make_value)
    {
        if (m_sort_on_iterate)
            sort();

        if constexpr (synchronized) {
            auto snap = std::make_shared<std::vector<pair>>(map_snapshot());
            retVal = new Iterator(this, [snap, make_value](size_t index, Variant& retVal, Iterator::IteratorCallback cb) {
                if (index >= snap->size()) {
                    cb(result_t(), false);
                    return;
                }

                retVal = make_value((*snap)[index]);
                cb(result_t(), true);
            });
        } else {
            retVal = new Iterator(this, [this, make_value](size_t index, Variant& retVal, Iterator::IteratorCallback cb) {
                if (index >= m_map.size()) {
                    cb(result_t(), false);
                    return;
                }

                retVal = make_value(m_map[index]);
                cb(result_t(), true);
            });
        }

        return result_t();
    }

    void normalize_key(exlib::string& name) const
    {
        if (!m_lowercase_keys)
            return;

        for (size_t i = 0; i < name.length(); i++)
            if (name[i] >= 'A' && name[i] <= 'Z')
                name[i] = name[i] - 'A' + 'a';
    }

    void remove_key(const exlib::string& name)
    {
        auto it = std::remove_if(m_map.begin(), m_map.end(),
            [&name](const pair& p) {
                return !cmp_key(p.first.c_str(), name.c_str());
            });
        m_map.erase(it, m_map.end());
    }

    static int cmp_key(const char* key, const char* key2)
    {
        return case_sensitive ? qstrcmp(key, key2) : qstricmp(key, key2);
    }

public:
    // Snapshot of the stored pairs taken under the collection lock. The
    // cross-thread consumers (HTTP send/parse and header validation) iterate
    // this copy instead of touching m_map while JS can still mutate it.
    std::vector<pair> map_snapshot() const
    {
        lock_t guard(m_lock);
        return m_map;
    }

    void set_lowercase_keys(bool lowercase)
    {
        lock_t guard(m_lock);
        m_lowercase_keys = lowercase;
    }

    std::vector<pair> m_map;
    bool m_string_only;
    bool m_lowercase_keys;
    bool m_sorted;
    bool m_allow_empty_name;
    bool m_sort_on_iterate;
    mutable exlib::spinlock m_lock;
};

}
