/*
 * Tray.cpp
 *
 *  Created on: Oct 12, 2024
 *      Author: lion
 */

#ifdef _WIN32

#include "object.h"
#include "ifs/gui.h"
#include "Tray.h"
#include "../gui.h"

namespace fibjs {

static int32_t s_uid = 1;

const wchar_t* szWndClassTray = L"fibjs_tray";
#define WM_TRAY_EVENT (WM_USER + 1001)

void on_click_menu(uint32_t id);
HICON LoadPngIcon(const BYTE* pngData, size_t pngSize);

LRESULT CALLBACK WindowProc(HWND hwnd, UINT uMsg, WPARAM wParam, LPARAM lParam)
{
    if (uMsg == WM_TRAY_EVENT) {
        if (lParam == WM_LBUTTONUP) {
            Tray* _tray = reinterpret_cast<Tray*>(GetWindowLongPtr(hwnd, GWLP_USERDATA));
            if (_tray) {
                if (_tray->m_menu_obj) {
                    POINT pt;
                    GetCursorPos(&pt);
                    SetForegroundWindow(hwnd);

                    HMENU menu = (HMENU)_tray->m_menu_obj->create_os_menu();
                    TrackPopupMenu(menu, TPM_RIGHTBUTTON, pt.x, pt.y, 0, hwnd, NULL);
                }
            }
        }
    } else if (uMsg == WM_COMMAND) {
        on_click_menu(wParam);
    }

    return DefWindowProc(hwnd, uMsg, wParam, lParam);
}

result_t Tray::createTray()
{
    static bool s_inited = false;

    HINSTANCE hInstance = GetModuleHandle(NULL);

    if (!s_inited) {
        WNDCLASSW wc = {};
        wc.cbWndExtra = sizeof(void*);
        wc.hbrBackground = (HBRUSH)COLOR_WINDOW;
        wc.hCursor = LoadCursor(NULL, IDC_ARROW);
        wc.hIcon = nullptr;
        wc.hInstance = hInstance;
        wc.lpfnWndProc = WindowProc;
        wc.lpszClassName = szWndClassTray;

        RegisterClassW(&wc);
        s_inited = true;
    }

    HWND hWnd = CreateWindowExW(0, szWndClassTray, L"", 0,
        CW_USEDEFAULT, 0, CW_USEDEFAULT, 0, nullptr, nullptr, hInstance, nullptr);
    if (!hWnd)
        return gui_backend_error("Tray: failed to create the tray window");
    SetWindowLongPtr(hWnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(this));

    NOTIFYICONDATA* nid = new NOTIFYICONDATA();

    nid->cbSize = sizeof(NOTIFYICONDATA);
    nid->hWnd = hWnd;
    nid->uID = s_uid++;
    nid->uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP;
    nid->uCallbackMessage = WM_TRAY_EVENT;
    nid->hIcon = LoadPngIcon(m_icon->data(), m_icon->length());
    wcscpy_s(nid->szTip, L"fibjs");

    if (!Shell_NotifyIcon(NIM_ADD, nid)) {
        delete nid;
        DestroyWindow(hWnd);
        return gui_backend_error("Tray: failed to add the notification area icon");
    }

    m_tray = nid;
    return result_t();
}

result_t Tray::close()
{
    result_t owner_hr = ensure_gui_owner(this);
    if (owner_hr.failed())
        return owner_hr;

    result_t hr = ensure_ready();
    if (hr.failed())
        return hr;

    NOTIFYICONDATA* _tray = (NOTIFYICONDATA*)m_tray;
    SetWindowLongPtr(_tray->hWnd, GWLP_USERDATA, 0);
    Shell_NotifyIcon(NIM_DELETE, _tray);
    DestroyWindow(_tray->hWnd);
    delete _tray;
    m_tray = nullptr;

    release();

    return result_t();
}

} // namespace fibjs

#endif // _WIN32