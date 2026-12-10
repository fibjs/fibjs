/*
 * HandlerMap.h
 *
 * Temporary home of EventMap: object.h needs the listener map before the
 * generated MapTypes.h can be included. The recursive HandlerMap/HttpRouteMap
 * classes are generated into RecursiveMapTypes.h. This file disappears when
 * EventMap moves into the generated map header (P4c).
 */

#pragma once

#include <v8.h>

#include "OrderedMap.h"

namespace fibjs {

using EventMap = OrderedMap<v8::Local<v8::Function>>;

} // namespace fibjs
