/*
 * HttpRequest.cpp
 *
 *  Created on: Aug 9, 2012
 *      Author: lion
 */

#include "object.h"
#include "HttpRequest.h"
#include "parse.h"
#include "HttpCollection.h"
#include "FormData.h"
#include "URLSearchParams.h"
#include "Headers.h"
#include "HttpMessage.h"
#include "MemoryStream.h"
#include "Buffer.h"
#include "ifs/json.h"
#include "ifs/msgpack.h"
#include "ifs/HttpRequestOptions.h"
#include "ifs/TLSSocket.h"
#include "HttpClient.h"
#include "Isolate.h"
#include "ifs/Socket.h"
#include "TLSSocket.h"
#include "Url.h"
#include "path.h"

namespace fibjs {

result_t canonicalize_request_path(const char* path, size_t sz, exlib::string& retVal)
{
    if (sz == 0) {
        retVal.clear();
        return result_t();
    }

    // A plain path - no escape, no backslash, no NUL and already normalized -
    // is its own canonical form. This is the common request target, and it
    // avoids the decode pass and the path rebuild entirely.
    if (!memchr(path, '%', sz) && !memchr(path, '\\', sz) && !memchr(path, 0, sz)
        && _is_normalized_posix(path, sz, false)) {
        retVal.assign(path, sz);
        return result_t();
    }

    exlib::string decoded;

    Url::decodeURI(path, (ssize_t)sz, decoded);
    if (decoded.find('\0') != exlib::string::npos
        || qstrchr(decoded.c_str(), '\\'))
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("HttpRequest: invalid path.");

    return path_posix_base::normalize(decoded, retVal);
}

result_t canonicalize_request_path(const exlib::string& path, exlib::string& retVal)
{
    return canonicalize_request_path(path.c_str(), path.length(), retVal);
}

result_t HttpRequest_base::_new(obj_ptr<HttpRequest_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new HttpRequest();
    return result_t();
}

result_t HttpRequest::Options::from_opts(exlib::string default_method, exlib::string url, v8::Local<v8::Object> opts,
    bool urlEncoded_default, bool strict, bool skip_body)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    result_t hr;

    method = default_method;
    // Node validates the request options: a method that is not a string is
    // ERR_INVALID_ARG_TYPE, not a silently ignored option.
    hr = GetConfigValue(opts, "method", method, true);
    if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
        return hr;

    JSValue v;

    if (!skip_body) {
        v = opts->Get(context, isolate->NewString("body", 4)).FromMaybe(v8::Local<v8::Value>());
        if (v.IsEmpty())
            return result_t(CALL_E_JAVASCRIPT);

        hr = GetConfigValue(opts, "headers", headers);
        if (hr.is_param_missing())
            headers = new Headers();
        else if (hr.failed())
            return hr;

        if (!v->IsUndefined() && !v->IsNull()) {
            hr = set_body(isolate, v, strict, urlEncoded_default);
            if (hr.failed())
                return hr;
        } else {
            v = opts->Get(context, isolate->NewString("json", 4)).FromMaybe(v8::Local<v8::Value>());
            if (!v.IsEmpty() && !v->IsUndefined()) {
                hr = set_json(isolate, v);
                if (hr.failed())
                    return hr;
            } else {
                v = opts->Get(context, isolate->NewString("pack", 4)).FromMaybe(v8::Local<v8::Value>());
                if (!v.IsEmpty() && !v->IsUndefined()) {
                    hr = set_pack(isolate, v);
                    if (hr.failed())
                        return hr;
                }
            }
        }
    } else {
        hr = GetConfigValue(opts, "headers", headers);
        if (hr.is_param_missing())
            headers = new Headers();
        else if (hr.failed())
            return hr;
    }

    bool ka;
    hr = GetConfigValue(opts, "keepAlive", ka);
    if (hr.ok()) {
        keepAlive = ka;
        has_keepAlive = true;
    } else if (!hr.is_param_missing())
        return hr;

    {
        int32_t t;
        result_t t_hr = GetConfigValue(opts, "timeout", t);
        if (t_hr.ok()) {
            timeout = t;
            has_timeout = true;
        } else if (!t_hr.is_param_missing())
            return t_hr;
    }

    hr = GetConfigValue(opts, "redirect", redirect, true);
    if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
        return hr;

    // Parse signal option; ignore type mismatch or missing key
    {
        result_t sig_hr = GetConfigValue(opts, "signal", signal);
        if (sig_hr.failed() && !sig_hr.is_param_missing())
            signal = nullptr; // wrong type - treat as no signal
    }

    {
        bool s;
        result_t s_hr = GetConfigValue(opts, "streaming", s);
        if (s_hr.ok())
            streaming = s;
    }

    // Extract agent (HttpClient) from opts if present
    {
        JSValue agent_val = opts->Get(context, isolate->NewString("agent"));
        if (!IsEmpty(agent_val)) {
            HttpClient_base* hc = HttpClient_base::getInstance(agent_val);
            if (hc)
                agent = hc;
        }
    }

    // Resolve URL: merge url string with URL-override fields in opts
    if (!url.empty()) {
        hr = resolve_url(url, opts);
        if (hr.failed())
            return hr;
    }

    // Apply agent's default keepAlive when not explicitly specified
    if (!has_keepAlive && agent)
        keepAlive = ((HttpClient*)(HttpClient_base*)agent)->m_keepAlive;

    return result_t();
}

