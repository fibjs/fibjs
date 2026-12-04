/*
 * HeapSnapshot.h
 *
 *  Created on: Aug 9, 2015
 *      Author: lion
 */

#pragma once

#include "ifs/HeapSnapshot.h"
#include <v8-profiler.h>
#include <unordered_map>

namespace fibjs {

class HeapSnapshot : public HeapSnapshot_base {
public:
    // HeapSnapshot_base
    virtual result_t diff(HeapSnapshot_base* before, obj_ptr<DiffType>& retVal);
    virtual result_t getNodeById(int32_t id, Union_getNodeById_ret& retVal);
    // internal narrow form: HeapGraphNode#get_root / HeapGraphEdge use it
    result_t getNodeById(int32_t id, obj_ptr<HeapGraphNode_base>& retVal);
    virtual result_t save(exlib::string fname, AsyncHandle ac);
    virtual result_t get_time(date_t& retVal);
    virtual result_t get_root(obj_ptr<HeapGraphNode_base>& retVal);
    virtual result_t get_nodes(std::vector<obj_ptr<HeapGraphNode_base>>& retVal);

public:
    result_t load(exlib::string fname);
    static result_t diff(HeapSnapshot_base* before, HeapSnapshot_base* after,
        obj_ptr<HeapSnapshot_base::DiffType>& retVal);

private:
    date_t m_time;
    std::vector<obj_ptr<HeapGraphNode_base>> m_nodes;
    std::unordered_map<int32_t, int32_t> _nodes;
};
}
