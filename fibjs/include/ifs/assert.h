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

class assert_strict_base;

class assert_base : public object_base {
    DECLARE_CLASS(assert_base);

public:
    // assert_base
    static result_t get_AssertionError(v8::Local<v8::Function>& retVal);
    static result_t _function(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t fail(v8::Local<v8::Value> msg);
    static result_t notOk(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t equal(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t notEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t strictEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t notStrictEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t deepEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t notDeepEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t deepStrictEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t notDeepStrictEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t match(exlib::string actual, v8::Local<v8::RegExp> expected, v8::Local<v8::Value> msg);
    static result_t doesNotMatch(exlib::string actual, v8::Local<v8::RegExp> expected, v8::Local<v8::Value> msg);
    static result_t closeTo(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> delta, v8::Local<v8::Value> msg);
    static result_t notCloseTo(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> delta, v8::Local<v8::Value> msg);
    static result_t lessThan(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t notLessThan(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t greaterThan(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t notGreaterThan(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t exist(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t notExist(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isTrue(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotTrue(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isFalse(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotFalse(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNull(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotNull(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isUndefined(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isDefined(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isFunction(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotFunction(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isObject(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotObject(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isArray(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotArray(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isString(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotString(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNumber(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotNumber(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isBoolean(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t isNotBoolean(v8::Local<v8::Value> actual, v8::Local<v8::Value> msg);
    static result_t typeOf(v8::Local<v8::Value> actual, exlib::string type, v8::Local<v8::Value> msg);
    static result_t notTypeOf(v8::Local<v8::Value> actual, exlib::string type, v8::Local<v8::Value> msg);
    static result_t property(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> msg);
    static result_t notProperty(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> msg);
    static result_t deepProperty(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> msg);
    static result_t notDeepProperty(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> msg);
    static result_t propertyVal(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> value, v8::Local<v8::Value> msg);
    static result_t propertyNotVal(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> value, v8::Local<v8::Value> msg);
    static result_t deepPropertyVal(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> value, v8::Local<v8::Value> msg);
    static result_t deepPropertyNotVal(v8::Local<v8::Value> object, v8::Local<v8::Value> prop, v8::Local<v8::Value> value, v8::Local<v8::Value> msg);
    static result_t throws(v8::Local<v8::Function> block, v8::Local<v8::Value> error, v8::Local<v8::Value> msg);
    static result_t throws(v8::Local<v8::Function> block, v8::Local<v8::Value> msg);
    static result_t doesNotThrow(v8::Local<v8::Function> block, v8::Local<v8::Value> msg);
    static result_t rejects(v8::Local<v8::Function> block, v8::Local<v8::Value> error, v8::Local<v8::Value> msg, v8::Local<v8::Promise>& retVal);
    static result_t rejects(v8::Local<v8::Function> block, v8::Local<v8::Value> msg, v8::Local<v8::Promise>& retVal);
    static result_t rejects(v8::Local<v8::Promise> result, v8::Local<v8::Value> error, v8::Local<v8::Value> msg, v8::Local<v8::Promise>& retVal);
    static result_t rejects(v8::Local<v8::Promise> result, v8::Local<v8::Value> msg, v8::Local<v8::Promise>& retVal);
    static result_t doesNotReject(v8::Local<v8::Value> block, v8::Local<v8::Value> error, v8::Local<v8::Value> msg, v8::Local<v8::Promise>& retVal);
    static result_t doesNotReject(v8::Local<v8::Value> block, v8::Local<v8::Value> msg, v8::Local<v8::Promise>& retVal);
    static result_t partialDeepStrictEqual(v8::Local<v8::Value> actual, v8::Local<v8::Value> expected, v8::Local<v8::Value> msg);
    static result_t ifError(v8::Local<v8::Value> object);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        s__function(args);
    }

public:
    static void s_static_get_AssertionError(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s__function(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fail(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notOk(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_equal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_strictEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notStrictEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deepEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notDeepEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deepStrictEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notDeepStrictEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_match(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_doesNotMatch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_closeTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notCloseTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lessThan(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notLessThan(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_greaterThan(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notGreaterThan(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_exist(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notExist(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isTrue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotTrue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isFalse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotFalse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNull(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotNull(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isUndefined(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isDefined(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isFunction(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotFunction(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isArray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotArray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isString(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotString(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNumber(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotNumber(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBoolean(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isNotBoolean(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_typeOf(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notTypeOf(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_property(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notProperty(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deepProperty(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notDeepProperty(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_propertyVal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_propertyNotVal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deepPropertyVal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deepPropertyNotVal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_throws(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_doesNotThrow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_rejects(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_doesNotReject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_partialDeepStrictEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_ifError(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/assert_strict.h"
#include "assert.inl.h"