result_t HttpRequest::Options::resolve_url(exlib::string url, v8::Local<v8::Object> opts)
{
    obj_ptr<Url> base = new Url();
    result_t hr = base->parse(url);
    if (hr.failed())
        return hr;

    obj_ptr<Url> override = new Url();
    override->format(opts);

    obj_ptr<UrlObject_base> resolved;
    hr = base->resolve(override->href(), resolved);
    if (hr.failed())
        return hr;

    u = resolved.As<Url>();
    return result_t();
}

result_t HttpRequest::Options::set_headers(HttpRequestOptions* options)
{
    if (!options->headers.has_value()) {
        headers = new Headers();
        return result_t();
    }

    auto& value = options->headers.value();
    if (std::holds_alternative<obj_ptr<Headers_base>>(value)) {
        headers = std::get<obj_ptr<Headers_base>>(value);
        return result_t();
    }

    obj_ptr<Headers> hs = new Headers();
    result_t hr = hs->append(std::get<HeaderMap>(value));
    if (hr.failed())
        return hr;

    headers = hs;
    return result_t();
}

result_t HttpRequest::Options::set_body(Isolate* isolate, v8::Local<v8::Value> v, bool strict, bool urlEncoded_default)
{
    if (v.IsEmpty() || v->IsUndefined() || v->IsNull())
        return result_t();

    // Validate: GET and HEAD must not have a body (Fetch API strict mode)
    if (strict) {
        exlib::string m_upper = method;
        for (char& c : m_upper)
            c = toupper((unsigned char)c);
        if (m_upper == "GET" || m_upper == "HEAD")
            return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Request: GET/HEAD requests cannot have a body");
    }

    return body_to_stream(isolate, v, body, headers.get(), urlEncoded_default);
}

result_t HttpRequest::Options::set_json(Isolate* isolate, v8::Local<v8::Value> v)
{
    body = new MemoryStream();
    exlib::string s;
    result_t hr = json_base::encode(v, s);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> buf = new Buffer(s.c_str(), s.length());
    body->writeBuffer(buf, nullptr);

    Variant ct;
    if (headers->first("Content-Type", ct).is_return_null())
        headers->set("Content-Type", "application/json");

    return result_t();
}

result_t HttpRequest::Options::set_pack(Isolate* isolate, v8::Local<v8::Value> v)
{
    body = new MemoryStream();
    obj_ptr<Buffer_base> buf;
    result_t hr = msgpack_base::encode(v, buf);
    if (hr.failed())
        return hr;

    body->writeBuffer(buf, nullptr);

    Variant ct;
    if (headers->first("Content-Type", ct).is_return_null())
        headers->set("Content-Type", "application/msgpack");

    return result_t();
}

result_t HttpRequest::Options::from_opts(exlib::string default_method, exlib::string url, HttpRequestOptions* options,
    bool urlEncoded_default, bool strict, bool skip_body)
{
    Isolate* isolate = Isolate::current();
    result_t hr;

    method = default_method;
    if (options->method.has_value())
        method = options->method.value();

    hr = set_headers(options);
    if (hr.failed())
        return hr;

    if (!skip_body) {
        // Mirror the object form: body counts when it is neither undefined nor
        // null; json and pack count unless they are undefined (json:null is a
        // body).
        auto present = [](std::optional<v8::Local<v8::Value>>& v) {
            return v.has_value() && !v->IsEmpty();
        };

        if (present(options->body) && !(*options->body)->IsNullOrUndefined()) {
            hr = set_body(isolate, options->body.value(), strict, urlEncoded_default);
            if (hr.failed())
                return hr;
        } else if (present(options->json) && !(*options->json)->IsUndefined()) {
            hr = set_json(isolate, options->json.value());
            if (hr.failed())
                return hr;
        } else if (present(options->pack) && !(*options->pack)->IsUndefined()) {
            hr = set_pack(isolate, options->pack.value());
            if (hr.failed())
                return hr;
        }
    }

    if (options->keepAlive.has_value()) {
        keepAlive = options->keepAlive.value();
        has_keepAlive = true;
    }

    if (options->timeout.has_value()) {
        timeout = options->timeout.value();
        has_timeout = true;
    }

    if (options->redirect.has_value())
        redirect = options->redirect.value();

    if (options->streaming.has_value())
        streaming = options->streaming.value();

    if (options->signal.has_value())
        signal = options->signal.value();

    if (options->agent.has_value())
        agent = options->agent.value();

    // Resolve URL: merge url string with URL-override fields in options
    if (!url.empty()) {
        hr = resolve_url(url, options);
        if (hr.failed())
            return hr;
    }

    // Apply agent's default keepAlive when not explicitly specified
    if (!has_keepAlive && agent)
        keepAlive = ((HttpClient*)(HttpClient_base*)agent)->m_keepAlive;

    return result_t();
}

result_t url_format_from_options(Url* u, HttpRequestOptions* options)
{
    Isolate* isolate = Isolate::current();
    UrlFormatOptions parts;

    if (options->protocol.has_value())
        parts.protocol = options->protocol.value();
    if (options->auth.has_value())
        parts.auth = options->auth.value();
    if (options->host.has_value())
        parts.host = options->host.value();
    if (options->hostname.has_value())
        parts.hostname = options->hostname.value();
    if (options->port.has_value()) {
        auto& port = options->port.value();
        if (std::holds_alternative<exlib::string>(port))
            parts.port = isolate->NewString(std::get<exlib::string>(port));
        else
            parts.port = v8::Integer::New(isolate->m_isolate, std::get<int32_t>(port));
    }
    if (options->pathname.has_value())
        parts.pathname = options->pathname.value();
    if (options->path.has_value())
        parts.path = options->path.value();
    if (options->query.has_value())
        parts.query = options->query.value();

    return u->format(parts);
}

