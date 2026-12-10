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
#include "path.inl.h"
