/*
 * Chain.cpp
 *
 *  Created on: Aug 26, 2012
 *      Author: lion
 */

#include "object.h"
#include "Chain.h"
#include "ifs/mq.h"
#include "union_helpers.h"

namespace fibjs {

result_t Chain_base::_new(std::vector<Union_Chain_hdlrs> hdlrs,
    obj_ptr<Chain_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<Chain_base> chain = new Chain();
    chain->wrap(This);

    std::vector<obj_ptr<Handler_base>> handlers;
    result_t hr = handler_list_from_union(hdlrs, handlers);
    if (hr.failed())
        return hr;

    for (auto& handler : handlers) {
        hr = chain->append(handler);
        if (hr.failed())
            return hr;
    }

    retVal = chain;

    return result_t();
}

result_t Chain::isRouting(bool& retVal)
{
    int32_t len = m_array.size();

    for (int i = 0; i < len; i++) {
        bool isRouting = false;
        m_array[i]->isRouting(isRouting);
        if (isRouting) {
            retVal = true;
            return result_t();
        }
    }

    retVal = false;
    return result_t();
}

result_t Chain::invoke(object_base* v, obj_ptr<Handler_base>& retVal,
    AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (m_array.size() == 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("Chain: empty chain.");

    return (new asyncInvoke(m_array, v, std::move(ac)))->post(result_t());
}

result_t Chain::append(Union_append_hdlr hdlr)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    int32_t no = (int32_t)m_array.size();

    char strBuf[32];
    snprintf(strBuf, sizeof(strBuf), "handler_%d", no);

    SetPrivate(strBuf, handler->wrap());
    m_array.append(handler);

    return result_t();
}

result_t Chain::append(std::vector<Union_append_hdlrs> hdlrs)
{
    for (auto& item : hdlrs) {
        obj_ptr<Handler_base> handler;
        result_t hr = handler_from_union(item, handler);
        if (hr.failed())
            return hr;

        hr = append(handler);
        if (hr.failed())
            return hr;
    }

    return result_t();
}

} /* namespace fibjs */