result_t HttpRequest::Options::resolve_url(exlib::string url, HttpRequestOptions* options)
{
    obj_ptr<Url> base = new Url();
    result_t hr = base->parse(url);
    if (hr.failed())
        return hr;

    obj_ptr<Url> override = new Url();
    hr = url_format_from_options(override, options);

    obj_ptr<UrlObject_base> resolved;
    hr = base->resolve(override->href(), resolved);
    if (hr.failed())
        return hr;

    u = resolved.As<Url>();
    return result_t();
}

result_t HttpRequest::Options::apply_from_request(HttpRequest_base* req, bool replace_headers)
{
    // Parse URL from request's address
    exlib::string url;
    req->get_url(url);
    u = new Url();
    result_t hr = u->parse(url);
    if (hr.failed())
        return hr;

    // Body fallback: use request's body if opts didn't provide one
    if (!body) {
        obj_ptr<Stream_base> req_body_stream;
        if (req->get_body(req_body_stream).has_value()) {
            body = SeekableStream_base::getInstance(req_body_stream);
            if (!body)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: request body must be seekable.");
        }
    }

    // Headers: an explicit init.headers replaces the request's headers (the Fetch
    // standard), otherwise the request's headers are the base and opts override.
    if (replace_headers)
        return result_t();

    obj_ptr<Headers_base> req_hdrs;
    req->get_headers(req_hdrs);
    if (req_hdrs) {
        Headers* req_h = static_cast<Headers*>(req_hdrs.get());
        obj_ptr<Headers> merged = new Headers();
        merged->m_map.insert(merged->m_map.end(), req_h->m_map.begin(), req_h->m_map.end());
        if (headers) {
            Headers* opt_h = static_cast<Headers*>(headers.get());
            for (auto& kv : opt_h->m_map)
                merged->set(kv.first, kv.second.string());
        }
        headers = merged;
    }

    return result_t();
}

void HttpRequest::set_options(const Options& o, bool replace_headers)
{
    set_method(o.method);
    if (o.u)
        set_address(o.u->href());
    if (o.headers) {
        obj_ptr<HttpMessage_base> hdrRet;

        // Fetch standard: `new Request(request, init)` with an explicit init.headers
        // replaces the headers of the request being copied
        if (replace_headers)
            setHeader(o.headers.get(), hdrRet);
        else {
            // a replaced body owns the content-type: the one carried by the copied
            // request must not survive as a duplicate (the standard keeps one)
            if (o.body) {
                Variant ct;
                if (!o.headers->first("Content-Type", ct).is_return_null())
                    removeHeader("Content-Type");
            }

            appendHeader(o.headers.get(), hdrRet);
        }
    }
    if (o.body)
        set_body(o.body);
    if (o.has_keepAlive)
        set_keepAlive(o.keepAlive);
}

result_t HttpRequest_base::_new(exlib::string url, v8::Local<v8::Object> options,
    obj_ptr<HttpRequest_base>& retVal, v8::Local<v8::Object> This)
{
    HttpRequest::Options o;
    result_t hr = o.from_opts("GET", "", options, false, true);
    if (hr.failed())
        return hr;

    obj_ptr<HttpRequest> req = new HttpRequest();
    req->set_address(url);
    req->set_options(o);

    retVal = req;
    return result_t();
}

result_t HttpRequest_base::_new(HttpRequest_base* request, v8::Local<v8::Object> options,
    obj_ptr<HttpRequest_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<Message_base> cloned;
    result_t hr = request->clone(cloned);
    if (hr.failed())
        return hr;

    obj_ptr<HttpRequest> req = static_cast<HttpRequest*>(cloned.get());

    exlib::string cur_method;
    req->get_method(cur_method);

    HttpRequest::Options o;
    hr = o.from_opts(cur_method, "", options, false, true);
    if (hr.failed())
        return hr;

    // an explicit init.headers replaces the headers of the copied request;
    // WebIDL: a member whose value is undefined is not present
    v8::Local<v8::Context> context = Isolate::current()->context();
    v8::Local<v8::Value> headers_val;
    if (!options.IsEmpty()
        && !options->Get(context, Isolate::current()->NewString("headers", 7)).ToLocal(&headers_val))
        return result_t(CALL_E_JAVASCRIPT);
    bool replace_headers = !headers_val.IsEmpty() && !headers_val->IsUndefined();

    req->set_options(o, replace_headers);

    // Fetch standard: a GET/HEAD request must not carry a body, and the body of
    // the copied request counts as well (init.body was already checked)
    exlib::string method = o.method;
    for (char& c : method)
        c = toupper((unsigned char)c);

    if (method == "GET" || method == "HEAD") {
        obj_ptr<Stream_base> body;
        if (req->get_body(body).has_value())
            return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Request: GET/HEAD requests cannot have a body");
    }

    retVal = req;
    return result_t();
}

result_t HttpRequest::get_protocol(exlib::string& retVal)
{
    return m_message->get_protocol(retVal);
}

