/*
 * Chain.h
 *
 *  Created on: Aug 26, 2012
 *      Author: lion
 */

#include "ifs/Chain.h"
#include "QuickArray.h"
#include "ifs/mq.h"
#include "Fiber.h"

#pragma once

namespace fibjs {

class Chain : public Chain_base {
public:
    class asyncInvoke : public AsyncState {
    public:
        asyncInvoke(Handler_base* hdlr, object_base* v, AsyncHandle ac)
            : AsyncState(ac)
            , m_v(v)
            , m_single(hdlr)
            , m_hr(CALL_RETURN_NULL)
            , m_pos(0)
        {
            m_msg = Message_base::getInstance(m_v);
            init(invoke);
        }

        asyncInvoke(QuickArray<obj_ptr<Handler_base>>& hdlrs, object_base* v, AsyncHandle ac)
            : AsyncState(ac)
            , m_v(v)
            , m_hr(CALL_RETURN_NULL)
            , m_pos(0)
        {
            int32_t i;

            m_msg = Message_base::getInstance(m_v);

            m_hdrs.resize(hdlrs.size());
            for (i = 0; i < (int32_t)hdlrs.size(); i++)
                m_hdrs[i] = hdlrs[i];

            init(invoke);
        }

    public:
        ON_STATE(asyncInvoke, invoke)
        {
            result_t hr;

            if (n.is_return_null() || m_hr.is_return_null()) {
                bool end = false;

                m_hr = result_t();

                if (m_msg)
                    m_msg->isEnded(end);
                if (end || (m_pos == handler_count()))
                    return next(result_t::return_null());

                m_next = handler_at(m_pos++);
            }

            // has_payload(): the description rides with the value; a bare
            // value takes the message captured from the JS exception (the state
            // read in js_invoke consumed it). A0.2.
            if (m_hr.has_payload()) {
                const ErrorPayload* p = m_hr.payload();

                if (!p || p->empty())
                    m_hr = result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message(m_message);
            }

            if (m_hr.failed())
                return next(m_hr);

            m_hdlr = m_next;
            m_next.Release();

            // 把票交给 handler：同步完成由就地消费归还，异步完成由 handler 持票回投
            AsyncEvent* ticket = next(invoke);

            // invoke 的返回是 Handler|Null：没接管时下一跳为空，由上面的
            // return_null 分支推进；接管时把 handler 取回 m_next
            Union_invoke_ret r;
            hr = m_hdlr->invoke(m_v, r, ticket);
            if (std::holds_alternative<obj_ptr<Handler_base>>(r))
                m_next = std::get<obj_ptr<Handler_base>>(r);
            else
                m_next.Release();

            if (hr.is(CALL_E_NOASYNC)) {
                // handler 转 JS 线程执行：票交由 js_invoke() 持票回投
                m_jsTicket.store(ticket);
                m_hdlr->holder()->post_task(this);
                return result_t::pending();
            }

            return hr;
        }

    public:
        virtual result_t js_invoke()
        {
            {
                JSFiber::EnterJsScope s;

                m_hr = js_run();
                // has_payload(): the description is the signal, not the code (A0.2).
                if (m_hr.has_payload()) {
                    const ErrorPayload* p = m_hr.payload();
                    m_message = p ? p->message : exlib::string();
                }
            }

            // The ticket is this machine, so handing it to the pool moves the
            // machine to another thread: it resumes at `invoke`, runs to its
            // terminal state there and deletes itself. Nothing may touch `this`
            // after the hand-off, so the verdict is copied out first.
            result_t hr = m_hr;

            // 持票回投（唤醒等待中的状态机）。票只借用（机器自持自删），
            // handle 的 apost 交给池投递，与旧 ticket->apost() 的异步回投语义一致。
            AsyncEvent* ticket = m_jsTicket.exchange(nullptr);
            if (ticket)
                AsyncHandle(ticket).apost(result_t());

            return hr;
        }

    private:
        result_t js_run()
        {
            result_t hr;
            obj_ptr<Handler_base> hdlr1 = m_hdlr;
            obj_ptr<Handler_base> hdlr2;
            AsyncEvent ac;

            while (true) {
                Union_invoke_ret r;
                hr = hdlr1->invoke(m_v, r, &ac);
                if (std::holds_alternative<obj_ptr<Handler_base>>(r))
                    hdlr2 = std::get<obj_ptr<Handler_base>>(r);
                else
                    hdlr2.Release();
                if (hr.is_nosync()) {
                    if (!m_vholder)
                        m_vholder = new ValueHolder(m_v->wrap());

                    m_next = hdlr1;
                    return result_t();
                }

                if (hr.failed())
                    return hr;

                if (hr.is_return_null()) {
                    bool end = false;

                    if (m_msg)
                        m_msg->isEnded(end);
                    if (end || (m_pos == handler_count()))
                        return hr;

                    hdlr1 = handler_at(m_pos++);
                } else
                    hdlr1 = hdlr2;
            }

            return result_t();
        }

    private:
        int32_t handler_count() const
        {
            return m_single ? 1 : (int32_t)m_hdrs.size();
        }

        obj_ptr<Handler_base>& handler_at(int32_t i)
        {
            return m_single ? m_single : m_hdrs[i];
        }

    private:
        obj_ptr<Handler_base> m_hdlr;
        obj_ptr<Handler_base> m_next;
        obj_ptr<Handler_base> m_single;
        obj_ptr<object_base> m_v;
        obj_ptr<Message_base> m_msg;
        obj_ptr<ValueHolder> m_vholder;
        result_t m_hr;
        exlib::string m_message;
        std::vector<obj_ptr<Handler_base>> m_hdrs;
        int32_t m_pos;
        std::atomic<AsyncEvent*> m_jsTicket { nullptr };
    };

public:
    // Handler_base
    virtual result_t isRouting(bool& retVal);
    virtual result_t invoke(object_base* v, Union_invoke_ret& retVal,
        AsyncHandle ac);

public:
    // Chain_base
    virtual result_t append(std::vector<obj_ptr<Handler_base>>& hdlrs);
    virtual result_t append(Union_append_hdlr hdlr);

private:
    QuickArray<obj_ptr<Handler_base>> m_array;
};

} /* namespace fibjs */
