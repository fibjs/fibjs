/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"
#include <boost/preprocessor.hpp>

namespace fibjs {

class UrlObject_base;
class URLSearchParams_base;
class Options_url_fileURLToPath_options;
class Options_url_pathToFileURL_options;

class url_base : public object_base {
    DECLARE_CLASS(url_base);

public:
    using Union_format_urlObject = std::variant<obj_ptr<UrlObject_base>, exlib::string, v8::Local<v8::Object>>;
    using Union_fileURLToPath_url = std::variant<obj_ptr<UrlObject_base>, exlib::string, v8::Local<v8::Object>>;

public:
    class UrlToHttpOptionsType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("protocol"), GetReturnValue(isolate, protocol)).Check();
            retVal->Set(context, isolate->NewStringLiteral("hostname"), GetReturnValue(isolate, hostname)).Check();
            retVal->Set(context, isolate->NewStringLiteral("hash"), GetReturnValue(isolate, hash)).Check();
            retVal->Set(context, isolate->NewStringLiteral("search"), GetReturnValue(isolate, search)).Check();
            retVal->Set(context, isolate->NewStringLiteral("pathname"), GetReturnValue(isolate, pathname)).Check();
            retVal->Set(context, isolate->NewStringLiteral("path"), GetReturnValue(isolate, path)).Check();
            retVal->Set(context, isolate->NewStringLiteral("href"), GetReturnValue(isolate, href)).Check();
            if (port.has_value())
                retVal->Set(context, isolate->NewStringLiteral("port"), GetReturnValue(isolate, *port)).Check();
            if (auth.has_value())
                retVal->Set(context, isolate->NewStringLiteral("auth"), GetReturnValue(isolate, *auth)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, protocol));
            args.push_back(GetReturnValue(isolate, hostname));
            args.push_back(GetReturnValue(isolate, hash));
            args.push_back(GetReturnValue(isolate, search));
            args.push_back(GetReturnValue(isolate, pathname));
            args.push_back(GetReturnValue(isolate, path));
            args.push_back(GetReturnValue(isolate, href));
            args.push_back(port.has_value() ? GetReturnValue(isolate, *port) : v8::Undefined(isolate->m_isolate));
            args.push_back(auth.has_value() ? GetReturnValue(isolate, *auth) : v8::Undefined(isolate->m_isolate));
        }

    public:
        exlib::string protocol;
        exlib::string hostname;
        exlib::string hash;
        exlib::string search;
        exlib::string pathname;
        exlib::string path;
        exlib::string href;
        std::optional<int32_t> port;
        std::optional<exlib::string> auth;
    };

public:
    // url_base
    static result_t format(v8::Local<v8::Object> args, exlib::string& retVal);
    static result_t format(Union_format_urlObject urlObject, v8::Local<v8::Object> options, exlib::string& retVal);
    static result_t format(exlib::string href, exlib::string& retVal);
    static result_t parse(exlib::string url, bool parseQueryString, bool slashesDenoteHost, obj_ptr<UrlObject_base>& retVal);
    static result_t resolve(exlib::string _from, exlib::string to, exlib::string& retVal);
    static result_t fileURLToPath(Union_fileURLToPath_url url, Options_url_fileURLToPath_options* options, exlib::string& retVal);
    static result_t pathToFileURL(exlib::string path, Options_url_pathToFileURL_options* options, obj_ptr<UrlObject_base>& retVal);
    static result_t urlToHttpOptions(v8::Local<v8::Value> url, obj_ptr<UrlToHttpOptionsType>& retVal);
    static result_t domainToASCII(exlib::string domain, exlib::string& retVal);
    static result_t domainToUnicode(exlib::string domain, exlib::string& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<url_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_format(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fileURLToPath(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_pathToFileURL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_urlToHttpOptions(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_domainToASCII(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_domainToUnicode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/UrlObject.h"
#include "ifs/URLSearchParams.h"

namespace fibjs {
class Options_url_fileURLToPath_options : public obj_base {
public:
    LOAD_OPTIONS(Options_url_fileURLToPath_options, (windows));

public:
    std::optional<bool> windows;
};

class Options_url_pathToFileURL_options : public obj_base {
public:
    LOAD_OPTIONS(Options_url_pathToFileURL_options, (windows));

public:
    std::optional<bool> windows;
};

inline ClassInfo& url_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "format", s_static_format, true, ClassData::ASYNC_SYNC },
        { "parse", s_static_parse, true, ClassData::ASYNC_SYNC },
        { "resolve", s_static_resolve, true, ClassData::ASYNC_SYNC },
        { "fileURLToPath", s_static_fileURLToPath, true, ClassData::ASYNC_SYNC },
        { "pathToFileURL", s_static_pathToFileURL, true, ClassData::ASYNC_SYNC },
        { "urlToHttpOptions", s_static_urlToHttpOptions, true, ClassData::ASYNC_SYNC },
        { "domainToASCII", s_static_domainToASCII, true, ClassData::ASYNC_SYNC },
        { "domainToUnicode", s_static_domainToUnicode, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "URL", UrlObject_base::class_info },
        { "URLSearchParams", URLSearchParams_base::class_info }
    };

    static ClassData s_cd = {
        "url", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void url_base::s_static_format(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "args");

    ARG_NAMED(v8::Local<v8::Object>, 0, "args");

    hr = format(v0, vr);

    METHOD_OVER_NAMED(2, 1, "urlObject");

    ARG(Union_format_urlObject, 0);
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    hr = format(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "href");

    ARG_NAMED(exlib::string, 0, "href");

    hr = format(v0, vr);

    METHOD_RETURN();
}

inline void url_base::s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<UrlObject_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(bool, 1, false, "parseQueryString");
    OPT_ARG_NAMED(bool, 2, false, "slashesDenoteHost");

    hr = parse(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void url_base::s_static_resolve(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "to");

    ARG_NAMED(exlib::string, 0, "_from");
    ARG_NAMED(exlib::string, 1, "to");

    hr = resolve(v0, v1, vr);

    METHOD_RETURN();
}

inline void url_base::s_static_fileURLToPath(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG(Union_fileURLToPath_url, 0);
    OPT_ARG_NAMED(obj_ptr<Options_url_fileURLToPath_options>, 1, new Options_url_fileURLToPath_options(), "options");

    hr = fileURLToPath(v0, (Options_url_fileURLToPath_options*)v1, vr);

    METHOD_RETURN();
}

inline void url_base::s_static_pathToFileURL(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<UrlObject_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");
    OPT_ARG_NAMED(obj_ptr<Options_url_pathToFileURL_options>, 1, new Options_url_pathToFileURL_options(), "options");

    hr = pathToFileURL(v0, (Options_url_pathToFileURL_options*)v1, vr);

    METHOD_RETURN();
}

inline void url_base::s_static_urlToHttpOptions(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<UrlToHttpOptionsType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "url");

    ARG_NAMED(v8::Local<v8::Value>, 0, "url");

    hr = urlToHttpOptions(v0, vr);

    METHOD_RETURN();
}

inline void url_base::s_static_domainToASCII(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "domain");

    ARG_NAMED(exlib::string, 0, "domain");

    hr = domainToASCII(v0, vr);

    METHOD_RETURN();
}

inline void url_base::s_static_domainToUnicode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "domain");

    ARG_NAMED(exlib::string, 0, "domain");

    hr = domainToUnicode(v0, vr);

    METHOD_RETURN();
}
}