result_t HttpRequest::set_protocol(exlib::string newVal)
{
    return m_message->set_protocol(newVal);
}

result_t HttpRequest::get_headers(obj_ptr<Headers_base>& retVal)
{
    return m_message->get_headers(retVal);
}

result_t HttpRequest::get_body(obj_ptr<Stream_base>& retVal)
{
    return m_message->get_body(retVal);
}

result_t HttpRequest::set_body(Stream_base* newVal)
{
    return m_message->set_body(newVal);
}

result_t HttpRequest::get_bodyUsed(bool& retVal)
{
    return m_message->get_bodyUsed(retVal);
}

result_t HttpRequest::read(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    return m_message->read(bytes, retVal, std::move(ac));
}

result_t HttpRequest::readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    return m_message->readAll(retVal, std::move(ac));
}

result_t HttpRequest::setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal)
{
    obj_ptr<Message_base> r;
    m_message->setEncoding(encoding, r);

    retVal = this;
    return result_t();
}

result_t HttpRequest::write(Union_write_data data, bool& retVal, AsyncHandle ac)
{
    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        return write(std::get<obj_ptr<Buffer_base>>(data).get(), retVal, std::move(ac));

    return write(std::get<exlib::string>(data), retVal, std::move(ac));
}

result_t HttpRequest::write(Buffer_base* data, bool& retVal, AsyncHandle ac)
{
    return m_message->write(data, retVal, std::move(ac));
}

result_t HttpRequest::write(exlib::string data, bool& retVal, AsyncHandle ac)
{
    return m_message->write(std::move(data), retVal, std::move(ac));
}

result_t HttpRequest::text(exlib::string data, AsyncHandle ac)
{
    // `text` has a value overload and a read overload with the same arity; moving
    // the payload names the value one (the read form takes a non-const lvalue)
    return m_message->text(std::move(data), std::move(ac));
}

result_t HttpRequest::text(exlib::string& retVal, AsyncHandle ac)
{
    // the group makes the plain call ambiguous; the cast only names the overload
    // (the call itself stays virtual)
    auto fn = static_cast<result_t (Message::*)(exlib::string&, AsyncHandle)>(&Message::text);
    return (m_message.get()->*fn)(retVal, std::move(ac));
}

result_t HttpRequest::arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    return m_message->arrayBuffer(retVal, std::move(ac));
}

result_t HttpRequest::formData(obj_ptr<FormData_base>& retVal, AsyncHandle ac)
{
    return m_message->formData(retVal, std::move(ac));
}

result_t HttpRequest::json(v8::Local<v8::Value> data, AsyncHandle ac)
{
    return m_message->json(data, std::move(ac));
}

result_t HttpRequest::json(Variant& retVal, AsyncHandle ac)
{
    return m_message->json(retVal, std::move(ac));
}

result_t HttpRequest::pack(v8::Local<v8::Value> data, AsyncHandle ac)
{
    return m_message->pack(data, std::move(ac));
}

result_t HttpRequest::pack(Variant& retVal, AsyncHandle ac)
{
    return m_message->pack(retVal, std::move(ac));
}

result_t HttpRequest::blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac)
{
    return m_message->blob(type, retVal, std::move(ac));
}

result_t HttpRequest::bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    return m_message->bytes(retVal, std::move(ac));
}

result_t HttpRequest::get_length(int64_t& retVal)
{
    return m_message->get_length(retVal);
}

result_t HttpRequest::get_keepAlive(bool& retVal)
{
    return m_message->get_keepAlive(retVal);
}

result_t HttpRequest::set_keepAlive(bool newVal)
{
    return m_message->set_keepAlive(newVal);
}

result_t HttpRequest::get_upgrade(bool& retVal)
{
    return m_message->get_upgrade(retVal);
}

result_t HttpRequest::set_upgrade(bool newVal)
{
    return m_message->set_upgrade(newVal);
}

result_t HttpRequest::get_maxHeadersCount(int32_t& retVal)
{
    return m_message->get_maxHeadersCount(retVal);
}

result_t HttpRequest::set_maxHeadersCount(int32_t newVal)
{
    return m_message->set_maxHeadersCount(newVal);
}

result_t HttpRequest::get_maxHeaderSize(int32_t& retVal)
{
    return m_message->get_maxHeaderSize(retVal);
}

result_t HttpRequest::set_maxHeaderSize(int32_t newVal)
{
    return m_message->set_maxHeaderSize(newVal);
}

result_t HttpRequest::get_maxChunkSize(int32_t& retVal)
{
    return m_message->get_maxChunkSize(retVal);
}

result_t HttpRequest::set_maxChunkSize(int32_t newVal)
{
    return m_message->set_maxChunkSize(newVal);
}

result_t HttpRequest::get_maxBodySize(int32_t& retVal)
{
    return m_message->get_maxBodySize(retVal);
}

result_t HttpRequest::set_maxBodySize(int32_t newVal)
{
    return m_message->set_maxBodySize(newVal);
}

result_t HttpRequest::get_socket(obj_ptr<Stream_base>& retVal)
{
    return m_message->get_socket(retVal);
}

result_t HttpRequest::hasHeader(exlib::string name, bool& retVal)
{
    return m_message->hasHeader(name, retVal);
}

result_t HttpRequest::firstHeader(exlib::string name, exlib::string& retVal)
{
    return m_message->firstHeader(name, retVal);
}

