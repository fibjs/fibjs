/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/WebView.d.ts" />
/// <reference path="../interface/Menu.d.ts" />
/// <reference path="../interface/Tray.d.ts" />
/**
 * @description Desktop GUI: browser-backed windows, native menus, tray icons and modal dialogs
 *
 *  The module is part of desktop builds only and needs the platform GUI toolkit.
 *
 *  Main capabilities:
 *
 *  - **Windows**: `open` and `openFile` create a WebView window with an embedded
 *    browser engine; the returned WebView drives navigation, window state and the
 *    JavaScript bridge to the page;
 *  - **Menus**: `createMenu` builds a Menu from plain item descriptors; menus can be
 *    attached to windows and tray icons and support normal items, checkboxes,
 *    submenus and separators;
 *  - **Tray icons**: `createTray` shows a Tray icon in the desktop status area with
 *    an optional menu;
 *  - **Dialogs**: `alert`, `confirm`, `input` and `chooseFile` show the native
 *    modal dialogs and block the calling fiber until they are dismissed;
 *  - **Classes**: `WebView`, Menu, MenuItem and Tray model the objects created by
 *    the functions above.
 *
 *  Concepts:
 *
 *  - **Desktop session**: the module needs the platform GUI toolkit - GTK/WebKitGTK
 *    on Linux, Cocoa/WKWebView on macOS, Win32/WebView2 on Windows. Menus can be
 *    built and inspected without a display; windows, tray icons and dialogs need a
 *    running desktop session, and builds without desktop support fail with
 *    "... not supported in this platform" errors. A desktop build whose session has
 *    no display server (on Linux: `DISPLAY` and `WAYLAND_DISPLAY` are both unset)
 *    reports `ERR_GUI_UNAVAILABLE` from those entry points instead of trying to open
 *    a connection, so a CLI or server process never loads the toolkit.
 *  - **Isolates**: GUI objects belong to the main isolate; calling any entry
 *    point other than `capabilities` from a worker isolate fails with
 *    `ERR_GUI_UNAVAILABLE`.
 *  - **Window lifecycle**: `open`/`openFile` return after the native window has
 *    been created, so the returned WebView can be used at once; there is no
 *    "window not created yet" state. An open window keeps the process alive until
 *    it is closed; the WebView interface documents the lifecycle, the events and
 *    the `app` bridge in detail.
 *  - **Content loading**: a window loads a remote `url`, a local `file` or inline
 *    HTML (`setHtml`). Local files and paths inside a zip archive mounted with
 *    fs.setZipFS are served through the internal fs: scheme, with the archive path
 *    written as `archive.zip$/dir/page.html`.
 *  - **Menus**: a menu template is a plain object or an array of objects; a
 *    descriptor `onclick` function becomes the click handler of the created item.
 *    Menus are edited before they are attached; once attached to a window or tray
 *    they can no longer be changed.
 *  - **Dialogs**: the dialog functions block the calling fiber until the dialog is
 *    dismissed and return its result directly; there is no Promise or callback
 *    form. Cancelling confirm returns false, cancelling input and chooseFile
 *    returns undefined.
 *
 *  Import:
 *  ```JavaScript
 *  const gui = require('gui');
 *  ```
 *
 *  Example 1 — build a menu from a template (works without a display):
 *  ```JavaScript
 *  const gui = require('gui');
 *
 *  const menu = gui.createMenu([
 *      { id: 'file', label: 'File' },
 *      { label: 'Wrap', checked: true },
 *      { label: 'Recent', submenu: [{ label: 'notes.txt' }] },
 *      { type: 'separator' }
 *  ]);
 *
 *  console.log(menu.length); // 4
 *  console.log(menu.getMenuItemById('file').label); // File
 *  console.log(menu[1].type + ' checked=' + menu[1].checked); // checkbox checked=true
 *  ```
 *
 *  Example 2 — open a window with a menu and an app method (requires a desktop session):
 *  ```JavaScript
 *  // requires: long-running
 *  const gui = require('gui');
 *
 *  const win = gui.open({
 *      width: 480,
 *      height: 320,
 *      menu: [
 *          { label: 'File', submenu: [{ label: 'Quit', onclick: function () { win.close(); } }] }
 *      ],
 *      app: {
 *          add: function (a, b) {
 *              return a + b; // synchronous, JSON-serializable result
 *          }
 *      }
 *  });
 *
 *  win.setHtml('<html><body><script>window.app.add(1, 2).then(function (sum) {' +
 *      ' window.postMessage("sum=" + sum); });</script></body></html>');
 *
 *  win.on('message', function (ev) {
 *      console.log(ev.data); // sum=3
 *      win.close();
 *  });
 *  ```
 *
 *  Notes:
 *
 *  - Descriptors are validated eagerly: unknown item types, separators with a label
 *    and other invalid combinations throw when `createMenu`, `append` or `insert`
 *    is called.
 *  - Repeated `open` calls create independent windows, each with its own page,
 *    history and event listeners.
 *
 */
