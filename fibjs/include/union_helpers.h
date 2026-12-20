/*
 * union_helpers.h
 *
 * The conversion helpers for the parameter-position unions of the IDL
 * (`Handler|Handler[]|Function|Object|String`, `Integer|FileHandle`,
 * `FileHandle|String|Integer`, `UrlObject|String|Object`, `X|Object`, ...).
 *
 * A union parameter arrives as a `std::variant`: the binding converts the
 * JavaScript value into one alternative, the implementation gets back the
 * object it works with through the helper of the matching family. Each helper
 * makes the same selection the class's own `load()` makes, so the two entry
 * points share one conversion.
 *
 * Two forms exist:
 *
 * - the plain form (no AsyncEvent*) is for synchronous entry points; it reads
 *   the isolate and must only be used where V8 is available.
 *
 * - the async-aware form (with AsyncEvent*) keeps the phase discipline inside
 *   the helper. The sync phase converts every alternative whose conversion
 *   touches V8 or the current isolate: the callbacks/routing maps, the array
 *   form (Chain::append wraps the handlers and sets JS private properties)
 *   and the string form (HttpFileHandler::create uses the blocking ac_stat
 *   helper, HttpRepeater relies on holder()). The converted handler is carried
 *   in `ac->m_ctx` (the parameter slot; `m_ctxo` is the callback-style
 *   return-value slot, see AsyncCallBack::check_result), then CALL_E_NOSYNC is
 *   returned. A native object only borrows its JS wrapper (the wrapper handle
 *   is weak), and the converted handler's JS function lives in a private slot
 *   of that wrapper; the sync phase therefore roots the wrapper on the
 *   continuation (`ac->hold_wrapper`) so it survives a GC until the async work
 *   completes, and the root is dropped with the continuation. The async phase
 *   takes the prepared slot, or uses the handler class alternative directly
 *   (no conversion at all) - so a `cc_` caller keeps working with it. The
 *   async phase never calls a `_new`: those are the JS
 *   constructors (and the underlying construction of the array/string forms
 *   needs V8 or the current isolate even when built directly). Call sites read:
 *
 *       result_t hr = xxx_from_union(v, out, ac);
 *       if (hr.failed())
 *           return hr;   // CALL_E_NOSYNC family -> hand off; other codes -> error
 *
 *   The exception is `filehandle_from_union`: both alternatives are C++-safe
 *   (the integer opens a FileHandle on the descriptor), so no sync phase is
 *   needed at all and it stays a plain helper.
 *
 * The union mechanism itself: plans/idl-union-types-2026-10-02.md,
 * plans/param-ctor-completion-2026-10-04.md §7-§9.
 * The phase discipline: plans/async-phase-discipline-audit-2026-10-05.md.
 */

#pragma once

#include "AsyncCall.h"
#include "ifs/Handler.h"
#include "ifs/FileHandle.h"
#include "ifs/UrlObject.h"

