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

class EventSourceErrorEvent : public obj_base {
public:
    LOAD_OPTIONS(EventSourceErrorEvent, (type)(target)(code)(reason));

public:
    exlib::string type{};
    obj_ptr<EventSource_base> target{};
    int32_t code{};
    exlib::string reason{};
};
}
