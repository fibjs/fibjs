/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "os_constants_errno.h"


namespace fibjs {
inline ClassInfo& os_constants_errno_base::class_info()
{
    static ClassData::ClassConst s_const[] = {
        { "E2BIG", ClassData::CONST_Integer, { .intValue = C_E2BIG } },
        { "EACCES", ClassData::CONST_Integer, { .intValue = C_EACCES } },
        { "EADDRINUSE", ClassData::CONST_Integer, { .intValue = C_EADDRINUSE } },
        { "EADDRNOTAVAIL", ClassData::CONST_Integer, { .intValue = C_EADDRNOTAVAIL } },
        { "EAFNOSUPPORT", ClassData::CONST_Integer, { .intValue = C_EAFNOSUPPORT } },
        { "EAGAIN", ClassData::CONST_Integer, { .intValue = C_EAGAIN } },
        { "EALREADY", ClassData::CONST_Integer, { .intValue = C_EALREADY } },
        { "EBADF", ClassData::CONST_Integer, { .intValue = C_EBADF } },
        { "EBADMSG", ClassData::CONST_Integer, { .intValue = C_EBADMSG } },
        { "EBUSY", ClassData::CONST_Integer, { .intValue = C_EBUSY } },
        { "ECANCELED", ClassData::CONST_Integer, { .intValue = C_ECANCELED } },
        { "ECHILD", ClassData::CONST_Integer, { .intValue = C_ECHILD } },
        { "ECONNABORTED", ClassData::CONST_Integer, { .intValue = C_ECONNABORTED } },
        { "ECONNREFUSED", ClassData::CONST_Integer, { .intValue = C_ECONNREFUSED } },
        { "ECONNRESET", ClassData::CONST_Integer, { .intValue = C_ECONNRESET } },
        { "EDEADLK", ClassData::CONST_Integer, { .intValue = C_EDEADLK } },
        { "EDESTADDRREQ", ClassData::CONST_Integer, { .intValue = C_EDESTADDRREQ } },
        { "EDOM", ClassData::CONST_Integer, { .intValue = C_EDOM } },
        { "EDQUOT", ClassData::CONST_Integer, { .intValue = C_EDQUOT } },
        { "EEXIST", ClassData::CONST_Integer, { .intValue = C_EEXIST } },
        { "EFAULT", ClassData::CONST_Integer, { .intValue = C_EFAULT } },
        { "EFBIG", ClassData::CONST_Integer, { .intValue = C_EFBIG } },
        { "EHOSTUNREACH", ClassData::CONST_Integer, { .intValue = C_EHOSTUNREACH } },
        { "EIDRM", ClassData::CONST_Integer, { .intValue = C_EIDRM } },
        { "EILSEQ", ClassData::CONST_Integer, { .intValue = C_EILSEQ } },
        { "EINPROGRESS", ClassData::CONST_Integer, { .intValue = C_EINPROGRESS } },
        { "EINTR", ClassData::CONST_Integer, { .intValue = C_EINTR } },
        { "EINVAL", ClassData::CONST_Integer, { .intValue = C_EINVAL } },
        { "EIO", ClassData::CONST_Integer, { .intValue = C_EIO } },
        { "EISCONN", ClassData::CONST_Integer, { .intValue = C_EISCONN } },
        { "EISDIR", ClassData::CONST_Integer, { .intValue = C_EISDIR } },
        { "ELOOP", ClassData::CONST_Integer, { .intValue = C_ELOOP } },
        { "EMFILE", ClassData::CONST_Integer, { .intValue = C_EMFILE } },
        { "EMLINK", ClassData::CONST_Integer, { .intValue = C_EMLINK } },
        { "EMSGSIZE", ClassData::CONST_Integer, { .intValue = C_EMSGSIZE } },
        { "EMULTIHOP", ClassData::CONST_Integer, { .intValue = C_EMULTIHOP } },
        { "ENAMETOOLONG", ClassData::CONST_Integer, { .intValue = C_ENAMETOOLONG } },
        { "ENETDOWN", ClassData::CONST_Integer, { .intValue = C_ENETDOWN } },
        { "ENETRESET", ClassData::CONST_Integer, { .intValue = C_ENETRESET } },
        { "ENETUNREACH", ClassData::CONST_Integer, { .intValue = C_ENETUNREACH } },
        { "ENFILE", ClassData::CONST_Integer, { .intValue = C_ENFILE } },
        { "ENOBUFS", ClassData::CONST_Integer, { .intValue = C_ENOBUFS } },
        { "ENODATA", ClassData::CONST_Integer, { .intValue = C_ENODATA } },
        { "ENODEV", ClassData::CONST_Integer, { .intValue = C_ENODEV } },
        { "ENOENT", ClassData::CONST_Integer, { .intValue = C_ENOENT } },
        { "ENOEXEC", ClassData::CONST_Integer, { .intValue = C_ENOEXEC } },
        { "ENOLCK", ClassData::CONST_Integer, { .intValue = C_ENOLCK } },
        { "ENOLINK", ClassData::CONST_Integer, { .intValue = C_ENOLINK } },
        { "ENOMEM", ClassData::CONST_Integer, { .intValue = C_ENOMEM } },
        { "ENOMSG", ClassData::CONST_Integer, { .intValue = C_ENOMSG } },
        { "ENOPROTOOPT", ClassData::CONST_Integer, { .intValue = C_ENOPROTOOPT } },
        { "ENOSPC", ClassData::CONST_Integer, { .intValue = C_ENOSPC } },
        { "ENOSR", ClassData::CONST_Integer, { .intValue = C_ENOSR } },
        { "ENOSTR", ClassData::CONST_Integer, { .intValue = C_ENOSTR } },
        { "ENOSYS", ClassData::CONST_Integer, { .intValue = C_ENOSYS } },
        { "ENOTCONN", ClassData::CONST_Integer, { .intValue = C_ENOTCONN } },
        { "ENOTDIR", ClassData::CONST_Integer, { .intValue = C_ENOTDIR } },
        { "ENOTEMPTY", ClassData::CONST_Integer, { .intValue = C_ENOTEMPTY } },
        { "ENOTSOCK", ClassData::CONST_Integer, { .intValue = C_ENOTSOCK } },
        { "ENOTSUP", ClassData::CONST_Integer, { .intValue = C_ENOTSUP } },
        { "ENOTTY", ClassData::CONST_Integer, { .intValue = C_ENOTTY } },
        { "ENXIO", ClassData::CONST_Integer, { .intValue = C_ENXIO } },
        { "EOPNOTSUPP", ClassData::CONST_Integer, { .intValue = C_EOPNOTSUPP } },
        { "EOVERFLOW", ClassData::CONST_Integer, { .intValue = C_EOVERFLOW } },
        { "EPERM", ClassData::CONST_Integer, { .intValue = C_EPERM } },
        { "EPIPE", ClassData::CONST_Integer, { .intValue = C_EPIPE } },
        { "EPROTO", ClassData::CONST_Integer, { .intValue = C_EPROTO } },
        { "EPROTONOSUPPORT", ClassData::CONST_Integer, { .intValue = C_EPROTONOSUPPORT } },
        { "EPROTOTYPE", ClassData::CONST_Integer, { .intValue = C_EPROTOTYPE } },
        { "ERANGE", ClassData::CONST_Integer, { .intValue = C_ERANGE } },
        { "EROFS", ClassData::CONST_Integer, { .intValue = C_EROFS } },
        { "ESPIPE", ClassData::CONST_Integer, { .intValue = C_ESPIPE } },
        { "ESRCH", ClassData::CONST_Integer, { .intValue = C_ESRCH } },
        { "ESTALE", ClassData::CONST_Integer, { .intValue = C_ESTALE } },
        { "ETIME", ClassData::CONST_Integer, { .intValue = C_ETIME } },
        { "ETIMEDOUT", ClassData::CONST_Integer, { .intValue = C_ETIMEDOUT } },
        { "ETXTBSY", ClassData::CONST_Integer, { .intValue = C_ETXTBSY } },
        { "EWOULDBLOCK", ClassData::CONST_Integer, { .intValue = C_EWOULDBLOCK } },
        { "EXDEV", ClassData::CONST_Integer, { .intValue = C_EXDEV } }
    };

    static ClassData s_cd = {
        "os_constants_errno", true, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

}
