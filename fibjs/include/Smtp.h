/*
 * Smtp.h
 *
 *  Created on: Dec 5, 2013
 *      Author: lion
 */

#pragma once

#include "ifs/Smtp.h"
#include "BufferedStream.h"

namespace fibjs {

class Smtp : public Smtp_base {
public:
    Smtp()
        : m_timeout(0)
        , m_tls(false)
    {
    }

public:
    // Smtp_base
    virtual result_t connect(exlib::string url, AsyncHandle ac);
    virtual result_t command(exlib::string cmd, exlib::string arg, exlib::string& retVal, AsyncHandle ac);
    virtual result_t hello(exlib::string hostname, AsyncHandle ac);
    virtual result_t login(exlib::string username, exlib::string password, AsyncHandle ac);
    virtual result_t from(exlib::string address, AsyncHandle ac);
    virtual result_t to(exlib::string address, AsyncHandle ac);
    virtual result_t data(exlib::string txt, AsyncHandle ac);
    virtual result_t quit(AsyncHandle ac);
    virtual result_t get_timeout(int32_t& retVal);
    virtual result_t set_timeout(int32_t newVal);
    virtual result_t get_socket(obj_ptr<Stream_base>& retVal);

private:
    result_t command(exlib::string cmd, exlib::string arg, AsyncHandle ac);

public:
    void set_connection(Stream_base* conn, BufferedStream_base* stm)
    {
        obj_ptr<Stream_base> old_conn;
        obj_ptr<BufferedStream_base> old_stm;
        {
            std::lock_guard<exlib::spinlock> lock(m_stateLock);
            old_conn = m_conn.load();
            old_stm = m_stmBuffered.load();
            m_conn = conn;
            m_stmBuffered = stm;
        }
    }

    void snapshot_connection(obj_ptr<Stream_base>& conn,
        obj_ptr<BufferedStream_base>& stm) const
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        conn = m_conn.load();
        stm = m_stmBuffered.load();
    }

public:
    int32_t m_timeout;
    shared_ptr<Stream_base> m_conn;
    bool m_tls;
    shared_ptr<BufferedStream_base> m_stmBuffered;

private:
    mutable exlib::spinlock m_stateLock;
};

} /* namespace fibjs */
