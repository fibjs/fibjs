/*
 * WebView.cpp
 *
 *  Created on: Sep 22, 2024
 *      Author: lion
 */

#ifdef _WIN32

#include <uv/include/uv.h>
#include <windows.h>
#include <wrl.h>
#include <shlwapi.h>
#include <shlobj.h>
#include <commctrl.h>
#include "loader/WebView2.h"
#include "loader/WebView2EnvironmentOptions.h"

#include "object.h"
#include "ifs/gui.h"
#include "ifs/fs.h"
#include "ifs/encoding.h"
#include "ifs/mime.h"
#include "utf8.h"
#include "WebView.h"
#include "EventInfo.h"
#include "Buffer.h"
#include "../gui.h"
#include <vector>

namespace fibjs {

ICoreWebView2Environment* g_env = nullptr;
extern const wchar_t* szWndClassMain;
LRESULT CALLBACK mySubClassProc(HWND hWnd, UINT uMsg, WPARAM wParam, LPARAM lParam, UINT_PTR uIdSubclass, DWORD_PTR dwRefData);

static const wchar_t* s_bridge_code
    = L"window.app = (function(){"
      "    function postRequest(req) { window.chrome.webview.postMessage(req); }"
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
      "window.postMessage = function(message) { window.chrome.webview.postMessage(message); };"
      "window.close = function() { window.chrome.webview.postMessage({type:'close'}); };"
      "window.minimize = function() { window.chrome.webview.postMessage({type:'minimize'}); };"
      "window.maximize = function() { window.chrome.webview.postMessage({type:'maximize'}); };"
      "window.drag = function() { window.chrome.webview.postMessage({type:'drag'}); };";

exlib::string fs_url_to_path(const exlib::string& url)
{
    obj_ptr<UrlObject_base> u;

    result_t hr = url_base::parse("file:" + url.substr(3), false, false, u);
    if (hr.failed())
        return "";

    exlib::string path;
    url_base::fileURLToPath(u, nullptr, path);

    return path;
}

std::wstring GetUserDataFolderPath()
{
    wchar_t path[MAX_PATH];
    if (SUCCEEDED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, path))) {
        return std::wstring(path) + L"\\.fibjs";
    }
    return L"";
}

Microsoft::WRL::ComPtr<CoreWebView2EnvironmentOptions> GetWebView2Options()
{
    auto options = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
    Microsoft::WRL::ComPtr<ICoreWebView2EnvironmentOptions4> options4;
    if (SUCCEEDED(options.As(&options4))) {
        auto scheme = Microsoft::WRL::Make<CoreWebView2CustomSchemeRegistration>(L"fs");
        const wchar_t* everything = L"*";
        scheme->SetAllowedOrigins(1, &everything);
        scheme->put_TreatAsSecure(TRUE);
        scheme->put_HasAuthorityComponent(TRUE);

        std::vector<ICoreWebView2CustomSchemeRegistration*> registrations;
        registrations.push_back(scheme.Get());
        options4->SetCustomSchemeRegistrations(registrations.size(),
            registrations.data());
    }
    return options;
}

static result_t hresult_error(HRESULT hr, const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kError)
        .with_code("ERR_GUI_ERROR")
        .with_format("%s (0x%08X)", message, (uint32_t)hr);
}

static std::vector<obj_ptr<WebView>> s_pending_env_views;
static result_t s_env_result;
static bool s_env_creating = false;
static bool s_env_failed = false;

