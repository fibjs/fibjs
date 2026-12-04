/*
 * CryptoKey.cpp
 *
 *  Created on: Aug 25, 2024
 *      Author: lion
 */

#include "object.h"
#include "CryptoKey.h"

namespace fibjs {

result_t CryptoKey::get_type(exlib::string& retVal)
{
    return m_key->get_type(retVal);
}

result_t CryptoKey::get_algorithm(obj_ptr<AlgorithmType>& retVal)
{
    obj_ptr<AlgorithmType> o = new AlgorithmType();

    Variant v;

    // The dictionary is built where the key is created; only the fields the
    // algorithm defines are present there, so the absent ones stay unset and
    // are left out of the record (namedCurve, length, hash).
    if (m_algorithm->get("name", v).ok())
        o->name = v.string();

    if (m_algorithm->get("namedCurve", v).ok())
        o->namedCurve = v.string();

    if (m_algorithm->get("length", v).ok())
        o->length = v.intVal();

    obj_ptr<NObject> hash_obj;

    if (m_algorithm->get("hash", v).ok() && v.type() == Variant::VT_Object)
        hash_obj = (NObject*)v.object();

    if (hash_obj) {
        Variant name;

        if (hash_obj->get("name", name).ok()) {
            obj_ptr<AlgorithmType_hash> hash = new AlgorithmType_hash();
            hash->name = name.string();
            o->hash = hash;
        }
    }

    retVal = o;
    return result_t();
}

result_t CryptoKey::get_extractable(bool& retVal)
{
    retVal = m_extractable;
    return result_t();
}

result_t CryptoKey::get_usages(std::vector<exlib::string>& retVal)
{
    for (auto& it : m_usageMap)
        retVal.push_back(it.first);

    return result_t();
}

}
