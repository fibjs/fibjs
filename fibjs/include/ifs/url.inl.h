/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "url.h"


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
