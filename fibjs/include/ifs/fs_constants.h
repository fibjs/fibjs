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

class fs_constants_base : public object_base {
    DECLARE_CLASS(fs_constants_base);

public:
    enum {
        C_SEEK_SET = 0,
        C_SEEK_CUR = 1,
        C_SEEK_END = 2,
        C_UV_FS_SYMLINK_DIR = 1,
        C_UV_FS_SYMLINK_JUNCTION = 2,
        C_O_RDONLY = 0,
        C_O_WRONLY = 1,
        C_O_RDWR = 2,
        C_UV_DIRENT_UNKNOWN = 0,
        C_UV_DIRENT_FILE = 1,
        C_UV_DIRENT_DIR = 2,
        C_UV_DIRENT_LINK = 3,
        C_UV_DIRENT_FIFO = 4,
        C_UV_DIRENT_SOCKET = 5,
        C_UV_DIRENT_CHAR = 6,
        C_UV_DIRENT_BLOCK = 7,
        C_S_IFMT = 61440,
        C_S_IFREG = 32768,
        C_S_IFDIR = 16384,
        C_S_IFCHR = 8192,
        C_S_IFBLK = 24576,
        C_S_IFIFO = 4096,
        C_S_IFLNK = 40960,
        C_S_IFSOCK = 49152,
        C_O_CREAT = 512,
        C_O_EXCL = 2048,
        C_UV_FS_O_FILEMAP = 0,
        C_O_NOCTTY = 131072,
        C_O_TRUNC = 1024,
        C_O_APPEND = 8,
        C_O_DIRECTORY = 1048576,
        C_O_NOFOLLOW = 256,
        C_O_SYNC = 128,
        C_O_DSYNC = 4194304,
        C_O_SYMLINK = 2097152,
        C_O_NONBLOCK = 4,
        C_S_IRWXU = 448,
        C_S_IRUSR = 256,
        C_S_IWUSR = 128,
        C_S_IXUSR = 64,
        C_S_IRWXG = 56,
        C_S_IRGRP = 32,
        C_S_IWGRP = 16,
        C_S_IXGRP = 8,
        C_S_IRWXO = 7,
        C_S_IROTH = 4,
        C_S_IWOTH = 2,
        C_S_IXOTH = 1,
        C_F_OK = 0,
        C_R_OK = 4,
        C_W_OK = 2,
        C_X_OK = 1,
        C_UV_FS_COPYFILE_EXCL = 1,
        C_COPYFILE_EXCL = 1,
        C_UV_FS_COPYFILE_FICLONE = 2,
        C_COPYFILE_FICLONE = 2,
        C_UV_FS_COPYFILE_FICLONE_FORCE = 4,
        C_COPYFILE_FICLONE_FORCE = 4,
        C_EXTENSIONLESS_FORMAT_JAVASCRIPT = 0,
        C_EXTENSIONLESS_FORMAT_WASM = 1
    };

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<fs_constants_base>& retVal)
    { return result_t::type_mismatch(); }
};
}
#include "fs_constants.inl.h"
