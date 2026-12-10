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

class TTYInputStream_base;
class TTYOutputStream_base;
class FileHandle_base;

class tty_base : public object_base {
    DECLARE_CLASS(tty_base);

public:
    using Union_isatty_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;

public:
    // tty_base
    static result_t isatty(Union_isatty_fd fd, bool& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<tty_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_isatty(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/TTYInputStream.h"
#include "ifs/TTYOutputStream.h"
#include "ifs/FileHandle.h"
#include "tty.inl.h"
