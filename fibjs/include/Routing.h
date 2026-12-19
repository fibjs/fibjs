/*
 * Routing.h
 *
 *  Created on: Aug 26, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/Routing.h"
#define PCRE2_CODE_UNIT_WIDTH 8
#include <pcre2/pcre2.h>
#include <unordered_map>
#include <unordered_set>
#include <vector>
#include <mutex>
#include <exlib/include/utils.h>

namespace fibjs {

class Routing : public Routing_base {
public:
    class route_info {
    public:
        std::unordered_map<int32_t, exlib::string> group_names;
        std::unordered_set<exlib::string> named_groups;
    };

    class rule : public obj_base {
    public:
        rule(exlib::string method, pcre2_code* re, Handler_base* hdlr, bool bSub, const route_info& info)
            : m_method(method)
            , m_re(re)
            , m_hdlr(hdlr)
            , m_bSub(bSub)
            , m_info(info)
        {
        }

        ~rule()
        {
            pcre2_code_free(m_re);
        }

    public:
        exlib::string m_method;
        pcre2_code* m_re;
        obj_ptr<Handler_base> m_hdlr;
        bool m_bSub;
        route_info m_info;
    };

public:
    // Handler_base
    virtual result_t isRouting(bool& retVal);
    virtual result_t invoke(object_base* v,
        obj_ptr<Handler_base>& retVal, AsyncHandle ac);

public:
    // Routing_base
    virtual result_t append(Routing_base* route, obj_ptr<Routing_base>& retVal);
    virtual result_t append(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t append(exlib::string pattern, Union_append_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t append(exlib::string method, exlib::string pattern, Union_append_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t _host(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t _host(exlib::string pattern, Union_host_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t all(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t all(exlib::string pattern, Union_all_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t get(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t get(exlib::string pattern, Union_get_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t post(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t post(exlib::string pattern, Union_post_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t del(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t del(exlib::string pattern, Union_del_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t put(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t put(exlib::string pattern, Union_put_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t patch(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t patch(exlib::string pattern, Union_patch_hdlr hdlr, obj_ptr<Routing_base>& retVal);
    virtual result_t find(HandlerMap& map, obj_ptr<Routing_base>& retVal);
    virtual result_t find(exlib::string pattern, Union_find_hdlr hdlr, obj_ptr<Routing_base>& retVal);

public:
    result_t _append(exlib::string method, HandlerMap& map, obj_ptr<Routing_base>& retVal);
    static exlib::string host2RegExp(exlib::string pattern, route_info* info = NULL);
    static exlib::string path2RegExp(exlib::string pattern, route_info* info = NULL);

private:
    std::vector<obj_ptr<rule>> m_array;
    // Guards m_array against append() racing with invoke(); invoke() copies a
    // rule snapshot under the lock and matches outside it.
    exlib::spinlock m_lock;
};

} /* namespace fibjs */
