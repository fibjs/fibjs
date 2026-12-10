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
class Options_DnsResolver_DnsResolver_options;
class Options_DnsResolver_resolve4_options;
class Options_DnsResolver_resolve6_options;

class DnsResolver_base : public object_base {
    DECLARE_CLASS(DnsResolver_base);

public:
    using Union_resolve4_ret = std::variant<obj_ptr<DnsAddressRecord>, exlib::string>;
    using Union_resolve6_ret = std::variant<obj_ptr<DnsAddressRecord>, exlib::string>;

public:
    // DnsResolver_base
    static result_t _new(Options_DnsResolver_DnsResolver_options* options, obj_ptr<DnsResolver_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t resolve(exlib::string name, exlib::string rrtype, Variant& retVal, AsyncHandle ac) = 0;
    virtual result_t resolve4(exlib::string name, Options_DnsResolver_resolve4_options* options, std::vector<Union_resolve4_ret>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolve6(exlib::string name, Options_DnsResolver_resolve6_options* options, std::vector<Union_resolve6_ret>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveAny(exlib::string name, obj_ptr<NArray>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveCaa(exlib::string name, obj_ptr<NArray>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveCname(exlib::string name, std::vector<exlib::string>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveMx(exlib::string name, std::vector<obj_ptr<DnsMxRecord>>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveNaptr(exlib::string name, std::vector<obj_ptr<DnsNaptrRecord>>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveNs(exlib::string name, std::vector<exlib::string>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolvePtr(exlib::string name, std::vector<exlib::string>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveSoa(exlib::string name, obj_ptr<DnsSoaRecord>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveSrv(exlib::string name, std::vector<obj_ptr<DnsSrvRecord>>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveTlsa(exlib::string name, std::vector<obj_ptr<DnsTlsaRecord>>& retVal, AsyncHandle ac) = 0;
    virtual result_t resolveTxt(exlib::string name, std::vector<std::vector<exlib::string>>& retVal, AsyncHandle ac) = 0;
    virtual result_t reverse(exlib::string ip, std::vector<exlib::string>& retVal, AsyncHandle ac) = 0;
    virtual result_t cancel() = 0;
    virtual result_t setLocalAddress(exlib::string ipv4, exlib::string ipv6) = 0;
    virtual result_t getServers(std::vector<exlib::string>& retVal) = 0;
    virtual result_t setServers(std::vector<exlib::string>& servers) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<DnsResolver_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolve4(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolve6(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveAny(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveCaa(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveCname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveMx(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveNaptr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveNs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolvePtr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveSoa(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveSrv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveTlsa(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolveTxt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_reverse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_cancel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setLocalAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getServers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setServers(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE3(DnsResolver_base, resolve, exlib::string, exlib::string, Variant);
    ASYNC_MEMBERVALUE3(DnsResolver_base, resolve4, exlib::string, obj_ptr<Options_DnsResolver_resolve4_options>, std::vector<Union_resolve4_ret>);
    ASYNC_MEMBERVALUE3(DnsResolver_base, resolve6, exlib::string, obj_ptr<Options_DnsResolver_resolve6_options>, std::vector<Union_resolve6_ret>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveAny, exlib::string, obj_ptr<NArray>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveCaa, exlib::string, obj_ptr<NArray>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveCname, exlib::string, std::vector<exlib::string>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveMx, exlib::string, std::vector<obj_ptr<DnsMxRecord>>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveNaptr, exlib::string, std::vector<obj_ptr<DnsNaptrRecord>>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveNs, exlib::string, std::vector<exlib::string>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolvePtr, exlib::string, std::vector<exlib::string>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveSoa, exlib::string, obj_ptr<DnsSoaRecord>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveSrv, exlib::string, std::vector<obj_ptr<DnsSrvRecord>>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveTlsa, exlib::string, std::vector<obj_ptr<DnsTlsaRecord>>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, resolveTxt, exlib::string, std::vector<std::vector<exlib::string>>);
    ASYNC_MEMBERVALUE2(DnsResolver_base, reverse, exlib::string, std::vector<exlib::string>);
};
}

#include "ifs/DnsAddressRecord.h"
#include "ifs/DnsMxRecord.h"
#include "ifs/DnsNaptrRecord.h"
#include "ifs/DnsSoaRecord.h"
#include "ifs/DnsSrvRecord.h"
#include "ifs/DnsTlsaRecord.h"
#include "DnsResolver.inl.h"
