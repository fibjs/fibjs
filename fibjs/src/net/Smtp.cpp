/*
 * Smtp.cpp
 *
 *  Created on: Dec 5, 2013
 *      Author: lion
 */

#include "object.h"
#include "Smtp.h"
#include "Buffer.h"
#include "Url.h"
#include "ifs/encoding.h"
#include "ifs/net.h"
#include "TLSSocket.h"

namespace fibjs {

result_t Smtp_base::_new(obj_ptr<Smtp_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new Smtp();
    return result_t();
}

#define SMTP_MAX_LINE 1024

class asyncSmtp : public AsyncState {
public:
    asyncSmtp(Smtp* pThis, exlib::string& retVal, AsyncHandle ac)
        : AsyncState(ac)
        , m_pThis(pThis)
        , m_retVal(retVal)
    {
        obj_ptr<Stream_base> conn;
        pThis->snapshot_connection(conn, m_stmBuffered);
    }

    asyncSmtp(Smtp* pThis, AsyncHandle ac)
        : AsyncState(ac)
        , m_pThis(pThis)
        , m_retVal(m_strLine)
    {
        obj_ptr<Stream_base> conn;
        pThis->snapshot_connection(conn, m_stmBuffered);
    }

    ON_STATE(asyncSmtp, ok)
    {
        return m_stmBuffered->readLine(SMTP_MAX_LINE, m_strLine, next(recv));
    }

    ON_STATE(asyncSmtp, recv)
    {
        exlib::string& strLine = m_strLine;

        if (&m_retVal != &strLine) {
            if (m_retVal.length())
                m_retVal.append("\r\n", 2);
            m_retVal.append(strLine);
        }

        if (qisdigit(strLine[0]) && qisdigit(strLine[1]) && qisdigit(strLine[2])
            && strLine[3] == ' ') {
            if (strLine[0] == '5')
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_SMTP_ERROR").with_message(strLine);

            return recv_ok();
        }

        // Multi-line reply: re-enter this state through a ticket. Passing `this`
        // would dispatch straight into a machine that is already running (the
        // phase lock rejects a non-initial post()).
        return m_stmBuffered->readLine(SMTP_MAX_LINE, strLine, next(recv));
    }

    virtual result_t recv_ok()
    {
        return next();
    }

protected:
    obj_ptr<Smtp> m_pThis;
    exlib::string& m_retVal;
    obj_ptr<BufferedStream_base> m_stmBuffered;
    exlib::string m_strLine;
};

class asyncCommand : public asyncSmtp {
public:
    asyncCommand(Smtp* pThis, exlib::string cmd, exlib::string arg,
        exlib::string& retVal, AsyncHandle ac)
        : asyncSmtp(pThis, retVal, std::move(ac))
    {
        exlib::string s(cmd);

        s.append(" ", 1);
        s.append(arg);
        s.append("\r\n", 2);

        m_buf = new Buffer(s.c_str(), s.length());

        init(command);
    }

