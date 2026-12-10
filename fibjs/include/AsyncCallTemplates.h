/***************************************************************************
 *   Copyright (C) 2012 by Leo Hoo                                         *
 *   lion@9465.net                                                         *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "AsyncCall.h"

#include <tuple>
#include <type_traits>
#include <utility>

namespace fibjs {

// The async bridges a generated class used to spell with macros: one template
// per callable shape (member/static, void/value, callback or not) instead of
// ASYNC_<MEMBER|STATIC><VALUE|...><n><tag>_<AC|CC|ACB>.
//
// The templates are deliberately a direct transcription of the macro
// behaviour, because the two run side by side while the corpus migrates:
//
//   * the synchronous phase calls the method with the caller's own arguments
//     and the AsyncHandle borrowed from the local driver;
//   * the callback phase replays the arguments through _at<> (which keeps a
//     v8 handle alive in a Global and surfaces other values by value), once
//     for the AsyncCall the fiber waits on and once for the queued callback;
//   * `check_result` keeps deciding sync completion / long sync / error, and
//     the callback result is filled by AsyncCallBack exactly as before.
//
// The callable is a plain template parameter rather than a spelled-out
// signature: a member pointer with the parameters before the AsyncHandle
// cannot be pattern-matched by a function template (a pack followed by fixed
// parameters is a non-deduced context). The generator still spells the exact
// pointer in its cast, which is also what disambiguates overloaded members
// (the V/PICK families did that through the bridge names).

template <class Cls, class Fn, class... Args>
class AsyncMemberVoidCall : public AsyncCall {
public:
    AsyncMemberVoidCall(Isolate* isolate, Cls* self, Fn fn, Args*... args)
        : AsyncCall(nullptr, isolate)
        , m_self(self)
        , m_fn(fn)
        , m_args(args...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto*... p) {
            return (m_self->*m_fn)(*p..., this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

private:
    Cls* m_self;
    Fn m_fn;
    std::tuple<Args*...> m_args;
};

template <class Cls, class Ret, class Fn, class... Args>
class AsyncMemberValueCall : public AsyncCall {
public:
    AsyncMemberValueCall(Isolate* isolate, Cls* self, Fn fn, Ret* ret, Args*... args)
        : AsyncCall(nullptr, isolate)
        , m_self(self)
        , m_fn(fn)
        , m_ret(ret)
        , m_args(args...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto*... p) {
            return (m_self->*m_fn)(*p..., *m_ret, this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

private:
    Cls* m_self;
    Fn m_fn;
    Ret* m_ret;
    std::tuple<Args*...> m_args;
};

template <class Fn, class... Args>
class AsyncStaticVoidCall : public AsyncCall {
public:
    AsyncStaticVoidCall(Isolate* isolate, Fn fn, Args*... args)
        : AsyncCall(nullptr, isolate)
        , m_fn(fn)
        , m_args(args...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto*... p) {
            return (*m_fn)(*p..., this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

private:
    Fn m_fn;
    std::tuple<Args*...> m_args;
};

template <class Ret, class Fn, class... Args>
class AsyncStaticValueCall : public AsyncCall {
public:
    AsyncStaticValueCall(Isolate* isolate, Fn fn, Ret* ret, Args*... args)
        : AsyncCall(nullptr, isolate)
        , m_fn(fn)
        , m_ret(ret)
        , m_args(args...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto*... p) {
            return (*m_fn)(*p..., *m_ret, this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

private:
    Fn m_fn;
    Ret* m_ret;
    std::tuple<Args*...> m_args;
};

template <class Cls, class Fn, class... Args>
class AsyncMemberVoidCallback : public AsyncCallBack {
public:
    AsyncMemberVoidCallback(Cls* self, v8::Local<v8::Object> cb, Fn fn, Args... args)
        : AsyncCallBack(cb, self)
        , m_fn(fn)
        , m_args(_at<Args>(args)...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto&... a) {
            return (static_cast<Cls*>(m_pThis.get())->*m_fn)(a.c_value()..., this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

private:
    Fn m_fn;
    std::tuple<_at<Args>...> m_args;
};

template <class Cls, class Ret, class Fn, class... Args>
class AsyncMemberValueCallback : public AsyncCallBack {
public:
    AsyncMemberValueCallback(Cls* self, v8::Local<v8::Object> cb, Fn fn, Args... args)
        : AsyncCallBack(cb, self)
        , m_fn(fn)
        , m_args(_at<Args>(args)...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto&... a) {
            return (static_cast<Cls*>(m_pThis.get())->*m_fn)(a.c_value()..., m_ret, this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

    virtual void to_args(std::vector<v8::Local<v8::Value>>& args) override
    {
        fillRetVal(args, m_ret);
    }

public:
    Ret m_ret;

private:
    Fn m_fn;
    std::tuple<_at<Args>...> m_args;
};

template <class Fn, class... Args>
class AsyncStaticVoidCallback : public AsyncCallBack {
public:
    AsyncStaticVoidCallback(v8::Local<v8::Object> cb, Fn fn, Args... args)
        : AsyncCallBack(cb)
        , m_fn(fn)
        , m_args(_at<Args>(args)...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto&... a) {
            return (*m_fn)(a.c_value()..., this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

private:
    Fn m_fn;
    std::tuple<_at<Args>...> m_args;
};

template <class Ret, class Fn, class... Args>
class AsyncStaticValueCallback : public AsyncCallBack {
public:
    AsyncStaticValueCallback(v8::Local<v8::Object> cb, Fn fn, Args... args)
        : AsyncCallBack(cb)
        , m_fn(fn)
        , m_args(_at<Args>(args)...)
    {
    }

    virtual void invoke() override
    {
        setAsync();

        result_t hr = std::apply([this](auto&... a) {
            return (*m_fn)(a.c_value()..., m_ret, this);
        }, m_args);

        if (!hr.is_pending())
            post(hr);
    }

    virtual void to_args(std::vector<v8::Local<v8::Value>>& args) override
    {
        fillRetVal(args, m_ret);
    }

public:
    Ret m_ret;

private:
    Fn m_fn;
    std::tuple<_at<Args>...> m_args;
};

// Synchronous phase of a member without a return value.
template <class Cls, class Fn, class... Args>
inline result_t async_member(Cls* self, Fn fn, Args... args)
{
    AsyncMemberVoidCall<Cls, Fn, Args...> ac(self->holder(), self, fn, &args...);
    return ac.check_result((self->*fn)(args..., &ac));
}

// Synchronous phase of a member with a return value.
template <class Cls, class Ret, class Fn, class... Args>
inline result_t async_member_value(Cls* self, Fn fn, Ret& ret, Args... args)
{
    AsyncMemberValueCall<Cls, Ret, Fn, Args...> ac(self->holder(), self, fn, &ret, &args...);
    return ac.check_result((self->*fn)(args..., ret, &ac));
}

template <class Fn, class... Args>
inline result_t async_static(Fn fn, Args... args)
{
    AsyncStaticVoidCall<Fn, Args...> ac(Isolate::current(), fn, &args...);
    return ac.check_result((*fn)(args..., &ac));
}

template <class Ret, class Fn, class... Args>
inline result_t async_static_value(Fn fn, Ret& ret, Args... args)
{
    AsyncStaticValueCall<Ret, Fn, Args...> ac(Isolate::current(), fn, &ret, &args...);
    return ac.check_result((*fn)(args..., ret, &ac));
}

template <class Cls, class Fn, class... Args>
inline result_t async_callback(v8::Local<v8::Object> cb,
    const v8::FunctionCallbackInfo<v8::Value>& cb_args, Cls* self, Fn fn, Args... args)
{
    auto* ac = new AsyncMemberVoidCallback<Cls, Fn, Args...>(self, cb, fn, args...);
    return ac->check_result((self->*fn)(args..., ac), cb_args);
}

template <class Ret, class Cls, class Fn, class... Args>
inline result_t async_callback_value(v8::Local<v8::Object> cb,
    const v8::FunctionCallbackInfo<v8::Value>& cb_args, Cls* self, Fn fn, Args... args)
{
    auto* ac = new AsyncMemberValueCallback<Cls, Ret, Fn, Args...>(self, cb, fn, args...);
    return ac->check_result((self->*fn)(args..., ac->m_ret, ac), cb_args);
}

template <class Fn, class... Args>
inline result_t async_static_callback(v8::Local<v8::Object> cb,
    const v8::FunctionCallbackInfo<v8::Value>& cb_args, Fn fn, Args... args)
{
    auto* ac = new AsyncStaticVoidCallback<Fn, Args...>(cb, fn, args...);
    return ac->check_result((*fn)(args..., ac), cb_args);
}

template <class Ret, class Fn, class... Args>
inline result_t async_static_callback_value(v8::Local<v8::Object> cb,
    const v8::FunctionCallbackInfo<v8::Value>& cb_args, Fn fn, Args... args)
{
    auto* ac = new AsyncStaticValueCallback<Ret, Fn, Args...>(cb, fn, args...);
    return ac->check_result((*fn)(args..., ac->m_ret, ac), cb_args);
}
}
