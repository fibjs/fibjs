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

namespace fibjs {

class types_base : public object_base {
    DECLARE_CLASS(types_base);

public:
    // types_base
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
    static result_t isFloat32Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isFloat64Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isInt8Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isInt16Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isInt32Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isUint8Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isUint8ClampedArray(v8::Local<v8::Value> v, bool& retVal);
    static result_t isUint16Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isUint32Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isFunction(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBuffer(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBigIntObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBooleanObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isNumberObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isStringObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isSymbolObject(v8::Local<v8::Value> v, bool& retVal);
    static result_t isWeakMap(v8::Local<v8::Value> v, bool& retVal);
    static result_t isWeakSet(v8::Local<v8::Value> v, bool& retVal);
    static result_t isArrayBuffer(v8::Local<v8::Value> v, bool& retVal);
    static result_t isArrayBufferView(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBigInt64Array(v8::Local<v8::Value> v, bool& retVal);
    static result_t isBigUint64Array(v8::Local<v8::Value> v, bool& retVal);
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

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<types_base>& retVal)
    { return result_t::type_mismatch(); }

public:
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
    static void s_static_isFloat32Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isFloat64Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isInt8Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isInt16Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isInt32Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isUint8Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isUint8ClampedArray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isUint16Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isUint32Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isFunction(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBigIntObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBooleanObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNumberObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isStringObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isSymbolObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isWeakMap(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isWeakSet(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isArrayBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isArrayBufferView(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBigInt64Array(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBigUint64Array(const v8::FunctionCallbackInfo<v8::Value>& args);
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
};
}
#include "types.inl.h"
