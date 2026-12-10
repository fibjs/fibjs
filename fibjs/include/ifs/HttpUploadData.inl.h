/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "HttpUploadData.h"


namespace fibjs {
inline ClassInfo& HttpUploadData_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "fileName", s_get_fileName, block_set, false },
        { "contentType", s_get_contentType, block_set, false },
        { "contentTransferEncoding", s_get_contentTransferEncoding, block_set, false },
        { "body", s_get_body, block_set, false }
    };

    static ClassData s_cd = {
        "HttpUploadData", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void HttpUploadData_base::s_get_fileName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpUploadData_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fileName(vr);

    METHOD_RETURN();
}

inline void HttpUploadData_base::s_get_contentType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpUploadData_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_contentType(vr);

    METHOD_RETURN();
}

inline void HttpUploadData_base::s_get_contentTransferEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpUploadData_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_contentTransferEncoding(vr);

    METHOD_RETURN();
}

inline void HttpUploadData_base::s_get_body(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SeekableStream_base> vr;

    METHOD_INSTANCE(HttpUploadData_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_body(vr);

    METHOD_RETURN();
}

}
