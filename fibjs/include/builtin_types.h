/*
 * builtin_types.h
 *
 * Lightweight data description for the embedded @fibjs/types declarations.
 * Generated per-file data files include only this header.
 */

#pragma once

#include <stdint.h>

namespace fibjs {

struct BuiltinTypeFile {
    const char* name;
    int32_t compressed_size;
    int32_t raw_size;
    const unsigned char* data;
};

extern const BuiltinTypeFile* const fibjs_builtin_types[];

}
