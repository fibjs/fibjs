/*
 * SQLite.h
 *
 *  Created on: Aug 1, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/SQLite.h"
#include "../Statement.h"
#include <sqlite/sqlite3.h>
#include <vector>
#include "../db_tmpl.h"

namespace fibjs {

class SQLiteStmtImpl;

class SQLite : public db_tmpl<SQLite_base, SQLite> {
public:
    SQLite()
        : m_nCmdTimeout(5000)
        , m_initialized(false)
        , m_keySet(false)
    {
    }

    ~SQLite();

public:
    // DbConnection_base
    virtual result_t get_type(exlib::string& retVal);
    virtual result_t close(AsyncHandle ac);
    virtual result_t execute(exlib::string sql, obj_ptr<NArray>& retVal, AsyncHandle ac);
    virtual result_t begin(exlib::string point, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::longsync();

        if (!m_conn)
            return result_t::invalid_call();

        obj_ptr<NArray> retVal;

        // Write transactions use BEGIN IMMEDIATE: with deferred BEGIN in WAL mode,
        // a "read then write" lock upgrade bypasses the busy handler and fails
        // immediately with BUSY/BUSY_SNAPSHOT (SQLite recommends IMMEDIATE for
        // write transactions; the Django sqlite backend does the same).
        if (point.empty())
            return execute("BEGIN IMMEDIATE", retVal, std::move(ac));

        exlib::string str("SAVEPOINT " + point);
        return execute(str, retVal, std::move(ac));
    }

    virtual result_t beginTransaction(exlib::string behavior)
    {
        if (behavior.empty())
            return this->ac_begin("");

        obj_ptr<NArray> retVal;
        return this->ac_execute("BEGIN " + behavior, retVal);
    }
    virtual result_t getTables(std::vector<obj_ptr<NObject>>& retVal, AsyncHandle ac);
    virtual result_t getTableInfo(exlib::string tableName, std::vector<obj_ptr<NObject>>& retVal, AsyncHandle ac);

public:
    // SQLite_base
    virtual result_t get_fileName(exlib::string& retVal);
    virtual result_t get_timeout(int32_t& retVal);
    virtual result_t set_timeout(int32_t newVal);
    virtual result_t backup(exlib::string fileName, AsyncHandle ac);
    virtual result_t setKey(exlib::string key, AsyncHandle ac);

public:
    result_t open(const char* file);
    result_t ensureInitialized();
    int vec_init();

    // Engine implementation: create a prepared statement (compilation happens
    // at prepare time)
    static result_t prepareStmt(db_tmpl<SQLite_base, SQLite>* db,
        exlib::string sql, obj_ptr<Statement_base>& retVal);

    // Column type conversion (shared by execute and the cursor)
    static void columnValue(sqlite3_stmt* stmt, int32_t i, Variant& v);

public:
    static exlib::string escape_binary(Buffer* bin)
    {
        exlib::string retVal;
        exlib::string s;

        bin->hex(s);

        retVal.append("x\'", 2);
        retVal.append(s);
        retVal += '\'';

        return retVal;
    }

private:
    friend class SQLiteStmtImpl;
    void finalizeStmt(sqlite3_stmt* stmt);

private:
    exlib::string m_file;
    int32_t m_nCmdTimeout;
    bool m_initialized; // per-connection PRAGMAs applied
    bool m_keySet; // SQLite3MC key installed before first statement
    std::vector<SQLiteStmtImpl*> m_stmts; // active cursors (closed in cascade on connection close)
};

} /* namespace fibjs */