result_t HttpRequest::allHeader(exlib::string name, obj_ptr<NObject>& retVal)
{
    return m_message->allHeader(name, retVal);
}

result_t HttpRequest::appendHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->appendHeader(map);
}

result_t HttpRequest::appendHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal)
{
    Headers* hdrs = static_cast<Headers*>(headers);
    for (int32_t i = 0; i < (int32_t)hdrs->m_map.size(); i++) {
        auto& it = hdrs->m_map[i];
        _appendHeader(it.first, it.second.string());
    }
    retVal = this;
    return result_t();
}

result_t HttpRequest::appendHeader(exlib::string name, Variant value, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->appendHeader(std::move(name), std::move(value));
}

result_t HttpRequest::appendHeader(exlib::string name, v8::Local<v8::Array> values, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->appendHeader(name, values);
}

result_t HttpRequest::setHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(map);
}

result_t HttpRequest::setHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(headers);
}

result_t HttpRequest::setHeader(exlib::string name, Variant value, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(std::move(name), std::move(value));
}

result_t HttpRequest::setHeader(exlib::string name, v8::Local<v8::Array> values, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(name, values);
}

result_t HttpRequest::removeHeader(exlib::string name)
{
    return m_message->removeHeader(name);
}

result_t HttpRequest::getHeader(exlib::string name, v8::Local<v8::Value>& retVal)
{
    return m_message->getHeader(name, retVal);
}

result_t HttpRequest::getHeaders(HeaderMap& retVal)
{
    return m_message->getHeaders(retVal);
}

result_t HttpRequest::get_headersSent(bool& retVal)
{
    return m_message->get_headersSent(retVal);
}

result_t HttpRequest::get_trailers(obj_ptr<Headers_base>& retVal)
{
    return m_message->get_trailers(retVal);
}

result_t HttpRequest::addTrailers(HeaderMap& headers)
{
    return m_message->addTrailers(headers);
}

result_t HttpRequest::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    return m_message->onEventChange(type, ev, func);
}

result_t HttpRequest::get_sent(bool& retVal)
{
    return m_message->get_sent(retVal);
}

result_t HttpRequest::get_value(exlib::string& retVal)
{
    return m_message->get_value(retVal);
}

result_t HttpRequest::set_value(exlib::string newVal)
{
    m_valueCanonical = false;
    return m_message->set_value(newVal);
}

result_t HttpRequest::set_canonical_value(exlib::string newVal)
{
    m_valueCanonical = false;
    result_t hr = m_message->set_value(std::move(newVal));
    if (hr.ok())
        m_valueCanonical = true;
    return hr;
}

result_t HttpRequest::get_params(obj_ptr<NArray>& retVal)
{
    return m_message->get_params(retVal);
}

result_t HttpRequest::get_type(int32_t& retVal)
{
    return m_message->get_type(retVal);
}

result_t HttpRequest::set_type(int32_t newVal)
{
    return m_message->set_type(newVal);
}

result_t HttpRequest::get_lastError(exlib::string& retVal)
{
    return m_message->get_lastError(retVal);
}

result_t HttpRequest::set_lastError(exlib::string newVal)
{
    return m_message->set_lastError(newVal);
}