declare module 'gui' {
    /**
     * @description Platform and desktop-session capabilities
     *
     *      A read-only record describing what the current build, operating system and
     *      desktop session can do, so applications and tests can branch on data
     *      instead of probing by trial and error. It is pure data: reading it creates
     *      no window, needs no GUI initialization and works from any isolate,
     *      including Worker threads.
     *
     *      Shape:
     *      ```JavaScript
     *      ({
     *          platform: "linux",          // "darwin" | "win32" | "linux"
     *          session: "wayland",         // "quartz" | "win32" | "x11" | "wayland" | null
     *          window: {
     *              position: false,        // setPosition/setBounds placement is honoured
     *              focusRequest: false,    // focus() can move keyboard focus
     *              state: true,            // minimize/maximize/fullscreen are available
     *              alwaysOnTop: false,
     *              transparency: true,
     *              clientFrame: true       // the window draws its own title bar
     *          },
     *          webview: { screenshot: true, devTools: true },
     *          tray: { title: false, tooltip: false, click: false },
     *          dialog: { parent: true, sheet: false },
     *          menu: { mutable: false }
     *      })
     *      ```
     *
     *      The session-dependent values are derived from the environment: on Linux
     *      `XDG_SESSION_TYPE`, `WAYLAND_DISPLAY` and `DISPLAY` select the X11 or
     *      Wayland answers, and the other platforms report their fixed backend.
     *      `position` and `focusRequest` describe the session, not a specific window:
     *      a window manager is still free to ignore an individual request.
     *
     *      The record is declared as `GuiCapabilities`, whose nested records hold the
     *      per-area answers; `session` is null on a machine without a desktop session.
     *
     */
    const capabilities: {
        platform: string;
        session: string | null;
        window: {
            position: boolean;
            focusRequest: boolean;
            state: boolean;
            alwaysOnTop: boolean;
            transparency: boolean;
            clientFrame: boolean;
        };
        webview: {
            screenshot: boolean;
            devTools: boolean;
        };
        tray: {
            title: boolean;
            tooltip: boolean;
            click: boolean;
        };
        dialog: {
            parent: boolean;
            sheet: boolean;
        };
        menu: {
            mutable: boolean;
        };
    };

    /**
     * @description Requests a graceful application quit
     *
     *      Asks the GUI host to shut down: every open WebView and Tray is closed and
     *      destroyed, its keepalive reference is released, and later GUI entry points
     *      are rejected with `ERR_GUI_CLOSED`. The process then leaves through the
     *      normal isolate shutdown path with `process.exitCode` (0 by default). Use
     *      `process.exit(code)` for an immediate exit that skips this path.
     *
     *      The call itself returns immediately; repeated calls are harmless. It is a
     *      request rather than a guarantee: other active event sources can keep the
     *      process alive until they finish, and a `before-quit` style hook (added with
     *      the application lifecycle events) can cancel it in a later version.
     *
     */
    function quit(): void;

    /**
     * @description The WebView class, used for type checks of window objects
     *
     *      The property exposes the class itself, not an instance: `gui.open` and
     *      `gui.openFile` return objects of this type, and `win instanceof gui.WebView`
     *      is true. The constructor is not usable (`new gui.WebView()` throws "not a
     *      constructor"); see the WebView interface for the window API.
     *
     */
    const WebView: typeof Class_WebView;

    type WebView = Class_WebView;

