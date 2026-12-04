/*
 * XmlAttr.cpp
 *
 *  Created on: Sep 9, 2014
 *      Author: lion
 */

#include "object.h"
#include "ifs/xml.h"
#include "XmlAttr.h"
#include "XmlElement.h"
#include <string.h>

namespace fibjs {

result_t XmlAttr::get_namespaceURI(Union_get_namespaceURI_ret& retVal)
{
    if (m_namespaceURI.empty()) {
        if (m_name == "xmlns") {
            retVal = "http://www.w3.org/2000/xmlns/";
            return result_t();
        }

        return result_t::return_null();
    }

    retVal = m_namespaceURI;
    return result_t();
}

result_t XmlAttr::get_prefix(exlib::string& retVal)
{
    if (m_prefix.empty())
        return result_t::return_null();

    retVal = m_prefix;
    return result_t();
}

result_t XmlAttr::set_prefix(exlib::string newVal)
{
    m_prefix = newVal;
    return result_t();
}

result_t XmlAttr::get_localName(exlib::string& retVal)
{
    retVal = m_localName;
    return result_t();
}

result_t XmlAttr::get_name(exlib::string& retVal)
{
    retVal = m_name;
    return result_t();
}

result_t XmlAttr::get_value(exlib::string& retVal)
{
    retVal = m_value;
    return result_t();
}

result_t XmlAttr::set_value(exlib::string newVal)
{
    // id / class values are indexed by the document-level query indexes
    if (m_owner)
        m_owner->bumpQueryEpoch();

    m_value = newVal;
    return result_t();
}

void XmlAttr::fix_prefix()
{
    if (!m_namespaceURI.empty() && m_owner)
        m_owner->fix_prefix(m_namespaceURI, m_prefix);
}

result_t XmlAttr::get_nodeName(exlib::string& retVal)
{
    return get_name(retVal);
}

result_t XmlAttr::get_nodeValue(exlib::string& retVal)
{
    return get_value(retVal);
}

result_t XmlAttr::set_nodeValue(exlib::string newVal)
{
    return set_value(newVal);
}

result_t XmlAttr::cloneNode(obj_ptr<XmlAttr_base>& retVal)
{
    retVal = new XmlAttr(*this);
    return result_t();
}

result_t XmlAttr::toString(exlib::string& retVal)
{
    retVal = " ";

    if (m_prefix.empty())
        retVal.append(m_name);
    else {
        retVal.append(m_prefix);
        retVal += ':';
        retVal.append(m_localName);
    }

    retVal.append("=\"");

    exlib::string str;
    int32_t sz = (int32_t)m_value.length();

    if (sz) {
        const char* data = m_value.c_str();
        int32_t sz1 = 0;
        int32_t i;

        for (i = 0; i < sz; i++) {
            switch (data[i]) {
            case '<':
                sz1 += 4;
                break;
            case '>':
                sz1 += 4;
                break;
            case '&':
                sz1 += 5;
                break;
            case '\"':
                sz1 += 6;
                break;
            case '\n':
                sz1 += 5; // &#10;
                break;
            case '\r':
                sz1 += 5; // &#13;
                break;
            case '\t':
                sz1 += 4; // &#9;
                break;
            default:
                sz1++;
            }
        }

        if (sz == sz1)
            str = m_value;
        else {
            str.resize(sz1);
            char* data1 = str.data();

            for (i = 0; i < sz; i++) {
                char ch;
                switch (ch = data[i]) {
                case '<':
                    memcpy(data1, "&lt;", 4);
                    data1 += 4;
                    break;
                case '>':
                    memcpy(data1, "&gt;", 4);
                    data1 += 4;
                    break;
                case '&':
                    memcpy(data1, "&amp;", 5);
                    data1 += 5;
                    break;
                case '\"':
                    memcpy(data1, "&quot;", 6);
                    data1 += 6;
                    break;
                case '\n':
                    memcpy(data1, "&#10;", 5);
                    data1 += 5;
                    break;
                case '\r':
                    memcpy(data1, "&#13;", 5);
                    data1 += 5;
                    break;
                case '\t':
                    memcpy(data1, "&#9;", 4);
                    data1 += 4;
                    break;
                default:
                    *data1++ = ch;
                }
            }
        }
    }

    retVal.append(str);
    retVal += '\"';

    return result_t();
}

bool XmlAttr::check(exlib::string name)
{
    // In HTML mode, perform case-insensitive comparison for namespace-less attributes
    if (m_owner && !m_owner->m_isXml && m_namespaceURI.empty())
        return !qstricmp(m_name.c_str(), name.c_str());
    return (m_name == name);
}

}
