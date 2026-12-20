/*
 * WebView.mm
 *
 *  Created on: Sep 22, 2024
 *      Author: lion
 */

#include <exlib/include/osconfig.h>
#ifndef iPhone

#include "object.h"
#include "ifs/fs.h"
#include "ifs/url.h"
#include "ifs/mime.h"
#include "ifs/gui.h"
#include "WebView.h"
#include "Buffer.h"
#include "EventInfo.h"
#include "../gui.h"
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

@class WKWebViewHandler;

@interface WebViewMessageHandler : NSObject <WKScriptMessageHandler, WKURLSchemeHandler>
@property (nonatomic, assign) fibjs::WebView* webView;
@end

@implementation WebViewMessageHandler

- (void)userContentController:(WKUserContentController*)userContentController didReceiveScriptMessage:(WKScriptMessage*)message
{
    if (_webView && !_webView->m_closed && _webView->m_window) {
        if ([message.body isKindOfClass:[NSString class]]) {
            if ([message.name isEqualToString:@"message"]) {
                fibjs::obj_ptr<fibjs::EventInfo> ei = new fibjs::EventInfo(_webView, "message");
                ei->add("data", [message.body UTF8String]);
                _webView->postEvent("message", fibjs::Variant(ei));
            } else if ([message.name isEqualToString:@"command"]) {
                if ([message.body isEqualToString:@"close"])
                    [_webView->m_window performClose:nil];
                else if ([message.body isEqualToString:@"minimize"])
                    _webView->internal_minimize();
                else if ([message.body isEqualToString:@"maximize"])
                    _webView->internal_maximize();
                else if ([message.body isEqualToString:@"drag"])
                    [_webView->m_window performWindowDragWithEvent:[_webView->m_window currentEvent]];
                else {
                    _webView->app_rpc([message.body UTF8String]);
                }
            }
        }
    }
}

- (void)webView:(WKWebView*)webView startURLSchemeTask:(id<WKURLSchemeTask>)urlSchemeTask
{
    NSURLRequest* request = [urlSchemeTask request];
    NSURL* url = [[request URL] retain];

    [(id)urlSchemeTask retain];

    exlib::string fname = [[url path] UTF8String];
    fibjs::async([fname, url, urlSchemeTask]() {
        fibjs::fs_base::Union_readFile_ret var;
        fibjs::result_t hr = fibjs::fs_base::cc_readFile(fname, "", var, fibjs::Isolate::main());

        if (hr.ok()) {
            fibjs::async([fname, url, urlSchemeTask, var]() {
                fibjs::Buffer* _buf = (fibjs::Buffer*)std::get<fibjs::obj_ptr<fibjs::Buffer_base>>(var).operator->();
                NSData* data = _buf ? [NSData dataWithBytes:_buf->data() length:_buf->length()] : [NSData data];

                exlib::string mtype;
                fibjs::mime_base::getType(fname, mtype);

                @try {
                    NSURLResponse* response = [[NSURLResponse alloc] initWithURL:url
                                                                        MIMEType:[NSString stringWithUTF8String:mtype.c_str()]
                                                           expectedContentLength:[data length]
                                                                textEncodingName:nil];

                    [urlSchemeTask didReceiveResponse:response];
                    [urlSchemeTask didReceiveData:data];
                    [urlSchemeTask didFinish];
                } @catch (NSException* exception) {
                }

                [url release];
                [(id)urlSchemeTask release];
            },
                fibjs::result_t::guiloop());
        } else {
            fibjs::async([fname, url, urlSchemeTask]() {
                NSString* errorHTML = [NSString stringWithFormat:@"<html><body><h1>Error</h1><p>File not found at path:<br>%@</p></body></html>",
                                                [NSString stringWithUTF8String:fname.c_str()]];
                NSData* data = [errorHTML dataUsingEncoding:NSUTF8StringEncoding];

                @try {
                    NSURLResponse* response = [[NSURLResponse alloc] initWithURL:[NSURL URLWithString:@""]
                                                                        MIMEType:@"text/html"
                                                           expectedContentLength:[data length]
                                                                textEncodingName:@"UTF-8"];
                    [urlSchemeTask didReceiveResponse:response];
                    [urlSchemeTask didReceiveData:data];
                    [urlSchemeTask didFinish];
                } @catch (NSException* exception) {
                }

                [url release];
                [(id)urlSchemeTask release];
            },
                fibjs::result_t::guiloop());
        }
    });
}

- (void)webView:(WKWebView*)webView stopURLSchemeTask:(id<WKURLSchemeTask>)urlSchemeTask
{
}

@end

@interface WKWebViewHandler : WKWebView <WKNavigationDelegate>
@property (nonatomic, assign) fibjs::WebView* webView;
@property (nonatomic, strong) WebViewMessageHandler* messageHandler;
- (void)removeFromSuperview;
@end

