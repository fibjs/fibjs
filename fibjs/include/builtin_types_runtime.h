/*
 * builtin_types_runtime.h
 *
 * Runtime reader for the embedded @fibjs/types declarations. The generated
 * per-file data files and table stay behind builtin_types.h; fs exposes the
 * corpus as read-only virtual files under @fibjs/types/.
 */

#pragma once

#include "qstring.h"

#include <stdint.h>
#include <string.h>

namespace fibjs {

bool builtin_types_read(const char* name, exlib::string& out);
bool builtin_types_has(const char* name);
bool builtin_types_size(const char* name, int32_t& size);

// Splits `@fibjs/types/<rel>` into <rel>; false for any other path. The
// normal fs path only pays a length check plus a 13-byte memcmp and performs
// no allocation unless the path actually uses the virtual prefix.
inline bool builtin_types_virtual_path(const exlib::string& path, exlib::string& rel)
{
    static const char kPrefix[] = "@fibjs/types/";
    const size_t prefix_len = sizeof(kPrefix) - 1;

    if (path.length() <= prefix_len
        || memcmp(path.c_str(), kPrefix, prefix_len) != 0)
        return false;

    rel = path.substr(prefix_len);
    return true;
}

}

