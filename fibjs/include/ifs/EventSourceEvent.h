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
#include "ifs/EventSource.h"

namespace fibjs {

class EventSourceEvent : public obj_base {
public:
    LOAD_OPTIONS(EventSourceEvent, (type)(target));

public:
    exlib::string type{};
    obj_ptr<EventSource_base> target{};
};
}
