/*
 * mysql.cpp
 *
 *  Created on: Jul 20, 2012
 *      Author: lion
 */

#include "object.h"
#include "mysql.h"
#include "Socket_api.h"
#include "Buffer.h"
#include "Variant.h"
#include "ifs/db.h"
#include "DBResult.h"
#include "Url.h"
#include "errhelp.h"

namespace fibjs {

#ifndef MFTYPE_JSON
// MySQL wire type for JSON (not present in older vendored enum).
#define MFTYPE_JSON 0xf5
#endif

// The handle has been released: one helper so the call sites cannot drift
// apart, and so the code string is stated once.
static result_t db_closed()
{
    return errhelp::closed("ERR_INVALID_STATE", "MySQL: connection is closed.");
}

void* API_getSocket()
{
    return socket::create();
}

void API_deleteSocket(void* sock)
{
    socket::destroy(sock);
}

void API_closeSocket(void* sock)
{
}

int32_t API_connectSocket(void* sock, const char* host, int32_t port)
{
    return socket::c_connect(sock, host, port);
}

int32_t API_setTimeout(void* sock, int32_t timeoutSec)
{
    return 1;
}

void API_clearException(void)
{
}

int32_t API_recvSocket(void* sock, char* buffer, int32_t cbBuffer)
{
    return socket::c_recv(sock, buffer, cbBuffer);
}

int32_t API_sendSocket(void* sock, const char* buffer, int32_t cbBuffer)
{
    return socket::c_send(sock, buffer, cbBuffer);
}

void* API_createResult(int32_t columns)
{
    DBResult* res = new DBResult(columns);
    res->Ref();
    return res;
}

void API_resultSetField(void* result, int32_t ifield, UMTypeInfo* ti, void* name,
    size_t cbName)
{
    exlib::string s((char*)name, cbName);
    ((DBResult*)result)->setField(ifield, s);
}

void API_resultRowBegin(void* result)
{
    ((DBResult*)result)->beginRow();
}

// Column type conversion (shared by execute callbacks and Statement cursor)
void mysql::columnValue(const UMTypeInfo* ti, const UINT8* value,
    size_t cbValue, Variant& v)
{
    if (value) {
        switch (ti->type) {
        case MFTYPE_NULL:
            v.setNull();
            break;

        case MFTYPE_BIT: {
            exlib::string bits;
            bits.resize(cbValue * 8);
            for (size_t i = 0; i < cbValue; i++) {
                for (int32_t b = 0; b < 8; b++)
                    bits[i * 8 + b] = (value[i] & (0x80 >> b)) ? '1' : '0';
            }
            v = bits;
            break;
        }

        case MFTYPE_TINY:
            if (ti->length == 1)
                v = ((const char*)value)[0] != '0';
            else
                v.parseNumber((const char*)value, (int32_t)cbValue);
            break;

        case MFTYPE_SHORT:
        case MFTYPE_LONG:
        case MFTYPE_INT24:
        case MFTYPE_FLOAT:
        case MFTYPE_DOUBLE:
        case MFTYPE_YEAR:
            v.parseNumber((const char*)value, (int32_t)cbValue);
            break;

        case MFTYPE_JSON: {
            exlib::string text((const char*)value, cbValue);
            v.setJSON(text);
            break;
        }

        case MFTYPE_LONGLONG:
        case MFTYPE_DECIMAL:
        case MFTYPE_NEWDECIMAL:
            v = exlib::string((const char*)value, cbValue);
            break;

        case MFTYPE_DATE:
        case MFTYPE_NEWDATE:
            v = exlib::string((const char*)value, cbValue);
            break;

        case MFTYPE_DATETIME:
        case MFTYPE_TIMESTAMP:
            v.parseDate((const char*)value, (int32_t)cbValue);
            break;

        case MFTYPE_TIME:
            v = exlib::string((const char*)value, cbValue);
            break;

        case MFTYPE_TINY_BLOB:
        case MFTYPE_MEDIUM_BLOB:
        case MFTYPE_LONG_BLOB:
        case MFTYPE_BLOB:
        case MFTYPE_STRING:
        case MFTYPE_VAR_STRING:
            if ((ti->flags & MFFLAG_BINARY_FLAG) && (ti->charset == MCS_binary)) {
                v = new Buffer(value, cbValue);
                break;
            }
        default:
            v = exlib::string((const char*)value, cbValue);
            break;
        }
    } else {
        v.setNull();
    }
}

int32_t API_resultRowValue(void* result, int32_t icolumn, UMTypeInfo* ti, void* value,
    size_t cbValue)
{
    Variant v;

    mysql::columnValue(ti, (const UINT8*)value, cbValue, v);
    ((DBResult*)result)->rowValue(icolumn, v);
    return true;
}

void API_resultRowEnd(void* result)
{
    ((DBResult*)result)->endRow();
}

void API_destroyResult(void* result)
{
    ((DBResult*)result)->Unref();
}

void* API_resultOK(UINT64 affected, UINT64 insertId, int32_t serverStatus,
    const char* message, size_t len)
{
    DBResult* res = new DBResult(0, affected, insertId);
    res->Ref();
    return res;
}

UMConnectionCAPI capi = {
    API_getSocket, API_deleteSocket, API_closeSocket, API_connectSocket,
    API_setTimeout, API_clearException, API_recvSocket, API_sendSocket,
    API_createResult, API_resultSetField, API_resultRowBegin,
    API_resultRowValue, API_resultRowEnd, API_destroyResult, API_resultOK
};

// ---------------------------------------------------------------------------
// MySQL Statement cursor implementation (text protocol + client-side escaped
// binding + driver streaming state machine)
// ---------------------------------------------------------------------------

// Escape a Variant argument into SQL using MySQL literal semantics (aligned
// with db_format):
//   number → bare number; boolean → true/false; null/undefined → NULL;
//   Buffer → 0x hex; others → '...' (with ' and \ escaped)
static void appendMySQLValue(exlib::string& str, Variant& v)
{
    switch (v.type()) {
    case Variant::VT_Null:
    case Variant::VT_Undefined:
        str.append("NULL", 4);
        break;

    case Variant::VT_Boolean:
        str.append(v.boolVal() ? "true" : "false",
            v.boolVal() ? 4 : 5);
        break;

    case Variant::VT_Integer:
    case Variant::VT_Long:
    case Variant::VT_Number: {
        exlib::string s;
        v.toString(s);
        str.append(s);
        break;
    }

    case Variant::VT_Object: {
        object_base* obj = v.object();
        if (obj && obj->class_info().isInstance(Buffer_base::class_info())) {
            obj_ptr<Buffer> buf = (Buffer*)obj;
            exlib::string hex;
            buf->hex(hex);
            str.append("0x", 2);
            str.append(hex);
        } else {
            exlib::string s;
            v.toString(s);
            str.append(mysql::escape_string(s));
        }
        break;
    }

    default: {
        exlib::string s;
        v.toString(s);
        str.append(mysql::escape_string(s));
        break;
    }
    }
}

// Replace arguments in ? placeholder order (same semantics as
// db_format::format)
static result_t formatMySQL(const char* sql, std::vector<Variant>& args,
    exlib::string& retVal)
{
    exlib::string str;
    const char *p, *p1;
    size_t cnt = 0;

    while (*sql) {
        p = p1 = sql;
        while (*p1 && *p1 != '?')
            p1++;

        str.append(p, p1 - p);

        if (*p1) {
            p1++;

            if (cnt < args.size())
                appendMySQLValue(str, args[cnt]);
            else
                str.append(1, '?');

            cnt++;
        }

        sql = p1;
    }

    retVal = str;
    return result_t();
}

class MySQLStmtImpl : public Statement::impl {
public:
    MySQLStmtImpl(mysql* db, exlib::string sql)
        : m_db(db)
        , m_sql(sql)
        , m_conn(NULL)
        , m_fieldCount(0)
        , m_open(false)
        , m_okResult(NULL)
    {
    }

