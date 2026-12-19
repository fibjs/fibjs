/**
 * @author Richard
 * @email ricahrdo2016@mail.com
 * @create date 2020-06-28 16:16:02
 * @modify date 2020-06-28 16:16:02
 * @desc [description]
 */

#pragma once

#include "ifs/StatsWatcher.h"
#include "ifs/fs.h"
#include "EventEmitter.h"
#include "EventInfo.h"
#include "EventScope.h"
#include <uv/include/uv.h>
#include "Timer.h"
#include "utf8.h"
#include "Stat.h"
#include "AsyncUV.h"

namespace fibjs {

#define DEFAULT_STATS_WATCH_INTERVAL 5007

class StatsWatcher : public StatsWatcher_base {

public:
    // 定时器句柄持有者（uv 线程独占）。owner 持有强引用，
    // 保证句柄注册期间 watcher 不会被 GC 回收（句柄内存不放本对象内）。
    struct TimerSlot {
        uv_timer_t timer;
        obj_ptr<StatsWatcher> owner;
    };

public:
    StatsWatcher(
        exlib::string target,
        bool persistent = true,
        int32_t interval = DEFAULT_STATS_WATCH_INTERVAL,
        bool useBigInt = false)
        : m_closed(false)
        , m_target(target)
        , m_Persistent(persistent)
        , m_intervalMS(interval)
        , m_useBigInt(useBigInt)
    {
        if (m_intervalMS < 20)
            m_intervalMS = DEFAULT_STATS_WATCH_INTERVAL;

        obj_ptr<Stat> tmp;
        tmp = new Stat();
        tmp->init();
        prev = tmp.get();

        tmp = new Stat();
        tmp->init();
        cur = tmp.get();

        setTargetWatcher(m_target, this);
    }

    ~StatsWatcher() {};

public:
    // 共享表（path → 唯一 watcher），实现见 fs_watch.cpp；查表即持有引用
    static bool setTargetWatcher(exlib::string& target, StatsWatcher* watcher);
    static bool getTargetWatcher(exlib::string& target, obj_ptr<StatsWatcher>& result);
    static void removeTargetWatcher(exlib::string& target);

public:
    void onError(result_t hr, const char* msg)
    {
        obj_ptr<EventScope> scope = m_scope.load();
        if (scope) {
            obj_ptr<object_base> info = new EventInfo(this, "error", hr, msg);
            scope->post("error", Variant(info));
        }
    }

public:
    // uv 线程：定时器回调
    static void on_timer(uv_timer_t* handle)
    {
        TimerSlot* slot = (TimerSlot*)handle->data;
        StatsWatcher* pThis = slot->owner;

        if (pThis->m_closed)
            pThis->close_timer();
        else
            pThis->checkStatsChangeOnTimerCb();
    }

    // uv 线程：句柄关闭后释放 slot（连带释放对 watcher 的引用）
    static void on_slot_closed(uv_handle_t* handle)
    {
        delete (TimerSlot*)handle->data;
    }

    // uv 线程：停止并关闭定时器，幂等
    void close_timer()
    {
        TimerSlot* slot = m_slot;
        m_slot = nullptr;

        if (slot && !uv_is_closing((uv_handle_t*)&slot->timer)) {
            uv_timer_stop(&slot->timer);
            uv_close((uv_handle_t*)&slot->timer, on_slot_closed);
        }
    }

    // 记账：不改 uv 句柄
    void close_impl()
    {
        if (m_closed.CompareAndSwap(0, 1) != 0)
            return;

        removeTargetWatcher(m_target);

        if (m_Persistent)
            isolate_unref();

        obj_ptr<EventScope> scope = m_scope.load();
        if (scope) {
            scope->post("close");
            scope->finish();
        }
    }

