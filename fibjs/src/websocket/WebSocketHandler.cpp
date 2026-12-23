/*
 * WebSocketHandler.cpp
 *
 *  Created on: Sep 11, 2015
 *      Author: lion
 */

#include "object.h"
#include "ifs/mq.h"
#include "WebSocketHandler.h"
#include "WebSocketProtocol.h"
#include "WebSocket.h"
#include "HttpMessage.h"
#include "ifs/HttpRequest.h"
#include "ifs/HttpResponse.h"
#include "JSHandler.h"
#include "ifs/console.h"
#include "openssl/sha.h"
#include "encoding.h"
#include "MemoryStream.h"
#include <vector>

namespace fibjs {

using namespace wsproto;

namespace {

result_t get_protocols(WebSocketUpgradeOptions* opts, std::vector<exlib::string>& protocols)
{
    std::vector<exlib::string> input;

    if (opts != nullptr && opts->protocols)
        input = *opts->protocols;
    else if (opts != nullptr && opts->protocol && !opts->protocol->empty())
        input.push_back(*opts->protocol);

    return normalize_protocols(input, protocols);
}

} // namespace

result_t WebSocket_base::upgrade(WebSocketUpgradeOptions* opts, v8::Local<v8::Function> accept, obj_ptr<Handler_base>& retVal)
{
    bool perMessageDeflate = opts != nullptr && opts->perMessageDeflate.value_or(false);
    int32_t maxPayload = opts != nullptr && opts->maxPayload ? *opts->maxPayload : WS_DEF_SIZE;
    std::vector<exlib::string> protocols;

    if (maxPayload < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("maxPayload must be non-negative, received %d.", maxPayload).with_result(result_t::out_of_range());

    result_t hr = get_protocols(opts, protocols);
    if (hr.failed())
        return hr;

    retVal = new WebSocketHandler(accept, perMessageDeflate, maxPayload, protocols);
    return result_t();
}

result_t WebSocket_base::upgrade(v8::Local<v8::Function> accept, obj_ptr<Handler_base>& retVal)
{
    WebSocketUpgradeOptions opts;
    return upgrade(&opts, accept, retVal);
}

WebSocketHandler::WebSocketHandler(v8::Local<v8::Function> accept, bool enableCompress, int32_t maxSize,
    const std::vector<exlib::string>& protocols)
    : m_enableCompress(enableCompress)
    , m_maxSize(maxSize)
    , m_protocols(protocols)
{
    v8::Local<v8::Object> r;
    on(holder()->NewString("accept"), accept, r);
}

result_t WebSocketHandler::isRouting(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t WebSocketHandler::invoke(object_base* v, obj_ptr<Handler_base>& retVal,
    AsyncHandle ac)
{
    class asyncInvoke : public AsyncState {
    public:
        asyncInvoke(WebSocketHandler* pThis, HttpRequest_base* req, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_httpreq(req)
            , m_compress(false)
        {
            m_httpreq->get_response(m_httprep);
            m_httpreq->get_stream(m_stm);

            init(handshake);
        }

        result_t reject(int32_t status, const char* msg, const char* version = nullptr)
        {
            obj_ptr<HttpMessage_base> hdrRet;
            obj_ptr<MemoryStream> body = new MemoryStream();
            body->writeString(msg);

            m_httprep->clear();
            m_httprep->set_statusCode(status);
            m_httprep->set_keepAlive(false);
            m_httprep->set_upgrade(false);
            m_httprep->setHeader("Content-Type", "text/plain; charset=utf-8", hdrRet);
            if (version)
                m_httprep->setHeader("Sec-WebSocket-Version", version, hdrRet);
            m_httprep->set_body(body.get());

            return next(result_t::return_null());
        }

        ON_STATE(asyncInvoke, handshake)
        {
            exlib::string v;
            exlib::string method;
            exlib::string proto;
            result_t hr;
            // the IDL header setters return the message for chaining; internal
            // callers that ignore it pass a throwaway slot
            obj_ptr<HttpMessage_base> hdrRet;

            m_httpreq->get_method(method);
            if (qstricmp(method.c_str(), "GET"))
                return reject(400, "WebSocketHandler: method must be GET.");

            m_httpreq->get_protocol(proto);
            if (qstricmp(proto.c_str(), "HTTP/1.1"))
                return reject(400, "WebSocketHandler: HTTP/1.1 required.");

            hr = firstHeaderValue(m_httpreq, "Upgrade", v);
            if (hr.failed())
                return hr;

            if (hr.is_return_null())
                return reject(400, "WebSocketHandler: missing Upgrade header.");

            if (!header_has_token(v, "websocket"))
                return reject(400, "WebSocketHandler: invalid Upgrade header.");

            bool bUpgrade;
            m_httpreq->get_upgrade(bUpgrade);
            if (!bUpgrade)
                return reject(400, "WebSocketHandler: invalid connection header.");

            hr = firstHeaderValue(m_httpreq, "Sec-WebSocket-Version", v);
            if (hr.failed())
                return hr;

            if (hr.is_return_null())
                return reject(400, "WebSocketHandler: missing Sec-WebSocket-Version header.");

            if (qstricmp(v.c_str(), "13"))
                return reject(426, "WebSocketHandler: invalid Sec-WebSocket-Version header.", "13");

            hr = firstHeaderValue(m_httpreq, "Sec-WebSocket-Key", v);
            if (hr.failed())
                return hr;

            if (hr.is_return_null())
                return reject(400, "WebSocketHandler: missing Sec-WebSocket-Key header.");

            if (!is_valid_key(v))
                return reject(400, "WebSocketHandler: invalid Sec-WebSocket-Key header.");

            exlib::string key(v);

            key.append("258EAFA5-E914-47DA-95CA-C5AB0DC85B11");

            unsigned char output[20];
            SHA1((const unsigned char*)key.c_str(), key.length(), output);

            exlib::string out;

            base64Encode((const char*)output, 20, false, out);

            m_httprep->set_statusCode(101);
            m_httprep->setHeader("Sec-WebSocket-Accept", out, hdrRet);
            m_httprep->setHeader("Upgrade", "websocket", hdrRet);
            m_httprep->set_upgrade(true);

            exlib::string protocol;
            hr = firstHeaderValue(m_httpreq, "Sec-WebSocket-Protocol", v);
            if (hr.failed())
                return hr;

            if (!hr.is_return_null() && select_protocol(m_pThis->m_protocols, v, protocol))
                m_httprep->setHeader("Sec-WebSocket-Protocol", protocol, hdrRet);

            hr = firstHeaderValue(m_httpreq, "Sec-WebSocket-Extensions", v);
            if (hr.failed())
                return hr;

            if (!hr.is_return_null() && m_pThis->m_enableCompress && match_deflate_offer(v)) {
                m_httprep->setHeader("Sec-WebSocket-Extensions", "permessage-deflate", hdrRet);
                m_compress = true;
            }

            return m_httprep->sendTo(m_stm, nullptr, next(accept));
        }

        ON_STATE(asyncInvoke, accept)
        {
            obj_ptr<WebSocketHandler> pHandler = m_pThis;
            exlib::string protocol;
            result_t hr = firstHeaderValue(m_httprep, "Sec-WebSocket-Protocol", protocol);
            if (hr.is_return_null())
                protocol.clear();
            else if (hr.failed())
                return hr;

            // 把票交给 WebSocket：握手/结束由 endConnect 持票回投
            obj_ptr<WebSocket> sock = new WebSocket(m_stm, protocol, next(result_t::return_null()), m_pThis->m_enableCompress, m_pThis->m_maxSize);
            if (m_compress)
                sock->enableCompress();

            Variant vs[2];
            vs[0] = sock;
            vs[1] = m_httpreq;
            pHandler->post("accept", vs, 2);

            return result_t::pending();
        }

    private:
        obj_ptr<WebSocketHandler> m_pThis;
        obj_ptr<HttpRequest_base> m_httpreq;
        obj_ptr<HttpResponse_base> m_httprep;
        obj_ptr<Stream_base> m_stm;
        bool m_compress;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<HttpRequest_base> req = HttpRequest_base::getInstance(v);
    if (req == NULL)
        return result_t::bad_vartype();

    return (new asyncInvoke(this, req, std::move(ac)))->post(result_t());
}
}
