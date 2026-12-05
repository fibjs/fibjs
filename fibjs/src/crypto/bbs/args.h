/*
 * args.h
 *
 *  Created on: Ayg 5, 2024
 *      Author: lion
 */

#pragma once

#include "object.h"
#include "crypto_util.h"
#include "ifs/crypto.h"
#include "KeyObject.h"

#include "defs.h"

namespace fibjs {

struct bbs_args {
    obj_ptr<KeyObject_base> key;
    int32_t suite = Bls12381Sha256;
    Buffer_base* header = nullptr;
    Buffer_base* proof_header = nullptr;
};

static result_t bbs_get_args(const KeyObjectOptions& opts, exlib::string suite,
    Buffer_base* header, Buffer_base* proof_header, bool priv, bbs_args& args)
{
    result_t hr;

    obj_ptr<KeyObject_base> key_;
    hr = create_key_object(nullptr, opts,
        priv ? KeyObject::kKeyTypePrivate : KeyObject::kKeyTypePublic, key_);
    if (hr.failed())
        return hr;

    if (!EVP_PKEY_is_a(key_.As<KeyObject>()->pkey(), BLS12_381_G2_NAME))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("crypto: key must be a BLS12-381 G2 key");

    args.key = key_;

    if (suite == "Bls12381Sha256")
        args.suite = Bls12381Sha256;
    else if (suite == "Bls12381Shake256")
        args.suite = Bls12381Shake256;
    else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("crypto: suite must be 'Bls12381Sha256' or 'Bls12381Shake256'");

    args.header = header;
    args.proof_header = proof_header;

    return result_t();
}

static result_t bbs_get_args(BbsOptions* options, bool priv, bbs_args& args)
{
    if (!options)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    KeyObjectOptions opts;
    result_t hr = extract_key_options(*options, opts);
    if (hr.failed())
        return hr;

    return bbs_get_args(opts, options->suite.value_or("Bls12381Sha256"),
        options->header.has_value() ? options->header.value().get() : nullptr,
        options->proof_header.has_value() ? options->proof_header.value().get() : nullptr,
        priv, args);
}

static result_t bbs_get_args(exlib::string key, bool priv, bbs_args& args)
{
    // the key parser reads a string key as utf8, exactly like Buffer.from(key)
    KeyObjectOptions opts;
    opts.key = KeyInput(exlib::string(key));
    opts.format = "raw";
    opts.namedCurve = "Bls12381G2";

    return bbs_get_args(opts, "Bls12381Sha256", nullptr, nullptr, priv, args);
}

static result_t bbs_get_args(Buffer_base* key, bool priv, bbs_args& args)
{
    KeyObjectOptions opts;
    opts.key = KeyInput(obj_ptr<Buffer_base>(key));
    opts.format = "raw";
    opts.namedCurve = "Bls12381G2";

    return bbs_get_args(opts, "Bls12381Sha256", nullptr, nullptr, priv, args);
}

static result_t bbs_get_args(KeyObject_base* key, bool priv, bbs_args& args)
{
    KeyObjectOptions opts;
    opts.key = KeyInput(obj_ptr<KeyObject_base>(key));

    return bbs_get_args(opts, "Bls12381Sha256", nullptr, nullptr, priv, args);
}

// the key of a BBS operation is a union argument (Buffer|KeyObject|String):
// the alternative that was given is parsed by the matching overload above
template <typename... Ts>
static result_t bbs_get_args(std::variant<Ts...>& key, bool priv, bbs_args& args)
{
    result_t hr;

    std::visit([&hr, priv, &args](auto& val) {
        if (hr.ok())
            hr = bbs_get_args(val, priv, args);
    }, key);

    return hr;
}

// All key alternatives are owned native values, so preparation can run in the
// async phase; no state needs to cross the phase boundary.
template <typename... Ts>
static result_t bbs_prepare_key(std::variant<Ts...>& key, bool priv, bbs_args& args)
{
    return bbs_get_args(key, priv, args);
}

static result_t bbs_prepare_key(BbsOptions* options, bool priv, bbs_args& args)
{
    return bbs_get_args(options, priv, args);
}

}
