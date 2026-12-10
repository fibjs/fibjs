/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class WindowBounds;
class Menu_base;
class Buffer_base;

class WebView_base : public EventEmitter_base {
    DECLARE_CLASS(WebView_base);
    EVENT_SUPPORT();

public:
    class GetBoundsType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("x"), GetReturnValue(isolate, x)).Check();
            retVal->Set(context, isolate->NewStringLiteral("y"), GetReturnValue(isolate, y)).Check();
            retVal->Set(context, isolate->NewStringLiteral("width"), GetReturnValue(isolate, width)).Check();
            retVal->Set(context, isolate->NewStringLiteral("height"), GetReturnValue(isolate, height)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, x));
            args.push_back(GetReturnValue(isolate, y));
            args.push_back(GetReturnValue(isolate, width));
            args.push_back(GetReturnValue(isolate, height));
        }

    public:
        double x;
        double y;
        double width;
        double height;
    };

public:
    // WebView_base
    virtual result_t loadUrl(exlib::string url) = 0;
    virtual result_t loadFile(exlib::string file) = 0;
    virtual result_t getUrl(exlib::string& retVal) = 0;
    virtual result_t setHtml(exlib::string html) = 0;
    virtual result_t getHtml(exlib::string& retVal) = 0;
    virtual result_t get_loading(bool& retVal) = 0;
    virtual result_t waitForLoad(exlib::string url) = 0;
    virtual result_t reload() = 0;
    virtual result_t goBack(bool& retVal) = 0;
    virtual result_t goForward(bool& retVal) = 0;
    virtual result_t eval(exlib::string code, Variant& retVal) = 0;
    virtual result_t setTitle(exlib::string title) = 0;
    virtual result_t getTitle(exlib::string& retVal) = 0;
    virtual result_t isVisible(bool& retVal) = 0;
    virtual result_t show() = 0;
    virtual result_t hide() = 0;
    virtual result_t setSize(int32_t width, int32_t height) = 0;
    virtual result_t getSize(std::vector<double>& retVal) = 0;
    virtual result_t setPosition(int32_t left, int32_t top) = 0;
    virtual result_t getPosition(std::vector<double>& retVal) = 0;
    virtual result_t isActived(bool& retVal) = 0;
    virtual result_t active() = 0;
    virtual result_t get_focused(bool& retVal) = 0;
    virtual result_t get_state(exlib::string& retVal) = 0;
    virtual result_t set_state(exlib::string newVal) = 0;
    virtual result_t getBounds(obj_ptr<GetBoundsType>& retVal) = 0;
    virtual result_t setBounds(WindowBounds* bounds) = 0;
    virtual result_t focus(bool& retVal) = 0;
    virtual result_t waitForClose() = 0;
    virtual result_t getMenu(obj_ptr<Menu_base>& retVal) = 0;
    virtual result_t takeScreenshot(bool fullPage, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t close(bool& retVal) = 0;
    virtual result_t destroy() = 0;
    virtual result_t postMessage(exlib::string msg) = 0;
    virtual result_t ref(obj_ptr<WebView_base>& retVal) = 0;
    virtual result_t unref(obj_ptr<WebView_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<WebView_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_loadUrl(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_loadFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getUrl(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setHtml(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getHtml(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_loading(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_waitForLoad(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_reload(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_goBack(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_goForward(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_eval(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setTitle(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getTitle(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isVisible(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_show(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hide(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setPosition(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getPosition(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isActived(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_active(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_focused(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_state(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_state(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getBounds(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setBounds(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_focus(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_waitForClose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getMenu(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_takeScreenshot(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_postMessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onloading(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onloading(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onload(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onload(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onload_failed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onload_failed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onresize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onresize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onfocus(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onfocus(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onblur(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onblur(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose_requested(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose_requested(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onshow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onshow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onhide(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onhide(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onminimize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onminimize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmaximize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmaximize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onrestore(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onrestore(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onenter_fullscreen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onenter_fullscreen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onleave_fullscreen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onleave_fullscreen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/WindowBounds.h"
#include "ifs/Menu.h"
#include "ifs/Buffer.h"
#include "WebView.inl.h"
