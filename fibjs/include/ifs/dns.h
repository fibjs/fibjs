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

class DnsAddressRecord;
class DnsMxRecord;
class DnsNaptrRecord;
class DnsSoaRecord;
class DnsSrvRecord;
class DnsTlsaRecord;
class DnsResolver_base;
class Options_dns_lookup_options;
class Options_dns_resolve4_options;
class Options_dns_resolve6_options;

class dns_base : public object_base {
    DECLARE_CLASS(dns_base);

public:
    using Union_resolve4_ret = std::variant<obj_ptr<DnsAddressRecord>, exlib::string>;
    using Union_resolve6_ret = std::variant<obj_ptr<DnsAddressRecord>, exlib::string>;

public:
    class LookupType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("address"), GetReturnValue(isolate, address)).Check();
            retVal->Set(context, isolate->NewStringLiteral("family"), GetReturnValue(isolate, family)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, address));
            args.push_back(GetReturnValue(isolate, family));
        }

    public:
        Variant address;
        int32_t family;
    };
    class LookupServiceType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("hostname"), GetReturnValue(isolate, hostname)).Check();
            retVal->Set(context, isolate->NewStringLiteral("service"), GetReturnValue(isolate, service)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, hostname));
            args.push_back(GetReturnValue(isolate, service));
        }

    public:
        exlib::string hostname;
        exlib::string service;
    };

public:
    // dns_base
    static result_t resolve(exlib::string name, exlib::string rrtype, Variant& retVal, AsyncHandle ac);
    static result_t lookup(exlib::string hostname, Options_dns_lookup_options* options, obj_ptr<LookupType>& retVal, AsyncHandle ac);
    static result_t lookup(exlib::string hostname, int32_t family, obj_ptr<LookupType>& retVal, AsyncHandle ac);
    static result_t resolve4(exlib::string name, Options_dns_resolve4_options* options, std::vector<Union_resolve4_ret>& retVal, AsyncHandle ac);
    static result_t resolve6(exlib::string name, Options_dns_resolve6_options* options, std::vector<Union_resolve6_ret>& retVal, AsyncHandle ac);
    static result_t resolveAny(exlib::string name, obj_ptr<NArray>& retVal, AsyncHandle ac);
    static result_t resolveCaa(exlib::string name, obj_ptr<NArray>& retVal, AsyncHandle ac);
    static result_t resolveCname(exlib::string name, std::vector<exlib::string>& retVal, AsyncHandle ac);
    static result_t resolveMx(exlib::string name, std::vector<obj_ptr<DnsMxRecord>>& retVal, AsyncHandle ac);
    static result_t resolveNaptr(exlib::string name, std::vector<obj_ptr<DnsNaptrRecord>>& retVal, AsyncHandle ac);
    static result_t resolveNs(exlib::string name, std::vector<exlib::string>& retVal, AsyncHandle ac);
    static result_t resolvePtr(exlib::string name, std::vector<exlib::string>& retVal, AsyncHandle ac);
    static result_t resolveSoa(exlib::string name, obj_ptr<DnsSoaRecord>& retVal, AsyncHandle ac);
    static result_t resolveSrv(exlib::string name, std::vector<obj_ptr<DnsSrvRecord>>& retVal, AsyncHandle ac);
    static result_t resolveTlsa(exlib::string name, std::vector<obj_ptr<DnsTlsaRecord>>& retVal, AsyncHandle ac);
    static result_t resolveTxt(exlib::string name, std::vector<std::vector<exlib::string>>& retVal, AsyncHandle ac);
    static result_t reverse(exlib::string ip, std::vector<exlib::string>& retVal, AsyncHandle ac);
    static result_t lookupService(exlib::string address, double port, obj_ptr<LookupServiceType>& retVal, AsyncHandle ac);
    static result_t getServers(std::vector<exlib::string>& retVal);
    static result_t setServers(std::vector<exlib::string>& servers);
    static result_t getDefaultResultOrder(exlib::string& retVal);
    static result_t setDefaultResultOrder(exlib::string order);
    static result_t get_ADDRCONFIG(int32_t& retVal);
    static result_t get_ALL(int32_t& retVal);
    static result_t get_V4MAPPED(int32_t& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<dns_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lookup(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolve4(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolve6(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveAny(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveCaa(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveCname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveMx(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveNaptr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveNs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolvePtr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveSoa(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveSrv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveTlsa(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolveTxt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_reverse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lookupService(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getServers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setServers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getDefaultResultOrder(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setDefaultResultOrder(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_ADDRCONFIG(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_ALL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_V4MAPPED(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(dns_base, resolve, exlib::string, exlib::string, Variant);
    ASYNC_STATICVALUE3(dns_base, lookup, exlib::string, obj_ptr<Options_dns_lookup_options>, obj_ptr<LookupType>);
    ASYNC_STATICVALUE3(dns_base, lookup, exlib::string, int32_t, obj_ptr<LookupType>);
    ASYNC_STATICVALUE3(dns_base, resolve4, exlib::string, obj_ptr<Options_dns_resolve4_options>, std::vector<Union_resolve4_ret>);
    ASYNC_STATICVALUE3(dns_base, resolve6, exlib::string, obj_ptr<Options_dns_resolve6_options>, std::vector<Union_resolve6_ret>);
    ASYNC_STATICVALUE2(dns_base, resolveAny, exlib::string, obj_ptr<NArray>);
    ASYNC_STATICVALUE2(dns_base, resolveCaa, exlib::string, obj_ptr<NArray>);
    ASYNC_STATICVALUE2(dns_base, resolveCname, exlib::string, std::vector<exlib::string>);
    ASYNC_STATICVALUE2(dns_base, resolveMx, exlib::string, std::vector<obj_ptr<DnsMxRecord>>);
    ASYNC_STATICVALUE2(dns_base, resolveNaptr, exlib::string, std::vector<obj_ptr<DnsNaptrRecord>>);
    ASYNC_STATICVALUE2(dns_base, resolveNs, exlib::string, std::vector<exlib::string>);
    ASYNC_STATICVALUE2(dns_base, resolvePtr, exlib::string, std::vector<exlib::string>);
    ASYNC_STATICVALUE2(dns_base, resolveSoa, exlib::string, obj_ptr<DnsSoaRecord>);
    ASYNC_STATICVALUE2(dns_base, resolveSrv, exlib::string, std::vector<obj_ptr<DnsSrvRecord>>);
    ASYNC_STATICVALUE2(dns_base, resolveTlsa, exlib::string, std::vector<obj_ptr<DnsTlsaRecord>>);
    ASYNC_STATICVALUE2(dns_base, resolveTxt, exlib::string, std::vector<std::vector<exlib::string>>);
    ASYNC_STATICVALUE2(dns_base, reverse, exlib::string, std::vector<exlib::string>);
    ASYNC_STATICVALUE3(dns_base, lookupService, exlib::string, double, obj_ptr<LookupServiceType>);
};
}

#include "ifs/DnsAddressRecord.h"
#include "ifs/DnsMxRecord.h"
#include "ifs/DnsNaptrRecord.h"
#include "ifs/DnsSoaRecord.h"
#include "ifs/DnsSrvRecord.h"
#include "ifs/DnsTlsaRecord.h"
#include "ifs/DnsResolver.h"
#include "dns.inl.h"