static result_t request_webview_environment()
{
    if (g_env)
        return result_t();
    if (s_env_failed)
        return s_env_result;
    if (s_env_creating)
        return result_t();

    s_env_creating = true;
    std::wstring userDataFolder = GetUserDataFolderPath();
    auto options = GetWebView2Options();
    HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(nullptr, userDataFolder.c_str(), options.Get(),
        Microsoft::WRL::Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
            [](HRESULT result, ICoreWebView2Environment* env) -> HRESULT {
                s_env_creating = false;
                std::vector<obj_ptr<WebView>> pending;
                pending.swap(s_pending_env_views);

                if (FAILED(result) || !env) {
                    s_env_failed = true;
                    s_env_result = hresult_error(FAILED(result) ? result : E_FAIL,
                        "WebView: failed to create the WebView2 environment");
                    for (auto& view : pending)
                        view->finish_open(s_env_result);
                    return S_OK;
                }

                g_env = env;
                g_env->AddRef();

                for (auto& view : pending) {
                    result_t vhr = view->begin_controller_creation();
                    if (vhr.failed())
                        view->finish_open(vhr);
                }
                return S_OK;
            })
            .Get());
    if (FAILED(hr)) {
        s_env_creating = false;
        s_env_failed = true;
        s_env_result = hresult_error(hr, "WebView: failed to create the WebView2 environment");
        return s_env_result;
    }
    return result_t();
}

result_t WebView::createWebView()
{
    if (!g_env) {
        if (s_env_failed)
            return s_env_result;

        result_t hr = request_webview_environment();
        if (hr.failed())
            return hr;
        if (s_env_failed)
            return s_env_result;

        if (!g_env) {
            obj_ptr<WebView> self = this;
            s_pending_env_views.push_back(self);
            return result_t();
        }
    }

    return begin_controller_creation();
}

