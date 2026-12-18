/*
 * Digest.cpp
 *
 *  Created on: Aug 2, 2012
 *      Author: lion
 */

#include "object.h"
#include "ifs/util.h"
#include "crypto_util.h"
#include "Digest.h"
#include "Fiber.h"
#include "Buffer.h"
#include "KeyObject.h"
#include "encoding.h"
#include <string.h>
#include <memory>

namespace fibjs {

static result_t hash_finalized_error()
{
    return result_t::make(CALL_E_INVALID_CALL)
        .with_code("ERR_CRYPTO_HASH_FINALIZED")
        .with_message("digest has been called");
}

static result_t write_after_end_error()
{
    return result_t::make(CALL_E_INVALID_CALL)
        .with_code("ERR_STREAM_WRITE_AFTER_END")
        .with_message("write after end");
}

static result_t stream_destroyed_error()
{
    return result_t::make(CALL_E_INVALID_CALL)
        .with_code("ERR_STREAM_DESTROYED")
        .with_message("Cannot call write after a stream was destroyed");
}

Digest::Digest(const EVP_MD* md)
{
    m_bMac = false;
    m_iAlgo = EVP_MD_type(md);
    m_size = EVP_MD_size(md);
    m_bXof = (EVP_MD_get_flags(md) & EVP_MD_FLAG_XOF) != 0;

    m_ctx = EVP_MD_CTX_new();
    EVP_DigestInit_ex(m_ctx, md, NULL);
}

Digest::Digest(const EVP_MD* md, const char* key, int32_t sz)
{
    m_bMac = true;
    m_iAlgo = EVP_MD_type(md);
    m_size = EVP_MD_size(md);
    m_bXof = false;

    m_ctx = EVP_MD_CTX_new();
    EVP_DigestInit_ex(m_ctx, md, NULL);

    EVPKeyPointer pkey = EVP_PKEY_new_mac_key(EVP_PKEY_HMAC, NULL, (const unsigned char*)key, sz);
    EVP_DigestSignInit(m_ctx, NULL, md, NULL, pkey);
}

static result_t digest_algorithm_error(exlib::string algo)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code("ERR_CRYPTO_INVALID_DIGEST")
        .with_format("Digest: unknown algorithm '%s'.", algo.c_str());
}

result_t Digest_base::_new(exlib::string algorithm, obj_ptr<Digest_base>& retVal,
    v8::Local<v8::Object> This)
{
    const EVP_MD* md = _evp_md_type(algorithm.c_str());
    if (!md)
        return digest_algorithm_error(algorithm);

    retVal = new Digest(md);
    return result_t();
}

result_t Digest_base::_new(exlib::string algorithm, Union_Digest_key key,
    obj_ptr<Digest_base>& retVal, v8::Local<v8::Object> This)
{
    const EVP_MD* md = _evp_md_type(algorithm.c_str());
    if (!md)
        return digest_algorithm_error(algorithm);

    if (EVP_MD_get_flags(md) & EVP_MD_FLAG_XOF)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_CRYPTO_INVALID_DIGEST")
            .with_format("Digest: XOF hash '%s' is not supported.", algorithm.c_str());

    if (std::holds_alternative<obj_ptr<KeyObject_base>>(key)) {
        KeyObject* ko = (KeyObject*)std::get<obj_ptr<KeyObject_base>>(key).get();
        if (ko->type() != KeyObject::kKeyTypeSecret)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_TYPE")
                .with_message("Digest: Invalid key type");

        retVal = new Digest(md, (const char*)ko->data(), ko->length());
        return result_t();
    }

    obj_ptr<Buffer_base> key_buf;
    if (std::holds_alternative<exlib::string>(key)) {
        result_t hr = Buffer_base::from(std::get<exlib::string>(key), "utf8", key_buf);
        if (hr.failed())
            return hr;
    } else
        key_buf = std::get<obj_ptr<Buffer_base>>(key);

    Buffer* buf = Buffer::Cast(key_buf);
    retVal = new Digest(md, (const char*)buf->data(), buf->length());
    return result_t();
}

result_t Digest::update_raw(const unsigned char* data, size_t len)
{
    if (m_bMac)
        EVP_DigestSignUpdate(m_ctx, data, len);
    else
        EVP_DigestUpdate(m_ctx, data, len);

    return result_t();
}

result_t Digest::update_data(const Union_update_data& data, exlib::string codec)
{
    if (std::holds_alternative<exlib::string>(data)) {
        exlib::string _data;
        result_t hr = commonDecode(codec, std::get<exlib::string>(data), _data);
        if (hr.failed())
            return hr;

        return update_raw((const unsigned char*)_data.c_str(), _data.length());
    }

    Buffer* buf = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(data));
    return update_raw(buf->data(), buf->length());
}

