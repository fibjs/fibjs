/*
 * BlockList.cpp
 *
 * IPv4/IPv6 address block list used by net.BlockList.
 */

#include "object.h"
#include "BlockList.h"
#include <uv.h>
#include <cstring>

namespace fibjs {

static result_t blocklist_error(const char* code, const char* type_name,
    const exlib::string& message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(type_name)
        .with_code(code)
        .with_message(message);
}

static result_t parse_family(const exlib::string& type, int& family)
{
    if (type == "ipv4" || type == "IPv4") {
        family = 4;
        return result_t();
    }
    if (type == "ipv6" || type == "IPv6") {
        family = 6;
        return result_t();
    }

    return blocklist_error("ERR_INVALID_ARG_VALUE", errtype::kTypeError,
        "The property 'options.family' is invalid. Received '" + type + "'");
}

static result_t parse_address(const exlib::string& address, int family, uint8_t* out)
{
    int af = family == 6 ? AF_INET6 : AF_INET;
    if (uv_inet_pton(af, address.c_str(), out) != 0)
        return blocklist_error("ERR_INVALID_ADDRESS", errtype::kTypeError,
            "Invalid socket address");
    return result_t();
}

static exlib::string format_address(const uint8_t* address, int family)
{
    char buf[64];
    int af = family == 6 ? AF_INET6 : AF_INET;
    if (uv_inet_ntop(af, address, buf, sizeof(buf)) != 0)
        return "";
    return exlib::string(buf);
}

static const char* family_name(int family)
{
    return family == 6 ? "IPv6" : "IPv4";
}

static void mask_address(uint8_t* address, int family, int prefix)
{
    int bits = family == 6 ? 128 : 32;
    int full = prefix / 8;
    int rem = prefix % 8;

    for (int i = 0; i < bits / 8; i++) {
        if (i < full)
            continue;
        if (i == full && rem != 0)
            address[i] &= (uint8_t)(0xff << (8 - rem));
        else
            address[i] = 0;
    }
}

result_t BlockList_base::_new(obj_ptr<BlockList_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new BlockList();
    return result_t();
}

result_t BlockList_base::isBlockList(v8::Local<v8::Value> value, bool& retVal)
{
    retVal = BlockList_base::getInstance(value) != nullptr;
    return result_t();
}

result_t BlockList::addAddress(exlib::string address, exlib::string type)
{
    int family;
    result_t hr = parse_family(type, family);
    if (hr.failed())
        return hr;

    Rule rule;
    memset(&rule, 0, sizeof(rule));
    rule.kind = Rule::kAddress;
    rule.family = family;

    hr = parse_address(address, family, rule.start);
    if (hr.failed())
        return hr;
    memcpy(rule.end, rule.start, sizeof(rule.end));

    rule.display = "Address: " + exlib::string(family_name(family)) + " "
        + format_address(rule.start, family);
    m_rules.push_back(rule);
    return result_t();
}

result_t BlockList::addRange(exlib::string start, exlib::string end, exlib::string type)
{
    int family;
    result_t hr = parse_family(type, family);
    if (hr.failed())
        return hr;

    Rule rule;
    memset(&rule, 0, sizeof(rule));
    rule.kind = Rule::kRange;
    rule.family = family;

    hr = parse_address(start, family, rule.start);
    if (hr.failed())
        return hr;
    hr = parse_address(end, family, rule.end);
    if (hr.failed())
        return hr;

    size_t len = family == 6 ? 16 : 4;
    if (memcmp(rule.start, rule.end, len) > 0)
        return blocklist_error("ERR_INVALID_ARG_VALUE", errtype::kTypeError,
            "The argument 'start' must come before end. Received SocketAddress { address: '"
                + start + "', port: 0, family: '" + (family == 6 ? "ipv6" : "ipv4")
                + "', flowlabel: 0 }");

    rule.display = "Range: " + exlib::string(family_name(family)) + " "
        + format_address(rule.start, family) + "-" + format_address(rule.end, family);
    m_rules.push_back(rule);
    return result_t();
}

result_t BlockList::addSubnet(exlib::string net, int32_t prefix, exlib::string type)
{
    int family;
    result_t hr = parse_family(type, family);
    if (hr.failed())
        return hr;

    int max_prefix = family == 6 ? 128 : 32;
    if (prefix < 0 || prefix > max_prefix)
        return result_t::make(CALL_E_OVERFLOW)
            .with_type_name(errtype::kRangeError)
            .with_code("ERR_OUT_OF_RANGE")
            .with_format("The value of \"prefix\" is out of range. It must be >= 0 && <= %d. Received %d",
                max_prefix, prefix)
            .with_result(result_t::out_of_range());

    Rule rule;
    memset(&rule, 0, sizeof(rule));
    rule.kind = Rule::kSubnet;
    rule.family = family;
    rule.prefix = prefix;

    hr = parse_address(net, family, rule.start);
    if (hr.failed())
        return hr;
    mask_address(rule.start, family, prefix);
    memcpy(rule.end, rule.start, sizeof(rule.end));

    char prefix_buf[16];
    snprintf(prefix_buf, sizeof(prefix_buf), "/%d", prefix);
    rule.display = "Subnet: " + exlib::string(family_name(family)) + " "
        + format_address(rule.start, family) + prefix_buf;
    m_rules.push_back(rule);
    return result_t();
}

result_t BlockList::check(exlib::string address, exlib::string type, bool& retVal)
{
    retVal = false;

    int family;
    result_t hr = parse_family(type, family);
    if (hr.failed())
        return hr;

    uint8_t addr[16];
    if (parse_address(address, family, addr).failed())
        return result_t();

    size_t len = family == 6 ? 16 : 4;
    for (const Rule& rule : m_rules) {
        if (rule.family != family)
            continue;

        switch (rule.kind) {
        case Rule::kAddress:
            if (memcmp(addr, rule.start, len) == 0)
                retVal = true;
            break;
        case Rule::kRange:
            if (memcmp(addr, rule.start, len) >= 0 && memcmp(addr, rule.end, len) <= 0)
                retVal = true;
            break;
        case Rule::kSubnet: {
            uint8_t masked[16];
            memcpy(masked, addr, len);
            mask_address(masked, family, rule.prefix);
            if (memcmp(masked, rule.start, len) == 0)
                retVal = true;
            break;
        }
        }

        if (retVal)
            return result_t();
    }

    return result_t();
}

result_t BlockList::get_rules(std::vector<exlib::string>& retVal)
{
    retVal.clear();
    retVal.reserve(m_rules.size());
    for (auto it = m_rules.rbegin(); it != m_rules.rend(); ++it)
        retVal.push_back(it->display);
    return result_t();
}

} /* namespace fibjs */
