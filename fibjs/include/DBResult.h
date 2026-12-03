/*
 * DBResult.h
 *
 *  Created on: Jul 25, 2012
 *      Author: lion
 */

#pragma once

namespace fibjs {

class DBResult : public NArray {
public:
    DBResult(int32_t sz, int64_t affected = 0, int64_t insertId = 0)
        : m_affected(affected)
        , m_insertId(insertId)
    {
        if (sz)
            m_keys.resize(sz);

        add("affected", (double)affected);
        add("insertId", (double)insertId);
    }

public:
    // OK-packet stats (read by Statement runResult)
    int64_t m_affected;
    int64_t m_insertId;

public:
    void setField(int32_t i, const exlib::string& s)
    {
        m_keys[i] = s;
    }

    void beginRow()
    {
        m_jsRow = new NObject();
    }

    void endRow()
    {
        append(m_jsRow);
        m_jsRow.Release();
    }

    void rowValue(int32_t i, Variant& v)
    {
        m_jsRow->add(m_keys[i], v);
    }

private:
    std::vector<exlib::string> m_keys;
    obj_ptr<NObject> m_jsRow;
};

// The rows of one result set as native dictionaries. getTables and
// getTableInfo keep building a DBResult internally (the ODBC engines share
// that code) but return NObject[], so the rows are handed over as owned
// objects.
inline result_t db_result_rows(NArray* res, std::vector<obj_ptr<NObject>>& rows)
{
    rows.reserve(rows.size() + res->m_array.size());

    for (size_t i = 0; i < res->m_array.size(); i++) {
        object_base* o = res->m_array[i].object();
        if (!o)
            return result_t::type_mismatch();
        rows.push_back(static_cast<NObject*>(o));
    }

    return result_t();
}

} /* namespace fibjs */
