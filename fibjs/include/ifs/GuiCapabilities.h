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
#include <boost/preprocessor.hpp>

namespace fibjs {

class GuiCapabilities_window : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("position"), GetReturnValue(isolate, position)).Check();
        retVal->Set(context, isolate->NewStringLiteral("focusRequest"), GetReturnValue(isolate, focusRequest)).Check();
        retVal->Set(context, isolate->NewStringLiteral("state"), GetReturnValue(isolate, state)).Check();
        retVal->Set(context, isolate->NewStringLiteral("alwaysOnTop"), GetReturnValue(isolate, alwaysOnTop)).Check();
        retVal->Set(context, isolate->NewStringLiteral("transparency"), GetReturnValue(isolate, transparency)).Check();
        retVal->Set(context, isolate->NewStringLiteral("clientFrame"), GetReturnValue(isolate, clientFrame)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, position));
        args.push_back(GetReturnValue(isolate, focusRequest));
        args.push_back(GetReturnValue(isolate, state));
        args.push_back(GetReturnValue(isolate, alwaysOnTop));
        args.push_back(GetReturnValue(isolate, transparency));
        args.push_back(GetReturnValue(isolate, clientFrame));
    }

public:

public:
    bool position{};
    bool focusRequest{};
    bool state{};
    bool alwaysOnTop{};
    bool transparency{};
    bool clientFrame{};
};

class GuiCapabilities_webview : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("screenshot"), GetReturnValue(isolate, screenshot)).Check();
        retVal->Set(context, isolate->NewStringLiteral("devTools"), GetReturnValue(isolate, devTools)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, screenshot));
        args.push_back(GetReturnValue(isolate, devTools));
    }

public:

public:
    bool screenshot{};
    bool devTools{};
};

class GuiCapabilities_tray : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("title"), GetReturnValue(isolate, title)).Check();
        retVal->Set(context, isolate->NewStringLiteral("tooltip"), GetReturnValue(isolate, tooltip)).Check();
        retVal->Set(context, isolate->NewStringLiteral("click"), GetReturnValue(isolate, click)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, title));
        args.push_back(GetReturnValue(isolate, tooltip));
        args.push_back(GetReturnValue(isolate, click));
    }

public:

public:
    bool title{};
    bool tooltip{};
    bool click{};
};

class GuiCapabilities_dialog : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("parent"), GetReturnValue(isolate, parent)).Check();
        retVal->Set(context, isolate->NewStringLiteral("sheet"), GetReturnValue(isolate, sheet)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, parent));
        args.push_back(GetReturnValue(isolate, sheet));
    }

public:

public:
    bool parent{};
    bool sheet{};
};

class GuiCapabilities_menu : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("mutable"), GetReturnValue(isolate, mutable_)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, mutable_));
    }

public:

public:
    bool mutable_{};
};

class GuiCapabilities : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("platform"), GetReturnValue(isolate, platform)).Check();
        retVal->Set(context, isolate->NewStringLiteral("session"), GetReturnValue(isolate, session)).Check();
        retVal->Set(context, isolate->NewStringLiteral("window"), GetReturnValue(isolate, window)).Check();
        retVal->Set(context, isolate->NewStringLiteral("webview"), GetReturnValue(isolate, webview)).Check();
        retVal->Set(context, isolate->NewStringLiteral("tray"), GetReturnValue(isolate, tray)).Check();
        retVal->Set(context, isolate->NewStringLiteral("dialog"), GetReturnValue(isolate, dialog)).Check();
        retVal->Set(context, isolate->NewStringLiteral("menu"), GetReturnValue(isolate, menu)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, platform));
        args.push_back(GetReturnValue(isolate, session));
        args.push_back(GetReturnValue(isolate, window));
        args.push_back(GetReturnValue(isolate, webview));
        args.push_back(GetReturnValue(isolate, tray));
        args.push_back(GetReturnValue(isolate, dialog));
        args.push_back(GetReturnValue(isolate, menu));
    }

public:

public:
    exlib::string platform{};
    std::variant<exlib::string, std::nullptr_t> session{std::nullptr_t{}};
    obj_ptr<GuiCapabilities_window> window{};
    obj_ptr<GuiCapabilities_webview> webview{};
    obj_ptr<GuiCapabilities_tray> tray{};
    obj_ptr<GuiCapabilities_dialog> dialog{};
    obj_ptr<GuiCapabilities_menu> menu{};
};
}
