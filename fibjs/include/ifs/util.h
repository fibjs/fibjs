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

class TextDecoder_base;
class TextEncoder_base;
class types_base;
class colors_base;
class InspectOptions;
class ConsoleObject_base;
class ParseArgsResult;
class ParseArgsOptions;
class Buffer_base;
class AbortSignal_base;

class util_base : public object_base {
    DECLARE_CLASS(util_base);

public:
    // util_base
    static result_t format(OptArgs args, exlib::string& retVal);
    static result_t formatWithOptions(v8::Local<v8::Object> options, v8::Local<v8::Value> fmt, OptArgs args, exlib::string& retVal);
    static result_t inherits(v8::Local<v8::Value> constructor, v8::Local<v8::Value> superConstructor);
    static result_t parseEnv(exlib::string content, StringMap& retVal);
    static result_t inspect(v8::Local<v8::Value> obj, InspectOptions* options, exlib::string& retVal);
    static result_t styleText(std::vector<exlib::string>& format, exlib::string text, exlib::string& retVal);
    static result_t styleText(exlib::string format, exlib::string text, exlib::string& retVal);
    static result_t debuglog(exlib::string section, obj_ptr<ConsoleObject_base>& retVal);
    static result_t debuglog(exlib::string section, v8::Local<v8::Function> fn, obj_ptr<ConsoleObject_base>& retVal);
    static result_t debug(exlib::string section, obj_ptr<ConsoleObject_base>& retVal);
    static result_t debug(exlib::string section, v8::Local<v8::Function> fn, obj_ptr<ConsoleObject_base>& retVal);
    static result_t deprecate(v8::Local<v8::Function> fn, exlib::string msg, exlib::string code, v8::Local<v8::Function>& retVal);
    static result_t isEmpty(v8::Local<v8::Value> v, bool& retVal);
    static result_t isArray(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBoolean(v8::Local<v8::Value> v, bool& retVal);
    static result_t isNull(v8::Local<v8::Value> v, bool& retVal);
    static result_t isNullOrUndefined(v8::Local<v8::Value> v, bool& retVal);
    static result_t isNumber(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBigInt(v8::Local<v8::Value> v, bool& retVal);
    static result_t isString(v8::Local<v8::Value> v, bool& retVal);
    static result_t isUndefined(v8::Local<v8::Value> v, bool& retVal);
    static result_t isRegExp(v8::Local<v8::Value> v, bool& retVal);
    static result_t isObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isDate(v8::Local<v8::Value> v, bool& retVal);
    static result_t isNativeError(v8::Local<v8::Value> v, bool& retVal);
    static result_t isPrimitive(v8::Local<v8::Value> v, bool& retVal);
    static result_t isSymbol(v8::Local<v8::Value> v, bool& retVal);
    static result_t isDataView(v8::Local<v8::Value> v, bool& retVal);
    static result_t isExternal(v8::Local<v8::Value> v, bool& retVal);
    static result_t isMap(v8::Local<v8::Value> v, bool& retVal);
    static result_t isMapIterator(v8::Local<v8::Value> v, bool& retVal);
    static result_t isPromise(v8::Local<v8::Value> v, bool& retVal);
    static result_t isAsyncFunction(v8::Local<v8::Value> v, bool& retVal);
    static result_t isSet(v8::Local<v8::Value> v, bool& retVal);
    static result_t isSetIterator(v8::Local<v8::Value> v, bool& retVal);
    static result_t isTypedArray(v8::Local<v8::Value> v, bool& retVal);
    static result_t isUint8Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isFunction(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBuffer(v8::Local<v8::Value> v, bool& retVal);
    static result_t isFloat16Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isAnyArrayBuffer(v8::Local<v8::Value> v, bool& retVal);
    static result_t isSharedArrayBuffer(v8::Local<v8::Value> v, bool& retVal);
    static result_t isArgumentsObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBoxedPrimitive(v8::Local<v8::Value> v, bool& retVal);
    static result_t isGeneratorFunction(v8::Local<v8::Value> v, bool& retVal);
    static result_t isGeneratorObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isProxy(v8::Local<v8::Value> v, bool& retVal);
    static result_t isModuleNamespaceObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isCryptoKey(v8::Local<v8::Value> v, bool& retVal);
    static result_t isKeyObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isDeepEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, bool& retVal);
    static result_t isDeepStrictEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, bool& retVal);
    static result_t has(v8::Local<v8::Value> v, exlib::string key, bool& retVal);
    static result_t keys(v8::Local<v8::Value> v, std::vector<exlib::string>& retVal);
    static result_t values(v8::Local<v8::Value> v, v8::Local<v8::Array>& retVal);
    static result_t clone(v8::Local<v8::Value> v, v8::Local<v8::Value>& retVal);
    static result_t deepFreeze(v8::Local<v8::Value> v);
    static result_t extend(v8::Local<v8::Value> v, OptArgs objs, v8::Local<v8::Value>& retVal);
    static result_t _extend(v8::Local<v8::Value> v, OptArgs objs, v8::Local<v8::Value>& retVal);
    static result_t pick(v8::Local<v8::Value> v, OptArgs objs, v8::Local<v8::Object>& retVal);
    static result_t omit(v8::Local<v8::Value> v, OptArgs keys, v8::Local<v8::Object>& retVal);
    static result_t first(v8::Local<v8::Value> v, v8::Local<v8::Value>& retVal);
    static result_t first(v8::Local<v8::Value> v, int32_t n, v8::Local<v8::Value>& retVal);
    static result_t last(v8::Local<v8::Value> v, v8::Local<v8::Value>& retVal);
    static result_t last(v8::Local<v8::Value> v, int32_t n, v8::Local<v8::Value>& retVal);
    static result_t unique(v8::Local<v8::Value> v, bool sorted, v8::Local<v8::Array>& retVal);
    static result_t _union(OptArgs arrs, v8::Local<v8::Array>& retVal);
    static result_t intersection(OptArgs arrs, v8::Local<v8::Array>& retVal);
    static result_t flatten(v8::Local<v8::Value> arr, bool shallow, v8::Local<v8::Array>& retVal);
    static result_t without(v8::Local<v8::Value> arr, OptArgs els, v8::Local<v8::Array>& retVal);
    static result_t difference(v8::Local<v8::Array> list, OptArgs arrs, v8::Local<v8::Array>& retVal);
    static result_t each(v8::Local<v8::Value> list, v8::Local<v8::Function> iterator, v8::Local<v8::Value> context, v8::Local<v8::Value>& retVal);
    static result_t map(v8::Local<v8::Value> list, v8::Local<v8::Function> iterator, v8::Local<v8::Value> context, v8::Local<v8::Array>& retVal);
    static result_t reduce(v8::Local<v8::Value> list, v8::Local<v8::Function> iterator, v8::Local<v8::Value> memo, v8::Local<v8::Value> context, v8::Local<v8::Value>& retVal);
    static result_t parseArgs(exlib::string command, std::vector<exlib::string>& retVal);
    static result_t parseArgs(ParseArgsOptions* config, obj_ptr<ParseArgsResult>& retVal);
    static result_t compile(exlib::string srcname, exlib::string script, int32_t mode, obj_ptr<Buffer_base>& retVal);
    static result_t sync(v8::Local<v8::Function> func, bool async_func, v8::Local<v8::Function>& retVal);
    static result_t promisify(v8::Local<v8::Function> func, v8::Local<v8::Function>& retVal);
    static result_t callbackify(v8::Local<v8::Function> func, v8::Local<v8::Function>& retVal);
    static result_t buildInfo(v8::Local<v8::Object>& retVal);
    static result_t stripTypeScript(exlib::string code, exlib::string& retVal);
    static result_t getStringWidth(exlib::string str, int32_t& retVal);
    static result_t getSystemErrorName(int32_t err, exlib::string& retVal);
    static result_t getSystemErrorMessage(int32_t err, exlib::string& retVal);
    static result_t getSystemErrorMap(v8::Local<v8::Value>& retVal);
    static result_t stripVTControlCharacters(exlib::string str, exlib::string& retVal);
    static result_t aborted(AbortSignal_base* signal, v8::Local<v8::Object> resource, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<util_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_format(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_formatWithOptions(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_inherits(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parseEnv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_inspect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_styleText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_debuglog(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_debug(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deprecate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isEmpty(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isArray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBoolean(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNull(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNullOrUndefined(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNumber(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBigInt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isString(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isUndefined(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isRegExp(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isDate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNativeError(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isPrimitive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isSymbol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isDataView(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isExternal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isMap(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isMapIterator(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isPromise(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isAsyncFunction(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isSet(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isSetIterator(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isTypedArray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isUint8Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isFunction(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isFloat16Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isAnyArrayBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isSharedArrayBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isArgumentsObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBoxedPrimitive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isGeneratorFunction(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isGeneratorObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isProxy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isModuleNamespaceObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isCryptoKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isKeyObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isDeepEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isDeepStrictEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_has(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_keys(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_values(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clone(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deepFreeze(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_extend(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static__extend(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_pick(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_omit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_first(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_last(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_unique(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static__union(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_intersection(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_flatten(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_without(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_difference(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_each(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_map(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_reduce(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parseArgs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_compile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_sync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_promisify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_callbackify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_buildInfo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_stripTypeScript(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getStringWidth(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getSystemErrorName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getSystemErrorMessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getSystemErrorMap(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_stripVTControlCharacters(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_aborted(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATIC2(util_base, aborted, AbortSignal_base*, v8::Local<v8::Object>);
};
}

#include "ifs/TextDecoder.h"
#include "ifs/TextEncoder.h"
#include "ifs/types.h"
#include "ifs/colors.h"
#include "ifs/InspectOptions.h"
#include "ifs/ConsoleObject.h"
#include "ifs/ParseArgsResult.h"
#include "ifs/ParseArgsOptions.h"
#include "ifs/Buffer.h"
#include "ifs/AbortSignal.h"
#include "util.inl.h"