@implementation WKWebViewHandler

- (void)removeFromSuperview
{
    _webView = nil;
    [super removeFromSuperview];
}

- (void)observeValueForKeyPath:(NSString*)keyPath ofObject:(id)object change:(NSDictionary<NSKeyValueChangeKey, id>*)change context:(void*)context
{
    if (_webView && !_webView->m_closed && _webView->m_window) {
        if ([keyPath isEqualToString:@"title"] && object == _webView->m_webview) {
            NSString* newTitle = change[NSKeyValueChangeNewKey];
            [_webView->m_window setTitle:newTitle];
        }
    }
}

- (void)webView:(WKWebView*)webView didStartProvisionalNavigation:(WKNavigation*)navigation
{
    if (_webView && !_webView->m_closed && _webView->m_window) {
        exlib::string url = [[[webView URL] absoluteString] UTF8String];
        _webView->postLoading(url.empty() ? "" : url);
    }
}

- (void)webView:(WKWebView*)webView didFinishNavigation:(WKNavigation*)navigation
{
    if (_webView && !_webView->m_closed && _webView->m_window) {
        exlib::string url = [[[webView URL] absoluteString] UTF8String];
        _webView->postLoad(url);
    }
}

- (void)webView:(WKWebView*)webView didFailProvisionalNavigation:(WKNavigation*)navigation withError:(NSError*)error
{
    if (!_webView || _webView->m_closed || !_webView->m_window)
        return;

    // A navigation replaced by a newer one is not a failure of the window.
    if (error.code == NSURLErrorCancelled)
        return;

    // webView.URL still points at the previous document, so let postLoad use
    // the URL the navigation was started with.
    _webView->postLoad("",
        fibjs::result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(fibjs::errtype::kError)
            .with_code("ERR_GUI_LOAD_FAILED")
            .with_message([[error localizedDescription] UTF8String]),
        [[error localizedDescription] UTF8String]);
}

- (void)webView:(WKWebView*)webView didFailNavigation:(WKNavigation*)navigation withError:(NSError*)error
{
    if (!_webView || _webView->m_closed || !_webView->m_window)
        return;

    if (error.code == NSURLErrorCancelled)
        return;

    _webView->postLoad("",
        fibjs::result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(fibjs::errtype::kError)
            .with_code("ERR_GUI_LOAD_FAILED")
            .with_message([[error localizedDescription] UTF8String]),
        [[error localizedDescription] UTF8String]);
}

@end