result_t WebView::begin_controller_creation()
{
    if (!g_env)
        return gui_backend_error("WebView: the WebView2 environment is not ready");

    HINSTANCE hInstance = GetModuleHandle(NULL);
    m_window = CreateWindowExW(0, szWndClassMain, L"",
        WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT, CW_USEDEFAULT, CW_USEDEFAULT,
        nullptr, nullptr, hInstance, nullptr);
    if (!m_window)
        return gui_backend_error("WebView: failed to create the native window");

    obj_ptr<WebView> self = this;
    HRESULT hr = g_env->CreateCoreWebView2Controller((HWND)m_window,
        Microsoft::WRL::Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
            [this, self](HRESULT result, ICoreWebView2Controller* controller) -> HRESULT {
                if (FAILED(result) || !controller || self->m_closed) {
                    if (self->m_closed)
                        finish_open(result_t::make(CALL_E_INVALID_CALL)
                                         .with_type_name(errtype::kError)
                                         .with_code("ERR_GUI_CLOSED")
                                         .with_message("WebView: webview is closed"));
                    else
                        finish_open(hresult_error(FAILED(result) ? result : E_FAIL,
                            "WebView: failed to create the WebView2 controller"));
                    return S_OK;
                }

                RECT bounds;
                GetClientRect((HWND)m_window, &bounds);
                controller->put_Bounds(bounds);

                SetWindowLongPtr((HWND)m_window, 0, (LONG_PTR)controller);
                controller->AddRef();

                ICoreWebView2* webView = nullptr;
                controller->get_CoreWebView2(&webView);

                controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);

                if (!m_options->devtools.value()) {
                    ICoreWebView2Settings* settings = nullptr;
                    webView->get_Settings(&settings);
                    settings->put_AreDevToolsEnabled(FALSE);
                    settings->Release();
                }

                webView->add_WebMessageReceived(
                    Microsoft::WRL::Callback<ICoreWebView2WebMessageReceivedEventHandler>(
                        [this, self](ICoreWebView2* sender, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                            if (self->m_closed || !self->m_window)
                                return S_OK;

                            LPWSTR message = nullptr;
                            HRESULT hr = args->TryGetWebMessageAsString(&message);
                            if (SUCCEEDED(hr)) {
                                exlib::string receivedMessage = utf16to8String((const char16_t*)message);
                                CoTaskMemFree(message);

                                fibjs::obj_ptr<fibjs::EventInfo> ei = new fibjs::EventInfo(this, "message");
                                ei->add("data", receivedMessage.c_str());
                                postEvent("message", Variant(ei));
                            } else {
                                hr = args->get_WebMessageAsJson(&message);
                                if (SUCCEEDED(hr)) {
                                    if (!qstrcmp(message, LR"({"type":"close"})"))
                                        internal_close();
                                    else if (!qstrcmp(message, LR"({"type":"minimize"})"))
                                        internal_minimize();
                                    else if (!qstrcmp(message, LR"({"type":"maximize"})"))
                                        internal_maximize();
                                    else if (!qstrcmp(message, LR"({"type":"drag"})")) {
                                        ReleaseCapture();
                                        PostMessage((HWND)m_window, WM_NCLBUTTONDOWN, HTCAPTION, 0);
                                    } else
                                        app_rpc(utf16to8String((const char16_t*)message));

                                    CoTaskMemFree(message);
                                }
                            }
                            return S_OK;
                        })
                        .Get(),
                    nullptr);

                webView->add_DocumentTitleChanged(
                    Microsoft::WRL::Callback<ICoreWebView2DocumentTitleChangedEventHandler>(
                        [this, self](ICoreWebView2* sender, IUnknown* args) -> HRESULT {
                            if (self->m_closed || !self->m_window)
                                return S_OK;

                            LPWSTR title = nullptr;
                            HRESULT hr = sender->get_DocumentTitle(&title);
                            if (SUCCEEDED(hr)) {
                                SetWindowTextW((HWND)m_window, title);
                                CoTaskMemFree(title);
                            }
                            return S_OK;
                        })
                        .Get(),
                    nullptr);

                webView->add_NavigationStarting(
                    Microsoft::WRL::Callback<ICoreWebView2NavigationStartingEventHandler>(
                        [this, self](ICoreWebView2* sender, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT {
                            if (self->m_closed || !self->m_window)
                                return S_OK;

                            LPWSTR uri = nullptr;
                            args->get_Uri(&uri);
                            exlib::string surl = uri ? utf16to8String((const char16_t*)uri) : "";
                            CoTaskMemFree(uri);

                            postLoading(surl);

                            return S_OK;
                        })
                        .Get(),
                    nullptr);

                webView->add_ContentLoading(
                    Microsoft::WRL::Callback<ICoreWebView2ContentLoadingEventHandler>(
                        [this, self](ICoreWebView2* sender, IUnknown* args) -> HRESULT {
                            if (self->m_closed || !self->m_window)
                                return S_OK;

                            sender->ExecuteScript(s_bridge_code, nullptr);

                            m_webview = sender;
                            finish_open(result_t());

                            return S_OK;
                        })
                        .Get(),
                    nullptr);

                webView->add_NavigationCompleted(
                    Microsoft::WRL::Callback<ICoreWebView2NavigationCompletedEventHandler>(
                        [this, self](ICoreWebView2* sender, ICoreWebView2NavigationCompletedEventArgs* args) -> HRESULT {
                            if (self->m_closed || !self->m_window)
                                return S_OK;

                            LPWSTR uri = nullptr;
                            sender->get_Source(&uri);
                            exlib::string surl = uri ? utf16to8String((const char16_t*)uri) : "";
                            CoTaskMemFree(uri);

                            BOOL success = TRUE;
                            args->get_IsSuccess(&success);

                            if (success) {
                                postLoad(surl);
                            } else {
                                COREWEBVIEW2_WEB_ERROR_STATUS status = COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN;
                                args->get_WebErrorStatus(&status);
                                exlib::string message = "navigation failed (" + std::to_string((int)status) + ")";

                                // The source still points at the previous
                                // document; postLoad falls back to the URL the
                                // navigation was started with.
                                postLoad("",
                                    result_t::make(CALL_E_INVALID_DATA)
                                        .with_type_name(errtype::kError)
                                        .with_code("ERR_GUI_LOAD_FAILED")
                                        .with_message(message),
                                    message);
                            }

                            return S_OK;
                        })
                        .Get(),
                    nullptr);

                webView->add_WebResourceRequested(
                    Microsoft::WRL::Callback<ICoreWebView2WebResourceRequestedEventHandler>(
                        [](ICoreWebView2* sender, ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT {
                            Microsoft::WRL::ComPtr<ICoreWebView2WebResourceRequest> request;
                            args->get_Request(&request);

                            LPWSTR uri = nullptr;
                            request->get_Uri(&uri);
                            exlib::string url = utf16to8String((const char16_t*)uri);
                            CoTaskMemFree(uri);

                            ICoreWebView2Deferral* deferral;
                            args->GetDeferral(&deferral);

                            args->AddRef();
                            async([url, args, deferral]() {
                                exlib::string fname = fs_url_to_path(url);
                                fs_base::Union_readFile_ret var;
                                result_t hr = fs_base::cc_readFile(fname, "", var, Isolate::main());

                                if (hr.ok()) {
                                    async([fname, args, deferral, var]() {
                                        Buffer* _buf = (Buffer*)std::get<obj_ptr<Buffer_base>>(var).operator->();

                                        Microsoft::WRL::ComPtr<IStream> responseStream;
                                        responseStream = _buf ? SHCreateMemStream(_buf->data(), _buf->length())
                                                              : SHCreateMemStream((const BYTE*)"", 0);

                                        exlib::string mtype;
                                        mime_base::getType(fname, mtype);

                                        mtype = "Content-Type: " + mtype;
                                        exlib::wstring wmtype = utf8to16String(mtype);

                                        Microsoft::WRL::ComPtr<ICoreWebView2WebResourceResponse> response;
                                        g_env->CreateWebResourceResponse(
                                            responseStream.Get(), 200, L"OK", (LPCWSTR)wmtype.c_str(), &response);

                                        args->put_Response(response.Get());
                                        deferral->Complete();

                                        args->Release();
                                        deferral->Release();
                                    },
                                        result_t::guiloop());
                                } else {
                                    async([fname, args, deferral]() {
                                        exlib::string page = "<html><body><h1>Error</h1><p>File not found at path:<br>" + fname + "</p></body></html>";
                                        Microsoft::WRL::ComPtr<IStream> responseStream;
                                        responseStream = SHCreateMemStream((const BYTE*)page.c_str(), page.length());

                                        Microsoft::WRL::ComPtr<ICoreWebView2WebResourceResponse> response;
                                        g_env->CreateWebResourceResponse(
                                            responseStream.Get(), 404, L"Not Found", L"Content-Type: text/html", &response);

                                        args->put_Response(response.Get());
                                        deferral->Complete();

                                        args->Release();
                                        deferral->Release();
                                    },
                                        result_t::guiloop());
                                }
                            });

                            return S_OK;
                        })
                        .Get(),
                    nullptr);

                webView->AddWebResourceRequestedFilter(L"fs:*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);

                exlib::string url;
                if (m_options->url.has_value())
                    url = m_options->url.value();
                else if (m_options->file.has_value()) {
                    obj_ptr<UrlObject_base> u;
                    result_t hr = url_base::pathToFileURL(m_options->file.value(), nullptr, u);
                    if (hr.failed()) {
                        finish_open(hr);
                        return E_FAIL;
                    }

                    u->get_href(url);
                    url = "fs:" + url.substr(5);
                } else
                    url = "about:blank";

                exlib::wstring wurl = utf8to16String(url);
                begin_load();
                webView->Navigate((LPCWSTR)wurl.c_str());

                return S_OK;
            })
            .Get());
    if (FAILED(hr))
        return hresult_error(hr, "WebView: failed to create the WebView2 controller");

    config();

    return result_t();
}

void WebView::detach_platform()
{
    if (m_window)
        RemoveWindowSubclass((HWND)m_window, mySubClassProc, 1);
}

void WebView::destroy_platform()
{
    if (m_window) {
        HWND hwnd = (HWND)m_window;
        ICoreWebView2Controller* controller = (ICoreWebView2Controller*)GetWindowLongPtr(hwnd, 0);
        if (controller) {
            SetWindowLongPtr(hwnd, 0, 0);
            controller->Close();
            controller->Release();
        }
        RemoveWindowSubclass(hwnd, mySubClassProc, 1);
        DestroyWindow(hwnd);
    }
    m_window = nullptr;
    m_webview = nullptr;
}

}

#endif