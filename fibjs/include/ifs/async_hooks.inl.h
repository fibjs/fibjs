/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "async_hooks.h"


namespace fibjs {
inline ClassInfo& async_hooks_base::class_info()
{
    static ClassData::ClassObject s_object[] = {
        { "AsyncLocalStorage", AsyncLocalStorage_base::class_info },
        { "AsyncResource", AsyncResource_base::class_info }
    };

    static ClassData s_cd = {
        "async_hooks", true, s__new, NULL,
        0, NULL, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

}
