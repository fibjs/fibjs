/*
 * Digest.h
 *
 *  Created on: Aug 2, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/Digest.h"
#include "Buffer.h"
#include "crypto_util.h"

namespace fibjs {

class Digest : public Digest_base {
public:
    Digest(const EVP_MD* md);
    Digest(const EVP_MD* md, const unsigned char* key, size_t sz);
    result_t init_error() const { return m_initError; }

public:
    // Digest_base
    virtual result_t update(Union_update_data data, exlib::string codec, obj_ptr<Digest_base>& retVal);
    virtual result_t digest(exlib::string codec, Union_digest_ret& retVal);
    virtual result_t get_size(int32_t& retVal);

    // Node Transform compatibility: a hash is a writable destination and exposes
    // the finalized fingerprint through read()/pipe().
    virtual result_t write(Union_write_data data, exlib::string encoding, bool& retVal);
    virtual result_t end(obj_ptr<Digest_base>& retVal);
    virtual result_t end(Union_end_data data, exlib::string encoding, obj_ptr<Digest_base>& retVal);
    virtual result_t read(int32_t size, Union_read_ret& retVal);
    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options,
        v8::Local<v8::Value>& retVal);
    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Digest_base>& retVal);
    virtual result_t get_writable(bool& retVal);
    virtual result_t get_readable(bool& retVal);
    virtual result_t get__readableState(v8::Local<v8::Object>& retVal);
    virtual result_t get__writableState(v8::Local<v8::Object>& retVal);
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<Digest_base>& retVal);

private:
    result_t digest(obj_ptr<Buffer>& retVal);
    result_t finalize(obj_ptr<Buffer>& retVal);
    result_t check_writable();
    result_t update_data(const Union_update_data& data, exlib::string codec);
    result_t update_raw(const unsigned char* data, size_t len);
    result_t get_digest_value(Variant& retVal);
    result_t emit_ready();

private:
    EVPMDPointer m_ctx;
    int32_t m_iAlgo;
    int32_t m_size;
    bool m_bMac;
    bool m_bXof;
    bool m_bFinal = false;
    bool m_bEnded = false;
    bool m_bReadDone = false;
    int32_t m_readOffset = 0;
    bool m_bDestroyed = false;
    result_t m_initError;
    obj_ptr<Buffer> m_digest;
    exlib::string m_encoding;
    exlib::string m_encoded;
    int32_t m_encodedOffset = 0;
    bool m_bEncoded = false;
};

} /* namespace fibjs */