result_t Digest::update(Union_update_data data, exlib::string codec, obj_ptr<Digest_base>& retVal)
{
    result_t hr = check_writable();
    if (hr.failed())
        return hr;

    retVal = this;
    return update_data(data, codec);
}

result_t Digest::finalize(obj_ptr<Buffer>& retVal)
{
    if (m_digest) {
        retVal = m_digest;
        return result_t();
    }

    obj_ptr<Buffer> buf = new Buffer(NULL, m_size);

    if (m_bMac) {
        size_t len = buf->length();
        EVP_DigestSignFinal(m_ctx, buf->data(), &len);
    } else if (m_bXof) {
        /* OpenSSL 3.6 made EVP_DigestFinal() fail for XOF digests (SHAKE). */
        EVP_DigestFinalXOF(m_ctx, buf->data(), buf->length());
    } else {
        uint32_t len = buf->length();
        EVP_DigestFinal(m_ctx, buf->data(), &len);
    }

    EVP_MD_CTX_reset(m_ctx);
    m_digest = buf;
    retVal = buf;
    return result_t();
}

result_t Digest::digest(obj_ptr<Buffer>& retVal)
{
    if (m_bFinal)
        return hash_finalized_error();

    result_t hr = finalize(retVal);
    if (hr.failed())
        return hr;

    m_bFinal = true;
    m_bEnded = true;
    return result_t();
}

result_t Digest::digest(exlib::string codec, Union_digest_ret& retVal)
{
    obj_ptr<Buffer> buf;
    result_t hr = digest(buf);
    if (hr.failed())
        return hr;

    return buf->toUnionValue(codec, retVal);
}

result_t Digest::get_size(int32_t& retVal)
{
    if (m_bFinal)
        return hash_finalized_error();

    retVal = m_size;
    return result_t();
}

result_t Digest::check_writable()
{
    if (m_bDestroyed)
        return stream_destroyed_error();

    if (m_bFinal)
        return hash_finalized_error();

    if (m_bEnded)
        return write_after_end_error();

    return result_t();
}

result_t Digest::write(Union_write_data data, exlib::string encoding, bool& retVal)
{
    result_t hr = check_writable();
    if (hr.failed())
        return hr;

    hr = update_data(data, encoding);
    if (hr.failed())
        return hr;

    retVal = true;
    return result_t();
}

result_t Digest::emit_ready()
{
    int32_t count = 0;
    result_t hr = listenerCount(Isolate::current()->NewString("data"), count);
    if (hr.failed())
        return hr;

    Variant v;

    if (count > 0) {
        hr = get_digest_value(v);
        if (hr.failed())
            return hr;

        // the piped reader has been handed the digest: read() must report the
        // stream as consumed from here on, even before the delivery below
        m_bReadDone = true;
        m_readOffset = m_digest->length();
    }

    Isolate* isolate = holder();

    if (!isolate || isolate->is_terminating())
        return result_t();

    // data, end and finish are delivered as one posted task. Three separate
    // posts are picked up by different worker fibers, so the finish listener
    // could run before the pipe's data listener had written the digest - a
    // destination read at 'finish' saw an empty stream, while Node runs every
    // data listener before end and finish. One task keeps that order across
    // the async delivery: emit joins the listener fibers before it returns, so
    // data is complete before end, and end before finish
    obj_ptr<Digest> self = this;

    // Same wrapper lifetime rule as the async post path: the data/end/finish
    // listeners live on the JS wrapper, which the native object only keeps
    // weakly.  Root the wrapper until the posted task has delivered them; a GC
    // while the task waits in the job queue would otherwise drop the pipe
    // listeners and leave a waiting stream endpoint with no 'finish' event.
    std::shared_ptr<v8::Global<v8::Object>> pinned;
    if (isolate->m_isolate && hasJSHandle() && Isolate::safe_current() == isolate) {
        v8::Local<v8::Object> target = wrap(isolate);
        if (!target.IsEmpty())
            pinned = std::make_shared<v8::Global<v8::Object>>(isolate->m_isolate, target);
    }

    isolate->sync([self, v, count, pinned]() {
        JSFiber::EnterJsScope s;
        Isolate* isolate = self->holder();

        if (!isolate || isolate->is_terminating()
            || isolate->m_isolate->IsExecutionTerminating())
            return;

        bool r;

        if (count > 0) {
            v8::Local<v8::Value> argv[] = { v };
            self->emit("data", argv, 1, r);
            self->emit("end", nullptr, 0, r);
        }

        self->emit("finish", nullptr, 0, r);
    });

    return result_t();
}

result_t Digest::end(obj_ptr<Digest_base>& retVal)
{
    retVal = this;

    if (m_bDestroyed)
        return stream_destroyed_error();

    if (m_bEnded)
        return result_t();

    obj_ptr<Buffer> buf;
    result_t hr = finalize(buf);
    if (hr.failed())
        return hr;

    m_bEnded = true;
    return emit_ready();
}

