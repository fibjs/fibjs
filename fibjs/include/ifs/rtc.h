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

class RTCPeerConnection_base;
class RTCSessionDescription_base;
class RTCIceCandidate_base;
class RTCListener_base;
class RTCServerOptions;
class RTCSctpSettings;

class rtc_base : public object_base {
    DECLARE_CLASS(rtc_base);

public:
    // rtc_base
    static result_t startServer(RTCServerOptions* config);
    static result_t setSctpSettings(RTCSctpSettings* settings);
    static result_t get_loglevel(exlib::string& retVal);
    static result_t set_loglevel(exlib::string newVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<rtc_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_startServer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setSctpSettings(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_loglevel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_loglevel(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/RTCPeerConnection.h"
#include "ifs/RTCSessionDescription.h"
#include "ifs/RTCIceCandidate.h"
#include "ifs/RTCListener.h"
#include "ifs/RTCServerOptions.h"
#include "ifs/RTCSctpSettings.h"
#include "rtc.inl.h"
