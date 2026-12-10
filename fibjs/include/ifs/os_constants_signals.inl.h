/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "os_constants_signals.h"


namespace fibjs {
inline ClassInfo& os_constants_signals_base::class_info()
{
    static ClassData::ClassConst s_const[] = {
        { "SIGHUP", ClassData::CONST_Integer, { .intValue = C_SIGHUP } },
        { "SIGINT", ClassData::CONST_Integer, { .intValue = C_SIGINT } },
        { "SIGQUIT", ClassData::CONST_Integer, { .intValue = C_SIGQUIT } },
        { "SIGILL", ClassData::CONST_Integer, { .intValue = C_SIGILL } },
        { "SIGTRAP", ClassData::CONST_Integer, { .intValue = C_SIGTRAP } },
        { "SIGABRT", ClassData::CONST_Integer, { .intValue = C_SIGABRT } },
        { "SIGIOT", ClassData::CONST_Integer, { .intValue = C_SIGIOT } },
        { "SIGBUS", ClassData::CONST_Integer, { .intValue = C_SIGBUS } },
        { "SIGFPE", ClassData::CONST_Integer, { .intValue = C_SIGFPE } },
        { "SIGKILL", ClassData::CONST_Integer, { .intValue = C_SIGKILL } },
        { "SIGUSR1", ClassData::CONST_Integer, { .intValue = C_SIGUSR1 } },
        { "SIGSEGV", ClassData::CONST_Integer, { .intValue = C_SIGSEGV } },
        { "SIGUSR2", ClassData::CONST_Integer, { .intValue = C_SIGUSR2 } },
        { "SIGPIPE", ClassData::CONST_Integer, { .intValue = C_SIGPIPE } },
        { "SIGALRM", ClassData::CONST_Integer, { .intValue = C_SIGALRM } },
        { "SIGTERM", ClassData::CONST_Integer, { .intValue = C_SIGTERM } },
        { "SIGSTKFLT", ClassData::CONST_Integer, { .intValue = C_SIGSTKFLT } },
        { "SIGCHLD", ClassData::CONST_Integer, { .intValue = C_SIGCHLD } },
        { "SIGCONT", ClassData::CONST_Integer, { .intValue = C_SIGCONT } },
        { "SIGSTOP", ClassData::CONST_Integer, { .intValue = C_SIGSTOP } },
        { "SIGTSTP", ClassData::CONST_Integer, { .intValue = C_SIGTSTP } },
        { "SIGTTIN", ClassData::CONST_Integer, { .intValue = C_SIGTTIN } },
        { "SIGTTOU", ClassData::CONST_Integer, { .intValue = C_SIGTTOU } },
        { "SIGURG", ClassData::CONST_Integer, { .intValue = C_SIGURG } },
        { "SIGXCPU", ClassData::CONST_Integer, { .intValue = C_SIGXCPU } },
        { "SIGXFSZ", ClassData::CONST_Integer, { .intValue = C_SIGXFSZ } },
        { "SIGVTALRM", ClassData::CONST_Integer, { .intValue = C_SIGVTALRM } },
        { "SIGPROF", ClassData::CONST_Integer, { .intValue = C_SIGPROF } },
        { "SIGWINCH", ClassData::CONST_Integer, { .intValue = C_SIGWINCH } },
        { "SIGIO", ClassData::CONST_Integer, { .intValue = C_SIGIO } },
        { "SIGPOLL", ClassData::CONST_Integer, { .intValue = C_SIGPOLL } },
        { "SIGPWR", ClassData::CONST_Integer, { .intValue = C_SIGPWR } },
        { "SIGSYS", ClassData::CONST_Integer, { .intValue = C_SIGSYS } }
    };

    static ClassData s_cd = {
        "os_constants_signals", true, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

}