    virtual ~MySQLStmtImpl()
    {
        reset();
    }

    virtual result_t open(std::vector<Variant>& args, bool& hasResult)
    {
        reset(); // defensive: previous cursor was not released

        exlib::string full;
        result_t hr = formatMySQL(m_sql.c_str(), args, full);
        if (hr.failed())
            return hr;

        m_conn = (Connection*)m_db->m_conn;
        if (!m_conn)
            return result_t::closed();

        int st = m_conn->beginQuery(full.c_str(), full.length());
        if (st < 0)
            return m_db->error();

        if (st == 0) {
            // OK packet: no result set; affected/insertId are read via
            // takeResult
            m_okResult = m_conn->takeResult();
            hasResult = false;
            m_db->m_activeStmt = 1;
            return result_t();
        }

        m_fieldCount = m_conn->fieldCount();
        hasResult = true;
        m_open = true;
        m_db->m_activeStmt = 1;
        return result_t();
    }

    virtual result_t fetchRow(Statement::RowSink* row, bool& done)
    {
        if (!m_conn || !m_open)
            return result_t::closed();

        int r = m_conn->nextRow();
        if (r < 0)
            return m_db->error();

        if (r == 0) {
            done = true;
            m_open = false;
            return result_t();
        }

        for (int32_t i = 0; i < m_fieldCount; i++) {
            size_t len = 0;
            const UINT8* value = m_conn->columnValue(i, &len);
            Variant v;
            mysql::columnValue(&m_conn->fieldInfo(i), value, len, v);
            row->add(m_conn->fieldName(i), v);
        }
        return result_t();
    }

