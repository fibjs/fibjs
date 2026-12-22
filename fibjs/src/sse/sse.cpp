/*
 * sse.cpp
 *
 *  Created on: Jun 17, 2025
 */

#include "object.h"
#include "ifs/sse.h"
#include "ifs/HttpRequest.h"
#include "HttpResponse.h"
#include "EventSourceHandler.h"
#include "EventSource.h"

namespace fibjs {
DECLARE_MODULE(sse);

result_t sse_base::upgrade(v8::Local<v8::Function> accept, obj_ptr<Handler_base>& retVal)
{
    retVal = new EventSourceHandler(accept);
    return result_t();
}

EventSourceHandler::EventSourceHandler(v8::Local<v8::Function> accept)
{
    v8::Local<v8::Object> r;
    on(holder()->NewString("accept"), accept, r);
}

result_t EventSourceHandler::isRouting(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t EventSourceHandler::invoke(object_base* v, obj_ptr<Handler_base>& retVal,
    AsyncHandle ac)
{
    class asyncInvoke : public AsyncState {
    public:
        asyncInvoke(EventSourceHandler* pThis, HttpRequest_base* req, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_httpreq(req)
        {
            m_httpreq->get_response(m_httprep);
            m_httpreq->get_stream(m_stm);

            init(handshake);
        }

        ON_STATE(asyncInvoke, handshake)
        {
            if (!m_httprep || !m_stm)
                return result_t::make(CALL_E_INVALID_CALL)
                    .with_type_name(errtype::kError)
                    .with_code("ERR_INVALID_STATE")
                    .with_message("sse.upgrade: request is not attached to an HTTP stream.");

            exlib::string proto;
            m_httpreq->get_protocol(proto);
            if (qstricmp(proto.c_str(), "HTTP/1.1")) {
                obj_ptr<HttpMessage_base> hdrRet;
                m_httprep->set_statusCode(505);
                m_httprep->set_statusMessage("HTTP Version Not Supported");
                m_httprep->set_keepAlive(false);
                m_httprep->setHeader("Content-Type", "text/plain", hdrRet);
                return next(result_t::return_null());
            }

            // the IDL header setters return the message for chaining; internal
            // callers that ignore it pass a throwaway slot
            obj_ptr<HttpMessage_base> hdrRet;

            m_httprep->appendHeader("Content-Type", "text/event-stream", hdrRet);
            m_httprep->appendHeader("Transfer-Encoding", "chunked", hdrRet);
            m_httprep->appendHeader("Cache-Control", "no-cache", hdrRet);

            HttpResponse* resp = m_httprep.As<HttpResponse>();
            return resp->sendHeader(m_stm, false, next(accept));
        }

        ON_STATE(asyncInvoke, accept)
        {
            obj_ptr<EventSourceHandler> pHandler = m_pThis;
            obj_ptr<EventSource> es = new EventSource();
            es->m_readyState = sse_base::C_SENDER;
            es->m_stream = m_stm;
            // 把票交给 EventSource：关闭收尾由 EventSource::close 持票回投；
            // Ticket 保证这张票只送达一次（重复回投是 no-op）
            es->setTicket(next(result_t::return_null()));

            Variant vs[2];
            vs[0] = es;
            vs[1] = m_httpreq;
            pHandler->post("accept", vs, 2);

            return result_t::pending();
        }

    private:
        obj_ptr<EventSourceHandler> m_pThis;
        obj_ptr<HttpRequest_base> m_httpreq;
        obj_ptr<HttpResponse_base> m_httprep;
        obj_ptr<Stream_base> m_stm;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<HttpRequest_base> req = HttpRequest_base::getInstance(v);
    if (req == NULL)
        return result_t::bad_vartype();

    return (new asyncInvoke(this, req, std::move(ac)))->post(result_t());
}

}
