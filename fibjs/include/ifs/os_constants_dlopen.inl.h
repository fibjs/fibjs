/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "os_constants_dlopen.h"


namespace fibjs {
inline ClassInfo& os_constants_dlopen_base::class_info()
{
    static ClassData::ClassConst s_const[] = {
        { "RTLD_LAZY", ClassData::CONST_Integer, { .intValue = C_RTLD_LAZY } },
        { "RTLD_NOW", ClassData::CONST_Integer, { .intValue = C_RTLD_NOW } },
        { "RTLD_GLOBAL", ClassData::CONST_Integer, { .intValue = C_RTLD_GLOBAL } },
        { "RTLD_LOCAL", ClassData::CONST_Integer, { .intValue = C_RTLD_LOCAL } },
        { "RTLD_DEEPBIND", ClassData::CONST_Integer, { .intValue = C_RTLD_DEEPBIND } }
    };

    static ClassData s_cd = {
        "os_constants_dlopen", true, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

}