    result_t start()
    {
        if (m_closed || m_started)
            return result_t();

        // 活跃期由 EventScope 持有 JS wrapper（事件监听列表挂在 wrapper 上）
        obj_ptr<EventScope> scope = m_scope.load();
        if (!scope || scope->closed()) {
            wrap();
            scope = EventScope::start(this);
            if (!scope)
                return result_t::invalid_call();
            m_scope = scope;
        }

        m_started = true;

        if (m_Persistent)
            isolate_ref();

        return uv_call([&] {
            TimerSlot* slot = new TimerSlot();

            slot->owner = this; // 持有强引用
            slot->timer.data = slot;
            uv_timer_init(s_uv_loop, &slot->timer);
            m_slot = slot;

            int32_t uv_err_no = uv_timer_start(&slot->timer, on_timer, 0, getIntervalMS());
            if (uv_err_no != 0) {
                // start 失败：立刻关闭句柄
                close_timer();

                // 收尾回到 JS 侧执行（事件投递与 scope 收尾）
                obj_ptr<StatsWatcher> self = this;
                async([self, uv_err_no]() {
                    self->onError(result_t::invalid_call(), uv_strerror(uv_err_no));
                    self->close_impl();
                });
            }

            return uv_err_no;
        });
    };

public:
    void bindChangeHandler(v8::Local<v8::Function> callback)
    {
        ex_assert(!callback.IsEmpty());

        exlib::string _chname = "change";
        JSTrigger self = JSTrigger(this);
        self.putFunction(self.GetHiddenList(_chname, true), callback, _chname);
    }
    void removeChangeHandler(v8::Local<v8::Function> callback)
    {
        v8::Local<v8::Object> triggers;
        this->off(holder()->NewString("change"), callback, triggers);

        int32_t count;
        listenerCount(holder()->NewString("change"), count);

        if (count == 0)
            close();
    }
    void removeChangeHandler()
    {
        v8::Local<v8::Object> triggers;
        this->off(holder()->NewString("change"), triggers);

        close();
    }

public:
    // StatsWatcher_base
    virtual result_t close()
    {
        if (m_closed)
            return result_t();

        close_impl();

        // m_slot 只在 uv 线程读写；close() 只提交任务，不直接读取。
        obj_ptr<StatsWatcher> self = this;
        uv_post([self] {
            self->close_timer();
        });

        return result_t();
    };

    virtual result_t stop()
    {
        return close();
    };

    virtual result_t ref(obj_ptr<StatsWatcher_base>& retVal)
    {
        isolate_keepalive_ref();

        retVal = this;

        return result_t();
    };

    virtual result_t unref(obj_ptr<StatsWatcher_base>& retVal)
    {
        isolate_keepalive_unref();

        retVal = this;

        return result_t();
    };

public:
    result_t checkStatsChangeOnTimerCb()
    {
        if (m_closed || holder()->is_terminating())
            return result_t();

        if (m_checking.CompareAndSwap(0, 1) != 0)
            return result_t();

        obj_ptr<StatsWatcher> self = this;
        async([self]() {
            struct CheckGuard {
                exlib::atomic& flag;
                explicit CheckGuard(exlib::atomic& f)
                    : flag(f)
                {
                }
                ~CheckGuard()
                {
                    flag = 0;
                }
            } guard(self->m_checking);

            if (self->m_closed || self->holder()->is_terminating())
                return;

            result_t hr;
            bool existed;
            bool ready = self->m_bStarted;
            if (!ready)
                self->m_bStarted = true;

            hr = fs_base::cc_exists(self->m_target, existed, self->holder());
            if (hr.failed())
                return;

            obj_ptr<Stat_base> prevSnap;
            obj_ptr<Stat_base> curSnap;

            if (existed) {
                obj_ptr<Stat_base> fileStat;
                hr = fs_base::cc_stat(self->m_target, fileStat, self->holder());
                if (hr.failed())
                    return;

                {
                    std::lock_guard<exlib::spinlock> lock(self->m_stateLock);
                    obj_ptr<Stat_base> oldCur = self->cur.load();
                    self->prev = oldCur;
                    self->cur = fileStat;
                    prevSnap = oldCur;
                    curSnap = fileStat;
                }

                double pt;
                prevSnap->get_mtimeMs(pt);
                double ct;
                curSnap->get_mtimeMs(ct);

                if (pt == ct)
                    return;
            } else if (ready)
                return;
            else {
                std::lock_guard<exlib::spinlock> lock(self->m_stateLock);
                prevSnap = self->prev.load();
                curSnap = self->cur.load();
            }

            Variant args[2];
            args[0] = curSnap;
            args[1] = prevSnap;

            if (self->m_closed || self->holder()->is_terminating())
                return;

            obj_ptr<EventScope> scope = self->m_scope.load();
            if (scope)
                scope->post("change", args, 2);
        });

        return result_t();
    }

public:
    int32_t getIntervalMS() { return m_intervalMS; }
    bool isPersistent() { return m_Persistent; }
    bool isUseBigInt() { return m_useBigInt; }

    exlib::atomic m_closed;
    exlib::atomic m_bStarted;
    exlib::atomic m_checking;

protected:
    exlib::string m_target;

    bool m_Persistent;
    int32_t m_intervalMS;
    bool m_useBigInt;
    shared_ptr<EventScope> m_scope;
    shared_ptr<Stat_base> prev;
    shared_ptr<Stat_base> cur;
    exlib::spinlock m_stateLock;

private:
    // 仅 uv 线程访问；start() 的 uv_call 写入，close_timer() 在 uv 线程清空。
    TimerSlot* m_slot = nullptr;

    // 仅 JS 线程使用
    bool m_started = false;
};
}