    asyncCommand(Smtp* pThis, exlib::string cmd, exlib::string arg, AsyncHandle ac)
        : asyncSmtp(pThis, std::move(ac))
    {
        exlib::string s(cmd);

        s.append(" ", 1);
        s.append(arg);
        s.append("\r\n", 2);

        m_buf = new Buffer(s.c_str(), s.length());

        init(command);
    }

public:
    ON_STATE(asyncCommand, command)
    {
        return m_stmBuffered->writeBuffer(m_buf, next(ok));
    }

private:
    obj_ptr<Buffer> m_buf;
};

result_t Smtp::connect(exlib::string url, AsyncHandle ac)
{
    class asyncConnect : public asyncSmtp {
    public:
        asyncConnect(Smtp* pThis, exlib::string url, AsyncHandle ac)
            : asyncSmtp(pThis, std::move(ac))
            , m_url(url)
            , m_tls(false)
        {
            init(connect);
        }

    public:
        ON_STATE(asyncConnect, connect)
        {
            m_u = new Url();
            result_t hr;

            hr = m_u->parse(m_url);
            if (hr.failed())
                return hr;

            return net_base::connect(m_url, m_pThis->m_timeout,
                m_new_conn, next(connected));
        }

        ON_STATE(asyncConnect, connected)
        {
            obj_ptr<BufferedStream> bs = new BufferedStream(m_new_conn);
            bs->set_EOL("\r\n");
            m_pThis->set_connection(m_new_conn, bs);
            m_stmBuffered = bs;
            return next(ok);
        }

        ON_STATE(asyncConnect, starttls)
        {
            m_tls = true;
            m_buf = new Buffer("STARTTLS\r\n");
            return m_stmBuffered->writeBuffer(m_buf, next(ok));
        }

        ON_STATE(asyncConnect, ssl_handshake)
        {
            obj_ptr<Stream_base> conn;
            obj_ptr<BufferedStream_base> stm;
            m_pThis->snapshot_connection(conn, stm);

            obj_ptr<TLSSocket> ss = new TLSSocket();
            m_new_conn = ss;

            result_t init_hr = ss->init(isolate()->m_ctx);
            if (init_hr.failed())
                return init_hr;

            return ss->connect(conn, m_u->hostname(), next(ssl_connected));
        }

        ON_STATE(asyncConnect, ssl_connected)
        {
            obj_ptr<BufferedStream> bs = new BufferedStream(m_new_conn);
            bs->set_EOL("\r\n");
            m_pThis->set_connection(m_new_conn, bs);
            m_pThis->m_tls = true;
            m_stmBuffered = bs;

            return next();
        }

        virtual result_t recv_ok()
        {
            if (m_u->protocol() == "ssl:") {
                m_pThis->m_tls = true;
                return next();
            }

            return next(m_tls ? ssl_handshake : starttls);
        }

        virtual result_t error(result_t v)
        {
            if (at(recv) && m_tls)
                return next();
            return v;
        }

    private:
        exlib::string m_url;
        obj_ptr<Url> m_u;
        obj_ptr<Buffer> m_buf;
        obj_ptr<Stream_base> m_new_conn;
        bool m_tls;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_conn.load())
        return result_t::invalid_call();

    return (new asyncConnect(this, url, std::move(ac)))->post(result_t());
}

result_t Smtp::command(exlib::string cmd, exlib::string arg, exlib::string& retVal,
    AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (!m_conn.load())
        return result_t::invalid_call();

    return (new asyncCommand(this, cmd, arg, retVal, std::move(ac)))->post(result_t());
}

result_t Smtp::command(exlib::string cmd, exlib::string arg, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (!m_conn.load())
        return result_t::invalid_call();

    return (new asyncCommand(this, cmd, arg, std::move(ac)))->post(result_t());
}

result_t Smtp::hello(exlib::string hostname, AsyncHandle ac)
{
    class asyncHello : public asyncSmtp {
    public:
        asyncHello(Smtp* pThis, exlib::string hostname, AsyncHandle ac)
            : asyncSmtp(pThis, std::move(ac))
            , m_hostname(hostname)
            , step(0)
        {
            init(hello);
        }

    public:
        ON_STATE(asyncHello, hello)
        {
            exlib::string s("HELO ", 5);

            s.append(m_hostname);
            s.append("\r\n", 2);

            m_buf = new Buffer(s.c_str(), s.length());
            return m_stmBuffered->writeBuffer(m_buf, next(ok));
        }

        ON_STATE(asyncHello, starttls)
        {
            m_buf = new Buffer("STARTTLS\r\n");
            return m_stmBuffered->writeBuffer(m_buf, next(ok));
        }

        ON_STATE(asyncHello, ssl_handshake)
        {
            obj_ptr<Stream_base> conn;
            obj_ptr<BufferedStream_base> stm;
            m_pThis->snapshot_connection(conn, stm);

            obj_ptr<TLSSocket> ss = new TLSSocket();
            m_new_conn = ss;

            result_t init_hr = ss->init(isolate()->m_ctx);
            if (init_hr.failed())
                return init_hr;

            return ss->connect(conn, "", next(ssl_connected));
        }

        ON_STATE(asyncHello, ssl_connected)
        {
            obj_ptr<BufferedStream> bs = new BufferedStream(m_new_conn);
            bs->set_EOL("\r\n");
            m_pThis->set_connection(m_new_conn, bs);
            m_pThis->m_tls = true;
            m_stmBuffered = bs;

            step = 0;
            return next(hello);
        }

        virtual result_t recv_ok()
        {
            switch (step) {
            case 0:
                if (m_pThis->m_tls)
                    break;
                step++;
                return next(starttls);
            case 1:
                step++;
                return next(ssl_handshake);
            }
            return next();
        }

        virtual result_t error(result_t v)
        {
            if (at(recv) && step == 1)
                return next();
            return v;
        }

    private:
        exlib::string m_hostname;
        obj_ptr<Buffer> m_buf;
        obj_ptr<Stream_base> m_new_conn;
        int32_t step;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (!m_conn.load())
        return result_t::invalid_call();

    return (new asyncHello(this, hostname, std::move(ac)))->post(result_t());
}

result_t Smtp::login(exlib::string username, exlib::string password,
    AsyncHandle ac)
{
    class asyncLogin : public asyncSmtp {
    public:
        asyncLogin(Smtp* pThis, exlib::string username, exlib::string password,
            AsyncHandle ac)
            : asyncSmtp(pThis, std::move(ac))
            , m_username(username)
            , m_password(
                  password)
            , step(0)
        {
            init(begin);
        }

        ON_STATE(asyncLogin, begin)
        {
            exlib::string s("AUTH LOGIN\r\n", 12);

            obj_ptr<Buffer> buf = new Buffer(s.c_str(), s.length());
            return m_stmBuffered->writeBuffer(buf, next(ok));
        }

        result_t send_base64(exlib::string str)
        {
            obj_ptr<Buffer> buf = new Buffer(str.c_str(), str.length());
            exlib::string s;

            base64_base::encode(buf, false, s);
            s.append("\r\n", 2);

            buf = new Buffer(s.c_str(), s.length());
            return m_stmBuffered->writeBuffer(buf, next(ok));
        }

        ON_STATE(asyncLogin, send_username)
        {
            return send_base64(m_username);
        }

        ON_STATE(asyncLogin, send_password)
        {
            return send_base64(m_password);
        }

        virtual result_t recv_ok()
        {
            switch (step) {
            case 0:
                step++;
                return next(send_username);
            case 1:
                step++;
                return next(send_password);
            }
            return next();
        }

    private:
        exlib::string m_username;
        exlib::string m_password;
        int32_t step;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (!m_conn.load())
        return result_t::invalid_call();

    return (new asyncLogin(this, username, password, std::move(ac)))->post(result_t());
}

inline exlib::string verify_address(exlib::string& addr)
{
    if (addr.find('<') != exlib::string::npos)
        return addr;

    exlib::string str;

    str.append(1, '<');
    str.append(addr);
    str.append(1, '>');

    return str;
}

result_t Smtp::from(exlib::string address, AsyncHandle ac)
{
    return command("MAIL FROM:", verify_address(address), std::move(ac));
}

result_t Smtp::to(exlib::string address, AsyncHandle ac)
{
    return command("RCPT TO:", verify_address(address), std::move(ac));
}

result_t Smtp::data(exlib::string txt, AsyncHandle ac)
{
    class asyncData : public asyncSmtp {
    public:
        asyncData(Smtp* pThis, exlib::string txt, AsyncHandle ac)
            : asyncSmtp(pThis, std::move(ac))
            , m_txt(txt)
            , step(0)
        {
            init(begin);
        }

        ON_STATE(asyncData, begin)
        {
            exlib::string s("DATA\r\n", 6);

            obj_ptr<Buffer> buf = new Buffer(s.c_str(), s.length());
            return m_stmBuffered->writeBuffer(buf, next(ok));
        }

        ON_STATE(asyncData, send_data)
        {
            exlib::string s(m_txt);

            s.append("\r\n.\r\n", 5);

            obj_ptr<Buffer> buf = new Buffer(s.c_str(), s.length());
            return m_stmBuffered->writeBuffer(buf, next(ok));
        }

        virtual result_t recv_ok()
        {
            switch (step) {
            case 0:
                step++;
                return next(send_data);
            }
            return next();
        }

    private:
        exlib::string m_txt;
        int32_t step;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (!m_conn.load())
        return result_t::invalid_call();

    return (new asyncData(this, txt, std::move(ac)))->post(result_t());
}

result_t Smtp::quit(AsyncHandle ac)
{
    return command("QUIT", "", std::move(ac));
}

result_t Smtp::get_timeout(int32_t& retVal)
{
    retVal = m_timeout;
    return result_t();
}

result_t Smtp::set_timeout(int32_t newVal)
{
    m_timeout = newVal;
    return result_t();
}

result_t Smtp::get_socket(obj_ptr<Stream_base>& retVal)
{
    obj_ptr<Stream_base> conn = m_conn.load();
    if (!conn)
        return result_t::return_null();

    retVal = conn;
    return result_t();
}

} /* namespace fibjs */
