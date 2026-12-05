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
    // are left out of the record (namedCurve, length, hash). NObject::get
    // reports a missing key as CALL_RETURN_NULL -- a successful "no value"
    // code -- so the test is has_value(), not ok().
    if (m_algorithm->get("name", v).has_value())
        o->name = v.string();

    if (m_algorithm->get("namedCurve", v).has_value())
        o->namedCurve = v.string();

    if (m_algorithm->get("length", v).has_value())
        o->length = v.intVal();

    if (m_algorithm->get("modulusLength", v).has_value())
        o->modulusLength = v.intVal();

    if (m_algorithm->get("publicExponent", v).has_value() && v.type() == Variant::VT_Object) {
        obj_ptr<Buffer_base> publicExponent = Buffer_base::getInstance(v.object());
        if (publicExponent)
            o->publicExponent = publicExponent;
    }

    obj_ptr<NObject> hash_obj;

    if (m_algorithm->get("hash", v).has_value() && v.type() == Variant::VT_Object)
        hash_obj = (NObject*)v.object();

    if (hash_obj) {
        Variant name;

        if (hash_obj->get("name", name).has_value()) {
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
    // Node returns CryptoKey.usages and the JWK key_ops in a canonical order
    // instead of the internal hash order (nodejs/node#62899). The order below
    // matches the algorithm usage lists: AES encrypt/decrypt/wrapKey/unwrapKey,
    // HMAC sign/verify, ECDH and the KDFs deriveKey/deriveBits, the per-half
    // RSA-OAEP lists encrypt/wrapKey and decrypt/unwrapKey, and the ML-KEM
    // encapsulation halves.
    static const char* kOrder[] = {
        "encrypt", "decrypt", "sign", "verify",
        "wrapKey", "unwrapKey", "deriveKey", "deriveBits",
        "encapsulateKey", "encapsulateBits",
        "decapsulateKey", "decapsulateBits"
    };

    for (const char* usage : kOrder)
        if (m_usageMap.find(usage) != m_usageMap.end())
            retVal.push_back(usage);

    return result_t();
}

}
