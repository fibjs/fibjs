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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"

namespace fibjs {

class Service_base;
class os_constants_base;
class Buffer_base;
class UserInfoOptions;
class NetworkInterfaceInfo;

class os_base : public object_base {
    DECLARE_CLASS(os_base);

public:
    class CpusType_times : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("user"), GetReturnValue(isolate, user)).Check();
            retVal->Set(context, isolate->NewStringLiteral("nice"), GetReturnValue(isolate, nice)).Check();
            retVal->Set(context, isolate->NewStringLiteral("sys"), GetReturnValue(isolate, sys)).Check();
            retVal->Set(context, isolate->NewStringLiteral("idle"), GetReturnValue(isolate, idle)).Check();
            retVal->Set(context, isolate->NewStringLiteral("irq"), GetReturnValue(isolate, irq)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, user));
            args.push_back(GetReturnValue(isolate, nice));
            args.push_back(GetReturnValue(isolate, sys));
            args.push_back(GetReturnValue(isolate, idle));
            args.push_back(GetReturnValue(isolate, irq));
        }

    public:
        double user;
        double nice;
        double sys;
        double idle;
        double irq;
    };
    class CpusType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("model"), GetReturnValue(isolate, model)).Check();
            retVal->Set(context, isolate->NewStringLiteral("speed"), GetReturnValue(isolate, speed)).Check();
            retVal->Set(context, isolate->NewStringLiteral("times"), GetReturnValue(isolate, times)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, model));
            args.push_back(GetReturnValue(isolate, speed));
            args.push_back(GetReturnValue(isolate, times));
        }

    public:
        exlib::string model;
        double speed;
        obj_ptr<CpusType_times> times;
    };
    class UserInfoType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("uid"), GetReturnValue(isolate, uid)).Check();
            retVal->Set(context, isolate->NewStringLiteral("gid"), GetReturnValue(isolate, gid)).Check();
            retVal->Set(context, isolate->NewStringLiteral("username"), GetReturnValue(isolate, username)).Check();
            retVal->Set(context, isolate->NewStringLiteral("homedir"), GetReturnValue(isolate, homedir)).Check();
            retVal->Set(context, isolate->NewStringLiteral("shell"), GetReturnValue(isolate, shell)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, uid));
            args.push_back(GetReturnValue(isolate, gid));
            args.push_back(GetReturnValue(isolate, username));
            args.push_back(GetReturnValue(isolate, homedir));
            args.push_back(GetReturnValue(isolate, shell));
        }

    public:
        int32_t uid;
        int32_t gid;
        std::variant<exlib::string, obj_ptr<Buffer_base>> username;
        std::variant<exlib::string, obj_ptr<Buffer_base>> homedir;
        std::variant<exlib::string, obj_ptr<Buffer_base>, std::nullptr_t> shell{std::nullptr_t{}};
    };

public:
    // os_base
    static result_t hostname(exlib::string& retVal);
    static result_t endianness(exlib::string& retVal);
    static result_t type(exlib::string& retVal);
    static result_t release(exlib::string& retVal);
    static result_t machine(exlib::string& retVal);
    static result_t version(exlib::string& retVal);
    static result_t get_devNull(exlib::string& retVal);
    static result_t uptime(int64_t& retVal);
    static result_t availableParallelism(int32_t& retVal);
    static result_t homedir(exlib::string& retVal);
    static result_t arch(exlib::string& retVal);
    static result_t get_timezone(int32_t& retVal);
    static result_t get_EOL(exlib::string& retVal);
    static result_t loadavg(std::vector<double>& retVal);
    static result_t totalmem(int64_t& retVal);
    static result_t freemem(int64_t& retVal);
    static result_t cpus(std::vector<obj_ptr<CpusType>>& retVal);
    static result_t cpuNumbers(int32_t& retVal);
    static result_t tmpdir(exlib::string& retVal);
    static result_t userInfo(UserInfoOptions* options, obj_ptr<UserInfoType>& retVal);
    static result_t networkInterfaces(NetworkInterfaces& retVal);
    static result_t platform(exlib::string& retVal);
    static result_t time(exlib::string tmString, date_t& retVal);
    static result_t dateAdd(date_t d, int32_t num, exlib::string part, date_t& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<os_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_hostname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_endianness(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_release(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_machine(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_version(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_devNull(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_uptime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_availableParallelism(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_homedir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_arch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_timezone(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_EOL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_loadavg(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_totalmem(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_freemem(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_cpus(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_cpuNumbers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_tmpdir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_userInfo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_networkInterfaces(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_platform(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_time(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_dateAdd(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Service.h"
#include "ifs/os_constants.h"
#include "ifs/Buffer.h"
#include "ifs/UserInfoOptions.h"
#include "ifs/NetworkInterfaceInfo.h"
#include "os.inl.h"
