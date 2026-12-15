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

namespace fibjs {

class MessageEventInit : public obj_base {
public:
    LOAD_OPTIONS(MessageEventInit, (bubbles)(cancelable)(composed)(data));

public:
    std::optional<bool> bubbles;
    std::optional<bool> cancelable;
    std::optional<bool> composed;
    std::optional<std::optional<v8::Local<v8::Value>>> data;
};
}
