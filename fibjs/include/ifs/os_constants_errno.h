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

class os_constants_errno_base : public object_base {
    DECLARE_CLASS(os_constants_errno_base);

public:
    enum {
        C_E2BIG = 7,
        C_EACCES = 13,
        C_EADDRINUSE = 98,
        C_EADDRNOTAVAIL = 99,
        C_EAFNOSUPPORT = 97,
        C_EAGAIN = 11,
        C_EALREADY = 114,
        C_EBADF = 9,
        C_EBADMSG = 74,
        C_EBUSY = 16,
        C_ECANCELED = 125,
        C_ECHILD = 10,
        C_ECONNABORTED = 103,
        C_ECONNREFUSED = 111,
        C_ECONNRESET = 104,
        C_EDEADLK = 35,
        C_EDESTADDRREQ = 89,
        C_EDOM = 33,
        C_EDQUOT = 122,
        C_EEXIST = 17,
        C_EFAULT = 14,
        C_EFBIG = 27,
        C_EHOSTUNREACH = 113,
        C_EIDRM = 43,
        C_EILSEQ = 84,
        C_EINPROGRESS = 115,
        C_EINTR = 4,
        C_EINVAL = 22,
        C_EIO = 5,
        C_EISCONN = 106,
        C_EISDIR = 21,
        C_ELOOP = 40,
        C_EMFILE = 24,
        C_EMLINK = 31,
        C_EMSGSIZE = 90,
        C_EMULTIHOP = 72,
        C_ENAMETOOLONG = 36,
        C_ENETDOWN = 100,
        C_ENETRESET = 102,
        C_ENETUNREACH = 101,
        C_ENFILE = 23,
        C_ENOBUFS = 105,
        C_ENODATA = 61,
        C_ENODEV = 19,
        C_ENOENT = 2,
        C_ENOEXEC = 8,
        C_ENOLCK = 37,
        C_ENOLINK = 67,
        C_ENOMEM = 12,
        C_ENOMSG = 42,
        C_ENOPROTOOPT = 92,
        C_ENOSPC = 28,
        C_ENOSR = 63,
        C_ENOSTR = 60,
        C_ENOSYS = 38,
        C_ENOTCONN = 107,
        C_ENOTDIR = 20,
        C_ENOTEMPTY = 39,
        C_ENOTSOCK = 88,
        C_ENOTSUP = 95,
        C_ENOTTY = 25,
        C_ENXIO = 6,
        C_EOPNOTSUPP = 95,
        C_EOVERFLOW = 75,
        C_EPERM = 1,
        C_EPIPE = 32,
        C_EPROTO = 71,
        C_EPROTONOSUPPORT = 93,
        C_EPROTOTYPE = 91,
        C_ERANGE = 34,
        C_EROFS = 30,
        C_ESPIPE = 29,
        C_ESRCH = 3,
        C_ESTALE = 116,
        C_ETIME = 62,
        C_ETIMEDOUT = 110,
        C_ETXTBSY = 26,
        C_EWOULDBLOCK = 11,
        C_EXDEV = 18
    };

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<os_constants_errno_base>& retVal)
    { return result_t::type_mismatch(); }
};
}
#include "os_constants_errno.inl.h"