namespace fibjs {

// A `std::vector<std::variant<...>>` is the C++ shape of an array whose
// elements are a handler union (`(Handler|String|Function)[]`). The binding
// fills the variant per element; the helper normalizes the list to handlers.
template <typename T>
struct is_variant_vector : std::false_type {
};

template <typename... Ts>
struct is_variant_vector<std::vector<std::variant<Ts...>>> : std::true_type {
};

template <typename Variant>
result_t handler_from_union(Variant& hdlr, obj_ptr<Handler_base>& retVal);

template <typename... Ts>
result_t handler_list_from_union(std::vector<std::variant<Ts...>>& list,
    std::vector<obj_ptr<Handler_base>>& out)
{
    out.reserve(list.size());
    for (auto& item : list) {
        obj_ptr<Handler_base> handler;
        result_t hr = handler_from_union(item, handler);
        if (hr.failed())
            return hr;
        out.push_back(handler);
    }
    return result_t();
}

// Implemented in src/mq/mq.cpp, where Chain is complete: turns a normalized
// handler list into a Chain (the runtime meaning of the array form).
result_t handler_chain_from_list(std::vector<obj_ptr<Handler_base>>& hdlrs,
    obj_ptr<Handler_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());

// Handler|Handler[]|Function|Object|String: the class alternative is used as
// it is, every other alternative runs through the Handler constructor it
// stands for (the array of handlers, the callback, the routing map, the
// address string).
template <typename Variant>
result_t handler_from_union(Variant& hdlr, obj_ptr<Handler_base>& retVal)
{
    return std::visit([&](auto&& value) -> result_t {
        using T = std::decay_t<decltype(value)>;

        if constexpr (std::is_same_v<T, obj_ptr<Handler_base>>) {
            retVal = value;
            return result_t();
        } else if constexpr (is_variant_vector<T>::value) {
            std::vector<obj_ptr<Handler_base>> handlers;
            result_t hr = handler_list_from_union(value, handlers);
            if (hr.failed())
                return hr;
            return handler_chain_from_list(handlers, retVal);
        } else if constexpr (std::is_same_v<T, std::vector<obj_ptr<Handler_base>>>) {
            return handler_chain_from_list(value, retVal);
        } else if constexpr (std::is_same_v<T, v8::Local<v8::Function>>
            || std::is_same_v<T, v8::Local<v8::Object>>
            || std::is_same_v<T, exlib::string>) {
            return Handler_base::_new(value, retVal);
        } else {
            return result_t::type_mismatch();
        }
    }, hdlr);
}

// Async-aware form: the sync phase converts every alternative whose conversion
// touches V8 or the current isolate - the callbacks/routing maps, the array
// form (Chain::append wraps handlers) and the string form (ac_stat/holder
// based construction) - and carries the handler in m_ctx. The class
// alternative (`obj_ptr<Handler_base>`) is left to the async phase: it needs
// no conversion at all, so a cc_ caller can pass it directly.
//
// The continuation is *borrowed* (reference, not by value): the helper only
// reads the phase and writes the ctx slot, so the caller keeps ownership and
// hands the handle on to the machine it builds afterwards.
template <typename Variant>
result_t handler_from_union(Variant& hdlr, obj_ptr<Handler_base>& retVal, AsyncHandle& ac)
{
    if (ac.isSync()) {
        result_t hr = std::visit([&](auto&& value) -> result_t {
            using T = std::decay_t<decltype(value)>;

            if constexpr (std::is_same_v<T, obj_ptr<Handler_base>>) {
                // Already a C++ object: left to the async phase, but anchor
                // its JS wrapper (when it has one) for this continuation.
                ac.hold_wrapper(value);
                return result_t();
            } else if constexpr (is_variant_vector<T>::value) {
                std::vector<obj_ptr<Handler_base>> handlers;
                result_t hr = handler_list_from_union(value, handlers);
                if (hr.failed())
                    return hr;
                return handler_chain_from_list(handlers, retVal);
            } else if constexpr (std::is_same_v<T, std::vector<obj_ptr<Handler_base>>>) {
                return handler_chain_from_list(value, retVal);
            } else
                return Handler_base::_new(value, retVal);
        }, hdlr);
        if (hr.failed())
            return hr;

        if (retVal != NULL) {
            ac.ctxv().resize(1);
            ac.ctxv()[0] = retVal;
            // The handler was built from a JS alternative (function/map/array/
            // string). Its wrapper is weak, and only the native Handler is kept
            // in m_ctx; root the wrapper until the continuation finishes so a
            // GC between the sync and async phases cannot drop the function
            // held in the wrapper's private slots.
            ac.hold_wrapper(retVal);
        }

        return result_t::nosync();
    }

    // async / cc_: the slot prepared by the sync phase comes first
    if (ac.ctxv().size() > 0 && ac.ctxv()[0].object() != NULL) {
        retVal = Handler_base::getInstance(ac.ctxv()[0].object());
        if (retVal != NULL)
            return result_t();
    }

    // otherwise only the class alternative is usable. No *_new is called here:
    // those are the JS constructors, and the array/string forms need V8 or the
    // current isolate even when built directly (Chain::append wraps handlers,
    // HttpRepeater's constructor calls holder()) - a cc_ caller must not reach
    // them, so they are reported instead of entered off the JS thread.
    if (std::holds_alternative<obj_ptr<Handler_base>>(hdlr)) {
        retVal = std::get<obj_ptr<Handler_base>>(hdlr);
        return result_t();
    }

    return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_UNION_NOT_PREPARED").with_message("the handler union was not prepared: this entry requires the synchronous phase.").with_result(result_t::type_mismatch());
}

// Unmigrated callers pass the raw continuation; borrowing it into a handle for
// the call keeps them working (a borrowed handle never deletes).
template <typename Variant>
result_t handler_from_union(Variant& hdlr, obj_ptr<Handler_base>& retVal, AsyncEvent* ac)
{
    AsyncHandle h(ac);
    return handler_from_union(hdlr, retVal, h);
}

// Integer|FileHandle: the integer opens a FileHandle on that descriptor, the
// handle is used as it is. No V8 state is touched, so this one is safe in an
// async phase.
template <typename Variant>
result_t filehandle_from_union(Variant& fd, obj_ptr<FileHandle_base>& retVal)
{
    return std::visit([&](auto&& value) -> result_t {
        using T = std::decay_t<decltype(value)>;

        if constexpr (std::is_same_v<T, int32_t>) {
            return FileHandle_base::_new(value, retVal);
        } else if constexpr (std::is_same_v<T, obj_ptr<FileHandle_base>>) {
            retVal = value;
            return result_t();
        } else {
            return result_t::type_mismatch();
        }
    }, fd);
}

// UrlObject|String|Object: the UrlObject is used as it is, a string is parsed
// into one, a components object is loaded by the UrlObject constructor.
template <typename Variant>
result_t urlobject_from_union(Variant& url, obj_ptr<UrlObject_base>& retVal)
{
    return std::visit([&](auto&& value) -> result_t {
        using T = std::decay_t<decltype(value)>;

        if constexpr (std::is_same_v<T, obj_ptr<UrlObject_base>>) {
            retVal = value;
            return result_t();
        } else if constexpr (std::is_same_v<T, exlib::string>) {
            return UrlObject_base::_new(value, exlib::string(""), retVal);
        } else if constexpr (std::is_same_v<T, v8::Local<v8::Object>>) {
            return UrlObject_base::load(value, retVal);
        } else {
            return result_t::type_mismatch();
        }
    }, url);
}

// HttpCookie|Object, RTCIceCandidate|Object, ...: the class instance is used as
// it is, the object alternative is resolved through the class constructor (the
// same selection the class's `load()` would make).
template <typename Base, typename Variant>
result_t ctor_object_from_union(Variant& v, obj_ptr<Base>& retVal)
{
    return std::visit([&](auto&& value) -> result_t {
        using T = std::decay_t<decltype(value)>;

        if constexpr (std::is_same_v<T, obj_ptr<Base>>) {
            retVal = value;
            return result_t();
        } else if constexpr (std::is_same_v<T, v8::Local<v8::Object>>) {
            return Base::_new(value, retVal);
        } else {
            return result_t::type_mismatch();
        }
    }, v);
}

// Async-aware form: the object alternative reads JS properties, so it stays in
// the sync phase and travels in m_ctx; the class alternative needs no
// conversion, so it is resolved in the async phase and a cc_ caller can pass
// it directly. No `_new` is called in the async phase. Like the handler form
// above, the continuation is borrowed: the caller keeps ownership.
template <typename Base, typename Variant>
result_t ctor_object_from_union(Variant& v, obj_ptr<Base>& retVal, AsyncHandle& ac)
{
    if (ac.isSync()) {
        result_t hr = std::visit([&](auto&& value) -> result_t {
            using T = std::decay_t<decltype(value)>;

            if constexpr (std::is_same_v<T, obj_ptr<Base>>)
                return result_t(); // already a C++ object: left to the async phase
            else if constexpr (std::is_same_v<T, v8::Local<v8::Object>>)
                return Base::_new(value, retVal);
            else
                return result_t::type_mismatch();
        }, v);
        if (hr.failed())
            return hr;

        if (retVal != NULL) {
            ac.ctxv().resize(1);
            ac.ctxv()[0] = retVal;
        }

        return result_t::nosync();
    }

    // async / cc_: the slot prepared by the sync phase comes first
    if (ac.ctxv().size() > 0 && ac.ctxv()[0].object() != NULL) {
        retVal = Base::getInstance(ac.ctxv()[0].object());
        if (retVal != NULL)
            return result_t();
    }

    if (std::holds_alternative<obj_ptr<Base>>(v)) {
        retVal = std::get<obj_ptr<Base>>(v);
        return result_t();
    }

    return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_UNION_NOT_PREPARED").with_message("the object union was not prepared: this entry requires the synchronous phase.").with_result(result_t::type_mismatch());
}

// RTCSessionDescription|RTCSessionDescriptionInit, RTCIceCandidate|RTCIceCandidateInit:
// the class alternative is used as it is, while the record alternative (the
// plain-object form of the argument, already loaded by the generated argument
// conversion) is handed to the class constructor (`Base::_new` takes the
// record, not the raw JS object). Both alternatives are native pointers, so
// there is no phase split here: the union can travel to the async phase.
template <typename Base, typename Record, typename Variant>
result_t ctor_record_from_union(Variant& v, obj_ptr<Base>& retVal)
{
    return std::visit([&](auto&& value) -> result_t {
        using T = std::decay_t<decltype(value)>;

        if constexpr (std::is_same_v<T, obj_ptr<Base>>) {
            retVal = value;
            return result_t();
        } else if constexpr (std::is_same_v<T, obj_ptr<Record>>)
            return Base::_new(value.get(), retVal);
        else
            return result_t::type_mismatch();
    }, v);
}

// Raw-continuation bridge, same rule as handler_from_union above.
template <typename Base, typename Variant>
result_t ctor_object_from_union(Variant& v, obj_ptr<Base>& retVal, AsyncEvent* ac)
{
    AsyncHandle h(ac);
    return ctor_object_from_union(v, retVal, h);
}

}
