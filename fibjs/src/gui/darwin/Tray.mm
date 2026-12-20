/*
 * Tray.mm
 *
 *  Created on: Oct 12, 2024
 *      Author: lion
 */

#include <exlib/include/osconfig.h>
#ifndef iPhone

#include <Cocoa/Cocoa.h>

#include "object.h"
#include "ifs/gui.h"
#include "Tray.h"
#include "EventInfo.h"
#include "../gui.h"

@interface TrayEventHandler : NSObject
@property (nonatomic, assign) fibjs::Tray* tray;
@end

@implementation TrayEventHandler

- (instancetype)initWithTray:(fibjs::Tray*)tray
{
    self = [super init];
    if (self) {
        _tray = tray;
    }
    return self;
}

- (void)onClick:(id)sender
{
    if (!_tray || !_tray->m_tray)
        return;

    fibjs::obj_ptr<fibjs::EventInfo> ei = new fibjs::EventInfo(_tray, "click");
    _tray->postEvent("click", fibjs::Variant(ei));
}

@end

namespace fibjs {

result_t Tray::createTray()
{
    NSImage* icon = [[NSImage alloc]
        initWithData:[NSData dataWithBytes:m_icon->data() length:m_icon->length()]];

    NSStatusBar* bar = [NSStatusBar systemStatusBar];
    NSStatusItem* tray = [bar statusItemWithLength:NSVariableStatusItemLength];
    if (!tray) {
        if (icon)
            [icon release];
        return gui_backend_error("Tray: failed to create the status item");
    }
    m_tray = tray;

    [tray retain];
    [tray setEnabled:YES];

    if (icon) {
        CGFloat statusBarHeight = [bar thickness];
        NSSize iconSize = [icon size];
        CGFloat aspectRatio = iconSize.width / iconSize.height;
        NSSize newSize = NSMakeSize(statusBarHeight * aspectRatio, statusBarHeight);

        [icon setScalesWhenResized:YES];
        [icon setSize:newSize];

        [tray setImage:icon];
        [icon release];
    }

    if (m_options->title.has_value())
        [tray setTitle:[NSString stringWithUTF8String:m_options->title.value().c_str()]];

    if (m_options->tooltip.has_value())
        [tray setToolTip:[NSString stringWithUTF8String:m_options->tooltip.value().c_str()]];

    TrayEventHandler* eventHandler = [[TrayEventHandler alloc] initWithTray:this];
    m_event_handler = eventHandler;

    [tray setTarget:eventHandler];
    [tray setAction:@selector(onClick:)];

    if (m_menu_obj) {
        NSMenu* menu = (NSMenu*)m_menu_obj->create_os_menu();
        [tray setMenu:menu];
    }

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

    NSStatusItem* tray = (NSStatusItem*)m_tray;
    TrayEventHandler* eventHandler = (TrayEventHandler*)m_event_handler;
    if (eventHandler) {
        m_event_handler = nullptr;
        [tray setTarget:nil];
        [tray setAction:NULL];
        [eventHandler release];
    }
    [[NSStatusBar systemStatusBar] removeStatusItem:tray];
    [tray release];
    release();

    return result_t();
}

} // namespace fibjs

#endif // OS_DESKTOP