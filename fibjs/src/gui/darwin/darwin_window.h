/*
 * darwin_window.h
 *
 * Window transitions shared by the macOS backend. AppKit does not tear down a
 * fullscreen window synchronously: closing it while it is fullscreen, or while
 * the enter/exit transition is still running, leaves the window and its
 * fullscreen space alive until the process exits. These helpers keep the
 * transition state with the window and only close it once fullscreen has been
 * left cleanly.
 */

#pragma once

#import <Cocoa/Cocoa.h>

// Closes the window after leaving fullscreen and finishing any running
// transition. A normal window is closed immediately.
void darwin_window_close(NSWindow* window);

// Enters fullscreen once the window is on screen; a hidden window remembers
// the request until darwin_window_did_show().
void darwin_window_enter_fullscreen(NSWindow* window);

// Leaves fullscreen, waiting for a running enter transition to settle first.
void darwin_window_exit_fullscreen(NSWindow* window);

// Applies a deferred fullscreen request after the window was ordered front.
void darwin_window_did_show(NSWindow* window);

// True while the window is fullscreen or a fullscreen request/transition is
// pending (including a deferred request on a hidden window).
bool darwin_window_is_fullscreen(NSWindow* window);
