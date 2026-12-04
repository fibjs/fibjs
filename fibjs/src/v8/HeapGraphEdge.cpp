/*
 * HeapGraphEdge.cpp
 *
 *  Created on: Apr 9, 2015
 *      Author: lion
 */

#include "object.h"
#include "HeapGraphEdge.h"
#include "HeapGraphNode.h"
#include "HeapSnapshot.h"

namespace fibjs {

result_t HeapGraphEdge::get_type(int32_t& retVal)
{
    retVal = m_type;
    return result_t();
}

result_t HeapGraphEdge::get_name(exlib::string& retVal)
{
    retVal = m_name;
    return result_t();
}

result_t HeapGraphEdge::get_description(exlib::string& retVal)
{
    get_description(this, retVal);
    return result_t();
}

result_t HeapGraphEdge::getFromNode(obj_ptr<HeapGraphNode_base>& retVal)
{
    if (!m_snapshot)
        return result_t::invalid_call();

    HeapSnapshot_base::Union_getNodeById_ret lookup;
    result_t hr = m_snapshot->getNodeById(m_fromId, lookup);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = std::get<obj_ptr<HeapGraphNode_base>>(lookup);
    return result_t();
}

result_t HeapGraphEdge::getToNode(obj_ptr<HeapGraphNode_base>& retVal)
{
    if (!m_snapshot)
        return result_t::invalid_call();

    HeapSnapshot_base::Union_getNodeById_ret lookup;
    result_t hr = m_snapshot->getNodeById(m_toId, lookup);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = std::get<obj_ptr<HeapGraphNode_base>>(lookup);
    return result_t();
}
}
