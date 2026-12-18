/**
 * @author Richard
 * @email ricahrdo2016@mail.com
 * @create date 2020-06-28 16:15:41
 * @modify date 2020-06-28 16:15:41
 * @desc FSWatcher - Fixed version with proper lifecycle management
 */

#pragma once

#include "ifs/FSWatcher.h"
#include "ifs/fs.h"
#include "path.h"
#include "EventEmitter.h"
#include "EventInfo.h"
#include "EventScope.h"
#include "Buffer.h"
#include <uv/include/uv.h>
#include "Timer.h"
#include "utf8.h"
#include "Stat.h"
#include "AsyncUV.h"

#include <map>
#include <vector>

namespace fibjs {

class FSWatcher : public FSWatcher_base {

public:
    FSWatcher(
        exlib::string target,
        v8::Local<v8::Function> callback,
        bool persistent = true,
        bool recursive = false,
        exlib::string encoding = "utf8")
        : m_closed(false)
        , m_started(false)
        , m_filename(target)
        , m_persistent(persistent)
        , m_recursive(recursive)
        , m_encoding(encoding)
        , m_self_recursive(false)
    {
        memset(&m_fs_handle, 0, sizeof(m_fs_handle));
        m_fs_handle.data = this;

        if (!callback.IsEmpty()) {
            exlib::string _chname = "change";
            JSTrigger self = JSTrigger(this);
            self.putFunction(self.GetHiddenList(_chname, true), callback, _chname);
        }
    }

    ~FSWatcher()
    {
        // 已启动时 start() 持有引用到 close 回调，此处不会执行；也不再触碰 uv 句柄
        ex_assert(!(m_started && !m_closed));
    }

private:
    void on_watched(const char* relname, int events, int status)
    {
        if (m_closed)
            return;

        Variant v[2];
        exlib::string only_evtType;
        bool hasChange = events & UV_CHANGE;
        bool hasRename = events & UV_RENAME;

        if (status) {
            v[0] = "";
        } else if (hasRename && hasChange) {
            v[0] = "change";
        } else if (hasChange) {
            only_evtType = "changeonly";
            v[0] = "change";
        } else if (hasRename) {
            only_evtType = "renameonly";
            v[0] = "rename";
        } else {
            onError(result_t::invalid_call(), "Unknown change event type");
            return;
        }

        // Handle encoding
        if (relname) {
            if (m_encoding == "buffer") {
                obj_ptr<Buffer_base> buf = new Buffer(relname, strlen(relname));
                v[1] = buf;
            } else {
                v[1] = relname;
            }
        } else {
            v[1] = "";
        }

        obj_ptr<EventScope> scope = m_scope.load();
        if (scope) {
            scope->post("change", v, 2);
            if (only_evtType.length() > 0)
                scope->post(only_evtType, v, 2);
        }
    }

    static void on_uv_close(uv_handle_t* handle)
    {
        FSWatcher* watcher = (FSWatcher*)handle->data;
        if (watcher) {
            watcher->Unref();
        }
    }

    static void fs_event_cb(uv_fs_event_t* fs_event, const char* filename, int events, int status)
    {
        FSWatcher* watcher = (FSWatcher*)fs_event->data;
        if (watcher && !watcher->m_closed) {
            watcher->on_watched(filename, events, status);
        }
    }

    void onError(result_t hr, const char* msg)
    {
        if (!m_closed) {
            obj_ptr<EventScope> scope = m_scope.load();
            if (scope) {
                obj_ptr<object_base> info = new EventInfo(this, "error", hr, msg);
                scope->post("error", Variant(info));
            }
        }
    }

public:
    result_t start()
    {
        if (m_closed)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("watch: cannot re-start one closed FSWatcher.");

        if (m_started)
            return result_t();

        // Keep the target wrapper rooted through EventScope while events are
        // queued or pending; the scope queue owns event ordering and root
        // release.
        obj_ptr<EventScope> scope = m_scope.load();
        if (!scope || scope->closed()) {
            wrap();
            scope = EventScope::start(this);
            if (!scope)
                return result_t::invalid_call();
            m_scope = scope;
        }

        if (m_persistent)
            isolate_ref();

        return uv_call([&] {
            // 引用保持到 uv close 回调（句柄内存在本对象内）
            Ref();

            int32_t uv_err_no;
            bool close_cb_owns_ref = false;

            if (m_recursive && needSelfRecursive()) {
                // libuv's inotify backend does not support UV_FS_EVENT_RECURSIVE.
                // Implement recursive watching ourselves (see FSWatcher.cpp).
                uv_err_no = startRecursive();
            } else {
                uv_err_no = uv_fs_event_init(s_uv_loop, &m_fs_handle);
                if (uv_err_no == 0) {
                    m_fs_handle.data = this;

                    uv_err_no = uv_fs_event_start(&m_fs_handle, fs_event_cb, m_filename.c_str(),
                        m_recursive ? UV_FS_EVENT_RECURSIVE : 0);

                    if (uv_err_no != 0) {
                        uv_close((uv_handle_t*)&m_fs_handle, on_uv_close);
                        close_cb_owns_ref = true; // on_uv_close 会 Unref
                    }
                }
            }

            if (uv_err_no != 0) {
                // 引用已交给 close 回调，避免重复 Unref
                if (!close_cb_owns_ref)
                    Unref();
                if (m_persistent)
                    isolate_unref();
                onError(result_t::invalid_call(), uv_strerror(uv_err_no));
                scope->finish();
                return uv_err_no;
            }

            m_started = true;
            return 0;
        });
    }

public:
    virtual result_t stop()
    {
        return close();
    }

