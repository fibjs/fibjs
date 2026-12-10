/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "os_constants_priority.h"


namespace fibjs {
inline ClassInfo& os_constants_priority_base::class_info()
{
    static ClassData::ClassConst s_const[] = {
        { "PRIORITY_LOW", ClassData::CONST_Integer, { .intValue = C_PRIORITY_LOW } },
        { "PRIORITY_BELOW_NORMAL", ClassData::CONST_Integer, { .intValue = C_PRIORITY_BELOW_NORMAL } },
        { "PRIORITY_NORMAL", ClassData::CONST_Integer, { .intValue = C_PRIORITY_NORMAL } },
        { "PRIORITY_ABOVE_NORMAL", ClassData::CONST_Integer, { .intValue = C_PRIORITY_ABOVE_NORMAL } },
        { "PRIORITY_HIGH", ClassData::CONST_Integer, { .intValue = C_PRIORITY_HIGH } },
        { "PRIORITY_HIGHEST", ClassData::CONST_Integer, { .intValue = C_PRIORITY_HIGHEST } }
    };

    static ClassData s_cd = {
        "os_constants_priority", true, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

}
