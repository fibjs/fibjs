/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "fs_constants.h"


namespace fibjs {
inline ClassInfo& fs_constants_base::class_info()
{
    static ClassData::ClassConst s_const[] = {
        { "SEEK_SET", ClassData::CONST_Integer, { .intValue = C_SEEK_SET } },
        { "SEEK_CUR", ClassData::CONST_Integer, { .intValue = C_SEEK_CUR } },
        { "SEEK_END", ClassData::CONST_Integer, { .intValue = C_SEEK_END } },
        { "UV_FS_SYMLINK_DIR", ClassData::CONST_Integer, { .intValue = C_UV_FS_SYMLINK_DIR } },
        { "UV_FS_SYMLINK_JUNCTION", ClassData::CONST_Integer, { .intValue = C_UV_FS_SYMLINK_JUNCTION } },
        { "O_RDONLY", ClassData::CONST_Integer, { .intValue = C_O_RDONLY } },
        { "O_WRONLY", ClassData::CONST_Integer, { .intValue = C_O_WRONLY } },
        { "O_RDWR", ClassData::CONST_Integer, { .intValue = C_O_RDWR } },
        { "UV_DIRENT_UNKNOWN", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_UNKNOWN } },
        { "UV_DIRENT_FILE", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_FILE } },
        { "UV_DIRENT_DIR", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_DIR } },
        { "UV_DIRENT_LINK", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_LINK } },
        { "UV_DIRENT_FIFO", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_FIFO } },
        { "UV_DIRENT_SOCKET", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_SOCKET } },
        { "UV_DIRENT_CHAR", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_CHAR } },
        { "UV_DIRENT_BLOCK", ClassData::CONST_Integer, { .intValue = C_UV_DIRENT_BLOCK } },
        { "S_IFMT", ClassData::CONST_Integer, { .intValue = C_S_IFMT } },
        { "S_IFREG", ClassData::CONST_Integer, { .intValue = C_S_IFREG } },
        { "S_IFDIR", ClassData::CONST_Integer, { .intValue = C_S_IFDIR } },
        { "S_IFCHR", ClassData::CONST_Integer, { .intValue = C_S_IFCHR } },
        { "S_IFBLK", ClassData::CONST_Integer, { .intValue = C_S_IFBLK } },
        { "S_IFIFO", ClassData::CONST_Integer, { .intValue = C_S_IFIFO } },
        { "S_IFLNK", ClassData::CONST_Integer, { .intValue = C_S_IFLNK } },
        { "S_IFSOCK", ClassData::CONST_Integer, { .intValue = C_S_IFSOCK } },
        { "O_CREAT", ClassData::CONST_Integer, { .intValue = C_O_CREAT } },
        { "O_EXCL", ClassData::CONST_Integer, { .intValue = C_O_EXCL } },
        { "UV_FS_O_FILEMAP", ClassData::CONST_Integer, { .intValue = C_UV_FS_O_FILEMAP } },
        { "O_NOCTTY", ClassData::CONST_Integer, { .intValue = C_O_NOCTTY } },
        { "O_TRUNC", ClassData::CONST_Integer, { .intValue = C_O_TRUNC } },
        { "O_APPEND", ClassData::CONST_Integer, { .intValue = C_O_APPEND } },
        { "O_DIRECTORY", ClassData::CONST_Integer, { .intValue = C_O_DIRECTORY } },
        { "O_NOFOLLOW", ClassData::CONST_Integer, { .intValue = C_O_NOFOLLOW } },
        { "O_SYNC", ClassData::CONST_Integer, { .intValue = C_O_SYNC } },
        { "O_DSYNC", ClassData::CONST_Integer, { .intValue = C_O_DSYNC } },
        { "O_SYMLINK", ClassData::CONST_Integer, { .intValue = C_O_SYMLINK } },
        { "O_NONBLOCK", ClassData::CONST_Integer, { .intValue = C_O_NONBLOCK } },
        { "S_IRWXU", ClassData::CONST_Integer, { .intValue = C_S_IRWXU } },
        { "S_IRUSR", ClassData::CONST_Integer, { .intValue = C_S_IRUSR } },
        { "S_IWUSR", ClassData::CONST_Integer, { .intValue = C_S_IWUSR } },
        { "S_IXUSR", ClassData::CONST_Integer, { .intValue = C_S_IXUSR } },
        { "S_IRWXG", ClassData::CONST_Integer, { .intValue = C_S_IRWXG } },
        { "S_IRGRP", ClassData::CONST_Integer, { .intValue = C_S_IRGRP } },
        { "S_IWGRP", ClassData::CONST_Integer, { .intValue = C_S_IWGRP } },
        { "S_IXGRP", ClassData::CONST_Integer, { .intValue = C_S_IXGRP } },
        { "S_IRWXO", ClassData::CONST_Integer, { .intValue = C_S_IRWXO } },
        { "S_IROTH", ClassData::CONST_Integer, { .intValue = C_S_IROTH } },
        { "S_IWOTH", ClassData::CONST_Integer, { .intValue = C_S_IWOTH } },
        { "S_IXOTH", ClassData::CONST_Integer, { .intValue = C_S_IXOTH } },
        { "F_OK", ClassData::CONST_Integer, { .intValue = C_F_OK } },
        { "R_OK", ClassData::CONST_Integer, { .intValue = C_R_OK } },
        { "W_OK", ClassData::CONST_Integer, { .intValue = C_W_OK } },
        { "X_OK", ClassData::CONST_Integer, { .intValue = C_X_OK } },
        { "UV_FS_COPYFILE_EXCL", ClassData::CONST_Integer, { .intValue = C_UV_FS_COPYFILE_EXCL } },
        { "COPYFILE_EXCL", ClassData::CONST_Integer, { .intValue = C_COPYFILE_EXCL } },
        { "UV_FS_COPYFILE_FICLONE", ClassData::CONST_Integer, { .intValue = C_UV_FS_COPYFILE_FICLONE } },
        { "COPYFILE_FICLONE", ClassData::CONST_Integer, { .intValue = C_COPYFILE_FICLONE } },
        { "UV_FS_COPYFILE_FICLONE_FORCE", ClassData::CONST_Integer, { .intValue = C_UV_FS_COPYFILE_FICLONE_FORCE } },
        { "COPYFILE_FICLONE_FORCE", ClassData::CONST_Integer, { .intValue = C_COPYFILE_FICLONE_FORCE } },
        { "EXTENSIONLESS_FORMAT_JAVASCRIPT", ClassData::CONST_Integer, { .intValue = C_EXTENSIONLESS_FORMAT_JAVASCRIPT } },
        { "EXTENSIONLESS_FORMAT_WASM", ClassData::CONST_Integer, { .intValue = C_EXTENSIONLESS_FORMAT_WASM } }
    };

    static ClassData s_cd = {
        "fs_constants", true, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

}