result_t HttpRequest::end(obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    class AsyncEnd : public AsyncState {
    public:
        AsyncEnd(HttpRequest* pThis, obj_ptr<Message_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_retVal(retVal)
        {
            // 票据从请求对象取回（move：请求对象不再持有）
            m_ac = std::move(m_pThis->m_asyncState);

            init(end);
        }

        ON_STATE(AsyncEnd, end)
        {
            return m_pThis->m_message->end(m_retVal, next(resume));
        }

        ON_STATE(AsyncEnd, resume)
        {
            // the inner message wrote itself; the caller keeps the request.
            // 只在 resume 覆盖：end 阶段交出票据后本机可能已被内层完成而退休。
            m_retVal = m_pThis;

            if (m_ac)
                m_ac.post(result_t());
            return next();
        }

        virtual result_t error(result_t hr) override
        {
            if (m_ac)
                m_ac.post(hr);
            return hr;
        }

    public:
        AsyncHandle m_ac;
        obj_ptr<HttpRequest> m_pThis;
        obj_ptr<Message_base>& m_retVal;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncEnd(this, retVal, std::move(ac)))->post(result_t());
}

result_t HttpRequest::end(Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    class AsyncEnd : public AsyncState {
    public:
        AsyncEnd(HttpRequest* pThis, Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_data(data)
            , m_retVal(retVal)
        {
            // 票据从请求对象取回（move：请求对象不再持有）
            m_ac = std::move(m_pThis->m_asyncState);

            init(end);
        }

        ON_STATE(AsyncEnd, end)
        {
            return m_pThis->m_message->end(m_data, m_retVal, next(resume));
        }

        ON_STATE(AsyncEnd, resume)
        {
            // the inner message wrote itself; the caller keeps the request.
            // 只在 resume 覆盖：end 阶段交出票据后本机可能已被内层完成而退休。
            m_retVal = m_pThis;

            if (m_ac)
                m_ac.post(result_t());
            return next();
        }

        virtual result_t error(result_t hr) override
        {
            if (m_ac)
                m_ac.post(hr);
            return hr;
        }

    public:
        AsyncHandle m_ac;
        obj_ptr<HttpRequest> m_pThis;
        obj_ptr<Buffer_base> m_data;
        obj_ptr<Message_base>& m_retVal;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncEnd(this, data, retVal, std::move(ac)))->post(result_t());
}

result_t HttpRequest::end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    class AsyncEnd : public AsyncState {
    public:
        AsyncEnd(HttpRequest* pThis, Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_data(data)
            , m_encoding(encoding)
            , m_retVal(retVal)
        {
            // 票据从请求对象取回（move：请求对象不再持有）
            m_ac = std::move(m_pThis->m_asyncState);

            init(end);
        }

        ON_STATE(AsyncEnd, end)
        {
            return m_pThis->m_message->end(m_data, m_encoding, m_retVal, next(resume));
        }

        ON_STATE(AsyncEnd, resume)
        {
            // the inner message wrote itself; the caller keeps the request.
            // 只在 resume 覆盖：end 阶段交出票据后本机可能已被内层完成而退休。
            m_retVal = m_pThis;

            if (m_ac)
                m_ac.post(result_t());
            return next();
        }

        virtual result_t error(result_t hr) override
        {
            if (m_ac)
                m_ac.post(hr);
            return hr;
        }

    public:
        AsyncHandle m_ac;
        obj_ptr<HttpRequest> m_pThis;
        obj_ptr<Buffer_base> m_data;
        exlib::string m_encoding;
        obj_ptr<Message_base>& m_retVal;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncEnd(this, data, encoding, retVal, std::move(ac)))->post(result_t());
}

result_t HttpRequest::end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    class AsyncEnd : public AsyncState {
    public:
        AsyncEnd(HttpRequest* pThis, exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_data(data)
            , m_encoding(encoding)
            , m_retVal(retVal)
        {
            // 票据从请求对象取回（move：请求对象不再持有）
            m_ac = std::move(m_pThis->m_asyncState);

            init(end);
        }

        ON_STATE(AsyncEnd, end)
        {
            return m_pThis->m_message->end(m_data, m_encoding, m_retVal, next(resume));
        }

        ON_STATE(AsyncEnd, resume)
        {
            // the inner message wrote itself; the caller keeps the request.
            // 只在 resume 覆盖：end 阶段交出票据后本机可能已被内层完成而退休。
            m_retVal = m_pThis;

            if (m_ac)
                m_ac.post(result_t());
            return next();
        }

        virtual result_t error(result_t hr) override
        {
            if (m_ac)
                m_ac.post(hr);
            return hr;
        }

    public:
        AsyncHandle m_ac;
        obj_ptr<HttpRequest> m_pThis;
        exlib::string m_data;
        exlib::string m_encoding;
        obj_ptr<Message_base>& m_retVal;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncEnd(this, data, encoding, retVal, std::move(ac)))->post(result_t());
}

result_t HttpRequest::isEnded(bool& retVal)
{
    if (m_response) {
        m_response->isEnded(retVal);
        if (retVal)
            return result_t();
    }

    return m_message->isEnded(retVal);
}

result_t HttpRequest::clear()
{
    if (m_response)
        m_response->clear();

    m_message->clear();

    m_method.assign("GET", 3);
    m_address.assign("/", 1);
    m_queryString.clear();
    m_valueCanonical = false;

    if (m_cookies)
        m_cookies.Release();

    m_query.Release();
    m_form.Release();

    return result_t();
}

result_t HttpRequest::sendTo(Stream_base* stm, Options_Message_sendTo_options* options, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    exlib::string strCommand = m_method;
    exlib::string strProtocol;

    strCommand.append(1, ' ');
    strCommand.append(m_address);
    if (!m_queryString.empty()) {
        strCommand.append(1, '?');
        strCommand.append(m_queryString);
    }

    get_protocol(strProtocol);
    strCommand.append(1, ' ');
    strCommand.append(strProtocol);

    return m_message->send(stm, strCommand, std::move(ac));
}

result_t HttpRequest::readFrom(Stream_base* stm, Options_Message_readFrom_options* options, AsyncHandle ac)
{
    class asyncReadFrom : public AsyncState {
    public:
        asyncReadFrom(HttpRequest* pThis, BufferedStream_base* stm,
            AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
        {
            init(begin);
        }

        ON_STATE(asyncReadFrom, begin)
        {
            return m_stm->readLine(m_pThis->m_message->m_maxHeaderSize, m_strLine, next(command));
        }

        ON_STATE(asyncReadFrom, command)
        {
            if (n.is_return_null())
                return result_t::closed();

            _parser p(m_strLine);
            result_t hr;

            if (!p.getWord(m_pThis->m_method))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: bad method.");

            p.skipSpace();

            exlib::string& addr = m_pThis->m_address;

            if (!p.getWord(addr, '?'))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: bad address.");

            const char* pPath = addr.c_str();
            exlib::string absPath;

            if (!qstricmp(addr.c_str(), "http://", 7)) {
                const char* p = qstrchr(addr.c_str() + 7, '/');
                if (p)
                    absPath.assign(p);
                pPath = absPath.c_str();
            }

            if (*pPath) {
                exlib::string canonical;
                hr = canonicalize_request_path(pPath, qstrlen(pPath), canonical);
                if (hr.failed())
                    return hr;

                hr = m_pThis->set_canonical_value(std::move(canonical));
                if (hr.failed())
                    return hr;
            }

            if (p.want('?'))
                p.getWord(m_pThis->m_queryString);

            p.skipSpace();

            if (p.end())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: bad protocol version.");

            hr = m_pThis->set_protocol(p.now());
            if (hr.failed())
                return hr;

            // Only an HTTP/1.1 request may use the 100-continue handshake.
            m_pThis->m_message->m_expectContinue = !qstricmp(p.now(), "HTTP/1.1");

            return m_pThis->m_message->readFrom(m_stm, next());
        }

    public:
        obj_ptr<HttpRequest> m_pThis;
        obj_ptr<BufferedStream_base> m_stm;
        exlib::string m_strLine;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<BufferedStream_base> _stm = BufferedStream_base::getInstance(stm);
    if (!_stm)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: only accept BufferedStream object.");

    return (new asyncReadFrom(this, _stm, std::move(ac)))->post(result_t());
}

result_t HttpRequest::get_method(exlib::string& retVal)
{
    retVal = m_method;
    return result_t();
}

result_t HttpRequest::get_stream(obj_ptr<Stream_base>& retVal)
{
    return m_message->get_stream(retVal);
}

result_t HttpRequest::set_method(exlib::string newVal)
{
    m_method = newVal;
    return result_t();
}

result_t HttpRequest::get_address(exlib::string& retVal)
{
    retVal = m_address;
    return result_t();
}

result_t HttpRequest::set_address(exlib::string newVal)
{
    m_address = newVal;
    return result_t();
}

result_t HttpRequest::get_url(exlib::string& retVal)
{
    retVal = m_address;

    if (!m_queryString.empty()) {
        retVal.append(1, '?');
        retVal.append(m_queryString);
    }

    return result_t();
}

result_t HttpRequest::set_url(exlib::string newVal)
{
    size_t pos = newVal.find('?');
    if (pos != exlib::string::npos) {
        m_address = newVal.substr(0, pos);
        m_queryString = newVal.substr(pos + 1);
    } else {
        m_address = newVal;
        m_queryString.clear();
    }

    return result_t();
}

result_t HttpRequest::get_href(exlib::string& retVal)
{
    exlib::string protocol;
    if (firstHeader("X-Forwarded-Proto", protocol).is_return_null() || protocol.empty()) {
        obj_ptr<Stream_base> socket;
        if (m_message->get_socket(socket).has_value()) {
            if (TLSSocket_base::getInstance(socket))
                protocol = "https";
            else
                protocol = "http";
        } else {
            protocol = "http";
        }
    }

    exlib::string host;
    if (firstHeader("Host", host).is_return_null() || host.empty())
        host = "localhost";

    retVal = protocol;
    retVal.append("://");
    retVal.append(host);
    retVal.append(m_address);

    if (!m_queryString.empty()) {
        retVal.append(1, '?');
        retVal.append(m_queryString);
    }

    return result_t();
}

result_t HttpRequest::get_queryString(exlib::string& retVal)
{
    retVal = m_queryString;
    return result_t();
}

result_t HttpRequest::set_queryString(exlib::string newVal)
{
    m_queryString = newVal;
    return result_t();
}

result_t HttpRequest::get_response(obj_ptr<HttpResponse_base>& retVal)
{
    if (!m_response)
        m_response = new HttpResponse();

    retVal = m_response;
    return result_t();
}

result_t HttpRequest::get_cookies(obj_ptr<HttpCollection_base>& retVal)
{
    if (!m_cookies) {
        exlib::string strCookie;
        obj_ptr<HttpCollection> c = new HttpCollection();

        firstHeader("cookie", strCookie);

        c->parseCookie(strCookie);
        m_cookies = c;
    }

    retVal = m_cookies;
    return result_t();
}

result_t HttpRequest::get_form(obj_ptr<FormData_base>& retVal)
{
    if (m_form == NULL) {
        int64_t len = 0;

        get_length(len);
        if (len == 0)
            m_form = new FormData();
        else {
            exlib::string strType;
            bool bUpload = false;

            if (firstHeader("Content-Type", strType).is_return_null())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_HTTP_CONTENT_TYPE_MISSING").with_message("HttpRequest: Content-Type is missing.");

            if (!qstricmp(strType.c_str(), "multipart/form-data;", 20))
                bUpload = true;
            else if (qstricmp(strType.c_str(),
                         "application/x-www-form-urlencoded", 33))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: unknown form format: " + strType);

            obj_ptr<Buffer_base> buf;
            obj_ptr<Stream_base> _body_stream;

            if (get_body(_body_stream).is_return_null() || !_body_stream)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: body is empty.");
            obj_ptr<SeekableStream_base> _body = SeekableStream_base::getInstance(_body_stream);
            if (!_body)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpRequest: body must be seekable.");
            _body->rewind();
            result_t hr = _body->cc_readBuffer((int32_t)len, buf);
            if (hr.failed())
                return hr;

            if (bUpload) {
                obj_ptr<FormData> col = new FormData();
                col->parseMultipart(buf, strType.c_str());
                m_form = col;
            } else {
                exlib::string strForm;
                buf->toString(strForm);

                obj_ptr<FormData> c = new FormData();
                c->parse(strForm);
                m_form = c;
            }
        }
    }

    retVal = m_form;

    return result_t();
}

result_t HttpRequest::get_query(obj_ptr<URLSearchParams_base>& retVal)
{
    if (m_query == NULL) {
        obj_ptr<URLSearchParams> c = new URLSearchParams();
        c->parse(m_queryString);
        m_query = c;
    }

    retVal = m_query;
    return result_t();
}

static void abort_socket_impl(Stream_base* socket)
{
    if (!socket)
        return;
    Socket_base* sock = Socket_base::getInstance(socket);
    if (sock) {
        sock->abort();
    } else {
        TLSSocket* tls = (TLSSocket*)TLSSocket_base::getInstance(socket);
        if (tls && tls->m_stream) {
            sock = Socket_base::getInstance(tls->m_stream);
            if (sock)
                sock->abort();
        }
    }
}

void HttpRequest::abort_socket(Stream_base* socket)
{
    abort_socket_impl(socket);
}

result_t HttpRequest::abort()
{
    abort_socket_impl(m_socket);
    return result_t();
}

void HttpRequest::_apply_timeout()
{
    if (!m_has_node_timeout || m_node_timeout <= 0 || !m_socket)
        return;

    Socket_base* sock = Socket_base::getInstance(m_socket);
    if (sock) {
        sock->set_timeout(m_node_timeout);
        return;
    }

    // a TLS stream carries no timer of its own: the timeout belongs to the TCP
    // socket underneath it
    TLSSocket* tls = (TLSSocket*)TLSSocket_base::getInstance(m_socket);
    if (tls && tls->m_stream) {
        Socket_base* inner = Socket_base::getInstance(tls->m_stream);
        if (inner)
            inner->set_timeout(m_node_timeout);
    }
}

void HttpRequest::_fire_timeout()
{
    if (m_timeout_cb.IsEmpty())
        return;

    Isolate* isolate = holder();
    v8::Local<v8::Function> callback = v8::Local<v8::Function>::New(isolate->m_isolate, m_timeout_cb);

    // one shot, and cleared before the call: a callback that arms the timer again
    // must not be overwritten by the reset that follows it
    m_timeout_cb.Reset();

    v8::Local<v8::Context> context = isolate->context();
    v8::TryCatch try_catch(isolate->m_isolate);

    callback->Call(context, wrap(), 0, nullptr);
}

result_t HttpRequest::get_path(exlib::string& retVal)
{
    return get_url(retVal);
}

result_t HttpRequest::get_destroyed(bool& retVal)
{
    retVal = m_destroyed;
    return result_t();
}

result_t HttpRequest::setTimeout(int32_t msecs, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    retVal = this;

    m_node_timeout = msecs > 0 ? msecs : 0;
    m_has_node_timeout = true;

    if (!callback.IsEmpty())
        m_timeout_cb.Reset(holder()->m_isolate, callback);
    else
        m_timeout_cb.Reset();

    _apply_timeout();

    return result_t();
}

result_t HttpRequest::destroy(v8::Local<v8::Value> err, obj_ptr<HttpRequest_base>& retVal)
{
    retVal = this;

    bool has_error = !err.IsEmpty() && !err->IsUndefined() && !err->IsNull();

    // a destroyed request reports no transport failure of its own: Node's redirect
    // path drops the request it replaces, and an 'error' there would fail a caller
    // that is already asking for something else
    m_destroyed = true;
    abort();

    // A request dropped before end() still owns the client's wait-for-end state:
    // without settling it the operation never completes and the process never
    // ends (node's destroy() before send leaves nothing pending either)
    if (m_asyncState) {
        m_asyncState.post(result_t::make(CALL_E_ABORT)
            .with_type_name(errtype::kAbortError)
            .with_code("ABORT_ERR")
            .with_message("The operation was aborted."));
    }

    if (has_error) {
        bool emitted;
        return _emit("error", &err, 1, emitted);
    }

    return result_t();
}

result_t HttpRequest::setNoDelay(bool noDelay, obj_ptr<HttpRequest_base>& retVal)
{
    retVal = this;
    return result_t();
}

result_t HttpRequest::setSocketKeepAlive(bool enable, int32_t initialDelay, obj_ptr<HttpRequest_base>& retVal)
{
    retVal = this;
    return result_t();
}

result_t HttpRequest::flushHeaders(obj_ptr<HttpRequest_base>& retVal)
{
    retVal = this;
    return result_t();
}

result_t HttpRequest::clone(obj_ptr<Message_base>& retVal)
{
    obj_ptr<HttpRequest> req = new HttpRequest();

    // Copy HttpMessage properties
    m_message->copyTo(req->m_message);

    // Copy HttpRequest specific properties
    req->m_method = m_method;
    req->m_address = m_address;
    req->m_queryString = m_queryString;

    // Note: m_cookies, m_query, m_form are lazily parsed,
    // they will be recreated on demand from headers/body

    retVal = req;
    return result_t();
}

result_t HttpRequest::resume(obj_ptr<Message_base>& retVal)
{
    obj_ptr<Stream_base> body;
    if (m_message->get_body(body).has_value()) {
        obj_ptr<Stream_base> r;
        body->resume(r);
    }
    retVal = this;
    return result_t();
}

result_t HttpRequest::pause(obj_ptr<Message_base>& retVal)
{
    obj_ptr<Stream_base> body;
    if (m_message->get_body(body).has_value()) {
        obj_ptr<Stream_base> r;
        body->pause(r);
    }
    retVal = this;
    return result_t();
}

result_t HttpRequest::unpipe(Stream_base* destination)
{
    return m_message->unpipe(destination);
}

result_t HttpRequest::pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal)
{
    return holder()->call_pipe(wrap(), destination, options == nullptr || options->end.value_or(true), retVal);
}

} /* namespace fibjs */
