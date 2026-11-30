// GUI/webview suite. gui_files/ and cef_files/ are the local pages and icons;
// the suite keeps one process-wide webview/framebuffer lifecycle, so it stays
// a single file (registered as a structure exception).
run(__dirname + "/gui_test.js");
