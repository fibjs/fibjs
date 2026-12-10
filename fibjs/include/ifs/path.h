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

class Options_path_format_pathObject;

class path_base : public object_base {
    DECLARE_CLASS(path_base);

public:
    class ParseType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("root"), GetReturnValue(isolate, root)).Check();
            retVal->Set(context, isolate->NewStringLiteral("dir"), GetReturnValue(isolate, dir)).Check();
            retVal->Set(context, isolate->NewStringLiteral("base"), GetReturnValue(isolate, base)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ext"), GetReturnValue(isolate, ext)).Check();
            retVal->Set(context, isolate->NewStringLiteral("name"), GetReturnValue(isolate, name)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, root));
            args.push_back(GetReturnValue(isolate, dir));
            args.push_back(GetReturnValue(isolate, base));
            args.push_back(GetReturnValue(isolate, ext));
            args.push_back(GetReturnValue(isolate, name));
        }

    public:
        exlib::string root;
        exlib::string dir;
        exlib::string base;
        exlib::string ext;
        exlib::string name;
    };

public:
    // path_base
    static result_t normalize(exlib::string path, exlib::string& retVal);
    static result_t basename(exlib::string path, exlib::string ext, exlib::string& retVal);
    static result_t extname(exlib::string path, exlib::string& retVal);
    static result_t format(Options_path_format_pathObject* pathObject, exlib::string& retVal);
    static result_t parse(exlib::string path, obj_ptr<ParseType>& retVal);
    static result_t dirname(exlib::string path, exlib::string& retVal);
    static result_t fullpath(exlib::string path, exlib::string& retVal);
    static result_t matchesGlob(exlib::string path, exlib::string pattern, bool& retVal);
    static result_t isAbsolute(exlib::string path, bool& retVal);
    static result_t join(OptArgs ps, exlib::string& retVal);
    static result_t resolve(OptArgs ps, exlib::string& retVal);
    static result_t relative(exlib::string _from, exlib::string to, exlib::string& retVal);
    static result_t toNamespacedPath(v8::Local<v8::Value> path, v8::Local<v8::Value>& retVal);
    static result_t get_sep(exlib::string& retVal);
    static result_t get_delimiter(exlib::string& retVal);
    static result_t get_posix(v8::Local<v8::Object>& retVal);
    static result_t get_win32(v8::Local<v8::Object>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<path_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_normalize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_basename(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_extname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_format(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_dirname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fullpath(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_matchesGlob(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isAbsolute(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_join(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_relative(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_toNamespacedPath(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_sep(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_delimiter(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_posix(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_win32(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

namespace fibjs {
class Options_path_format_pathObject : public obj_base {
public:
    LOAD_OPTIONS(Options_path_format_pathObject, (root)(dir)(base)(ext)(name));

public:
    std::optional<exlib::string> root = "";
    std::optional<exlib::string> dir = "";
    std::optional<exlib::string> base = "";
    std::optional<exlib::string> ext = "";
    std::optional<exlib::string> name = "";
};

inline ClassInfo& path_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "normalize", s_static_normalize, true, ClassData::ASYNC_SYNC },
        { "basename", s_static_basename, true, ClassData::ASYNC_SYNC },
        { "extname", s_static_extname, true, ClassData::ASYNC_SYNC },
        { "format", s_static_format, true, ClassData::ASYNC_SYNC },
        { "parse", s_static_parse, true, ClassData::ASYNC_SYNC },
        { "dirname", s_static_dirname, true, ClassData::ASYNC_SYNC },
        { "fullpath", s_static_fullpath, true, ClassData::ASYNC_SYNC },
        { "matchesGlob", s_static_matchesGlob, true, ClassData::ASYNC_SYNC },
        { "isAbsolute", s_static_isAbsolute, true, ClassData::ASYNC_SYNC },
        { "join", s_static_join, true, ClassData::ASYNC_SYNC },
        { "resolve", s_static_resolve, true, ClassData::ASYNC_SYNC },
        { "relative", s_static_relative, true, ClassData::ASYNC_SYNC },
        { "toNamespacedPath", s_static_toNamespacedPath, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "sep", s_static_get_sep, block_set, true },
        { "delimiter", s_static_get_delimiter, block_set, true },
        { "posix", s_static_get_posix, block_set, true },
        { "win32", s_static_get_win32, block_set, true }
    };

    static ClassData s_cd = {
        "path", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void path_base::s_static_normalize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");

    hr = normalize(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_basename(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");
    OPT_ARG_NAMED(exlib::string, 1, "", "ext");

    hr = basename(v0, v1, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_extname(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");

    hr = extname(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_format(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "pathObject");

    ARG_NAMED(obj_ptr<Options_path_format_pathObject>, 0, "pathObject");

    hr = format((Options_path_format_pathObject*)v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ParseType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");

    hr = parse(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_dirname(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");

    hr = dirname(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_fullpath(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");

    hr = fullpath(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_matchesGlob(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "pattern");

    ARG_NAMED(exlib::string, 0, "path");
    ARG_NAMED(exlib::string, 1, "pattern");

    hr = matchesGlob(v0, v1, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_isAbsolute(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");

    hr = isAbsolute(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_join(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = join(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_resolve(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = resolve(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_relative(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "to");

    ARG_NAMED(exlib::string, 0, "_from");
    ARG_NAMED(exlib::string, 1, "to");

    hr = relative(v0, v1, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_toNamespacedPath(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "path");

    hr = toNamespacedPath(v0, vr);

    METHOD_RETURN();
}

inline void path_base::s_static_get_sep(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_sep(vr);

    METHOD_RETURN();
}

inline void path_base::s_static_get_delimiter(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_delimiter(vr);

    METHOD_RETURN();
}

inline void path_base::s_static_get_posix(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_posix(vr);

    METHOD_RETURN();
}

inline void path_base::s_static_get_win32(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_win32(vr);

    METHOD_RETURN();
}
}
