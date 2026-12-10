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

class os_constants_signals_base : public object_base {
    DECLARE_CLASS(os_constants_signals_base);

public:
    enum {
        C_SIGHUP = 1,
        C_SIGINT = 2,
        C_SIGQUIT = 3,
        C_SIGILL = 4,
        C_SIGTRAP = 5,
        C_SIGABRT = 6,
        C_SIGIOT = 6,
        C_SIGBUS = 7,
        C_SIGFPE = 8,
        C_SIGKILL = 9,
        C_SIGUSR1 = 10,
        C_SIGSEGV = 11,
        C_SIGUSR2 = 12,
        C_SIGPIPE = 13,
        C_SIGALRM = 14,
        C_SIGTERM = 15,
        C_SIGSTKFLT = 16,
        C_SIGCHLD = 17,
        C_SIGCONT = 18,
        C_SIGSTOP = 19,
        C_SIGTSTP = 20,
        C_SIGTTIN = 21,
        C_SIGTTOU = 22,
        C_SIGURG = 23,
        C_SIGXCPU = 24,
        C_SIGXFSZ = 25,
        C_SIGVTALRM = 26,
        C_SIGPROF = 27,
        C_SIGWINCH = 28,
        C_SIGIO = 29,
        C_SIGPOLL = 29,
        C_SIGPWR = 30,
        C_SIGSYS = 31
    };

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<os_constants_signals_base>& retVal)
    { return result_t::type_mismatch(); }
};
}
#include "os_constants_signals.inl.h"
