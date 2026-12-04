/*
 * fs.cpp
 *
 *  Created on: Apr 7, 2012
 *      Author: lion
 */

#include <string.h>

#include "object.h"
#include "ifs/io.h"
#include "FileStream.h"

namespace fibjs {

DECLARE_MODULE(io);

result_t io_base::copyStream(Stream_base* from, Stream_base* to, int64_t bytes,
    int64_t& retVal, AsyncHandle ac)
{
    class asyncCopy : public AsyncState {
    public:
        asyncCopy(Stream_base* from, Stream_base* to, int64_t bytes,
            int64_t& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_from(from)
            , m_to(to)
            , m_bytes(bytes)
            , m_retVal(
                  retVal)
        {
            m_retVal = 0;
            init(read);
        }

        ON_STATE(asyncCopy, read)
        {
            int64_t len;

            if (m_bytes == 0)
                return next();

            if (m_bytes < 0)
                len = -1;
            else if (m_bytes > STREAM_BUFF_SIZE)
                len = STREAM_BUFF_SIZE;
            else
                len = m_bytes;

            m_buf = obj_ptr<Buffer_base>();
            return m_from->readBuffer((int32_t)len, m_buf, next(write));
        }

        ON_STATE(asyncCopy, write)
        {
            if (n.is_return_null())
                return next();

            int32_t blen = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(m_buf))->length();
            m_retVal += blen;

            if (m_bytes > 0)
                m_bytes -= blen;

            return m_to->writeBuffer(std::get<obj_ptr<Buffer_base>>(m_buf), next(read));
        }

        result_t error(result_t v) override
        {
            // A closed stream - or any other non-I/O end of the copy - surfaces
            // as an internal code. Those are normal ends of the operation and
            // must not build detail that the error path would only discard;
            // only a real I/O failure gets the failing leg named. The leg is
            // this machine's own knowledge: the transport's context gives way
            // to its code across the junction and the value is rebuilt here,
            // once.
            if (v.is_system_error()) {
                result_t::builder b = result_t::from_system(std::move(v));

                if (at(write))
                    b = std::move(b).arg("to", m_to.get());
                else
                    b = std::move(b).arg("from", m_from.get());

                v = result_t(std::move(b));
            }

            return v;
        }

    public:
        obj_ptr<Stream_base> m_from;
        obj_ptr<Stream_base> m_to;
        int64_t m_bytes;
        int64_t& m_retVal;
        Stream_base::Union_readBuffer_ret m_buf;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new asyncCopy(from, to, bytes, retVal, std::move(ac)))->post(result_t());
}

#define BRIDGE_READ 1
#define BRIDGE_WRITE 2
#define BRIDGE_DONE 0

result_t io_base::bridge(Stream_base* stm1, Stream_base* stm2, AsyncHandle ac)
{
    class AsyncData {
    public:
        class AsyncCopy : public AsyncState {
        public:
            AsyncCopy(AsyncData* data, int32_t idx)
                : AsyncState(NULL)
                , m_data(data)
                , m_from(idx)
                , m_to(1 - idx)
            {
                init(read);
            }

            ON_STATE(AsyncCopy, read)
            {
                m_buf = obj_ptr<Buffer_base>();

                if (m_data->m_states[m_from].CompareAndSwap(
                        BRIDGE_WRITE, BRIDGE_READ)
                    != BRIDGE_WRITE)
                    return error(result_t());

                return m_data->m_stms[m_from]->readBuffer(-1, m_buf, next(write));
            }

            ON_STATE(AsyncCopy, write)
            {
                if (n.is_return_null())
                    return error(result_t());

                if (m_data->m_states[m_from].CompareAndSwap(
                        BRIDGE_READ, BRIDGE_WRITE)
                    != BRIDGE_READ)
                    return error(result_t());

                return m_data->m_stms[m_to]->writeBuffer(std::get<obj_ptr<Buffer_base>>(m_buf), next(read));
            }

            ON_STATE(AsyncCopy, cancel)
            {
                return m_data->m_stms[m_to]->close(next(end));
            }

            ON_STATE(AsyncCopy, end)
            {
                return error(result_t());
            }

            virtual result_t error(result_t v)
            {
                if (m_data->m_states[m_from].xchg(BRIDGE_DONE) == BRIDGE_READ) {
                    m_data->m_states[m_to].xchg(BRIDGE_DONE);
                    return next(cancel);
                }

                m_data->release();
                return next();
            }

        public:
            AsyncData* m_data;
            int32_t m_from, m_to;
            Stream_base::Union_readBuffer_ret m_buf;
        };

    public:
        AsyncData(Stream_base* stm1, Stream_base* stm2, AsyncHandle ac)
            : m_ac(std::move(ac))
        {
            m_stms[0] = stm1;
            m_stms[1] = stm2;

            m_states[0] = BRIDGE_WRITE;
            m_states[1] = BRIDGE_WRITE;

            m_ref = 2;

            (new AsyncCopy(this, 0))->apost(result_t());
            (new AsyncCopy(this, 1))->apost(result_t());
        }

        void release()
        {
            if (m_ref.dec() == 0) {
                m_ac.post(result_t());
                delete this;
            }
        }

    public:
        obj_ptr<Stream_base> m_stms[2];
        exlib::atomic m_states[2];
        exlib::atomic m_ref;
        AsyncHandle m_ac;
    };

    if (ac.isSync())
        return result_t::nosync();

    new AsyncData(stm1, stm2, std::move(ac));
    return result_t::pending();
}
}