    // FSWatcher_base
    virtual result_t close()
    {
        if (m_closed)
            return result_t();

        m_closed = true;

        if (m_persistent)
            isolate_unref();

        // A ref() from JS is independent of the persistent watch: closing the
        // watcher ends the liveness it asked for, so a non-persistent watcher
        // that was ref()ed cannot keep the process alive after close.
        isolate_keepalive_unref();

        if (m_started) {
            uv_call([&] {
                if (m_self_recursive) {
                    closeRecursive();
                } else if (!uv_is_closing((uv_handle_t*)&m_fs_handle)) {
                    uv_fs_event_stop(&m_fs_handle);
                    uv_close((uv_handle_t*)&m_fs_handle, on_uv_close);
                }
                return 0;
            });
        } else {
            // If never started, still need to unref
            Unref();
        }

        obj_ptr<EventScope> scope = m_scope.load();
        if ((!scope || scope->closed())
            && holder() && Isolate::safe_current() == holder()) {
            wrap();
            obj_ptr<EventScope> next = EventScope::start(this);
            if (next) {
                m_scope = next;
                scope = next;
            }
        }

        if (scope) {
            scope->post("close");
            scope->finish();
        }

        return result_t();
    }

    virtual result_t ref(obj_ptr<FSWatcher_base>& retVal)
    {
        // Liveness only. The persistent watch started by start() holds the
        // activity entry, so .unref() here keeps the watcher registered for
        // teardown cancellation (stop()) while dropping process liveness.
        isolate_keepalive_ref();
        retVal = this;
        return result_t();
    }

    virtual result_t unref(obj_ptr<FSWatcher_base>& retVal)
    {
        isolate_keepalive_unref();
        retVal = this;
        return result_t();
    }

public:
    const char* get_target() { return m_filename.c_str(); }
    bool isPersistent() { return m_persistent; }
    bool isRecursiveForDir() { return m_recursive; }

private:
    struct WatchItem {
        FSWatcher* owner;
        uv_fs_event_t handle;
        exlib::string abs_path; /* absolute path of the watched entry */
        exlib::string rel_path; /* path relative to the watch root ("" for root) */
        bool is_dir;
        bool is_root;
    };

    std::map<exlib::string, WatchItem*> m_items; /* recursive mode: abs_path -> item */
    bool m_self_recursive;                       /* recursive mode implemented in FSWatcher.cpp */

    /* true on platforms where libuv does not support UV_FS_EVENT_RECURSIVE */
    static bool needSelfRecursive();

                                                                                                                                /* self-implemented recursive watching (Linux): one inotify watcher per entry,
     * new directories are registered by rescanning on directory change events,
     * mirroring how Node.js implements recursive watch where libuv cannot. */
    int32_t startRecursive();
    void closeRecursive();
    static void item_cb(uv_fs_event_t* handle, const char* filename, int events, int status);
    static void item_close_cb(uv_handle_t* handle);
    void onItemEvent(WatchItem* item, const char* filename, int events, int status);
    void rescanDir(WatchItem* item, bool emit_new);
    WatchItem* addItem(const exlib::string& abs_path, const exlib::string& rel_path, bool is_dir);
    bool removeItem(WatchItem* item);
    void emitChange(const char* type, const exlib::string& rel_path, bool also_only);
    static bool isDirectory(const exlib::string& path);
    static bool pathExists(const exlib::string& path);

private:
    uv_fs_event_t m_fs_handle;
    exlib::atomic m_closed;
    bool m_started;
    exlib::string m_filename;
    bool m_persistent;
    bool m_recursive;
    exlib::string m_encoding;
    shared_ptr<EventScope> m_scope;
};

}
