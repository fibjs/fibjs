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
#include <boost/preprocessor.hpp>

namespace fibjs {

class fs_constants_base;
class Stat_base;
class DirEntry_base;
class Dir_base;
class FileStream_base;
class StatOptions;
class MkdirOptions;
class FileHandle_base;
class Buffer_base;
class EncodingOptions;
class ReaddirOptions;
class SeekableStream_base;
class BufferedStream_base;
class ReadFileOptions;
class WriteFileOptions;
class AppendFileOptions;
class FSWatcher_base;
class WatchOptions;
class StatsWatcher_base;
class WatchFileOptions;
class Options_fs_rmdir_opt;
class Options_fs_rm_opt;
class Options_fs_cp_opts;
class Options_fs_glob_opts;
class Options_fs_createReadStream_options;
class Options_fs_createWriteStream_options;

class fs_base : public object_base {
    DECLARE_CLASS(fs_base);

public:
    using Union_mkdir_mode = std::variant<exlib::string, int32_t, obj_ptr<MkdirOptions>>;
    using Union_chmod_mode = std::variant<exlib::string, int32_t>;
    using Union_lchmod_mode = std::variant<exlib::string, int32_t>;
    using Union_utimes_atime = std::variant<double, date_t, exlib::string>;
    using Union_utimes_mtime = std::variant<double, date_t, exlib::string>;
    using Union_lutimes_atime = std::variant<double, date_t, exlib::string>;
    using Union_lutimes_mtime = std::variant<double, date_t, exlib::string>;
    using Union_fstat_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_readlink_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_readlink_options = std::variant<obj_ptr<EncodingOptions>, exlib::string>;
    using Union_realpath_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_realpath_options = std::variant<obj_ptr<EncodingOptions>, exlib::string>;
    using Union_read_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_fchmod_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_fchown_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_futimes_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_futimes_atime = std::variant<double, date_t, exlib::string>;
    using Union_futimes_mtime = std::variant<double, date_t, exlib::string>;
    using Union_fdatasync_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_fsync_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_ftruncate_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_readdir_opts = std::variant<obj_ptr<ReaddirOptions>, exlib::string>;
    using Union_readdir_ret = std::variant<std::vector<obj_ptr<DirEntry_base>>, std::vector<obj_ptr<Buffer_base>>, std::vector<exlib::string>>;
    using Union_glob_ret = std::variant<std::vector<obj_ptr<DirEntry_base>>, std::vector<exlib::string>>;
    using Union_openFile_flags = std::variant<exlib::string, int32_t>;
    using Union_open_mode = std::variant<exlib::string, int32_t>;
    using Union_close_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_readFile_fname = std::variant<obj_ptr<FileHandle_base>, exlib::string, int32_t>;
    using Union_readFile_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_write_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;
    using Union_writeFile_fname = std::variant<obj_ptr<FileHandle_base>, exlib::string, int32_t>;
    using Union_writeFile_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_appendFile_fname = std::variant<obj_ptr<FileHandle_base>, exlib::string, int32_t>;
    using Union_appendFile_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setZipFS_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    enum {
        C_SEEK_SET = 0,
        C_SEEK_CUR = 1,
        C_SEEK_END = 2,
        C_F_OK = 0,
        C_R_OK = 4,
        C_W_OK = 2,
        C_X_OK = 1
    };

public:
    class StatfsType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("type"), GetReturnValue(isolate, type)).Check();
            retVal->Set(context, isolate->NewStringLiteral("bsize"), GetReturnValue(isolate, bsize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("blocks"), GetReturnValue(isolate, blocks)).Check();
            retVal->Set(context, isolate->NewStringLiteral("bfree"), GetReturnValue(isolate, bfree)).Check();
            retVal->Set(context, isolate->NewStringLiteral("bavail"), GetReturnValue(isolate, bavail)).Check();
            retVal->Set(context, isolate->NewStringLiteral("files"), GetReturnValue(isolate, files)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ffree"), GetReturnValue(isolate, ffree)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, type));
            args.push_back(GetReturnValue(isolate, bsize));
            args.push_back(GetReturnValue(isolate, blocks));
            args.push_back(GetReturnValue(isolate, bfree));
            args.push_back(GetReturnValue(isolate, bavail));
            args.push_back(GetReturnValue(isolate, files));
            args.push_back(GetReturnValue(isolate, ffree));
        }

    public:
        double type;
        double bsize;
        double blocks;
        double bfree;
        double bavail;
        double files;
        double ffree;
    };

public:
    // fs_base
    static result_t exists(exlib::string path, bool& retVal, AsyncHandle ac);
    static result_t exists(exlib::string path, StatOptions* options, bool& retVal, AsyncHandle ac);
    static result_t access(exlib::string path, int32_t mode, AsyncHandle ac);
    static result_t link(exlib::string oldPath, exlib::string newPath, AsyncHandle ac);
    static result_t unlink(exlib::string path, AsyncHandle ac);
    static result_t mkdir(exlib::string path, Union_mkdir_mode mode, exlib::string& retVal, AsyncHandle ac);
    static result_t mkdtemp(exlib::string prefix, exlib::string& retVal, AsyncHandle ac);
    static result_t rmdir(exlib::string path, Options_fs_rmdir_opt* opt, AsyncHandle ac);
    static result_t rm(exlib::string path, Options_fs_rm_opt* opt, AsyncHandle ac);
    static result_t rename(exlib::string from, exlib::string to, AsyncHandle ac);
    static result_t copyFile(exlib::string from, exlib::string to, int32_t mode, AsyncHandle ac);
    static result_t cp(exlib::string src, exlib::string dest, Options_fs_cp_opts* opts, AsyncHandle ac);
    static result_t chmod(exlib::string path, Union_chmod_mode mode, AsyncHandle ac);
    static result_t lchmod(exlib::string path, Union_lchmod_mode mode, AsyncHandle ac);
    static result_t chown(exlib::string path, int32_t uid, int32_t gid, AsyncHandle ac);
    static result_t lchown(exlib::string path, int32_t uid, int32_t gid, AsyncHandle ac);
    static result_t utimes(exlib::string path, Union_utimes_atime atime, Union_utimes_mtime mtime, AsyncHandle ac);
    static result_t lutimes(exlib::string path, Union_lutimes_atime atime, Union_lutimes_mtime mtime, AsyncHandle ac);
    static result_t stat(exlib::string path, obj_ptr<Stat_base>& retVal, AsyncHandle ac);
    static result_t stat(exlib::string path, StatOptions* options, obj_ptr<Stat_base>& retVal, AsyncHandle ac);
    static result_t lstat(exlib::string path, obj_ptr<Stat_base>& retVal, AsyncHandle ac);
    static result_t lstat(exlib::string path, StatOptions* options, obj_ptr<Stat_base>& retVal, AsyncHandle ac);
    static result_t fstat(Union_fstat_fd fd, obj_ptr<Stat_base>& retVal, AsyncHandle ac);
    static result_t fstat(Union_fstat_fd fd, StatOptions* options, obj_ptr<Stat_base>& retVal, AsyncHandle ac);
    static result_t readlink(exlib::string path, Union_readlink_ret& retVal, AsyncHandle ac);
    static result_t readlink(exlib::string path, Union_readlink_options options, Union_readlink_ret& retVal, AsyncHandle ac);
    static result_t realpath(exlib::string path, Union_realpath_ret& retVal, AsyncHandle ac);
    static result_t realpath(exlib::string path, Union_realpath_options options, Union_realpath_ret& retVal, AsyncHandle ac);
    static result_t symlink(exlib::string target, exlib::string linkpath, exlib::string type, AsyncHandle ac);
    static result_t truncate(exlib::string path, int32_t len, AsyncHandle ac);
    static result_t read(Union_read_fd fd, Buffer_base* buffer, int32_t offset, int32_t length, int32_t position, int32_t& retVal, AsyncHandle ac);
    static result_t fchmod(Union_fchmod_fd fd, int32_t mode, AsyncHandle ac);
    static result_t fchown(Union_fchown_fd fd, int32_t uid, int32_t gid, AsyncHandle ac);
    static result_t futimes(Union_futimes_fd fd, Union_futimes_atime atime, Union_futimes_mtime mtime, AsyncHandle ac);
    static result_t fdatasync(Union_fdatasync_fd fd, AsyncHandle ac);
    static result_t fsync(Union_fsync_fd fd, AsyncHandle ac);
    static result_t ftruncate(Union_ftruncate_fd fd, int32_t len, AsyncHandle ac);
    static result_t statfs(exlib::string path, obj_ptr<StatfsType>& retVal, AsyncHandle ac);
    static result_t readdir(exlib::string path, std::vector<exlib::string>& retVal, AsyncHandle ac);
    static result_t readdir(exlib::string path, Union_readdir_opts opts, Union_readdir_ret& retVal, AsyncHandle ac);
    static result_t opendir(exlib::string path, obj_ptr<Dir_base>& retVal, AsyncHandle ac);
    static result_t glob(exlib::string pattern, std::vector<exlib::string>& retVal, AsyncHandle ac);
    static result_t glob(exlib::string pattern, Options_fs_glob_opts* opts, Union_glob_ret& retVal, AsyncHandle ac);
    static result_t glob(std::vector<exlib::string>& patterns, std::vector<exlib::string>& retVal, AsyncHandle ac);
    static result_t glob(std::vector<exlib::string>& patterns, Options_fs_glob_opts* opts, Union_glob_ret& retVal, AsyncHandle ac);
    static result_t createReadStream(exlib::string fname, Options_fs_createReadStream_options* options, obj_ptr<SeekableStream_base>& retVal, AsyncHandle ac);
    static result_t createWriteStream(exlib::string fname, Options_fs_createWriteStream_options* options, obj_ptr<SeekableStream_base>& retVal, AsyncHandle ac);
    static result_t openFile(exlib::string fname, Union_openFile_flags flags, obj_ptr<SeekableStream_base>& retVal, AsyncHandle ac);
    static result_t open(exlib::string fname, int32_t flags, int32_t mode, obj_ptr<FileHandle_base>& retVal, AsyncHandle ac);
    static result_t open(exlib::string fname, exlib::string flags, Union_open_mode mode, obj_ptr<FileHandle_base>& retVal, AsyncHandle ac);
    static result_t open(exlib::string fname, exlib::string flags, int32_t mode, obj_ptr<FileHandle_base>& retVal, AsyncHandle ac);
    static result_t close(Union_close_fd fd, AsyncHandle ac);
    static result_t openTextStream(exlib::string fname, exlib::string flags, obj_ptr<BufferedStream_base>& retVal, AsyncHandle ac);
    static result_t readTextFile(exlib::string fname, exlib::string& retVal, AsyncHandle ac);
    static result_t readFile(Union_readFile_fname fname, ReadFileOptions* options, Union_readFile_ret& retVal, AsyncHandle ac);
    static result_t readFile(Union_readFile_fname fname, exlib::string options, Union_readFile_ret& retVal, AsyncHandle ac);
    static result_t readLines(exlib::string fname, int32_t maxlines, std::vector<exlib::string>& retVal);
    static result_t write(Union_write_fd fd, Buffer_base* buffer, int32_t offset, int32_t length, int32_t position, int32_t& retVal, AsyncHandle ac);
    static result_t write(Union_write_fd fd, exlib::string string, int32_t position, exlib::string encoding, int32_t& retVal, AsyncHandle ac);
    static result_t writeTextFile(exlib::string fname, exlib::string txt, int32_t& retVal, AsyncHandle ac);
    static result_t writeFile(Union_writeFile_fname fname, Union_writeFile_data data, WriteFileOptions* opt, int32_t& retVal, AsyncHandle ac);
    static result_t writeFile(Union_writeFile_fname fname, Union_writeFile_data data, exlib::string opt, int32_t& retVal, AsyncHandle ac);
    static result_t appendFile(Union_appendFile_fname fname, Union_appendFile_data data, AppendFileOptions* options, int32_t& retVal, AsyncHandle ac);
    static result_t appendFile(Union_appendFile_fname fname, Union_appendFile_data data, exlib::string options, int32_t& retVal, AsyncHandle ac);
    static result_t setZipFS(exlib::string fname, Union_setZipFS_data data);
    static result_t clearZipFS(exlib::string fname);
    static result_t watch(exlib::string fname, obj_ptr<FSWatcher_base>& retVal);
    static result_t watch(exlib::string fname, v8::Local<v8::Function> callback, obj_ptr<FSWatcher_base>& retVal);
    static result_t watch(exlib::string fname, WatchOptions* options, obj_ptr<FSWatcher_base>& retVal);
    static result_t watch(exlib::string fname, WatchOptions* options, v8::Local<v8::Function> callback, obj_ptr<FSWatcher_base>& retVal);
    static result_t watchFile(exlib::string fname, v8::Local<v8::Function> callback, obj_ptr<StatsWatcher_base>& retVal);
    static result_t watchFile(exlib::string fname, WatchFileOptions* options, v8::Local<v8::Function> callback, obj_ptr<StatsWatcher_base>& retVal);
    static result_t unwatchFile(exlib::string fname);
    static result_t unwatchFile(exlib::string fname, v8::Local<v8::Function> callback);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<fs_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_exists(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_access(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_link(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_unlink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_mkdir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_mkdtemp(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_rmdir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_rm(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_rename(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_copyFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_cp(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_chmod(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lchmod(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_chown(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lchown(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_utimes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lutimes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_stat(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lstat(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fstat(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_readlink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_realpath(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_symlink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_truncate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fchmod(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fchown(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_futimes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fdatasync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fsync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_ftruncate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_statfs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_readdir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_opendir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_glob(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createReadStream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createWriteStream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_open(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openTextStream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_readTextFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_readFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_readLines(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_writeTextFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_writeFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_appendFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setZipFS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clearZipFS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_watch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_watchFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_unwatchFile(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE2(fs_base, exists, exlib::string, bool);
    ASYNC_STATICVALUE3(fs_base, exists, exlib::string, obj_ptr<StatOptions>, bool);
    ASYNC_STATIC2(fs_base, access, exlib::string, int32_t);
    ASYNC_STATIC2(fs_base, link, exlib::string, exlib::string);
    ASYNC_STATIC1(fs_base, unlink, exlib::string);
    ASYNC_STATICVALUE3(fs_base, mkdir, exlib::string, Union_mkdir_mode, exlib::string);
    ASYNC_STATICVALUE2(fs_base, mkdtemp, exlib::string, exlib::string);
    ASYNC_STATIC2(fs_base, rmdir, exlib::string, obj_ptr<Options_fs_rmdir_opt>);
    ASYNC_STATIC2(fs_base, rm, exlib::string, obj_ptr<Options_fs_rm_opt>);
    ASYNC_STATIC2(fs_base, rename, exlib::string, exlib::string);
    ASYNC_STATIC3(fs_base, copyFile, exlib::string, exlib::string, int32_t);
    ASYNC_STATIC3(fs_base, cp, exlib::string, exlib::string, obj_ptr<Options_fs_cp_opts>);
    ASYNC_STATIC2(fs_base, chmod, exlib::string, Union_chmod_mode);
    ASYNC_STATIC2(fs_base, lchmod, exlib::string, Union_lchmod_mode);
    ASYNC_STATIC3(fs_base, chown, exlib::string, int32_t, int32_t);
    ASYNC_STATIC3(fs_base, lchown, exlib::string, int32_t, int32_t);
    ASYNC_STATIC3(fs_base, utimes, exlib::string, Union_utimes_atime, Union_utimes_mtime);
    ASYNC_STATIC3(fs_base, lutimes, exlib::string, Union_lutimes_atime, Union_lutimes_mtime);
    ASYNC_STATICVALUE2(fs_base, stat, exlib::string, obj_ptr<Stat_base>);
    ASYNC_STATICVALUE3(fs_base, stat, exlib::string, obj_ptr<StatOptions>, obj_ptr<Stat_base>);
    ASYNC_STATICVALUE2(fs_base, lstat, exlib::string, obj_ptr<Stat_base>);
    ASYNC_STATICVALUE3(fs_base, lstat, exlib::string, obj_ptr<StatOptions>, obj_ptr<Stat_base>);
    ASYNC_STATICVALUE2(fs_base, fstat, Union_fstat_fd, obj_ptr<Stat_base>);
    ASYNC_STATICVALUE3(fs_base, fstat, Union_fstat_fd, obj_ptr<StatOptions>, obj_ptr<Stat_base>);
    ASYNC_STATICVALUE2(fs_base, readlink, exlib::string, Union_readlink_ret);
    ASYNC_STATICVALUE3(fs_base, readlink, exlib::string, Union_readlink_options, Union_readlink_ret);
    ASYNC_STATICVALUE2(fs_base, realpath, exlib::string, Union_realpath_ret);
    ASYNC_STATICVALUE3(fs_base, realpath, exlib::string, Union_realpath_options, Union_realpath_ret);
    ASYNC_STATIC3(fs_base, symlink, exlib::string, exlib::string, exlib::string);
    ASYNC_STATIC2(fs_base, truncate, exlib::string, int32_t);
    ASYNC_STATICVALUE6(fs_base, read, Union_read_fd, Buffer_base*, int32_t, int32_t, int32_t, int32_t);
    ASYNC_STATIC2(fs_base, fchmod, Union_fchmod_fd, int32_t);
    ASYNC_STATIC3(fs_base, fchown, Union_fchown_fd, int32_t, int32_t);
    ASYNC_STATIC3(fs_base, futimes, Union_futimes_fd, Union_futimes_atime, Union_futimes_mtime);
    ASYNC_STATIC1(fs_base, fdatasync, Union_fdatasync_fd);
    ASYNC_STATIC1(fs_base, fsync, Union_fsync_fd);
    ASYNC_STATIC2(fs_base, ftruncate, Union_ftruncate_fd, int32_t);
    ASYNC_STATICVALUE2(fs_base, statfs, exlib::string, obj_ptr<StatfsType>);
    ASYNC_STATICVALUE2(fs_base, readdir, exlib::string, std::vector<exlib::string>);
    ASYNC_STATICVALUE3(fs_base, readdir, exlib::string, Union_readdir_opts, Union_readdir_ret);
    ASYNC_STATICVALUE2(fs_base, opendir, exlib::string, obj_ptr<Dir_base>);
    ASYNC_STATICVALUE2(fs_base, glob, exlib::string, std::vector<exlib::string>);
    ASYNC_STATICVALUE3(fs_base, glob, exlib::string, obj_ptr<Options_fs_glob_opts>, Union_glob_ret);
    ASYNC_STATICVALUE2(fs_base, glob, std::vector<exlib::string>, std::vector<exlib::string>);
    ASYNC_STATICVALUE3(fs_base, glob, std::vector<exlib::string>, obj_ptr<Options_fs_glob_opts>, Union_glob_ret);
    ASYNC_STATICVALUE3(fs_base, createReadStream, exlib::string, obj_ptr<Options_fs_createReadStream_options>, obj_ptr<SeekableStream_base>);
    ASYNC_STATICVALUE3(fs_base, createWriteStream, exlib::string, obj_ptr<Options_fs_createWriteStream_options>, obj_ptr<SeekableStream_base>);
    ASYNC_STATICVALUE3(fs_base, openFile, exlib::string, Union_openFile_flags, obj_ptr<SeekableStream_base>);
    ASYNC_STATICVALUE4(fs_base, open, exlib::string, int32_t, int32_t, obj_ptr<FileHandle_base>);
    ASYNC_STATICVALUE4(fs_base, open, exlib::string, exlib::string, Union_open_mode, obj_ptr<FileHandle_base>);
    ASYNC_STATICVALUE4(fs_base, open, exlib::string, exlib::string, int32_t, obj_ptr<FileHandle_base>);
    ASYNC_STATIC1(fs_base, close, Union_close_fd);
    ASYNC_STATICVALUE3(fs_base, openTextStream, exlib::string, exlib::string, obj_ptr<BufferedStream_base>);
    ASYNC_STATICVALUE2(fs_base, readTextFile, exlib::string, exlib::string);
    ASYNC_STATICVALUE3(fs_base, readFile, Union_readFile_fname, obj_ptr<ReadFileOptions>, Union_readFile_ret);
    ASYNC_STATICVALUE3(fs_base, readFile, Union_readFile_fname, exlib::string, Union_readFile_ret);
    ASYNC_STATICVALUE6(fs_base, write, Union_write_fd, Buffer_base*, int32_t, int32_t, int32_t, int32_t);
    ASYNC_STATICVALUE5(fs_base, write, Union_write_fd, exlib::string, int32_t, exlib::string, int32_t);
    ASYNC_STATICVALUE3(fs_base, writeTextFile, exlib::string, exlib::string, int32_t);
    ASYNC_STATICVALUE4(fs_base, writeFile, Union_writeFile_fname, Union_writeFile_data, obj_ptr<WriteFileOptions>, int32_t);
    ASYNC_STATICVALUE4(fs_base, writeFile, Union_writeFile_fname, Union_writeFile_data, exlib::string, int32_t);
    ASYNC_STATICVALUE4(fs_base, appendFile, Union_appendFile_fname, Union_appendFile_data, obj_ptr<AppendFileOptions>, int32_t);
    ASYNC_STATICVALUE4(fs_base, appendFile, Union_appendFile_fname, Union_appendFile_data, exlib::string, int32_t);
};
}

#include "ifs/fs_constants.h"
#include "ifs/Stat.h"
#include "ifs/DirEntry.h"
#include "ifs/Dir.h"
#include "ifs/FileStream.h"
#include "ifs/StatOptions.h"
#include "ifs/MkdirOptions.h"
#include "ifs/FileHandle.h"
#include "ifs/Buffer.h"
#include "ifs/EncodingOptions.h"
#include "ifs/ReaddirOptions.h"
#include "ifs/SeekableStream.h"
#include "ifs/BufferedStream.h"
#include "ifs/ReadFileOptions.h"
#include "ifs/WriteFileOptions.h"
#include "ifs/AppendFileOptions.h"
#include "ifs/FSWatcher.h"
#include "ifs/WatchOptions.h"
#include "ifs/StatsWatcher.h"
#include "ifs/WatchFileOptions.h"
#include "fs.inl.h"
