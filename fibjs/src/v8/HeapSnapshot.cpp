/*
 * HeapSnapshot.cpp
 *
 *  Created on: Apr 8, 2014
 *      Author: lion
 */

#include "object.h"
#include "HeapSnapshot.h"
#include "HeapGraphNode.h"
#include "HeapGraphEdge.h"
#include "HeapProxy.h"
#include "ifs/v8.h"
#include "file_path.h"
#include "FileStream.h"
#include "ifs/fs.h"
#include "ifs/global.h"
#include "ifs/encoding.h"
#include "StringBuffer.h"

namespace fibjs {

DECLARE_MODULE(v8);

class BufferStream : public v8::OutputStream {
public:
    virtual void EndOfStream()
    {
    }

    virtual WriteResult WriteAsciiChunk(char* data, int size)
    {
        m_buf.append(data, size);
        return kContinue;
    }

    exlib::string result()
    {
        return m_buf.str();
    }

private:
    StringBuffer m_buf;
};

result_t v8_base::takeSnapshot(obj_ptr<HeapSnapshot_base>& retVal)
{
    Isolate* isolate = Isolate::current();

    isolate->m_isolate->LowMemoryNotification();

    v8::HeapProfiler* profiler = isolate->m_isolate->GetHeapProfiler();
    retVal = new HeapSnapshotProxy(profiler->TakeHeapSnapshot());
    return result_t();
}

result_t v8_base::diff(v8::Local<v8::Function> test, obj_ptr<DiffType>& retVal)
{
    Isolate* isolate = Isolate::current(test);
    v8::HeapProfiler* profiler = isolate->m_isolate->GetHeapProfiler();
    obj_ptr<HeapSnapshot_base> s1, s2;

    isolate->m_isolate->LowMemoryNotification();
    s1 = new HeapSnapshotProxy(profiler->TakeHeapSnapshot());

    v8::Local<v8::Context> test_context;
    if (test->GetCreationContext().ToLocal(&test_context))
        test->Call(test_context, v8::Undefined(isolate->m_isolate), 0, NULL).IsEmpty();

    isolate->m_isolate->LowMemoryNotification();
    s2 = new HeapSnapshotProxy(profiler->TakeHeapSnapshot());

    obj_ptr<HeapSnapshot_base::DiffType> result;
    result_t hr = s2->diff(s1, result);
    if (hr.failed())
        return hr;

    retVal = new DiffType();
    retVal->before = new DiffType_before();
    retVal->after = new DiffType_after();
    retVal->change = new DiffType_change();

    retVal->before->nodes = result->before->nodes;
    retVal->before->time = result->before->time;
    retVal->before->size_bytes = result->before->size_bytes;
    retVal->before->size = result->before->size;

    retVal->after->nodes = result->after->nodes;
    retVal->after->time = result->after->time;
    retVal->after->size_bytes = result->after->size_bytes;
    retVal->after->size = result->after->size;

    retVal->change->size_bytes = result->change->size_bytes;
    retVal->change->size = result->change->size;
    retVal->change->freed_nodes = result->change->freed_nodes;
    retVal->change->allocated_nodes = result->change->allocated_nodes;
    retVal->change->details = result->change->details;

    return result_t();
}

result_t v8_base::saveSnapshot(exlib::string fname)
{
    Isolate* isolate = Isolate::current();
    if (isolate && !isolate->m_enable_FileSystem)
        return result_t::invalid_call();

    result_t hr = normalize_file_path_like(fname, fname);
    if (hr.failed())
        return hr;

    obj_ptr<HeapSnapshot_base> snapshot;
    takeSnapshot(snapshot);
    return snapshot->cc_save(fname);
}

result_t v8_base::loadSnapshot(exlib::string fname, obj_ptr<HeapSnapshot_base>& retVal)
{
    result_t hr = normalize_file_path_like(fname, fname);
    if (hr.failed())
        return hr;

    obj_ptr<HeapSnapshot> hs = new HeapSnapshot();
    hr = hs->load(fname);
    if (hr.failed())
        return hr;

    retVal = hs;
    return result_t();
}

result_t HeapSnapshot::getNodeById(int32_t id, obj_ptr<HeapGraphNode_base>& retVal)
{
    std::unordered_map<int32_t, int32_t>::iterator it;

    it = _nodes.find(id);
    if (it != _nodes.end()) {
        retVal = m_nodes[it->second];
    } else
        return result_t::return_null();

    return result_t();
}

template <typename T>
inline result_t GetArray(v8::Local<v8::Value> v, QuickArray<T>& n)
{
    if (v.IsEmpty() || !v->IsArray())
        return result_t::invalid_arg();

    JSArray a = v.As<v8::Array>();
    result_t hr;
    Isolate* isolate = Isolate::current(a);
    v8::Local<v8::Context> context = isolate->context();

    for (int32_t i = 0; i < (int32_t)a->Length(); i++) {
        T vr;
        hr = GetArgumentValue(isolate, JSValue(a->Get(context, i)), vr, true);
        if (hr.failed())
            return hr;

        n.append(vr);
    }

    return result_t();
}

inline bool checkArray(QuickArray<exlib::string>& a, const char* chks[], int32_t sz)
{
    int32_t i;

    if ((int32_t)a.size() < sz)
        return false;

    for (i = 0; i < sz; i++)
        if (a[i] == chks[i])
            return false;

    return true;
}

inline bool is_num_type(int32_t _type)
{
    return _type == v8_base::C_Edge_Element || _type == v8_base::C_Edge_Hidden;
}

result_t HeapSnapshot::load(exlib::string fname)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();
    result_t hr;
    JSValue v;
    v8::Local<v8::Object> o;