    virtual result_t runResult(int64_t& changes, int64_t& lastInsertId)
    {
        if (m_okResult) {
            DBResult* res = (DBResult*)m_okResult;
            changes = res->m_affected;
            lastInsertId = res->m_insertId;
            capi.destroyResult(m_okResult);
            m_okResult = NULL;
        }
        return result_t();
    }

    virtual result_t columns(std::vector<obj_ptr<Statement_base::ColumnsType>>& retVal)
    {
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_NOT_SUPPORTED").with_message("MySQL: columns() requires server-side prepared statements (v2)");
    }

    // Cursor reset: drain the remaining result and release the concurrency
    // guard (connection stays usable); impl is retained
    virtual void reset()
    {
        if (m_conn) {
            // abortResult is idempotent: returns immediately in RS_NONE state;
            // in RS_ROWSET (including post-EOF with the state not yet reset) it
            // releases the concurrency guard held by beginQuery and drains the
            // remaining result set, so the connection can be reused.
            m_conn->abortResult();
            if (m_okResult) {
                capi.destroyResult(m_okResult);
                m_okResult = NULL;
            }
            m_conn = NULL;
        }
        m_open = false;
        m_fieldCount = 0;
        m_db->m_activeStmt = 0;
    }

    // Full release (when the Statement is destroyed); no server-side handle,
    // reset is the release
    virtual void close()
    {
        reset();
    }

private:
    mysql* m_db;
    exlib::string m_sql;
    Connection* m_conn;
    int32_t m_fieldCount;
    bool m_open;
    void* m_okResult;
};

result_t mysql::prepareStmt(db_tmpl<MySQL_base, mysql>* db,
    exlib::string sql, obj_ptr<Statement_base>& retVal)
{
    if (!db->m_conn)
        return errhelp::closed("ERR_INVALID_STATE", "MySQL: database is closed.");

    // v1: text protocol + client-side escaped binding; compilation is deferred
    // until the Statement opens (no server-side prepared statements, the SQL is
    // assembled and sent on each execution)
    obj_ptr<Statement> stmt = new Statement(sql,
        new MySQLStmtImpl((mysql*)db, sql));
    retVal = stmt;
    return result_t();
}

// ----------------------------------------------------------------------------------

result_t db_base::openMySQL(exlib::string connString, obj_ptr<MySQL_base>& retVal,
    AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::longsync();

    if (qstrcmp(connString.c_str(), "mysql:", 6))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("openMySQL: connection string must start with 'mysql:'.").with_result(result_t::invalid_arg());

    obj_ptr<Url> u = new Url();

    result_t hr = u->parse(connString);
    if (hr.failed())
        return hr;

    int32_t nPort = 3306;
    exlib::string port = u->port();
    if (port.length() > 0)
        nPort = atoi(port.c_str());

    obj_ptr<mysql> conn = new mysql();

    exlib::string pathname = u->pathname();

    // The database name is a URL path component: decode the percent escapes
    // exactly once, like the userinfo below.
    exlib::string dbName;
    if (pathname.length() > 1)
        Url::decodeURI(pathname.c_str() + 1, dbName);

    exlib::string username;
    exlib::string password;
    Url::decodeURI(u->username(), username);
    Url::decodeURI(u->password(), password);

    hr = conn->connect(u->hostname().c_str(), nPort, username.c_str(),
        password.c_str(), dbName.c_str());
    if (hr.failed())
        return hr;

    retVal = conn;

    return result_t();
}

mysql::~mysql()
{
    if (m_conn)
        async([conn = m_conn]() {
            UMConnection_Close(conn);
            UMConnection_Destroy(conn);
        });
}

result_t mysql::connect(const char* host, int32_t port, const char* username,
    const char* password, const char* dbName)
{
    if (m_conn)
        return result_t::invalid_call();

    m_conn = UMConnection_Create(&capi);
    if (!UMConnection_Connect(m_conn, host, port, username, password, dbName,
            NULL, MCS_utf8mb4_bin)) {
        ConnectDiag diag = { host, port, username, password, dbName };
        result_t hr = error(&diag);

        UMConnection_Destroy(m_conn);
        m_conn = NULL;

        return hr;
    }

    return result_t();
}

result_t mysql::get_type(exlib::string& retVal)
{
    retVal = "mysql";
    return result_t();
}

result_t mysql::close(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::longsync();

    if (!m_conn)
        return result_t();

    if (m_conn) {
        UMConnection_Close(m_conn);
        UMConnection_Destroy(m_conn);
        m_conn = NULL;
    }

    return result_t();
}

result_t mysql::execute(exlib::string sql, obj_ptr<NArray>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::longsync();

    if (!m_conn)
        return db_closed();

    if (m_activeStmt)
        return db_stmt_busy_error();

    DBResult* res = (DBResult*)UMConnection_Query(m_conn, sql.c_str(), sql.length());
    if (!res)
        return error();

    if (UMConnection_HasMoreResult(m_conn)) {
        retVal = new NArray();

        retVal->append(res);
        res->Unref();

        while (UMConnection_HasMoreResult(m_conn)) {
            res = (DBResult*)UMConnection_NextResultSet(m_conn);
            if (!res)
                return error();

            retVal->append(res);
            res->Unref();
        }
    } else {
        retVal = res;
        res->Unref();
    }

    return result_t();
}

result_t mysql::get_rxBufferSize(int32_t& retVal)
{
    if (!m_conn)
        return db_closed();

    retVal = UMConnection_GetRxBufferSize(m_conn);
    return result_t();
}

result_t mysql::set_rxBufferSize(int32_t newVal)
{
    if (!m_conn)
        return db_closed();

    UMConnection_SetRxBufferSize(m_conn, newVal);
    return result_t();
}

result_t mysql::get_txBufferSize(int32_t& retVal)
{
    if (!m_conn)
        return db_closed();

    retVal = UMConnection_GetTxBufferSize(m_conn);
    return result_t();
}

result_t mysql::set_txBufferSize(int32_t newVal)
{
    if (!m_conn)
        return db_closed();

    UMConnection_SetTxBufferSize(m_conn, newVal);
    return result_t();
}

result_t mysql::getTables(std::vector<obj_ptr<NObject>>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::longsync();

    if (!m_conn)
        return db_closed();

    // Query MySQL information_schema to get all tables in current database
    exlib::string sql = "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name";

    obj_ptr<NArray> res;
    result_t hr = execute(sql, res, std::move(ac));
    if (hr.failed())
        return hr;

    return db_result_rows(res, retVal);
}

result_t mysql::getTableInfo(exlib::string tableName, std::vector<obj_ptr<NObject>>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::longsync();

    if (!m_conn)
        return db_closed();

    // Query MySQL information_schema to get table column information
    exlib::string escapedTableName = escape_string(tableName);
    exlib::string sql = "SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type, CHARACTER_MAXIMUM_LENGTH AS character_maximum_length, IS_NULLABLE AS is_nullable, COLUMN_DEFAULT AS column_default FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = " + escapedTableName + " ORDER BY ordinal_position";

    obj_ptr<NArray> res;
    result_t hr = execute(sql, res, std::move(ac));
    if (hr.failed())
        return hr;

    return db_result_rows(res, retVal);
}

} /* namespace fibjs */