    /**
     * @description Opens a window and visits the specified url
     *
     *      The native window exists when the call returns, so the returned WebView is
     *      usable at once. An explicit url overrides the `url` and `file` properties
     *      of the options object, and openFile is the form that clears the options
     *      `url` and loads a local file. With width and height but without left/top
     *      the window is centered; without a size the platform chooses it.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "url": "about:blank",        // initial page when open(options) is used
     *          "file": "",                  // local file or archive.zip$/dir/page.html
     *          "icon": "/path/to/file.png", // window icon, read when the window is created
     *          "left": 100,                 // window position, centered when omitted
     *          "top": 100,                  // window position, centered when omitted
     *          "width": 640,                // window size, decided by the platform when omitted
     *          "height": 480,
     *          "visible": true,             // show the window when it is created
     *          "hideOnClose": false,        // hide instead of closing on the close button
     *          "minWidth": 0,               // minimum size, 0 means no limit
     *          "minHeight": 0,
     *          "maxWidth": 2000,            // maximum size, unset means no limit
     *          "maxHeight": 2000,
     *          "frame": true,               // draw the window frame and title bar
     *          "titlebar": "show",          // "show" | "hide" | "transparent" or { style, height }
     *          "resizable": true,           // allow the user to resize the window
     *          "maximize": false,           // start maximized
     *          "fullscreen": false,         // start fullscreen
     *          "devtools": false,           // enable the engine developer tools
     *          "menu": null,                // a Menu object or a menu template array
     *          "app": {},                   // object exposed as window.app in the page
     *          "onloading": null,           // shortcut for win.on("loading", fn)
     *          "onload": null,              // shortcut for win.on("load", fn)
     *          "onclose": null,             // shortcut for win.on("close", fn)
     *          "onmove": null,              // shortcut for win.on("move", fn)
     *          "onresize": null,            // shortcut for win.on("resize", fn)
     *          "onfocus": null,             // shortcut for win.on("focus", fn)
     *          "onblur": null,              // shortcut for win.on("blur", fn)
     *          "onmessage": null            // shortcut for win.on("message", fn)
     *      })
     *      ```
     *
     *      Malformed options throw before the window is created: an unknown `titlebar`
     *      style or height, a missing icon file (ENOENT) and wrong property types
     *      (TypeError 20005). The titlebar and window icon options are ignored on
     *      platforms that do not support them (gtk4 ignores the icon and the initial
     *      position). See the WebView interface for the events and the app bridge.
     *
     *      Example — open a hidden window and close it when the page has loaded
     *      (requires a desktop session):
     *      ```JavaScript
     *      // requires: long-running
     *      const gui = require('gui');
     *
     *      const win = gui.open({ width: 320, height: 200, visible: false });
     *
     *      win.on('load', function () {
     *          win.close();
     *      });
     *
     *      win.loadUrl('data:text/html;charset=utf-8,<title>Ready</title>');
     *      ```
     *
     *      @param url the url to visit
     *      @param opt window opening parameters
     *      @return the opened window object
     *
     */
    function open(url: string, opt?: {
        url?: string;
        file?: string;
        icon?: string;
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        visible?: boolean;
        hideOnClose?: boolean;
        minWidth?: number;
        minHeight?: number;
        maxWidth?: number;
        maxHeight?: number;
        frame?: boolean;
        titlebar?: string | FIBJS.TitlebarOptions;
        resizable?: boolean;
        fullscreen?: boolean;
        maximize?: boolean;
        menu?: Class_Menu;
        app?: FIBJS.GeneralObject;
        devtools?: boolean;
        onloading?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onload?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onclose?: ()=>void;
        onmove?: (ev: {
            type: string;
            target: Class_WebView;
            left: number;
            top: number;
        })=>void;
        onresize?: (ev: {
            type: string;
            target: Class_WebView;
            width: number;
            height: number;
        })=>void;
        onfocus?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onblur?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onmessage?: (ev: {
            type: string;
            target: Class_WebView;
            data: string;
        })=>void;
    }): Class_WebView;