result_t Digest::end(Union_end_data data, exlib::string encoding, obj_ptr<Digest_base>& retVal)
{
    retVal = this;

    if (m_bDestroyed)
        return stream_destroyed_error();

    if (m_bEnded)
        return result_t();

    result_t hr = update_data(data, encoding);
    if (hr.failed())
        return hr;

    return end(retVal);
}

result_t Digest::get_digest_value(Variant& retVal)
{
    if (!m_digest) {
        retVal.setNull();
        return result_t();
    }

    if (m_encoding.empty() || m_encoding == "buffer") {
        retVal = m_digest;
        return result_t();
    }

    return m_digest->toValue(m_encoding, retVal);
}

result_t Digest::read(int32_t size, Union_read_ret& retVal)
{
    if (!m_digest || size == 0) {
        retVal = nullptr;
        return result_t();
    }

    // With an encoding set, Node's read(n) counts characters, not bytes. The
    // whole remaining digest is encoded once so a chunk never splits a codec
    // sequence (hex pairs, base64 groups).
    if (!m_encoding.empty() && m_encoding != "buffer") {
        if (!m_bEncoded) {
            if (m_readOffset < m_digest->length()) {
                obj_ptr<Buffer> rest = new Buffer(m_digest->data() + m_readOffset,
                    m_digest->length() - m_readOffset);
                result_t hr = rest->toString(m_encoding, 0, (int32_t)rest->length(), m_encoded);
                if (hr.failed())
                    return hr;
            }

            m_bEncoded = true;
            m_encodedOffset = 0;
            m_readOffset = m_digest->length();
        }

        if (m_encodedOffset >= (int32_t)m_encoded.length()) {
            m_bReadDone = true;
            retVal = nullptr;
            return result_t();
        }

        int32_t remaining = (int32_t)m_encoded.length() - m_encodedOffset;
        int32_t count = (size < 0 || size > remaining) ? remaining : size;
        retVal = m_encoded.substr(m_encodedOffset, count);

        m_encodedOffset += count;
        if (m_encodedOffset >= (int32_t)m_encoded.length())
            m_bReadDone = true;

        return result_t();
    }

    if (m_readOffset >= m_digest->length()) {
        retVal = nullptr;
        return result_t();
    }

    int32_t remaining = m_digest->length() - m_readOffset;
    int32_t count = (size < 0 || size > remaining) ? remaining : size;
    obj_ptr<Buffer> chunk = new Buffer(m_digest->data() + m_readOffset, count);

    m_readOffset += count;
    if (m_readOffset >= m_digest->length())
        m_bReadDone = true;

    retVal = chunk;
    return result_t();
}

result_t Digest::pipe(v8::Local<v8::Value> destination, PipeOptions* options,
    v8::Local<v8::Value>& retVal)
{
    return holder()->call_pipe(wrap(), destination, options == nullptr || options->end.value_or(true), retVal);
}

result_t Digest::setEncoding(exlib::string encoding, obj_ptr<Digest_base>& retVal)
{
    m_encoding = encoding;
    m_encoded.clear();
    m_encodedOffset = 0;
    m_bEncoded = false;
    retVal = this;
    return result_t();
}

result_t Digest::get_writable(bool& retVal)
{
    retVal = !m_bEnded && !m_bFinal && !m_bDestroyed;
    return result_t();
}

result_t Digest::get_readable(bool& retVal)
{
    retVal = !m_bReadDone && !m_bDestroyed && !m_bFinal;
    return result_t();
}

result_t Digest::get__readableState(v8::Local<v8::Object>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    retVal = v8::Object::New(isolate->m_isolate);
    retVal->Set(context, isolate->NewString("ended"),
        v8::Boolean::New(isolate->m_isolate, m_bEnded)).IsJust();
    return result_t();
}

result_t Digest::get__writableState(v8::Local<v8::Object>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    retVal = v8::Object::New(isolate->m_isolate);
    retVal->Set(context, isolate->NewString("finished"),
        v8::Boolean::New(isolate->m_isolate, m_bEnded)).IsJust();
    return result_t();
}

result_t Digest::destroy(v8::Local<v8::Value> err, obj_ptr<Digest_base>& retVal)
{
    retVal = this;

    if (m_bDestroyed)
        return result_t();

    m_bDestroyed = true;

    if (!err.IsEmpty() && !err->IsUndefined() && !err->IsNull()) {
        // Pass the caller's value through the v8 overload: a Variant would
        // lose a JS Error object's identity here.
        v8::Local<v8::Value> args[] = { err };
        bool emitted = false;
        emit("error", args, 1, emitted);
    }

    post("close");
    return result_t();
}

} /* namespace fibjs */
