/*
 * TLSHandler.cpp
 *
 *  Created on: Mar 14, 2024
 *      Author: lion
 */

#include "object.h"
#include "ifs/tls.h"
#include "ifs/mq.h"
#include "TLSHandler.h"
#include "TLSSocket.h"
#include "union_helpers.h"


namespace fibjs {

result_t TLSHandler_base::_new(SecureContext_base* context, Union_TLSHandler_handler handler, obj_ptr<TLSHandler_base>& retVal, v8::Local<v8::Object> This)
{
    if (!context)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("TLSHandler: a SecureContext is required.");

    obj_ptr<Handler_base> _handler;
    result_t hr = handler_from_union(handler, _handler);
    if (hr.failed())
        return hr;

    retVal = new TLSHandler(context);
    retVal->wrap(This);
    hr = retVal->set_handler(_handler);
    if (hr.failed())
        return hr;

    return result_t();
}

result_t TLSHandler_base::_new(TlsOptions* options, Union_TLSHandler_handler handler, obj_ptr<TLSHandler_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<SecureContext_base> ctx;
    result_t hr = tls_base::createSecureContext(options, true, ctx);
    if (hr.failed())
        return hr;

    return _new(ctx, handler, retVal, This);
}

result_t TLSHandler::isRouting(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t TLSHandler::invoke(object_base* v, obj_ptr<Handler_base>& retVal,
    AsyncHandle ac)
{
    class asyncInvoke : public AsyncState {
    public:
        asyncInvoke(TLSHandler* pThis, Stream_base* stm, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_ctx(pThis->m_ctx.load())
            , m_handler(pThis->m_handler.load())
        {
            m_socket = new TLSSocket();
            result_t hr = m_socket->init(m_ctx);
            if (hr.failed()) {
                m_error = hr;
                init(error_exit);
            } else
                init(accept);
        }

        ON_STATE(asyncInvoke, accept)
        {
            return m_socket->accept(m_stm, next(invoke));
        }

        ON_STATE(asyncInvoke, invoke)
        {
            return mq_base::invoke(m_handler, m_socket, next(close));
        }

        ON_STATE(asyncInvoke, close)
        {
            return m_socket->close(next(exit));
        }

        ON_STATE(asyncInvoke, exit)
        {
            return next(result_t::return_null());
        }

        ON_STATE(asyncInvoke, error_close)
        {
            return m_socket->close(next(error_exit));
        }

        ON_STATE(asyncInvoke, error_exit)
        {
            return m_error;
        }

        virtual result_t error(result_t v) override
        {
            if (m_error.failed())
                return m_error;

            m_error = v;
            return next(error_close);
        }

    private:
        obj_ptr<TLSHandler> m_pThis;
        obj_ptr<Stream_base> m_stm;
        obj_ptr<SecureContext_base> m_ctx;
        obj_ptr<Handler_base> m_handler;
        obj_ptr<TLSSocket> m_socket;
        result_t m_error;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<Stream_base> stm = Stream_base::getInstance(v);
    if (stm == NULL)
        return result_t::bad_vartype();

    return (new asyncInvoke(this, stm, std::move(ac)))->post(result_t());
}

result_t TLSHandler::get_secureContext(obj_ptr<SecureContext_base>& retVal)
{
    retVal = m_ctx.load();
    return result_t();
}

result_t TLSHandler::setSecureContext(SecureContext_base* context)
{
    if (!context)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("TLSHandler: a SecureContext is required.");

    m_ctx = context;
    return result_t();
}

result_t TLSHandler::setSecureContext(TlsOptions* options)
{
    obj_ptr<SecureContext_base> ctx;
    result_t hr = tls_base::createSecureContext(options, true, ctx);
    if (hr.failed())
        return hr;

    m_ctx = ctx;
    return result_t();
}

result_t TLSHandler::get_handler(obj_ptr<Handler_base>& retVal)
{
    retVal = m_handler.load();
    return result_t();
}

result_t TLSHandler::set_handler(Handler_base* newVal)
{
    if (!newVal)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("TLSHandler: handler is required.");

    SetPrivate("handler", newVal->wrap());
    m_handler = newVal;

    return result_t();
}
}
