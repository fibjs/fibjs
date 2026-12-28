/*
 * opt_tools.h
 *
 * Lightweight data description for the embedded scripts. Generated per-script
 * data files include only this header so they do not pull the rest of the
 * runtime headers into every translation unit.
 */

#pragma once

#include <stdint.h>

namespace fibjs {

class Buffer_base;
template <class T>
class obj_ptr;

struct OptData {
    const char* name;
    int32_t size;
    int32_t raw_size;
    const char* source;

    bool getDate(obj_ptr<Buffer_base>& data) const;
};

extern const OptData* const opt_tools[];

}
