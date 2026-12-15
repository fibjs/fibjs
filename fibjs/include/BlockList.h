/*
 * BlockList.h
 *
 * IPv4/IPv6 address block list used by net.BlockList.
 */

#pragma once

#include "ifs/BlockList.h"

namespace fibjs {

class BlockList : public BlockList_base {
public:
    virtual result_t addAddress(exlib::string address, exlib::string type);
    virtual result_t addRange(exlib::string start, exlib::string end, exlib::string type);
    virtual result_t addSubnet(exlib::string net, int32_t prefix, exlib::string type);
    virtual result_t check(exlib::string address, exlib::string type, bool& retVal);
    virtual result_t get_rules(std::vector<exlib::string>& retVal);

public:
    struct Rule {
        enum Kind {
            kAddress,
            kRange,
            kSubnet
        };

        Kind kind;
        int family;
        uint8_t start[16];
        uint8_t end[16];
        int prefix;
        exlib::string display;
    };

    std::vector<Rule> m_rules;
};

} /* namespace fibjs */