    QuickArray<int32_t> nodes;
    QuickArray<int32_t> edges;
    QuickArray<exlib::string> names;
    QuickArray<exlib::string> node_fields;
    QuickArray<exlib::string> node_types;
    QuickArray<exlib::string> edge_fields;
    QuickArray<exlib::string> edge_types;
    int32_t node_count, edge_count;
    static const char* node_fields_chk[] = { "type", "name", "id", "self_size", "edge_count" };
    static const char* node_types_chk[] = { "hidden", "array", "string", "object",
        "code", "closure", "regexp", "number",
        "native", "synthetic", "concatenated string",
        "sliced string" };
    static const char* edge_fields_chk[] = { "type", "name_or_index", "to_node" };
    static const char* edge_types_chk[] = { "context", "element", "property",
        "internal", "hidden", "shortcut", "weak" };

    exlib::string data;
    hr = fs_base::ac_readTextFile(fname, data);
    if (hr.failed())
        return hr;

    hr = json_base::decode(data, v);
    if (hr.failed())
        return hr;
    data.resize(0);

    if (!v->IsObject())
        return result_t::invalid_data();

    o = v.As<v8::Object>();
    hr = GetArray(JSValue(o->Get(context, isolate->NewString("nodes"))),
        nodes);
    if (hr.failed())
        return result_t::invalid_data();

    hr = GetArray(JSValue(o->Get(context, isolate->NewString("edges"))),
        edges);
    if (hr.failed())
        return result_t::invalid_data();

    hr = GetArray(JSValue(o->Get(context, isolate->NewString("strings"))),
        names);
    if (hr.failed())
        return result_t::invalid_data();

    v = o->Get(context, isolate->NewString("snapshot"));
    if (v.IsEmpty() || !v->IsObject())
        return result_t::invalid_data();

    o = v.As<v8::Object>();
    hr = GetConfigValue(o, "node_count", node_count);
    if (hr.failed())
        return result_t::invalid_data();

    hr = GetConfigValue(o, "edge_count", edge_count);
    if (hr.failed())
        return result_t::invalid_data();

    if (node_count < 0 || edge_count < 0)
        return result_t::invalid_data();

    v = o->Get(context, isolate->NewString("meta"));
    if (v.IsEmpty() || !v->IsObject())
        return result_t::invalid_data();

    o = v.As<v8::Object>();
    hr = GetArray(JSValue(o->Get(context, isolate->NewString("node_fields"))),
        node_fields);
    if (hr.failed() || checkArray(node_fields, node_fields_chk, ARRAYSIZE(node_fields_chk)))
        return result_t::invalid_data();

    hr = GetArray(JSValue(o->Get(context, isolate->NewString("edge_fields"))),
        edge_fields);
    if (hr.failed() || checkArray(edge_fields, edge_fields_chk, ARRAYSIZE(edge_fields_chk)))
        return result_t::invalid_data();

    if ((uint64_t)node_fields.size() * (uint64_t)node_count != (uint64_t)nodes.size())
        return result_t::invalid_data();

    if ((uint64_t)edge_fields.size() * (uint64_t)edge_count != (uint64_t)edges.size())
        return result_t::invalid_data();

    v = o->Get(context, isolate->NewString("node_types"));
    if (v.IsEmpty() || !v->IsArray())
        return result_t::invalid_data();

    hr = GetArray(JSValue(v.As<v8::Array>()->Get(context, 0)), node_types);
    if (hr.failed() || checkArray(node_types, node_types_chk, ARRAYSIZE(node_types_chk)))
        return result_t::invalid_data();

    v = o->Get(context, isolate->NewString("edge_types"));
    if (v.IsEmpty() || !v->IsArray())
        return result_t::invalid_data();

    hr = GetArray(JSValue(v.As<v8::Array>()->Get(context, 0)), edge_types);
    if (hr.failed() || checkArray(edge_types, edge_types_chk, ARRAYSIZE(edge_types_chk)))
        return result_t::invalid_data();