    /**
     * @description Opens a window with the content selected by the options object
     *
     *      Without a url argument the initial content comes from the `url` or `file`
     *      property of the options, defaulting to about:blank (`url` wins when both are
     *      given). The options are the same as for the url form, see open(url, opt) for
     *      the full list and the platform notes.
     *
     *      @param opt window opening parameters
     *      @return the opened window object
     *
     */
    function open(opt?: {
        url?: string;
        file?: string;
        icon?: string;
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        visible?: boolean;
        hideOnClose?: boolean;
        minWidth?: number;
        minHeight?: number;
        maxWidth?: number;
        maxHeight?: number;
        frame?: boolean;
        titlebar?: string | FIBJS.TitlebarOptions;
        resizable?: boolean;
        fullscreen?: boolean;
        maximize?: boolean;
        menu?: Class_Menu;
        app?: FIBJS.GeneralObject;
        devtools?: boolean;
        onloading?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onload?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onclose?: ()=>void;
        onmove?: (ev: {
            type: string;
            target: Class_WebView;
            left: number;
            top: number;
        })=>void;
        onresize?: (ev: {
            type: string;
            target: Class_WebView;
            width: number;
            height: number;
        })=>void;
        onfocus?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onblur?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onmessage?: (ev: {
            type: string;
            target: Class_WebView;
            data: string;
        })=>void;
    }): Class_WebView;

    /**
     * @description Opens a window and loads the specified local file
     *
     *      The file becomes the initial content instead of the options `url`, which is
     *      discarded. A path inside a zip archive mounted with fs.setZipFS is written as
     *      `archive.zip$/dir/page.html`. The options are the same as for the url form,
     *      see open(url, opt) for the full list and the platform notes.
     *
     *      @param file the file to load
     *      @param opt window opening parameters
     *      @return the opened window object
     *
     */
    function openFile(file: string, opt?: {
        url?: string;
        file?: string;
        icon?: string;
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        visible?: boolean;
        hideOnClose?: boolean;
        minWidth?: number;
        minHeight?: number;
        maxWidth?: number;
        maxHeight?: number;
        frame?: boolean;
        titlebar?: string | FIBJS.TitlebarOptions;
        resizable?: boolean;
        fullscreen?: boolean;
        maximize?: boolean;
        menu?: Class_Menu;
        app?: FIBJS.GeneralObject;
        devtools?: boolean;
        onloading?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onload?: (ev: {
            type: string;
            target: Class_WebView;
            url: string;
        })=>void;
        onclose?: ()=>void;
        onmove?: (ev: {
            type: string;
            target: Class_WebView;
            left: number;
            top: number;
        })=>void;
        onresize?: (ev: {
            type: string;
            target: Class_WebView;
            width: number;
            height: number;
        })=>void;
        onfocus?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onblur?: (ev: {
            type: string;
            target: Class_WebView;
        })=>void;
        onmessage?: (ev: {
            type: string;
            target: Class_WebView;
            data: string;
        })=>void;
    }): Class_WebView;

    /**
     * @description Creates a Menu from an array of item descriptors
     *
     *      Every element is a plain object descriptor (or an existing MenuItem); the
     *      accepted properties, the type inference and the validation rules are
     *      described in MenuItem. Item icons are read when the menu is created, so a
     *      missing icon file fails here with ENOENT. The array may be empty; submenu
     *      arrays and nested Menu objects are converted recursively.
     *
     *      Example — build a menu with all item types:
     *      ```JavaScript
     *      const gui = require('gui');
     *
     *      const menu = gui.createMenu([
     *          { id: 'open', label: 'Open' },
     *          { label: 'Auto save', checked: true },
     *          { label: 'Recent', submenu: [{ label: 'notes.txt' }] },
     *          { type: 'separator' }
     *      ]);
     *
     *      console.log(menu.length); // 4
     *      console.log(menu.getMenuItemById('open').label); // Open
     *      console.log(menu[1].type + ' checked=' + menu[1].checked); // checkbox checked=true
     *      ```
     *
     *      @param items menu item array
     *      @return the created menu object
     *
     */
    function createMenu(items?: {
        id?: string;
        type?: string;
        icon?: string;
        label?: string;
        tooltip?: string;
        enabled?: boolean;
        checked?: boolean;
        submenu?: Class_Menu;
        onclick?: (ev: {
            type: string;
            target: Class_MenuItem;
        })=>void;
    }[]): Class_Menu;

