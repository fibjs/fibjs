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

class WASIHostOptions;
class Options_WASIHost_finalizeBindings_options;

class WASIHost_base : public object_base {
    DECLARE_CLASS(WASIHost_base);

public:
    // WASIHost_base
    static result_t _new(WASIHostOptions* options, obj_ptr<WASIHost_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t getImportObject(v8::Local<v8::Object>& retVal) = 0;
    virtual result_t start(v8::Local<v8::Value> instance, int32_t& retVal) = 0;
    virtual result_t initialize(v8::Local<v8::Value> instance) = 0;
    virtual result_t finalizeBindings(v8::Local<v8::Value> instance, Options_WASIHost_finalizeBindings_options* options) = 0;
    virtual result_t registerAsImport() = 0;
    virtual result_t unregisterAsImport() = 0;
    virtual result_t get_wasiImport(v8::Local<v8::Object>& retVal) = 0;
    virtual result_t fd_read(int32_t fd, int32_t iovs, int32_t iovs_len, int32_t nread, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_write(int32_t fd, int32_t iovs, int32_t iovs_len, int32_t nwritten, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t poll_oneoff(int32_t in_ptr, int32_t out_ptr, int32_t nsubscriptions, int32_t nevents, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t args_sizes_get(int32_t argc, int32_t argv_buf_size, int32_t& retVal) = 0;
    virtual result_t args_get(int32_t argv, int32_t argv_buf, int32_t& retVal) = 0;
    virtual result_t environ_sizes_get(int32_t environ_count, int32_t environ_buf_size, int32_t& retVal) = 0;
    virtual result_t environ_get(int32_t environ, int32_t environ_buf, int32_t& retVal) = 0;
    virtual result_t clock_res_get(int32_t clock_id, int32_t resolution, int32_t& retVal) = 0;
    virtual result_t clock_time_get(int32_t clock_id, UInt64 precision, int32_t time, int32_t& retVal) = 0;
    virtual result_t random_get(int32_t buf, int32_t buf_len, int32_t& retVal) = 0;
    virtual result_t sched_yield(int32_t& retVal) = 0;
    virtual result_t proc_exit(int32_t code) = 0;
    virtual result_t proc_raise(int32_t sig, int32_t& retVal) = 0;
    virtual result_t fd_close(int32_t fd, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_fdstat_get(int32_t fd, int32_t buf, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_filestat_get(int32_t fd, int32_t buf, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_prestat_get(int32_t fd, int32_t buf, int32_t& retVal) = 0;
    virtual result_t fd_prestat_dir_name(int32_t fd, int32_t path, int32_t path_len, int32_t& retVal) = 0;
    virtual result_t path_open(int32_t fd, int32_t dirflags, int32_t path, int32_t path_len, int32_t oflags, UInt64 rights_base, UInt64 rights_inheriting, int32_t fdflags, int32_t opened_fd, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_filestat_get(int32_t fd, int32_t flags, int32_t path, int32_t path_len, int32_t buf, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_seek(int32_t fd, Int64 offset, int32_t whence, int32_t newoffset, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_tell(int32_t fd, int32_t offset, int32_t& retVal) = 0;
    virtual result_t fd_pread(int32_t fd, int32_t iovs, int32_t iovs_len, Int64 offset, int32_t nread, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_pwrite(int32_t fd, int32_t iovs, int32_t iovs_len, Int64 offset, int32_t nwritten, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_readdir(int32_t fd, int32_t buf, int32_t buf_len, UInt64 cookie, int32_t bufused, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_create_directory(int32_t fd, int32_t path, int32_t path_len, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_remove_directory(int32_t fd, int32_t path, int32_t path_len, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_unlink_file(int32_t fd, int32_t path, int32_t path_len, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_rename(int32_t fd, int32_t old_path, int32_t old_path_len, int32_t new_fd, int32_t new_path, int32_t new_path_len, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_link(int32_t old_fd, int32_t old_flags, int32_t old_path, int32_t old_path_len, int32_t new_fd, int32_t new_path, int32_t new_path_len, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_readlink(int32_t fd, int32_t path, int32_t path_len, int32_t buf, int32_t buf_len, int32_t bufused, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_symlink(int32_t old_path, int32_t old_path_len, int32_t fd, int32_t new_path, int32_t new_path_len, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_filestat_set_size(int32_t fd, Int64 size, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_sync(int32_t fd, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_datasync(int32_t fd, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_advise(int32_t fd, Int64 offset, Int64 len, int32_t advice, int32_t& retVal) = 0;
    virtual result_t fd_allocate(int32_t fd, Int64 offset, Int64 len, int32_t& retVal) = 0;
    virtual result_t fd_fdstat_set_flags(int32_t fd, int32_t flags, int32_t& retVal) = 0;
    virtual result_t fd_fdstat_set_rights(int32_t fd, UInt64 rights_base, UInt64 rights_inheriting, int32_t& retVal) = 0;
    virtual result_t fd_filestat_set_times(int32_t fd, UInt64 atim, UInt64 mtim, int32_t flags, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t path_filestat_set_times(int32_t fd, int32_t flags, int32_t path, int32_t path_len, UInt64 atim, UInt64 mtim, int32_t fst_flags, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t fd_renumber(int32_t from, int32_t to, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t sock_accept(int32_t fd, int32_t flags, int32_t fd_out, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t sock_recv(int32_t fd, int32_t ri_data, int32_t ri_data_len, int32_t ri_flags, int32_t ro_datalen, int32_t ro_flags, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t sock_send(int32_t fd, int32_t si_data, int32_t si_data_len, int32_t si_flags, int32_t so_datalen, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t sock_shutdown(int32_t fd, int32_t how, int32_t& retVal, AsyncHandle ac) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<WASIHost_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getImportObject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_start(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_initialize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_finalizeBindings(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_registerAsImport(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unregisterAsImport(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_wasiImport(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_poll_oneoff(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_args_sizes_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_args_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_environ_sizes_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_environ_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clock_res_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clock_time_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_random_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sched_yield(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_proc_exit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_proc_raise(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_fdstat_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_filestat_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_prestat_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_prestat_dir_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_open(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_filestat_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_seek(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_tell(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_pread(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_pwrite(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_readdir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_create_directory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_remove_directory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_unlink_file(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_rename(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_link(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_readlink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_symlink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_filestat_set_size(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_sync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_datasync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_advise(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_allocate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_fdstat_set_flags(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_fdstat_set_rights(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_filestat_set_times(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_path_filestat_set_times(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fd_renumber(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sock_accept(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sock_recv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sock_send(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sock_shutdown(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE5(WASIHost_base, fd_read, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE5(WASIHost_base, fd_write, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE5(WASIHost_base, poll_oneoff, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE2(WASIHost_base, fd_close, int32_t, int32_t);
    ASYNC_MEMBERVALUE3(WASIHost_base, fd_fdstat_get, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE3(WASIHost_base, fd_filestat_get, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE10(WASIHost_base, path_open, int32_t, int32_t, int32_t, int32_t, int32_t, UInt64, UInt64, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE6(WASIHost_base, path_filestat_get, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE5(WASIHost_base, fd_seek, int32_t, Int64, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE6(WASIHost_base, fd_pread, int32_t, int32_t, int32_t, Int64, int32_t, int32_t);
    ASYNC_MEMBERVALUE6(WASIHost_base, fd_pwrite, int32_t, int32_t, int32_t, Int64, int32_t, int32_t);
    ASYNC_MEMBERVALUE6(WASIHost_base, fd_readdir, int32_t, int32_t, int32_t, UInt64, int32_t, int32_t);
    ASYNC_MEMBERVALUE4(WASIHost_base, path_create_directory, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE4(WASIHost_base, path_remove_directory, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE4(WASIHost_base, path_unlink_file, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE7(WASIHost_base, path_rename, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE8(WASIHost_base, path_link, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE7(WASIHost_base, path_readlink, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE6(WASIHost_base, path_symlink, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE3(WASIHost_base, fd_filestat_set_size, int32_t, Int64, int32_t);
    ASYNC_MEMBERVALUE2(WASIHost_base, fd_sync, int32_t, int32_t);
    ASYNC_MEMBERVALUE2(WASIHost_base, fd_datasync, int32_t, int32_t);
    ASYNC_MEMBERVALUE5(WASIHost_base, fd_filestat_set_times, int32_t, UInt64, UInt64, int32_t, int32_t);
    ASYNC_MEMBERVALUE8(WASIHost_base, path_filestat_set_times, int32_t, int32_t, int32_t, int32_t, UInt64, UInt64, int32_t, int32_t);
    ASYNC_MEMBERVALUE3(WASIHost_base, fd_renumber, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE4(WASIHost_base, sock_accept, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE7(WASIHost_base, sock_recv, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE6(WASIHost_base, sock_send, int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
    ASYNC_MEMBERVALUE3(WASIHost_base, sock_shutdown, int32_t, int32_t, int32_t);
};
}

#include "ifs/WASIHostOptions.h"
#include "WASIHost.inl.h"