namespace fibjs {

static NSString* s_bridge_code
    = @"window.app = (function(){"
       "    function postRequest(req) { window.webkit.messageHandlers.command.postMessage(JSON.stringify(req)); }"
       "    const pending = {};"
       "    function generateId() {"
       "        while(true) { const id = Math.random().toString(36).substring(2); if(!pending[id]) return id; }"
       "    }"
       "    function wrap(m, fn) {"
       "        return new Proxy(fn, {"
       "            get: function(target, prop) {"
       "                const method = m === '' ? prop : m + '.' + prop;"
       "                return wrap(method, function(...params) { return new Promise((resolve, reject) => {"
       "                    const id = generateId(); pending[id] = {resolve, reject};"
       "                    postRequest({id, method, params});"
       "                });});"
       "            },"
       "            set: function(target, method, value) { throw new Error('not allowed'); }"
       "        });"
       "    }"
       "    return wrap('', function(res) {"
       "        const p = pending[res.id];"
       "        if (p) {"
       "            delete pending[res.id];"
       "            if (res.error) { p.reject(new Error(res.error)); } else { p.resolve(res.result); }"
       "        }"
       "    });"
       "})();"
       "window.postMessage = function(message) { window.webkit.messageHandlers.message.postMessage(message); };"
       "window.close = function() { window.webkit.messageHandlers.command.postMessage('close'); };"
       "window.minimize = function() { window.webkit.messageHandlers.command.postMessage('minimize'); };"
       "window.maximize = function() { window.webkit.messageHandlers.command.postMessage('maximize'); };"
       "window.drag = function() { window.webkit.messageHandlers.command.postMessage('drag'); };";

std::string readSafariVersion()
{
    CFURLRef appURL = CFURLCreateWithString(kCFAllocatorDefault, CFSTR("/Applications/Safari.app"), NULL);
    if (appURL) {
        CFDictionaryRef infoDict = CFBundleCopyInfoDictionaryForURL(appURL);
        if (infoDict) {
            CFStringRef versionString = (CFStringRef)CFDictionaryGetValue(infoDict, CFSTR("CFBundleShortVersionString"));
            if (versionString) {
                NSString* version = (__bridge NSString*)versionString;
                CFRelease(infoDict);
                CFRelease(appURL);

                return "Version/" + std::string([version UTF8String]) + " Safari/605.1.15";
            }
            CFRelease(infoDict);
        }
        CFRelease(appURL);
    }

    return "Version/17.0 Safari/605.1.15";
}

static WKProcessPool* globalProcessPool = [[WKProcessPool alloc] init];
result_t WebView::createWebView()
{
    NSWindow* window = [[NSWindow alloc] initWithContentRect:CGRectZero
                                                   styleMask:(NSWindowStyleMaskTitled
                                                                 | NSWindowStyleMaskClosable
                                                                 | NSWindowStyleMaskResizable
                                                                 | NSWindowStyleMaskMiniaturizable)
                                                     backing:NSBackingStoreBuffered
                                                       defer:NO];
    m_window = window;

    WKWebViewConfiguration* configuration = [[WKWebViewConfiguration alloc] init];
    configuration.processPool = globalProcessPool;

    // Create message handler
    WebViewMessageHandler* messageHandler = [[WebViewMessageHandler alloc] init];
    messageHandler.webView = this;

    WKUserContentController* userContentController = [[WKUserContentController alloc] init];
    [userContentController addScriptMessageHandler:messageHandler name:@"message"];
    [userContentController addScriptMessageHandler:messageHandler name:@"command"];

    WKUserScript* userScript = [[WKUserScript alloc] initWithSource:s_bridge_code
                                                      injectionTime:WKUserScriptInjectionTimeAtDocumentStart
                                                   forMainFrameOnly:NO];
    [userContentController addUserScript:userScript];

    configuration.userContentController = userContentController;
    
    // Set URL scheme handler before creating the webView
    [configuration setURLSchemeHandler:messageHandler forURLScheme:@"fs"];

    if (m_options->devtools.value()) {
        WKPreferences* preferences = [[WKPreferences alloc] init];
        [preferences setValue:@YES forKey:@"developerExtrasEnabled"];
        configuration.preferences = preferences;
    }

    static std::string safariVersion = readSafariVersion();
    configuration.applicationNameForUserAgent = [NSString stringWithUTF8String:safariVersion.c_str()];

    // Create webView with the properly configured configuration
    WKWebViewHandler* webView = [[WKWebViewHandler alloc] initWithFrame:CGRectZero configuration:configuration];
    webView.webView = this;
    webView.messageHandler = messageHandler;
    m_webview = webView;
    [webView setAutoresizingMask:(NSViewWidthSizable | NSViewHeightSizable)];

    [webView addObserver:webView forKeyPath:@"title" options:NSKeyValueObservingOptionNew context:nil];
    [webView setNavigationDelegate:webView];

    [window.contentView addSubview:webView];

    exlib::string url;
    if (m_options->url.has_value())
        url = m_options->url.value();
    else if (m_options->file.has_value()) {
        obj_ptr<UrlObject_base> u;
        result_t hr = url_base::pathToFileURL(m_options->file.value(), nullptr, u);
        if (hr.failed())
            return hr;

        u->get_href(url);
        url = "fs:" + url.substr(5);
    } else
        url = "about:blank";

    NSURL* nsurl = [NSURL URLWithString:[NSString stringWithUTF8String:url.c_str()]];
    NSURLRequest* request = [NSURLRequest requestWithURL:nsurl];

    begin_load();
    [m_webview loadRequest:request];

    config();

    return result_t();
}

void WebView::detach_platform()
{
    if (m_webview) {
        WKWebViewHandler* webView = (WKWebViewHandler*)m_webview;
        WebViewMessageHandler* messageHandler = webView.messageHandler;
        if (messageHandler)
            messageHandler.webView = nil;

        @try {
            [webView removeObserver:webView forKeyPath:@"title"];
        } @catch (NSException* exception) {
        }

        [webView setNavigationDelegate:nil];
        [webView stopLoading];
        [webView removeFromSuperview];

        if (messageHandler) {
            WKUserContentController* controller = webView.configuration.userContentController;
            if (controller) {
                [controller removeScriptMessageHandlerForName:@"message"];
                [controller removeScriptMessageHandlerForName:@"command"];
            }
            webView.messageHandler = nil;
        }
    }

    if (m_window) {
        NSWindow* window = (NSWindow*)m_window;
        [window setDelegate:nil];
        objc_setAssociatedObject(window, "webview", nil, OBJC_ASSOCIATION_ASSIGN);
    }
}

void WebView::destroy_platform()
{
    detach_platform();

    if (m_webview) {
        [(id)m_webview release];
    }

    if (m_window) {
        NSWindow* window = (NSWindow*)m_window;
        [window orderOut:nil];
        [window close];
    }
}

}

#endif