    /**
     * @description Creates a Tray icon from the given options
     *
     *      The icon file is required and read immediately (a PNG file); the native
     *      icon exists when the call returns, so a desktop session is needed. The
     *      menu option accepts a Menu object or a template array and the tray keeps
     *      the resulting object; see the Tray interface for the platform differences of
     *      title and tooltip and for the tray lifecycle.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "icon": "/path/to/file.png", // required; icon file, must be a PNG
     *          "title": "",                 // optional text next to the icon, not on Windows
     *          "tooltip": "",               // optional hover text, not on Windows
     *          "menu": null                 // a Menu object or a template array
     *      })
     *      ```
     *
     *      @param opt tray creation parameters
     *      @return the created tray icon object
     *
     */
    function createTray(opt: {
        icon: string;
        title?: string;
        tooltip?: string;
        menu?: any;
    }): Class_Tray;

    /**
     * @description Pops up a modal message box
     *
     *      Blocks the calling fiber until the user dismisses the dialog. The
     *      one-argument form uses an empty window title. Requires a desktop session.
     *
     *      @param message message content
     *
     */
    function alert(message: string): void;

    /**
     * @description Pops up a modal message box with the given title
     *
     *      The blocking behaviour and the desktop requirement are described on
     *      alert(message).
     *
     *      @param title message title
     *      @param message message content
     *
     */
    function alert(title: string, message: string): void;

    /**
     * @description Pops up a modal confirmation box
     *
     *      Returns true when the user confirms with OK and false for Cancel or a closed
     *      dialog; blocks the calling fiber until the dialog is dismissed. Requires a
     *      desktop session.
     *
     *      @param message message content
     *      @return the user's choice
     *
     */
    function confirm(message: string): boolean;

    /**
     * @description Pops up a modal confirmation box with the given title
     *
     *      See confirm(message) for the result and the blocking behaviour.
     *
     *      @param title message title
     *      @param message message content
     *      @return the user's choice
     *
     */
    function confirm(title: string, message: string): boolean;

    /**
     * @description Pops up a modal input box
     *
     *      The password argument masks the entered text. Cancelling the dialog returns
     *      undefined instead of a string; the dialog blocks the calling fiber until it
     *      is dismissed. Requires a desktop session.
     *
     *      @param message message content
     *      @param password whether this is a password input, default is false
     *      @return the content entered by the user
     *
     */
    function input(message: string, password?: boolean): string;

    /**
     * @description Pops up a modal input box with the given title
     *
     *      See input(message, password) for the behaviour and the cancel result.
     *
     *      @param title message title
     *      @param message message content
     *      @param password whether this is a password input, default is false
     *      @return the content entered by the user
     *
     */
    function input(title: string, message: string, password?: boolean): string;

    /**
     * @description Pops up a modal file chooser and returns the selected paths
     *
     *      Cancelling the dialog returns undefined. The result is always an array, also
     *      for a single selection; saveFile returns at most one path, openFile and
     *      openDirectory return one or more paths according to multiSelections. Requires
     *      a desktop session.
     *
     *      options supports the following options:
     *      ```JavaScript
     *      // fragment: options
     *      ({
     *          "title": "",              // dialog title
     *          "type": "openFile",       // "openFile" | "openDirectory" | "saveFile"
     *          "defaultPath": "",        // directory shown when the dialog opens
     *          "multiSelections": false, // allow several files, ignored by saveFile
     *          "filters": null           // [{ name: "Images", extensions: ["png", "jpg"] }]
     *      })
     *      ```
     *      Filter extensions are written without the leading dot. An unknown type and,
     *      on Windows, an invalid defaultPath throw an Error.
     *
     *      Example — pick one or more images (requires a desktop session):
     *      ```JavaScript
     *      // requires: long-running
     *      const gui = require('gui');
     *
     *      const files = gui.chooseFile({
     *          title: 'Select images',
     *          type: 'openFile',
     *          multiSelections: true,
     *          filters: [{ name: 'Images', extensions: ['png', 'jpg'] }]
     *      });
     *
     *      console.log(files ? files.length : 'cancelled');
     *      ```
     *
     *      @param options file chooser dialog parameters
     *      @return the array of files chosen by the user
     *
     */
    function chooseFile(options: {
        title?: string;
        type?: string;
        defaultPath?: string;
        multiSelections?: boolean;
        filters?: {
            name: string;
            extensions: string[];
        }[];
    }): string[];

}

