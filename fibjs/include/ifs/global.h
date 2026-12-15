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

class Buffer_base;
class URLSearchParams_base;
class UrlObject_base;
class Blob_base;
class File_base;
class Headers_base;
class FormData_base;
class HttpRequest_base;
class HttpResponse_base;
class TextDecoder_base;
class TextEncoder_base;
class AbortController_base;
class AbortSignal_base;
class DOMEvent_base;
class EventEmitter_base;
class MessageEvent_base;
class CloseEvent_base;
class ErrorEvent_base;
class ProgressEvent_base;
class MessagePort_base;
class MessageChannel_base;
class Worker_base;
class CryptoKey_base;
class DOMParser_base;
class CSSStyleDeclaration_base;
class DOMStringMap_base;
class XMLSerializer_base;
class XmlDocument_base;
class WebSocket_base;
class console_base;
class process_base;
class performance_base;
class PerformanceObserver_base;
class webcrypto_base;
class Timer_base;
class HttpRequestOptions;

class global_base : public object_base {
    DECLARE_CLASS(global_base);

public:
    using Union_fetch_request = std::variant<obj_ptr<HttpRequest_base>, exlib::string>;

public:
    // global_base
    static result_t get_global(v8::Local<v8::Object>& retVal);
    static result_t get_globalThis(v8::Local<v8::Object>& retVal);
    static result_t run(exlib::string fname);
    static result_t require(exlib::string id, v8::Local<v8::Value>& retVal);
    static result_t setTimeout(v8::Local<v8::Function> callback, double timeout, OptArgs args, obj_ptr<Timer_base>& retVal);
    static result_t clearTimeout(v8::Local<v8::Value> t);
    static result_t setInterval(v8::Local<v8::Function> callback, double timeout, OptArgs args, obj_ptr<Timer_base>& retVal);
    static result_t clearInterval(v8::Local<v8::Value> t);
    static result_t setHrInterval(v8::Local<v8::Function> callback, double timeout, OptArgs args, obj_ptr<Timer_base>& retVal);
    static result_t clearHrInterval(v8::Local<v8::Value> t);
    static result_t setImmediate(v8::Local<v8::Function> callback, OptArgs args, obj_ptr<Timer_base>& retVal);
    static result_t clearImmediate(v8::Local<v8::Value> t);
    static result_t btoa(v8::Local<v8::Value> data, exlib::string& retVal);
    static result_t atob(v8::Local<v8::Value> data, exlib::string& retVal);
    static result_t structuredClone(v8::Local<v8::Value> value, v8::Local<v8::Object> options, v8::Local<v8::Value>& retVal);
    static result_t fetch(Union_fetch_request request, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t queueMicrotask(v8::Local<v8::Function> callback);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<global_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_global(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_globalThis(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_run(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_require(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clearTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setInterval(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clearInterval(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setHrInterval(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clearHrInterval(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setImmediate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clearImmediate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_btoa(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_atob(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_structuredClone(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fetch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_queueMicrotask(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(global_base, fetch, Union_fetch_request, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
};
}

#include "ifs/Buffer.h"
#include "ifs/URLSearchParams.h"
#include "ifs/UrlObject.h"
#include "ifs/Blob.h"
#include "ifs/File.h"
#include "ifs/Headers.h"
#include "ifs/FormData.h"
#include "ifs/HttpRequest.h"
#include "ifs/HttpResponse.h"
#include "ifs/TextDecoder.h"
#include "ifs/TextEncoder.h"
#include "ifs/AbortController.h"
#include "ifs/AbortSignal.h"
#include "ifs/DOMEvent.h"
#include "ifs/EventEmitter.h"
#include "ifs/MessageEvent.h"
#include "ifs/CloseEvent.h"
#include "ifs/ErrorEvent.h"
#include "ifs/ProgressEvent.h"
#include "ifs/MessagePort.h"
#include "ifs/MessageChannel.h"
#include "ifs/Worker.h"
#include "ifs/CryptoKey.h"
#include "ifs/DOMParser.h"
#include "ifs/CSSStyleDeclaration.h"
#include "ifs/DOMStringMap.h"
#include "ifs/XMLSerializer.h"
#include "ifs/XmlDocument.h"
#include "ifs/WebSocket.h"
#include "ifs/console.h"
#include "ifs/process.h"
#include "ifs/performance.h"
#include "ifs/PerformanceObserver.h"
#include "ifs/webcrypto.h"
#include "ifs/Timer.h"
#include "ifs/HttpRequestOptions.h"
#include "global.inl.h"
