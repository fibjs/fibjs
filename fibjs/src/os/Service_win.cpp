/*
 * Service_win.cpp
 *
 *  Created on: Oct 15, 2016
 *      Author: lion
 */

#ifdef _WIN32

#include "object.h"
#include "Service.h"
#include "Fiber.h"
#include "utf8.h"

namespace fibjs {

result_t Service_base::_new(exlib::string name, v8::Local<v8::Function> worker,
    EventMap& event, obj_ptr<Service_base>& retVal,
    v8::Local<v8::Object> This)
{
    v8::Local<v8::Object> r;
    obj_ptr<Service> srv = new Service(name);
    srv->wrap(This);

    srv->SetPrivate("worker", worker);
    srv->on(event, r);

    retVal = srv;

    return result_t();
}

result_t Service_base::install(exlib::string name, exlib::string cmd, exlib::string displayName, exlib::string description)
{
    SC_HANDLE schService;
    SC_HANDLE schSCManager;

    schSCManager = OpenSCManager(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!schSCManager)
        return result_t::from_system(LastError());

    schService = CreateServiceW(schSCManager, UTF8_W(name), UTF8_W(displayName),
        SERVICE_ALL_ACCESS, SERVICE_WIN32_OWN_PROCESS,
        SERVICE_AUTO_START, SERVICE_ERROR_NORMAL,
        UTF8_W(cmd), NULL, NULL, NULL, NULL, NULL);
    if (!schService) {
        CloseServiceHandle(schSCManager);
        return result_t::from_system(LastError());
    }

    exlib::wstring wdescription = utf8to16String(description);
    SERVICE_DESCRIPTIONW sd = { 0 };
    sd.lpDescription = (LPWSTR)wdescription.c_str();

    ChangeServiceConfig2W(schService, SERVICE_CONFIG_DESCRIPTION, &sd);

    CloseServiceHandle(schService);
    CloseServiceHandle(schSCManager);

    return result_t();
}

result_t Service_base::remove(exlib::string name)
{
    SC_HANDLE schService;
    SC_HANDLE schSCManager;

    schSCManager = OpenSCManager(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!schSCManager)
        return result_t::from_system(LastError());

    schService = OpenServiceW(schSCManager, UTF8_W(name), SERVICE_ALL_ACCESS);
    if (!schService) {
        CloseServiceHandle(schSCManager);
        return result_t::from_system(LastError());
    }

    DeleteService(schService);

    CloseServiceHandle(schService);
    CloseServiceHandle(schSCManager);

    return result_t();
}

result_t Service_base::start(exlib::string name)
{
    SC_HANDLE schService;
    SC_HANDLE schSCManager;

    schSCManager = OpenSCManager(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!schSCManager)
        return result_t::from_system(LastError());

    schService = OpenServiceW(schSCManager, UTF8_W(name), SERVICE_ALL_ACCESS);
    if (!schService) {
        CloseServiceHandle(schSCManager);
        return result_t::from_system(LastError());
    }

    StartService(schService, 0, NULL);

    CloseServiceHandle(schService);
    CloseServiceHandle(schSCManager);

    return result_t();
}

result_t Service_base::stop(exlib::string name)
{
    SC_HANDLE schService;
    SC_HANDLE schSCManager;
    SERVICE_STATUS ssStatus;

    schSCManager = OpenSCManager(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!schSCManager)
        return result_t::from_system(LastError());

    schService = OpenServiceW(schSCManager, UTF8_W(name), SERVICE_ALL_ACCESS);
    if (!schService) {
        CloseServiceHandle(schSCManager);
        return result_t::from_system(LastError());
    }

    if (ControlService(schService, SERVICE_CONTROL_STOP, &ssStatus)) {
        Sleep(1);

        while (QueryServiceStatus(schService, &ssStatus)) {
            if (ssStatus.dwCurrentState != SERVICE_STOPPED)
                Sleep(1);
            else
                break;
        }
    }

    CloseServiceHandle(schService);
    CloseServiceHandle(schSCManager);

    return result_t();
}

result_t Service_base::restart(exlib::string name)
{
    result_t hr;

    hr = stop(name);
    if (hr.failed())
        return hr;

    return start(name);
}

result_t Service_base::isInstalled(exlib::string name, bool& retVal)
{
    SC_HANDLE schService;
    SC_HANDLE schSCManager;

    retVal = false;

    schSCManager = OpenSCManager(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!schSCManager)
        return result_t::from_system(LastError());

    schService = OpenServiceW(schSCManager, UTF8_W(name), SERVICE_ALL_ACCESS);
    if (schService) {
        retVal = true;
        CloseServiceHandle(schService);
    }
    CloseServiceHandle(schSCManager);

    return result_t();
}

result_t Service_base::isRunning(exlib::string name, bool& retVal)
{
    SC_HANDLE schService;
    SC_HANDLE schSCManager;
    SERVICE_STATUS ssStatus;

    retVal = false;

    schSCManager = OpenSCManager(NULL, NULL, SC_MANAGER_ALL_ACCESS);
    if (!schSCManager)
        return result_t::from_system(LastError());

    schService = OpenServiceW(schSCManager, UTF8_W(name), SERVICE_ALL_ACCESS);
    if (schService) {
        if (QueryServiceStatus(schService, &ssStatus) && ssStatus.dwCurrentState == SERVICE_RUNNING)
            retVal = TRUE;

        CloseServiceHandle(schService);
    }
    CloseServiceHandle(schSCManager);

    return result_t();
}

void WINAPI service_main(DWORD dwArgc, LPWSTR* lpszArgv);
static exlib::atomic_ptr<Service> s_srv;
static Isolate* s_isolate;
static SERVICE_STATUS_HANDLE s_hSStat;
static SERVICE_STATUS s_ssStatus;
static SERVICE_TABLE_ENTRYW s_dispatchTable[] = {
    { NULL, service_main },
    { NULL, NULL }
};

void ReportStatusToSCMgr(DWORD dwCurrentState, DWORD dwWin32ExitCode, DWORD dwWaitHint)
{
    static DWORD dwCheckPoint = 1;
    BOOL fResult = TRUE;

    if (dwCurrentState == SERVICE_START_PENDING)
        s_ssStatus.dwControlsAccepted = 0;
    else
        s_ssStatus.dwControlsAccepted = SERVICE_ACCEPT_STOP | SERVICE_ACCEPT_PAUSE_CONTINUE;

    s_ssStatus.dwServiceType = SERVICE_WIN32_OWN_PROCESS;
    s_ssStatus.dwCurrentState = dwCurrentState;
    s_ssStatus.dwWin32ExitCode = dwWin32ExitCode;
    s_ssStatus.dwWaitHint = dwWaitHint;

    if ((dwCurrentState == SERVICE_RUNNING) || (dwCurrentState == SERVICE_STOPPED))
        s_ssStatus.dwCheckPoint = 0;
    else
        s_ssStatus.dwCheckPoint = dwCheckPoint++;

    SetServiceStatus(s_hSStat, &s_ssStatus);
}

static void WINAPI service_ctrl(DWORD dwCtrlCode)
{
    Service* srv = s_srv;
    if (!srv)
        return;

    switch (dwCtrlCode) {
    case SERVICE_CONTROL_STOP:
        srv->postEvent("stop");
        break;
    case SERVICE_CONTROL_CONTINUE:
        ReportStatusToSCMgr(SERVICE_RUNNING, NO_ERROR, 0);
        srv->postEvent("continue");
        break;
    case SERVICE_CONTROL_PAUSE:
        ReportStatusToSCMgr(SERVICE_PAUSED, NO_ERROR, 0);
        srv->postEvent("pause");
        break;
    }
}

static void WINAPI service_main(DWORD dwArgc, LPWSTR* lpszArgv)
{
    s_hSStat = RegisterServiceCtrlHandlerW(s_dispatchTable[0].lpServiceName, service_ctrl);
    if (s_hSStat) {
        Service* srv = s_srv;
        s_isolate->sync([srv]() {
            JSFiber::EnterJsScope s;
            v8::Local<v8::Value> v;
            v8::Local<v8::Function> func;

            v = srv->GetPrivate("worker");
            if (!v.IsEmpty() && v->IsFunction()) {
                func = v.As<v8::Function>();

                v8::Local<v8::Context> func_context;
                if (func->GetCreationContext().ToLocal(&func_context))
                    func->Call(func_context, srv->wrap(), 0, &v).IsEmpty();
            }

            ReportStatusToSCMgr(SERVICE_STOPPED, NO_ERROR, 0);

        });
        ReportStatusToSCMgr(SERVICE_RUNNING, NO_ERROR, 0);
    }
}

result_t Service::run(AsyncHandle ac)
{
    if (ac.isSync()) {
        if (s_srv.CompareAndSwap(NULL, this) != NULL)
            return result_t::invalid_call();

        s_isolate = holder();
        if (!startEventScope()) {
            s_srv = NULL;
            return result_t::invalid_call();
        }

        return result_t::longsync();
    }

    exlib::wstring wname = utf8to16String(m_name);
    s_dispatchTable[0].lpServiceName = (LPWSTR)wname.c_str();

    if (!StartServiceCtrlDispatcherW(s_dispatchTable)) {
        s_srv = NULL;
        finishEventScope();
        return result_t::from_system(LastError());
    }

    s_srv = NULL;
    finishEventScope();

    return result_t();
}
}

#endif