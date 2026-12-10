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
#include "ifs/Blob.h"

namespace fibjs {

class Blob_base;
class FileOptions;
class Buffer_base;
class FileInit;

class File_base : public Blob_base {
    DECLARE_CLASS(File_base);

public:
    using Union_File_blobData = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // File_base
    static result_t _new(v8::Local<v8::Array> blobParts, exlib::string name, FileOptions* options, obj_ptr<File_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_File_blobData blobData, exlib::string name, FileOptions* options, obj_ptr<File_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(FileInit* options, obj_ptr<File_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t get_lastModified(double& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<File_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastModified(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/FileOptions.h"
#include "ifs/Buffer.h"
#include "ifs/FileInit.h"
#include "File.inl.h"
