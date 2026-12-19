/*
 * HttpHandler.h
 *
 *  Created on: Aug 26, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/HttpHandler.h"

#include <mutex>
#include <vector>

namespace fibjs {

class HttpHandler : public HttpHandler_base {
    FIBER_FREE();

public:
    HttpHandler();

public:
    // Handler_base
    virtual result_t isRouting(bool& retVal);
    virtual result_t invoke(object_base* v, obj_ptr<Handler_base>& retVal,
        AsyncHandle ac);

public:
    // HttpHandler_base
    virtual result_t enableCrossOrigin(exlib::string allowHeaders, CorsOptions* options);
    virtual result_t get_maxHeadersCount(int32_t& retVal);
    virtual result_t set_maxHeadersCount(int32_t newVal);
    virtual result_t get_maxHeaderSize(int32_t& retVal);
    virtual result_t set_maxHeaderSize(int32_t newVal);
    virtual result_t get_maxBodySize(int32_t& retVal);
    virtual result_t set_maxBodySize(int32_t newVal);
    virtual result_t get_enableEncoding(bool& retVal);
    virtual result_t set_enableEncoding(bool newVal);
    virtual result_t get_serverName(exlib::string& retVal);
    virtual result_t set_serverName(exlib::string newVal);
    virtual result_t get_handler(obj_ptr<Handler_base>& retVal);
    virtual result_t set_handler(Handler_base* newVal);

public:
    struct ConfigSnapshot {
        bool crossDomain;
        exlib::string allowHeaders;
        std::vector<exlib::string> allowOrigins;
        bool allowCredentials;
        int32_t maxHeadersCount;
        int32_t maxHeaderSize;
        int32_t maxBodySize;
        bool enableEncoding;
        exlib::string serverName;
    };

    ConfigSnapshot snapshotConfig() const
    {
        std::lock_guard<exlib::spinlock> lock(m_configLock);
        ConfigSnapshot c;
        c.crossDomain = m_crossDomain;
        c.allowHeaders = m_allowHeaders;
        c.allowOrigins = m_allowOrigins;
        c.allowCredentials = m_allowCredentials;
        c.maxHeadersCount = m_maxHeadersCount;
        c.maxHeaderSize = m_maxHeaderSize;
        c.maxBodySize = m_maxBodySize;
        c.enableEncoding = m_enableEncoding;
        c.serverName = m_serverName;
        return c;
    }

private:
    shared_ptr<Handler_base> m_hdlr;

    mutable exlib::spinlock m_configLock;
    bool m_crossDomain;
    exlib::string m_allowHeaders;
    std::vector<exlib::string> m_allowOrigins;
    bool m_allowCredentials;
    int32_t m_maxHeadersCount;
    int32_t m_maxHeaderSize;
    int32_t m_maxBodySize;
    bool m_enableEncoding;
    exlib::string m_serverName;
};

} /* namespace fibjs */