    int32_t node_pos = 0, edge_pos = 0;

    m_nodes.clear();
    while (node_pos < node_count) {
        size_t _base = (size_t)node_pos * node_fields.size();
        int32_t _node_type = nodes[_base];
        int32_t _node_name_id = nodes[_base + 1];
        if (_node_name_id < 0 || _node_name_id >= (int32_t)names.size())
            return result_t::invalid_data();
        exlib::string _node_name = names[_node_name_id];
        int32_t _node_id = nodes[_base + 2];
        int32_t _node_size = nodes[_base + 3];
        int32_t _node_edge = nodes[_base + 4];
        std::vector<obj_ptr<HeapGraphEdge_base>> _edges;

        if (_node_edge < 0 || _node_edge > edge_count - edge_pos)
            return result_t::invalid_data();

        while (_node_edge--) {
            size_t _ebase = (size_t)edge_pos * edge_fields.size();
            int32_t _edge_type = edges[_ebase];
            int32_t _edge_name_id = edges[_ebase + 1];
            int32_t _edge_toid = edges[_ebase + 2];
            exlib::string _edge_name;

            if (is_num_type(_edge_type)) {
                char buf[64];

                snprintf(buf, sizeof(buf), "%d", _edge_name_id);
                _edge_name = buf;
            } else {
                if (_edge_name_id < 0 || _edge_name_id >= (int32_t)names.size())
                    return result_t::invalid_data();
                _edge_name = names[_edge_name_id];
            }

            if (_edge_toid < 0 || node_fields.size() == 0
                || (size_t)_edge_toid % node_fields.size() != 0
                || (size_t)_edge_toid + node_fields.size() > nodes.size())
                return result_t::invalid_data();
            _edge_toid = nodes[_edge_toid + 2];

            obj_ptr<HeapGraphEdge> _edge = new HeapGraphEdge(this, _edge_type,
                _edge_name, _node_id, _edge_toid);
            _edges.push_back(_edge);

            edge_pos++;
        }

        obj_ptr<HeapGraphNode> _node = new HeapGraphNode(_node_type,
            _node_name, _node_id, _node_size, _edges);

        _nodes.insert(std::pair<int32_t, int32_t>(_node_id, node_pos));
        m_nodes.push_back(_node);

        node_pos++;
    }

    return result_t();
}

#define BUF_SIZE 8192
result_t HeapSnapshot::save(exlib::string fname, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    class buf_file {
    public:
        buf_file()
            : file(new FileStream())
        {
        }

        ~buf_file()
        {
            flush();
        }

    public:
        result_t open(exlib::string fname)
        {
            return file->open(fname, "w");
        }

        result_t append(exlib::string& s)
        {
            bufs.append(s);
            if (bufs.size() > BUF_SIZE)
                return flush();
            return result_t();
        }

        result_t append(const char* s, int32_t l = -1)
        {
            if (l < 0)
                bufs.append(s);
            else
                bufs.append(s, (size_t)l);
            if (bufs.size() > BUF_SIZE)
                return flush();
            return result_t();
        }

        result_t append(char ch)
        {
            bufs.append(ch);
            if (bufs.size() > BUF_SIZE)
                return flush();
            return result_t();
        }

        result_t flush()
        {
            exlib::string str = bufs.str();
            return file->Write(str);
        }

    public:
        StringBuffer bufs;
        obj_ptr<FileStream> file;
    };

    class name_ids {
    public:
        name_ids()
        {
            id("<dummy>");
        }

    public:
        int32_t id(exlib::string _name)
        {
            std::unordered_map<exlib::string, int32_t>::iterator it;
            int32_t _name_id;

            it = mapNames.find(_name);
            if (it == mapNames.end()) {
                _name_id = (int32_t)names.size();
                mapNames.insert(std::pair<exlib::string, int32_t>(_name, _name_id));
                names.append(_name);
            } else
                _name_id = it->second;

            return _name_id;
        }

    public:
        std::unordered_map<exlib::string, int32_t> mapNames;
        QuickArray<exlib::string> names;
    };

    static char meta[] = "{\"snapshot\":{\"meta\":{\"node_fields\":"
                         "[\"type\",\"name\",\"id\",\"self_size\","
                         "\"edge_count\",\"trace_node_id\"],"
                         "\"node_types\":[[\"hidden\",\"array\","
                         "\"string\",\"object\",\"code\",\"closure\","
                         "\"regexp\",\"number\",\"native\",\"synthetic\","
                         "\"concatenated string\",\"sliced string\"],"
                         "\"string\",\"number\",\"number\",\"number\","
                         "\"number\",\"number\"],\"edge_fields\":"
                         "[\"type\",\"name_or_index\",\"to_node\"],"
                         "\"edge_types\":[[\"context\",\"element\","
                         "\"property\",\"internal\",\"hidden\","
                         "\"shortcut\",\"weak\"],\"string_or_number\","
                         "\"node\"],\"trace_function_info_fields\":"
                         "[\"function_id\",\"name\",\"script_name\","
                         "\"script_id\",\"line\",\"column\"],"
                         "\"trace_node_fields\":[\"id\",\"function_info_index\","
                         "\"count\",\"size\",\"children\"],\"sample_fields\":"
                         "[\"timestamp_us\",\"last_assigned_id\"]},";

    name_ids _ids;
    QuickArray<HeapGraphNode_base*> nodes;
    std::vector<obj_ptr<HeapGraphEdge_base>> childs;
    buf_file bufs;
    int32_t count, child_count = 0;
    int32_t n;
    int32_t i;
    result_t hr;

    hr = bufs.open(fname);
    if (hr.failed())
        return hr;

    hr = bufs.file->Write(meta, sizeof(meta) - 1);
    if (hr.failed())
        return hr;

    count = (int32_t)m_nodes.size();
    for (i = 0; i < count; i++) {
        HeapGraphNode_base* cur = m_nodes[i];

        nodes.append(cur);

        cur->get_childs(childs);

        n = (int32_t)childs.size();
        child_count += n;
    }

    exlib::string str;
    char buf[128];

    n = snprintf(buf, sizeof(buf), "\"node_count\":%d,\"edge_count\":%d,"
                                   "\"trace_function_count\":0},\n\"nodes\":[",
        count, child_count);
    hr = bufs.append(buf, n);
    if (hr.failed())
        return hr;

    for (i = 0; i < count; i++) {
        int32_t _id, _type, _name_id, _size, _child;
        exlib::string _name;
        HeapGraphNode_base* cur = nodes[i];

        cur->get_id(_id);
        cur->get_type(_type);
        cur->get_shallowSize(_size);
        cur->get_name(_name);
        _name_id = _ids.id(_name);

        cur->get_childs(childs);
        _child = (int32_t)childs.size();

        if (i == 0)
            n = snprintf(buf, sizeof(buf), "%d,%d,%d,%d,%d,0\n", _type, _name_id, _id, _size, _child);
        else
            n = snprintf(buf, sizeof(buf), ",%d,%d,%d,%d,%d,0\n", _type, _name_id, _id, _size, _child);
        hr = bufs.append(buf, n);
        if (hr.failed())
            return hr;
    }

    hr = bufs.append("],\n\"edges\":[");
    if (hr.failed())
        return hr;

    for (i = 0; i < count; i++) {
        int32_t _type, _name_id, _child, _toid, _toindex;
        exlib::string _name;
        HeapGraphNode_base* cur = nodes[i];

        cur->get_childs(childs);
        _child = (int32_t)childs.size();

        for (int32_t j = 0; j < _child; j++) {
            HeapGraphEdge* edge = (HeapGraphEdge*)childs[j].get();

            edge->get_type(_type);
            edge->get_name(_name);

            if (is_num_type(_type))
                _name_id = atoi(_name.c_str());
            else
                _name_id = _ids.id(_name);

            _toid = edge->toid();
            auto it = _nodes.find(_toid);
            if (it == _nodes.end())
                return result_t::invalid_data();
            _toindex = it->second * 6;

            if (i == 0 && j == 0)
                n = snprintf(buf, sizeof(buf), "%d,%d,%d\n", _type, _name_id, _toindex);
            else
                n = snprintf(buf, sizeof(buf), ",%d,%d,%d\n", _type, _name_id, _toindex);
            hr = bufs.append(buf, n);
            if (hr.failed())
                return hr;
        }
    }

    hr = bufs.append("],\n\"trace_function_infos\":[],\n\"trace_tree\":[],\n"
                     "\"samples\":[],\n\"strings\":[");
    if (hr.failed())
        return hr;

    count = (int32_t)_ids.names.size();
    for (i = 0; i < count; i++) {
        if (i == 0)
            hr = bufs.append('\"');
        else
            hr = bufs.append("\",\n\"", 4);
        if (hr.failed())
            return hr;

        str.resize(0);
        encoding_base::jsstr(_ids.names[i], true, str);
        hr = bufs.append(str);
        if (hr.failed())
            return hr;
    }

    hr = bufs.append("\"]}", 3);
    if (hr.failed())
        return hr;
    return result_t();
}

result_t HeapSnapshot::get_time(date_t& retVal)
{
    retVal = m_time;
    return result_t();
}

result_t HeapSnapshot::get_root(obj_ptr<HeapGraphNode_base>& retVal)
{
    return getNodeById(1, retVal);
}
result_t HeapSnapshot::get_nodes(std::vector<obj_ptr<HeapGraphNode_base>>& retVal)
{
    retVal = m_nodes;
    return result_t();
}
}
