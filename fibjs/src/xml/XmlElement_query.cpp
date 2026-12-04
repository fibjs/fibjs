/*
 * XmlElement_query.cpp
 *
 *  Created on: Jul 6, 2025
 *      Author: lion
 */

#include "object.h"
#include "ifs/xml.h"
#include "XmlElement.h"
#include "XmlDocument.h"
#include "parse.h"
#include "XmlNodeList.h"
#include "LruCache.h"
#include <vector>
#include <memory>

namespace fibjs {

// Parse quoted string with escape support
static bool parseQuotedString(const exlib::string& input, int32_t& pos, exlib::string& result, char quote)
{
    _parser p(input.c_str() + pos, input.length() - pos);
    result.clear();

    while (!p.end()) {
        char ch = p.get();
        if (ch == quote) {
            p.skip();
            pos += p.pos;
            return true;
        } else if (ch == '\\') {
            p.skip();
            if (p.end()) {
                return false; // incomplete escape
            }
            char escaped = p.get();
            if (escaped == quote || escaped == '\\') {
                result += escaped;
            } else {
                result += '\\';
                result += escaped;
            }
            p.skip();
        } else {
            result += ch;
            p.skip();
        }
    }

    return false; // unterminated string
}

// Simple CSS escape handling - handles basic backslash escapes
static exlib::string unescapeCSSIdentifier(const exlib::string& escaped)
{
    exlib::string result;
    const char* p = escaped.c_str();
    for (size_t i = 0; i < escaped.length(); i++) {
        if (p[i] == '\\' && i + 1 < escaped.length()) {
            char next = p[i + 1];
            if (next == ':' || next == '.' || next == '#' || next == '[' || next == ']' || next == '\\' || next == '"' || next == '\'') {
                result += next;
                i++; // skip the escaped character
            } else {
                result += p[i];
            }
        } else {
            result += p[i];
        }
    }
    return result;
}

// Helper function to parse parentheses content with proper nesting
static bool parseParenthesesContent(const exlib::string& input, int32_t& pos, exlib::string& content)
{
    _parser p(input.c_str() + pos, input.length() - pos);

    if (p.get() != '(') {
        return false;
    }

    p.skip(); // skip opening (
    content.clear();

    int parenCount = 1;
    while (!p.end() && parenCount > 0) {
        char ch = p.get();
        if (ch == '(') {
            parenCount++;
        } else if (ch == ')') {
            parenCount--;
        }
        if (parenCount > 0) {
            content += ch;
        }
        p.skip();
    }

    if (parenCount != 0) {
        return false; // unmatched parentheses
    }

    pos += p.pos;
    return true;
}

// Helper function to parse attribute operator and value
static bool parseAttributeOperatorAndValue(_parser& p, const exlib::string& input,
    exlib::string& attrValue, bool& hasAttrValue)
{
    hasAttrValue = false;
    char op = p.get();

    if (op == '=') {
        p.skip(); // skip =
        p.skipSpace();
        char quote = p.get();
        if (quote == '"' || quote == '\'') {
            p.skip(); // skip quote
            exlib::string quotedValue;
            int32_t relativePos = 0;
            exlib::string remainingInput = input.substr(p.pos);
            if (!parseQuotedString(remainingInput, relativePos, quotedValue, quote)) {
                return false;
            }
            p.pos += relativePos;
            attrValue = unescapeCSSIdentifier(quotedValue);
        } else {
            if (!p.getWord(attrValue, ']')) {
                return false;
            }
        }
        hasAttrValue = true;
        attrValue = "=" + attrValue;
    } else if (op == '^' || op == '*' || op == '$' || op == '~' || op == '|') {
        p.skip(); // skip the operator
        if (p.get() != '=') {
            return false;
        }
        p.skip(); // skip =
        p.skipSpace();
        char quote = p.get();
        if (quote == '"' || quote == '\'') {
            p.skip(); // skip quote
            exlib::string quotedValue;
            int32_t relativePos = 0;
            exlib::string remainingInput = input.substr(p.pos);
            if (!parseQuotedString(remainingInput, relativePos, quotedValue, quote)) {
                return false;
            }
            p.pos += relativePos;
            attrValue = unescapeCSSIdentifier(quotedValue);
        } else {
            if (!p.getWord(attrValue, ']')) {
                return false;
            }
        }
        hasAttrValue = true;

        // Store operator with value
        if (op == '^') {
            attrValue = "^=" + attrValue;
        } else if (op == '*') {
            attrValue = "*=" + attrValue;
        } else if (op == '$') {
            attrValue = "$=" + attrValue;
        } else if (op == '~') {
            attrValue = "~=" + attrValue;
        } else if (op == '|') {
            attrValue = "|=" + attrValue;
        }
    }

    return true;
}

// Simple CSS selector types
enum SelectorType {
    SELECTOR_ELEMENT, // element
    SELECTOR_ID, // #id
    SELECTOR_CLASS, // .class
    SELECTOR_ATTRIBUTE, // [attr] or [attr="value"]
    SELECTOR_PSEUDO_CLASS, // :pseudo-class
    SELECTOR_PSEUDO_ELEMENT, // ::pseudo-element
    SELECTOR_NOT, // :not()
    SELECTOR_IS, // :is()
    SELECTOR_WHERE, // :where()
    SELECTOR_HAS, // :has()
    SELECTOR_DESCENDANT, // space separator
    SELECTOR_CHILD, // > separator
    SELECTOR_ADJACENT_SIBLING, // + separator
    SELECTOR_GENERAL_SIBLING // ~ separator
};

// Simple CSS selector component
struct SelectorComponent {
    SelectorType type;
    exlib::string value;
    exlib::string attrName; // for attribute selectors
    exlib::string attrValue; // for attribute selectors with value
    bool hasAttrValue; // whether attribute selector has value
    std::vector<SelectorComponent> notComponents; // for simple selectors in :not(), :is(), :where()
    exlib::string hasContent; // for complex selectors in :has() like ":has(> ul)" - store as string for later parsing

    SelectorComponent()
        : type(SELECTOR_ELEMENT)
        , hasAttrValue(false)
    {
    }
};

// Simple CSS selector (sequence of components)
struct SimpleSelector {
    std::vector<SelectorComponent> components;
};

// Represents a combinator between selectors
struct SelectorCombinator {
    SelectorType type; // SELECTOR_DESCENDANT, SELECTOR_CHILD, etc.

    SelectorCombinator(SelectorType t = SELECTOR_DESCENDANT)
        : type(t)
    {
    }
};

// Simple CSS selector (sequence of components with combinators)
struct ComplexSelector {
    std::vector<SimpleSelector> selectors; // The selector parts
    std::vector<SelectorCombinator> combinators; // The combinators between selectors
};

// CSS selector list (comma separated)
struct SelectorList {
    std::vector<ComplexSelector> selectors; // each ComplexSelector represents a full selector chain
};

// Helper function to parse a basic selector component (for use in :not(), :is(), :where())
static bool parseBasicSelectorComponent(_parser& parser, SelectorComponent& comp)
{
    parser.skipSpace();
    char ch = parser.get();

    if (ch == '.') {
        // Class selector
        comp.type = SELECTOR_CLASS;
        parser.skip(); // skip '.'
        return parser.getWord(comp.value, ',', ')');
    } else if (ch == '#') {
        // ID selector
        comp.type = SELECTOR_ID;
        parser.skip(); // skip '#'
        return parser.getWord(comp.value, ',', ')');
    } else if (ch == '[') {
        // Attribute selector
        comp.type = SELECTOR_ATTRIBUTE;
        parser.skip(); // skip '['
        parser.skipSpace();
        if (!parser.getWord(comp.attrName, '=', ']')) {
            return false;
        }
        parser.skipSpace();

        // Parse operator and value using helper function
        // Note: This is a simplified version for basic parsing
        char op = parser.get();
        if (op == '=' || op == '^' || op == '*' || op == '$' || op == '~' || op == '|') {
            comp.hasAttrValue = true;
            exlib::string opStr;

            if (op == '=' && !comp.attrName.empty()) {
                opStr = "=";
            } else if (op == '^' && parser.peek() == '=') {
                opStr = "^=";
                parser.skip();
            } else if (op == '*' && parser.peek() == '=') {
                opStr = "*=";
                parser.skip();
            } else if (op == '$' && parser.peek() == '=') {
                opStr = "$=";
                parser.skip();
            } else if (op == '~' && parser.peek() == '=') {
                opStr = "~=";
                parser.skip();
            } else if (op == '|' && parser.peek() == '=') {
                opStr = "|=";
                parser.skip();
            }

            parser.skip(); // skip =
            parser.skipSpace();

            exlib::string value;
            if (parser.get() == '"' || parser.get() == '\'') {
                char quote = parser.get();
                parser.skip();
                parser.getWord(value, quote);
                parser.skip();
            } else {
                parser.getWord(value, ']');
            }

            comp.attrValue = opStr + value;
        } else {
            comp.hasAttrValue = false;
        }

        // Skip to closing bracket
        while (!parser.end() && parser.get() != ']') {
            parser.skip();
        }
        if (parser.get() == ']') {
            parser.skip();
        }
        return true;
    } else if (qisalpha(ch) || ch == '*') {
        // Element selector
        comp.type = SELECTOR_ELEMENT;
        return parser.getWord(comp.value, ',', ')');
    } else if (ch == ':') {
        // Pseudo-class selector
        parser.skip(); // skip ':'
        if (parser.getWord(comp.value, ',', ')')) {
            comp.type = SELECTOR_PSEUDO_CLASS;
            return true;
        }
    }

    return false;
}

// Helper function to parse comma-separated basic selectors
static bool parseCommaSeparatedBasicSelectors(const exlib::string& content,
    std::vector<SelectorComponent>& components)
{
    _parser parser(content);
    parser.skipSpace();

    while (!parser.end()) {
        SelectorComponent comp;
        if (parseBasicSelectorComponent(parser, comp)) {
            components.push_back(comp);
        } else {
            parser.skip(); // skip unrecognized character
            continue;
        }

        parser.skipSpace();
        if (parser.get() == ',') {
            parser.skip();
            parser.skipSpace();
        } else {
            break;
        }
    }

    return !components.empty();
}

// Parse nth-child expression like 2n+1, 3n-1, odd, even, 5, -n+3
static bool parseNthExpression(const exlib::string& nthValue, int& a, int& b)
{
    if (nthValue == "odd") {
        a = 2;
        b = 1;
        return true;
    }
    if (nthValue == "even") {
        a = 2;
        b = 0;
        return true;
    }

    // Remove all spaces first
    exlib::string trimmed;
    for (size_t i = 0; i < nthValue.length(); i++) {
        if (!qisspace(nthValue[i])) {
            trimmed += nthValue[i];
        }
    }

    // Try to parse as a single number
    if (trimmed.find('n') == exlib::string::npos) {
        char* endptr;
        long val = strtol(trimmed.c_str(), &endptr, 10);
        if (*endptr == '\0' && val > 0) {
            a = 0;
            b = val;
            return true;
        }
        return false;
    }

    // Parse expressions like 2n+1, 3n-1, n+5, -n+3
    size_t nPos = trimmed.find('n');
    if (nPos == exlib::string::npos) {
        return false;
    }

    // Parse coefficient of n
    exlib::string aStr = trimmed.substr(0, nPos);
    if (aStr.empty() || aStr == "+") {
        a = 1;
    } else if (aStr == "-") {
        a = -1;
    } else {
        char* endptr;
        long val = strtol(aStr.c_str(), &endptr, 10);
        if (*endptr != '\0') {
            return false;
        }
        a = val;
    }

    // Parse constant term
    if (nPos + 1 >= trimmed.length()) {
        b = 0;
        return true;
    }

    exlib::string bStr = trimmed.substr(nPos + 1);
    if (bStr.empty()) {
        b = 0;
        return true;
    }

    char* endptr;
    long val = strtol(bStr.c_str(), &endptr, 10);
    if (*endptr != '\0') {
        return false;
    }
    b = val;

    return true;
}
static bool parseCSSIdentifier(_parser& p, exlib::string& result)
{
    result.clear();
    while (!p.end()) {
        char ch = p.get();
        if (ch == '\\') {
            // Handle escape sequence
            p.skip(); // skip backslash
            if (p.end()) {
                return false; // incomplete escape
            }
            char escaped = p.get();
            // Add the escaped character directly (the unescaping will be done by unescapeCSSIdentifier)
            result += '\\';
            result += escaped;
            p.skip();
        } else if (ch == '.' || ch == '#' || ch == '[' || ch == ' ' || ch == '>' || ch == '+' || ch == '~' || ch == ',' || ch == '\t' || ch == '\n' || ch == '\r' || ch == ':') {
            // Stop at CSS delimiters
            break;
        } else {
            result += ch;
            p.skip();
        }
    }
    return !result.empty();
}

// Parse a simple selector component
static bool parseSimpleSelector(_parser& p, SimpleSelector& selector, const exlib::string& input)
{
    p.skipSpace();

    int loopCount = 0;
    while (!p.end()) {
        loopCount++;
        if (loopCount > 100) {
            return false;
        }

        char ch = p.get();

        SelectorComponent comp;
        bool componentParsed = false;

        if (ch == '#') {
            // ID selector
            p.skip(); // skip #
            exlib::string rawValue;
            if (!parseCSSIdentifier(p, rawValue)) {
                return false; // invalid ID selector
            }
            // Handle CSS escape sequences
            comp.value = unescapeCSSIdentifier(rawValue);
            comp.type = SELECTOR_ID;
            selector.components.push_back(comp);
            componentParsed = true;
        } else if (ch == '.') {
            // Class selector
            p.skip(); // skip .
            exlib::string rawValue;
            if (!parseCSSIdentifier(p, rawValue)) {
                return false; // invalid class selector
            }
            // Handle CSS escape sequences
            comp.value = unescapeCSSIdentifier(rawValue);
            comp.type = SELECTOR_CLASS;
            selector.components.push_back(comp);
            componentParsed = true;
        } else if (ch == '[') {
            // Attribute selector
            p.skip(); // skip [
            p.skipSpace();

            if (!p.getWord(comp.attrName, '=', ']', '^', '*', '$', '~', '|')) {
                // Try parsing attribute name with special characters
                exlib::string attrName;
                while (!p.end()) {
                    char ch = p.get();
                    if (ch == '=' || ch == ']' || ch == '^' || ch == '*' || ch == '$' || ch == '~' || ch == '|' || qisspace(ch)) {
                        break;
                    }
                    attrName += ch;
                    p.skip();
                }
                if (attrName.empty()) {
                    return false; // invalid attribute name
                }
                comp.attrName = attrName;
            }

            p.skipSpace();
            comp.type = SELECTOR_ATTRIBUTE;

            // Use helper function to parse operator and value
            if (!parseAttributeOperatorAndValue(p, input, comp.attrValue, comp.hasAttrValue)) {
                // If no operator/value, it's just an attribute existence check
                comp.hasAttrValue = false;
            }

            p.skipSpace();
            if (p.get() != ']') {
                return false; // missing closing bracket
            }
            p.skip(); // skip ]
            selector.components.push_back(comp);
            componentParsed = true;
        } else if (ch == ':') {
            // Pseudo-class or pseudo-element selector
            p.skip(); // skip first :

            // Check for pseudo-element (::)
            bool isPseudoElement = false;
            if (p.get() == ':') {
                isPseudoElement = true;
                p.skip(); // skip second :
            }

            if (!p.getWord(comp.value, '.', '#', '[', '>', '+', '~', ',', ':', '(')) {
                return false; // invalid pseudo-class/element name
            }

            if (isPseudoElement) {
                comp.type = SELECTOR_PSEUDO_ELEMENT;
                // For CSS selectors, pseudo-elements should not match any elements
                // but should not cause parsing to fail
                selector.components.push_back(comp);
                componentParsed = true;
            } else {
                comp.type = SELECTOR_PSEUDO_CLASS;
            }

            // Handle special pseudo-classes with parameters
            if (comp.value == "not" && p.get() == '(') {
                comp.type = SELECTOR_NOT;

                // Use helper function to parse parentheses content
                exlib::string notContent;
                int32_t relativePos = p.pos;
                if (!parseParenthesesContent(input, relativePos, notContent)) {
                    return false; // unmatched parentheses
                }
                p.pos = relativePos;

                // Parse the content inside :not() using helper function
                parseCommaSeparatedBasicSelectors(notContent, comp.notComponents);

            } else if (comp.value == "has" && p.get() == '(') {
                comp.type = SELECTOR_HAS;

                // Use helper function to parse parentheses content
                exlib::string hasContent;
                int32_t relativePos = p.pos;
                if (!parseParenthesesContent(input, relativePos, hasContent)) {
                    return false; // unmatched parentheses
                }
                p.pos = relativePos;

                // Store the content for later parsing
                comp.hasContent = hasContent;

            } else if ((comp.value == "is" || comp.value == "where") && p.get() == '(') {
                if (comp.value == "is") {
                    comp.type = SELECTOR_IS;
                } else if (comp.value == "where") {
                    comp.type = SELECTOR_WHERE;
                }

                // Use helper function to parse parentheses content
                exlib::string innerContent;
                int32_t relativePos = p.pos;
                if (!parseParenthesesContent(input, relativePos, innerContent)) {
                    return false; // unmatched parentheses
                }
                p.pos = relativePos;

                // Parse the content inside the pseudo-class using helper function
                parseCommaSeparatedBasicSelectors(innerContent, comp.notComponents);

            } else if (p.get() == '(') {
                // Handle nth-child(n), nth-of-type(n), etc. using helper function
                exlib::string param;
                int32_t relativePos = p.pos;
                if (!parseParenthesesContent(input, relativePos, param)) {
                    return false; // unmatched parentheses
                }
                p.pos = relativePos;

                comp.value += '(' + param + ')';
            }

            selector.components.push_back(comp);
            componentParsed = true;
        } else if (qisalpha(ch) || ch == '*') {
            // Element selector
            exlib::string rawValue;
            if (!parseCSSIdentifier(p, rawValue)) {
                return false; // invalid element name
            }
            comp.value = rawValue; // Element names don't need CSS unescaping
            comp.type = SELECTOR_ELEMENT;
            selector.components.push_back(comp);
            componentParsed = true;
        } else if (qisspace(ch) || ch == ',' || ch == '>' || ch == '+' || ch == '~' || ch == ':') {
            // End of simple selector
            break;
        } else {
            // Invalid character - skip it to avoid infinite loop
            p.skip();
        }

        // If no component was parsed and we didn't break, something is wrong
        if (!componentParsed && !qisspace(ch) && ch != ',' && ch != '>' && ch != '+' && ch != '~' && ch != ':') {
            return false;
        }
    }

    return !selector.components.empty();
}

// Parse CSS selector string
static bool parseSelectors(const exlib::string& input, SelectorList& selectorList)
{
    if (input.empty()) {
        return false;
    }

    _parser p(input);
    p.skipSpace();

    // Check for leading comma
    if (!p.end() && p.get() == ',') {
        return false; // Invalid: selector list starts with comma
    }

    int selectorCount = 0;
    while (!p.end()) {
        selectorCount++;
        if (selectorCount > 50) {
            return false;
        }

        ComplexSelector complexSelector;

        // Parse complex selector (with combinators)
        int chainCount = 0;
        while (!p.end()) {
            chainCount++;
            if (chainCount > 20) {
                return false;
            }

            SimpleSelector selector;
            int32_t oldPos = p.pos;

            if (!parseSimpleSelector(p, selector, input)) {
                return false;
            }

            if (p.pos == oldPos) {
                return false;
            }

            complexSelector.selectors.push_back(selector);

            // Skip any whitespace to get to the next meaningful character
            p.skipSpace();

            // Check what comes next
            char nextChar = p.get();

            if (p.end() || nextChar == '\0' || nextChar == ',') {
                break; // end of this complex selector
            }

            // Parse combinator
            SelectorCombinator combinator;
            if (nextChar == '>') {
                combinator.type = SELECTOR_CHILD;
                p.skip();
                p.skipSpace();
            } else if (nextChar == '+') {
                combinator.type = SELECTOR_ADJACENT_SIBLING;
                p.skip();
                p.skipSpace();
            } else if (nextChar == '~') {
                combinator.type = SELECTOR_GENERAL_SIBLING;
                p.skip();
                p.skipSpace();
            } else {
                // If we get here after skipping spaces and it's not a recognized combinator,
                // we need to backtrack and treat this as a descendant combinator
                combinator.type = SELECTOR_DESCENDANT;
                // Don't skip anything here, the next iteration will parse the next selector
            }

            complexSelector.combinators.push_back(combinator);
        }

        if (!complexSelector.selectors.empty()) {
            selectorList.selectors.push_back(complexSelector);
        }

        char currentChar = p.get();

        if (p.end() || currentChar == '\0') {
            break;
        }

        if (currentChar == ',') {
            p.skip(); // skip comma
            p.skipSpace();

            // Check for trailing comma or consecutive commas
            if (p.end() || p.get() == ',') {
                return false; // Invalid: trailing comma or consecutive commas
            }
        } else {
            break;
        }
    }

    return !selectorList.selectors.empty();
}

// Parsed selector lists are immutable, so repeated queries with the same
// selector are served from a small LRU. This matters when a selector is reused
// in a loop and for :has(), whose inner selector used to be parsed again for
// every element tested. The cache holds the parsed form only; matching never
// mutates it, so one list can serve any document.
static std::shared_ptr<SelectorList> get_parsed_selectors(const exlib::string& selector)
{
    static LruCache<std::shared_ptr<SelectorList>> s_cache(256, 0, 0);

    std::shared_ptr<SelectorList> list;
    LruCache<std::shared_ptr<SelectorList>>::Resolver resolver =
        [](exlib::string& cached_key, std::shared_ptr<SelectorList>& value) {
            std::shared_ptr<SelectorList> parsed = std::make_shared<SelectorList>();
            if (!parseSelectors(cached_key, *parsed))
                return false;
            value = std::move(parsed);
            return true;
        };

    if (!s_cache.lookup(selector, list, resolver))
        return NULL;

    return list;
}

// Check if element matches a simple selector
static bool matchesSimpleSelector(XmlElement* element, const SimpleSelector& selector, bool isXml)
{
    for (const auto& comp : selector.components) {
        switch (comp.type) {
        case SELECTOR_ELEMENT: {
            if (comp.value != "*") {
                // direct access: get_tagName() would copy the string (and
                // upper-case it in HTML mode) for every element tested
                const exlib::string& tagName = element->tagNameRef();

                // Case insensitive for HTML, case sensitive for XML
                if (isXml) {
                    if (tagName != comp.value)
                        return false;
                } else {
                    if (qstricmp(tagName.c_str(), comp.value.c_str()) != 0)
                        return false;
                }
            }
            break;
        }
        case SELECTOR_ID: {
            exlib::string id;
            element->get_id(id);

            // In HTML mode, ID comparison should be case insensitive
            if (isXml) {
                if (id != comp.value) {
                    return false;
                }
            } else {
                // For HTML, try case insensitive comparison first
                if (qstricmp(id.c_str(), comp.value.c_str()) != 0) {
                    // If standard id attribute doesn't match, try uppercase ID attribute
                    exlib::string upperCaseId = element->get_attribute_or_empty("ID");
                    if (qstricmp(upperCaseId.c_str(), comp.value.c_str()) != 0) {
                        return false;
                    }
                }
            }
            break;
        }
        case SELECTOR_CLASS: {
            exlib::string className;
            element->get_className(className);

            // In HTML mode, if standard class attribute is empty, try uppercase CLASS attribute
            if (!isXml && className.empty()) {
                className = element->get_attribute_or_empty("CLASS");
            }

            if (className.empty()) {
                return false;
            }

            // Check if class name contains the required class
            _parser cp(className);
            bool found = false;
            exlib::string cls;
            cp.skipSpace();
            while (cp.getWord(cls)) {
                if (cls == comp.value) {
                    found = true;
                    break;
                }
                cp.skipSpace();
            }
            if (!found) {
                return false;
            }
            break;
        }
        case SELECTOR_ATTRIBUTE: {
            bool hasAttr;
            element->hasAttribute(comp.attrName, hasAttr);
            if (!hasAttr) {
                return false;
            }

            if (comp.hasAttrValue) {
                exlib::string attrValue = element->get_attribute_or_empty(comp.attrName);

                if (!qstrcmp(comp.attrValue.c_str(), "^=", 2)) {
                    // Prefix match
                    exlib::string prefix = comp.attrValue.substr(2);
                    if (attrValue.substr(0, prefix.length()) != prefix) {
                        return false;
                    }
                } else if (!qstrcmp(comp.attrValue.c_str(), "*=", 2)) {
                    // Contains match
                    exlib::string contains = comp.attrValue.substr(2);
                    if (attrValue.find(contains) == exlib::string::npos) {
                        return false;
                    }
                } else if (!qstrcmp(comp.attrValue.c_str(), "$=", 2)) {
                    // Suffix match
                    exlib::string suffix = comp.attrValue.substr(2);
                    if (attrValue.length() < suffix.length() || attrValue.substr(attrValue.length() - suffix.length()) != suffix) {
                        return false;
                    }
                } else if (!qstrcmp(comp.attrValue.c_str(), "~=", 2)) {
                    // Word match - check if value contains the word as a complete word
                    exlib::string word = comp.attrValue.substr(2);
                    _parser wp(attrValue);
                    bool found = false;
                    exlib::string w;
                    wp.skipSpace();
                    while (wp.getWord(w)) {
                        if (w == word) {
                            found = true;
                            break;
                        }
                        wp.skipSpace();
                    }
                    if (!found) {
                        return false;
                    }
                } else if (!qstrcmp(comp.attrValue.c_str(), "|=", 2)) {
                    // Language match - exact match or prefix followed by hyphen
                    exlib::string lang = comp.attrValue.substr(2);
                    if (attrValue != lang && (attrValue.length() <= lang.length() || attrValue.substr(0, lang.length()) != lang || (attrValue.length() > lang.length() && attrValue[lang.length()] != '-'))) {
                        return false;
                    }
                } else if (comp.attrValue[0] == '=') {
                    // Exact match
                    exlib::string exact = comp.attrValue.substr(1);
                    if (attrValue != exact) {
                        return false;
                    }
                } else {
                    // Legacy: direct comparison (for backward compatibility)
                    if (attrValue != comp.attrValue) {
                        return false;
                    }
                }
            }
            break;
        }
        case SELECTOR_PSEUDO_CLASS: {
            // Handle pseudo-class selectors
            if (comp.value == "first-child") {
                // Check if this is the first element child
                obj_ptr<XmlNode_base> parent;
                element->get_parentNode(parent);
                if (parent) {
                    obj_ptr<XmlNode_base> firstElementChild;
                    XmlNode_base::Union_get_firstElementChild_ret childRes;
                    parent->get_firstElementChild(childRes);
                    firstElementChild = std::get<obj_ptr<XmlNode_base>>(childRes);
                    if (!firstElementChild || firstElementChild.As<XmlElement>() != element) {
                        return false;
                    }
                } else {
                    return false; // no parent, can't be first child
                }
            } else if (comp.value == "last-child") {
                // Check if this is the last element child
                obj_ptr<XmlNode_base> parent;
                element->get_parentNode(parent);
                if (parent) {
                    obj_ptr<XmlNode_base> lastElementChild;
                    XmlNode_base::Union_get_lastElementChild_ret childRes;
                    parent->get_lastElementChild(childRes);
                    lastElementChild = std::get<obj_ptr<XmlNode_base>>(childRes);
                    if (!lastElementChild || lastElementChild.As<XmlElement>() != element) {
                        return false;
                    }
                } else {
                    return false; // no parent, can't be last child
                }
            } else if (!qstrcmp(comp.value.c_str(), "nth-child(", 10)) {
                // Handle nth-child(n) - enhanced implementation
                exlib::string nthValue = comp.value.substr(10);
                if (!nthValue.empty() && nthValue[nthValue.length() - 1] == ')') {
                    nthValue = nthValue.substr(0, nthValue.length() - 1); // remove ')'

                    int a, b;
                    if (!parseNthExpression(nthValue, a, b)) {
                        return false; // malformed nth-child expression
                    }

                    // Find position among element siblings
                    obj_ptr<XmlNode_base> parent;
                    element->get_parentNode(parent);
                    if (parent) {
                        obj_ptr<XmlNodeList_base> children;
                        parent->get_childNodes(children);
                        XmlNodeList* childList = children.As<XmlNodeList>();
                        int position = 1;
                        for (size_t i = 0; i < childList->m_childs.size(); i++) {
                            XmlNodeImpl* childImpl = childList->m_childs[i];
                            if (childImpl->m_type == xml_base::C_ELEMENT_NODE) {
                                if (childImpl->m_node == element) {
                                    // Check if position matches nth-child formula: an + b
                                    if (a == 0) {
                                        return position == b;
                                    } else {
                                        if (a > 0) {
                                            return (position >= b) && ((position - b) % a == 0);
                                        } else {
                                            // For negative a (like -n+3), check if position <= b and (b-position) is divisible by |a|
                                            return (position <= b) && (position > 0) && ((b - position) % (-a) == 0);
                                        }
                                    }
                                }
                                position++;
                            }
                        }
                        return false; // element not found
                    } else {
                        return false; // no parent
                    }
                } else {
                    return false; // malformed nth-child
                }
            } else if (!qstrcmp(comp.value.c_str(), "nth-last-child(", 15)) {
                // Handle nth-last-child(n) - count from the end
                exlib::string nthValue = comp.value.substr(15);
                if (!nthValue.empty() && nthValue[nthValue.length() - 1] == ')') {
                    nthValue = nthValue.substr(0, nthValue.length() - 1); // remove ')'

                    int a, b;
                    if (!parseNthExpression(nthValue, a, b)) {
                        return false; // malformed nth-last-child expression
                    }

                    // Find position among element siblings counting from the end
                    obj_ptr<XmlNode_base> parent;
                    element->get_parentNode(parent);
                    if (parent) {
                        obj_ptr<XmlNodeList_base> children;
                        parent->get_childNodes(children);
                        XmlNodeList* childList = children.As<XmlNodeList>();
                        XmlElement* lastOfType = nullptr;
                        int positionFromEnd = 0;
                        for (int i = childList->m_childs.size() - 1; i >= 0; i--) {
                            XmlNodeImpl* childImpl = childList->m_childs[i];
                            if (childImpl->m_type == xml_base::C_ELEMENT_NODE) {
                                lastOfType = static_cast<XmlElement*>(childImpl->m_node);
                                positionFromEnd++;
                                if (lastOfType == element) {
                                    // Check if position matches nth-last-child formula
                                    if (a == 0) {
                                        return positionFromEnd == b;
                                    } else {
                                        if (a > 0) {
                                            return (positionFromEnd >= b) && ((positionFromEnd - b) % a == 0);
                                        } else {
                                            return (positionFromEnd <= b) && (positionFromEnd > 0) && ((b - positionFromEnd) % (-a) == 0);
                                        }
                                    }
                                }
                            }
                        }
                        return false; // element not found
                    } else {
                        return false; // no parent
                    }
                } else {
                    return false; // malformed nth-last-child
                }
            } else if (comp.value == "only-child") {
                // Check if this is the only element child
                obj_ptr<XmlNode_base> parent;
                element->get_parentNode(parent);
                if (parent) {
                    obj_ptr<XmlNode_base> firstChild;
                    obj_ptr<XmlNode_base> lastChild;
                    XmlNode_base::Union_get_firstElementChild_ret firstRes;
                    XmlNode_base::Union_get_lastElementChild_ret lastRes;
                    parent->get_firstElementChild(firstRes);
                    parent->get_lastElementChild(lastRes);
                    firstChild = std::get<obj_ptr<XmlNode_base>>(firstRes);
                    lastChild = std::get<obj_ptr<XmlNode_base>>(lastRes);
                    if (!firstChild || !lastChild || firstChild != lastChild || firstChild.As<XmlElement>() != element) {
                        return false;
                    }
                } else {
                    return false; // no parent, can't be only child
                }
            } else if (comp.value == "checked") {
                // Check if form element is checked
                exlib::string tagName;
                element->get_tagName(tagName);
                if (qstricmp(tagName.c_str(), "INPUT") == 0) {
                    exlib::string type = element->get_attribute_or_empty("type");
                    if (qstricmp(type.c_str(), "radio") == 0 || qstricmp(type.c_str(), "checkbox") == 0) {
                        bool hasChecked;
                        element->hasAttribute("checked", hasChecked);
                        if (!hasChecked) {
                            return false;
                        }
                    } else {
                        return false; // not a checkable input type
                    }
                } else {
                    return false; // not an input element
                }
            } else if (comp.value == "disabled") {
                // Check if form element is disabled. Per HTML semantics the
                // disabled state propagates: options inside a disabled select
                // or optgroup are disabled as well.
                exlib::string tagName;
                element->get_tagName(tagName);
                bool isOption = !qstricmp(tagName.c_str(), "OPTION");
                bool isOptgroup = !qstricmp(tagName.c_str(), "OPTGROUP");
                if (!isOption && !isOptgroup
                    && qstricmp(tagName.c_str(), "INPUT") != 0
                    && qstricmp(tagName.c_str(), "BUTTON") != 0
                    && qstricmp(tagName.c_str(), "SELECT") != 0
                    && qstricmp(tagName.c_str(), "TEXTAREA") != 0)
                    return false; // not a form element

                bool hasDisabled;
                element->hasAttribute("disabled", hasDisabled);
                if (hasDisabled)
                    return true;

                // Propagate disabled state from an ancestor select/optgroup to
                // option/optgroup elements. A disabled optgroup stops the
                // propagation chain at that point (returns true); otherwise
                // walk up to the enclosing select.
                if (isOption || isOptgroup) {
                    obj_ptr<XmlElement_base> parentEl;
                    XmlNode_base::Union_get_parentElement_ret parentRes;
                    result_t hr = element->get_parentElement(parentRes);
                    if (parentRes.index() == 0)
                        parentEl = std::get<obj_ptr<XmlElement_base>>(parentRes);

                    while (hr.has_value() && parentEl) {
                        exlib::string parentTag;
                        parentEl->get_tagName(parentTag);
                        if (!qstricmp(parentTag.c_str(), "OPTGROUP")) {
                            parentEl->hasAttribute("disabled", hasDisabled);
                            if (hasDisabled)
                                return true;
                            // fall through: check the enclosing select
                        } else if (!qstricmp(parentTag.c_str(), "SELECT")) {
                            parentEl->hasAttribute("disabled", hasDisabled);
                            return hasDisabled;
                        }

                        obj_ptr<XmlElement_base> next;
                        XmlNode_base::Union_get_parentElement_ret nextRes;
                        hr = parentEl->get_parentElement(nextRes);
                        if (nextRes.index() == 0)
                            next = std::get<obj_ptr<XmlElement_base>>(nextRes);
                        parentEl = next;
                    }
                }

                return false;
            } else if (comp.value == "first-of-type") {
                // Check if this is the first element of its type
                exlib::string tagName;
                element->get_tagName(tagName);
                obj_ptr<XmlNode_base> parent;
                element->get_parentNode(parent);
                if (parent) {
                    obj_ptr<XmlNodeList_base> children;
                    parent->get_childNodes(children);
                    XmlNodeList* childList = children.As<XmlNodeList>();
                    for (size_t i = 0; i < childList->m_childs.size(); i++) {
                        XmlNodeImpl* childImpl = childList->m_childs[i];
                        if (childImpl->m_type == xml_base::C_ELEMENT_NODE) {
                            XmlElement* childElement = static_cast<XmlElement*>(childImpl->m_node);
                            exlib::string childTagName;
                            childElement->get_tagName(childTagName);
                            if (qstricmp(childTagName.c_str(), tagName.c_str()) == 0) {
                                return childElement == element;
                            }
                        }
                    }
                    return false;
                } else {
                    return false; // no parent
                }
            } else if (comp.value == "last-of-type") {
                // Check if this is the last element of its type
                exlib::string tagName;
                element->get_tagName(tagName);
                obj_ptr<XmlNode_base> parent;
                element->get_parentNode(parent);
                if (parent) {
                    obj_ptr<XmlNodeList_base> children;
                    parent->get_childNodes(children);
                    XmlNodeList* childList = children.As<XmlNodeList>();
                    XmlElement* lastOfType = nullptr;
                    for (size_t i = 0; i < childList->m_childs.size(); i++) {
                        XmlNodeImpl* childImpl = childList->m_childs[i];
                        if (childImpl->m_type == xml_base::C_ELEMENT_NODE) {
                            XmlElement* childElement = static_cast<XmlElement*>(childImpl->m_node);
                            exlib::string childTagName;
                            childElement->get_tagName(childTagName);
                            if (qstricmp(childTagName.c_str(), tagName.c_str()) == 0) {
                                lastOfType = childElement;
                            }
                        }
                    }
                    return lastOfType == element;
                } else {
                    return false; // no parent
                }
            } else if (comp.value == "only-of-type") {
                // Check if this is the only element of its type
                exlib::string tagName;
                element->get_tagName(tagName);
                obj_ptr<XmlNode_base> parent;
                element->get_parentNode(parent);
                if (parent) {
                    obj_ptr<XmlNodeList_base> children;
                    parent->get_childNodes(children);
                    XmlNodeList* childList = children.As<XmlNodeList>();
                    int count = 0;
                    for (size_t i = 0; i < childList->m_childs.size(); i++) {
                        XmlNodeImpl* childImpl = childList->m_childs[i];
                        if (childImpl->m_type == xml_base::C_ELEMENT_NODE) {
                            XmlElement* childElement = static_cast<XmlElement*>(childImpl->m_node);
                            exlib::string childTagName;
                            childElement->get_tagName(childTagName);
                            if (qstricmp(childTagName.c_str(), tagName.c_str()) == 0) {
                                count++;
                                if (count > 1) {
                                    return false;
                                }
                            }
                        }
                    }
                    return count == 1;
                } else {
                    return false; // no parent
                }
            } else if (!qstrcmp(comp.value.c_str(), "nth-of-type(", 12)) {
                // Handle nth-of-type(n) - similar to nth-child but only count elements of same type
                exlib::string nthValue = comp.value.substr(12);
                if (!nthValue.empty() && nthValue[nthValue.length() - 1] == ')') {
                    nthValue = nthValue.substr(0, nthValue.length() - 1); // remove ')'

                    int a, b;
                    if (!parseNthExpression(nthValue, a, b)) {
                        return false; // malformed nth-of-type expression
                    }

                    // Find position among element siblings of same type
                    exlib::string tagName;
                    element->get_tagName(tagName);
                    obj_ptr<XmlNode_base> parent;
                    element->get_parentNode(parent);
                    if (parent) {
                        obj_ptr<XmlNodeList_base> children;
                        parent->get_childNodes(children);
                        XmlNodeList* childList = children.As<XmlNodeList>();
                        int position = 1;
                        for (size_t i = 0; i < childList->m_childs.size(); i++) {
                            XmlNodeImpl* childImpl = childList->m_childs[i];
                            if (childImpl->m_type == xml_base::C_ELEMENT_NODE) {
                                XmlElement* childElement = static_cast<XmlElement*>(childImpl->m_node);
                                exlib::string childTagName;
                                childElement->get_tagName(childTagName);
                                if (qstricmp(childTagName.c_str(), tagName.c_str()) == 0) {
                                    if (childElement == element) {
                                        // Check if position matches nth-of-type formula
                                        if (a == 0) {
                                            return position == b;
                                        } else {
                                            if (a > 0) {
                                                return (position >= b) && ((position - b) % a == 0);
                                            } else {
                                                return (position <= b) && (position > 0) && ((b - position) % (-a) == 0);
                                            }
                                        }
                                    }
                                    position++;
                                }
                            }
                        }
                        return false; // element not found
                    } else {
                        return false; // no parent
                    }
                } else {
                    return false; // malformed nth-of-type
                }
            } else {
                // Unknown pseudo-class, return false
                return false;
            }
            break;
        }
        case SELECTOR_NOT: {
            // Handle :not() pseudo-class
            // For :not() to match, the element must NOT match ANY of the conditions inside :not()
            for (const auto& notComp : comp.notComponents) {
                SimpleSelector notSelector;
                notSelector.components.push_back(notComp);
                if (matchesSimpleSelector(element, notSelector, isXml)) {
                    return false; // element matches one of the :not() conditions, so it should be excluded
                }
            }
            // Element doesn't match any :not() conditions, so :not() matches
            break;
        }
        case SELECTOR_IS:
        case SELECTOR_WHERE: {
            // Handle :is() and :where() pseudo-classes
            bool matched = false;
            for (const auto& isComp : comp.notComponents) {
                SimpleSelector isSelector;
                isSelector.components.push_back(isComp);
                if (matchesSimpleSelector(element, isSelector, isXml)) {
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                return false;
            }
            break;
        }
        case SELECTOR_HAS: {
            // Handle :has() pseudo-class - check if element has any descendant matching the selector
            bool hasMatch = false;

            // Handle complex selectors stored as string (like ":has(> ul)")
            if (!comp.hasContent.empty()) {
                exlib::string hasContent = comp.hasContent;

                // Check if the has content starts with a combinator
                _parser hasParser(hasContent);
                hasParser.skipSpace();
                char firstChar = hasParser.get();

                if (firstChar == '>' || firstChar == '+' || firstChar == '~') {
                    // Handle combinators at the start
                    if (firstChar == '>') {
                        // Direct child: :has(> ul)
                        hasParser.skip(); // skip '>'
                        hasParser.skipSpace();

                        // Parse the rest as a simple selector
                        SimpleSelector childSelector;
                        if (parseSimpleSelector(hasParser, childSelector, hasContent)) {
                            // Check immediate children only
                            obj_ptr<XmlNodeList_base> children;
                            element->get_childNodes(children);
                            XmlNodeList* childList = children.As<XmlNodeList>();

                            for (XmlNodeImpl* child : childList->m_childs) {
                                if (child->m_type == xml_base::C_ELEMENT_NODE) {
                                    XmlElement* childElement = static_cast<XmlElement*>(child->m_node);
                                    if (matchesSimpleSelector(childElement, childSelector, isXml)) {
                                        hasMatch = true;
                                        break;
                                    }
                                }
                            }
                        }
                    } else if (firstChar == '+') {
                        // Adjacent sibling: :has(+ ul)
                        hasParser.skip(); // skip '+'
                        hasParser.skipSpace();

                        SimpleSelector siblingSelector;
                        if (parseSimpleSelector(hasParser, siblingSelector, hasContent)) {
                            // Check next sibling only
                            obj_ptr<XmlNode_base> parentNode;
                            element->get_parentNode(parentNode);
                            XmlElement* parent = parentNode.As<XmlElement>();
                            if (parent) {
                                obj_ptr<XmlNodeList_base> siblings;
                                parent->get_childNodes(siblings);
                                XmlNodeList* siblingList = siblings.As<XmlNodeList>();

                                bool foundCurrent = false;
                                for (XmlNodeImpl* sibling : siblingList->m_childs) {
                                    if (sibling->m_type == xml_base::C_ELEMENT_NODE) {
                                        XmlElement* siblingElement = static_cast<XmlElement*>(sibling->m_node);
                                        if (foundCurrent) {
                                            if (matchesSimpleSelector(siblingElement, siblingSelector, isXml)) {
                                                hasMatch = true;
                                                break;
                                            }
                                            break; // Only check the immediate next sibling
                                        }
                                        if (siblingElement == element) {
                                            foundCurrent = true;
                                        }
                                    }
                                }
                            }
                        }
                    } else if (firstChar == '~') {
                        // General sibling: :has(~ ul)
                        hasParser.skip(); // skip '~'
                        hasParser.skipSpace();

                        SimpleSelector siblingSelector;
                        if (parseSimpleSelector(hasParser, siblingSelector, hasContent)) {
                            // Check all following siblings
                            obj_ptr<XmlNode_base> parentNode;
                            element->get_parentNode(parentNode);
                            XmlElement* parent = parentNode.As<XmlElement>();
                            if (parent) {
                                obj_ptr<XmlNodeList_base> siblings;
                                parent->get_childNodes(siblings);
                                XmlNodeList* siblingList = siblings.As<XmlNodeList>();

                                bool foundCurrent = false;
                                for (XmlNodeImpl* sibling : siblingList->m_childs) {
                                    if (sibling->m_type == xml_base::C_ELEMENT_NODE) {
                                        XmlElement* siblingElement = static_cast<XmlElement*>(sibling->m_node);
                                        if (foundCurrent) {
                                            if (matchesSimpleSelector(siblingElement, siblingSelector, isXml)) {
                                                hasMatch = true;
                                                break;
                                            }
                                        }
                                        if (siblingElement == element) {
                                            foundCurrent = true;
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    // No leading combinator, try to parse as normal complex selector
                    std::shared_ptr<SelectorList> hasSelectorList = get_parsed_selectors(comp.hasContent);
                    if (hasSelectorList) {
                        for (const auto& complexSel : hasSelectorList->selectors) {
                            if (complexSel.selectors.empty())
                                continue;

                            // The direct child combinator (>) only looks at the
                            // immediate children; every other form matches any
                            // descendant, which is what walkElements() visits
                            // (document order, explicit stack: the recursive
                            // form crashed the process on deep documents).
                            if (complexSel.combinators.size() > 0 && complexSel.combinators[0].type == SELECTOR_CHILD) {
                                std::vector<XmlNodeImpl*>& childs = element->m_childs->m_childs;

                                for (size_t i = 0; i < childs.size(); i++)
                                    if (childs[i]->m_type == xml_base::C_ELEMENT_NODE
                                        && matchesSimpleSelector(static_cast<XmlElement*>(childs[i]->m_node), complexSel.selectors[0], isXml)) {
                                        hasMatch = true;
                                        break;
                                    }
                            } else
                                walkElements(element, false, [&](XmlNodeImpl* node) -> bool {
                                    if (matchesSimpleSelector(static_cast<XmlElement*>(node), complexSel.selectors[0], isXml)) {
                                        hasMatch = true;
                                        return true;
                                    }

                                    return false;
                                });

                            if (hasMatch)
                                break;
                        }
                    }
                }
            }

            // Handle simple selectors for backward compatibility
            for (const auto& hasComp : comp.notComponents) {
                SimpleSelector hasSelector;
                hasSelector.components.push_back(hasComp);

                // Any descendant (the element's children and their subtrees),
                // visited by the iterative walker.
                walkElements(element, false, [&](XmlNodeImpl* node) -> bool {
                    if (matchesSimpleSelector(static_cast<XmlElement*>(node), hasSelector, isXml)) {
                        hasMatch = true;
                        return true;
                    }

                    return false;
                });

                if (hasMatch)
                    break;
            }

            if (!hasMatch) {
                return false;
            }
            break;
        }
        case SELECTOR_PSEUDO_ELEMENT: {
            // Pseudo-elements should never match real elements
            return false;
        }
        default:
            return false;
        }
    }
    return true;
}

// Nearest preceding element sibling, walking the parent's child vector.
// Direct XmlNodeImpl navigation: get_previousSibling()/get_parentNode() return
// CALL_RETURN_NULL without clearing the out parameter, so a naive
// `while (prev) { ...; get_previousSibling(prev); }` loop never terminates at
// the first child -- that is why this walk used to carry an artificial
// sibling/depth counter that silently dropped matches.
static XmlNodeImpl* previousElementSibling(XmlNodeImpl* node)
{
    while (node->m_index > 0) {
        XmlNodeImpl* prev = node->m_parent->m_childs->m_childs[node->m_index - 1];
        if (prev->m_type == xml_base::C_ELEMENT_NODE)
            return prev;
        node = prev;
    }

    return NULL;
}

// Check if element matches complex selector
static bool matchesComplexSelector(XmlElement* element, const ComplexSelector& complexSelector, bool isXml)
{
    if (complexSelector.selectors.empty()) {
        return false;
    }

    // Start from the last selector (the target element)
    int32_t selectorIndex = complexSelector.selectors.size() - 1;

    if (!matchesSimpleSelector(element, complexSelector.selectors[selectorIndex], isXml)) {
        return false;
    }

    if (selectorIndex == 0) {
        return true; // Single selector matched
    }

    // Walk up the DOM tree checking combinators
    XmlElement* currentElement = element;
    selectorIndex--;

    while (selectorIndex >= 0 && currentElement) {
        SelectorCombinator combinator = complexSelector.combinators[selectorIndex];
        const SimpleSelector& targetSelector = complexSelector.selectors[selectorIndex];

        bool found = false;

        if (combinator.type == SELECTOR_DESCENDANT) {
            // Space combinator - any ancestor.  The m_parent chain terminates at
            // the document node, so no artificial depth limit is needed (a limit
            // here silently drops matches on deep trees).
            XmlNodeImpl* parent = currentElement->m_parent;
            while (parent) {
                if (parent->m_type == xml_base::C_ELEMENT_NODE) {
                    XmlElement* parentElement = static_cast<XmlElement*>(parent);
                    if (matchesSimpleSelector(parentElement, targetSelector, isXml)) {
                        currentElement = parentElement;
                        found = true;
                        break;
                    }
                }
                parent = parent->m_parent;
            }
        } else if (combinator.type == SELECTOR_CHILD) {
            // > combinator - direct parent
            XmlNodeImpl* parent = currentElement->m_parent;
            if (parent && parent->m_type == xml_base::C_ELEMENT_NODE) {
                XmlElement* parentElement = static_cast<XmlElement*>(parent);
                if (matchesSimpleSelector(parentElement, targetSelector, isXml)) {
                    currentElement = parentElement;
                    found = true;
                }
            }
        } else if (combinator.type == SELECTOR_ADJACENT_SIBLING) {
            // + combinator - immediately preceding element sibling
            XmlNodeImpl* prev = previousElementSibling(currentElement);
            if (prev && matchesSimpleSelector(static_cast<XmlElement*>(prev), targetSelector, isXml)) {
                currentElement = static_cast<XmlElement*>(prev);
                found = true;
            }
        } else if (combinator.type == SELECTOR_GENERAL_SIBLING) {
            // ~ combinator - any preceding element sibling
            XmlNodeImpl* prev = previousElementSibling(currentElement);
            while (prev) {
                if (matchesSimpleSelector(static_cast<XmlElement*>(prev), targetSelector, isXml)) {
                    currentElement = static_cast<XmlElement*>(prev);
                    found = true;
                    break;
                }
                prev = previousElementSibling(prev);
            }
        }

        if (!found) {
            return false;
        }

        selectorIndex--;
    }

    return true;
}

// Helper: check a single element against every selector in the list and record
// it once when it matches.  Returns true when the caller must stop (firstOnly
// and the element matched).
static bool queryElementSelf(XmlElement* element, const SelectorList& selectorList, obj_ptr<XmlNodeList>& results, bool firstOnly, bool isXml)
{
    for (size_t i = 0; i < selectorList.selectors.size(); i++) {
        if (matchesComplexSelector(element, selectorList.selectors[i], isXml)) {
            results->appendRef(element);
            return firstOnly;
        }
    }

    return false;
}

// Helper function to recursively check elements and their descendants
static void queryElementsRecursive(XmlElement* element, const SelectorList& selectorList, obj_ptr<XmlNodeList>& results, bool firstOnly, bool isXml)
{
    walkElements(element, true, [&](XmlNodeImpl* node) -> bool {
        return queryElementSelf(static_cast<XmlElement*>(node), selectorList, results, firstOnly, isXml);
    });
}

// Collect matching elements from the subtree.
//
// includeRoot selects the semantics of the query origin:
//   false - element-level querySelector(All) searches descendants only (CSS spec)
//   true  - a query started at a document must also match the document element
//           itself, so that doc.querySelector('html') finds the root
static void queryElements(XmlElement* root, const SelectorList& selectorList, obj_ptr<XmlNodeList>& results, bool firstOnly, bool isXml, bool includeRoot)
{
    // walkElements() is iterative: a deep document must not overflow the C++
    // stack here (the old recursive version crashed the process at ~2500 levels)
    walkElements(root, includeRoot, [&](XmlNodeImpl* node) -> bool {
        return queryElementSelf(static_cast<XmlElement*>(node), selectorList, results, firstOnly, isXml);
    });
}

// Fast path for the common selectors: answer a single compound simple selector
// (no combinators, no pseudo-classes, no :has/:not/:is) from the document
// indexes instead of walking the tree.
//
//   #id            -> byId (document-order first element)
//   tag            -> byTag, then filter the candidates
//   tag.class      -> same
//
// Anything else -- universal selector, class-only, attribute-only, pseudo
// classes, combinators, or an element-level query root -- returns false and the
// caller falls back to queryElements().  The index is document-level and its
// results include the document element when it matches, so this only applies to
// queries started at the document (includeRoot == true, decision D5).  An
// element-level query such as doc.documentElement.querySelectorAll('root') must
// stay descendant-only and therefore always uses the walk.
//
// Returns true when the query was answered (possibly with zero matches).
static bool queryByIndex(XmlElement* root, const SelectorList& selectorList,
    obj_ptr<XmlNodeList>& results, bool firstOnly, bool isXml, bool includeRoot)
{
    if (!includeRoot || !XmlDocument::useQueryIndex())
        return false;

    XmlDocument* doc = root->document();
    if (!doc || doc->documentElement() != root)
        return false;

    if (selectorList.selectors.size() != 1)
        return false;

    const ComplexSelector& cs = selectorList.selectors[0];
    if (cs.selectors.size() != 1)
        return false;

    const SimpleSelector& simple = cs.selectors[0];
    if (simple.components.empty())
        return false;

    const SelectorComponent* idComp = NULL;
    const SelectorComponent* tagComp = NULL;

    // A single-component selector is exactly what the index key matches, so the
    // candidate does not have to be re-checked; with more components (tag.class,
    // #id[attr], ...) matchesSimpleSelector() verifies the remaining ones.
    bool needFilter = simple.components.size() > 1;

    for (size_t i = 0; i < simple.components.size(); i++) {
        const SelectorComponent& c = simple.components[i];

        if (c.type == SELECTOR_ID) {
            if (idComp)
                return false; // several ids can never match
            idComp = &c;
        } else if (c.type == SELECTOR_ELEMENT) {
            if (c.value == "*" || tagComp)
                return false; // universal selector has no key
            tagComp = &c;
        } else if (c.type == SELECTOR_CLASS) {
            continue; // verified by matchesSimpleSelector() below
        } else
            return false; // attribute / pseudo class / ...
    }

    if (idComp) {
        // byId keeps only the first element in document order, which is exactly
        // what querySelector() must return; a full list needs the walk
        if (!firstOnly)
            return false;

        if (doc->m_idIndex.epoch != doc->m_queryEpoch)
            doc->buildIdIndex();

        auto it = doc->m_idIndex.byId.find(idComp->value);
        if (it == doc->m_idIndex.byId.end())
            return true;

        if (!needFilter || matchesSimpleSelector(it->second, simple, isXml))
            results->appendRef(it->second);

        return true;
    }

    if (!tagComp) {
        // class-only: a single class token is served by the class index
        if (idComp || simple.components.size() != 1 || simple.components[0].type != SELECTOR_CLASS)
            return false;

        if (doc->m_classIndex.epoch != doc->m_queryEpoch)
            doc->buildClassIndex();

        auto it = doc->m_classIndex.byClass.find(simple.components[0].value);
        if (it == doc->m_classIndex.byClass.end())
            return true;

        std::vector<XmlElement*>& els = it->second;
        for (size_t i = 0; i < els.size(); i++) {
            results->appendRef(els[i]);
            if (firstOnly)
                return true;
        }

        return true;
    }

    if (doc->m_tagIndex.epoch != doc->m_queryEpoch)
        doc->buildTagIndex();

    // HTML documents store the upper-case tag name in the index
    exlib::string key(tagComp->value);
    if (!isXml)
        exlib::qstrupr(key);

    auto it = doc->m_tagIndex.byTag.find(key);
    if (it == doc->m_tagIndex.byTag.end())
        return true;

    std::vector<XmlElement*>& els = it->second;
    for (size_t i = 0; i < els.size(); i++) {
        if (!needFilter || matchesSimpleSelector(els[i], simple, isXml)) {
            results->appendRef(els[i]);
            if (firstOnly)
                return true;
        }
    }

    return true;
}

result_t XmlElement::matches(exlib::string selectors, bool& retVal)
{
    if (selectors.empty()) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'matches': The provided selector is empty.");
    }

    std::shared_ptr<SelectorList> selectorList = get_parsed_selectors(selectors);
    if (!selectorList) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'matches': The provided selector is invalid.");
    }

    // Check if the element matches any of the selectors
    for (const auto& complexSelector : selectorList->selectors) {
        if (matchesComplexSelector(this, complexSelector, m_isXml)) {
            retVal = true;
            return result_t(); // Element matches the selector
        }
    }

    retVal = false; // No match found
    return result_t();
}

result_t XmlElement::closest(exlib::string selectors, Union_closest_ret& retVal)
{
    if (selectors.empty()) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'closest': The provided selector is empty.");
    }

    std::shared_ptr<SelectorList> selectorList = get_parsed_selectors(selectors);
    if (!selectorList) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'closest': The provided selector is invalid.");
    }

    // Start from the current element and walk up the DOM tree
    XmlElement* current = this;
    while (current) {
        // Check if current element matches any of the selectors
        for (const auto& complexSelector : selectorList->selectors) {
            if (matchesComplexSelector(current, complexSelector, m_isXml)) {
                retVal = current;
                return result_t();
            }
        }

        // Move to parent element
        if (!current->m_parent || current->m_parent->m_type != xml_base::C_ELEMENT_NODE)
            break;
        current = static_cast<XmlElement*>(current->m_parent->m_node);
    }

    retVal = nullptr;
    return result_t::return_null();
}

result_t XmlElement::querySelector(exlib::string selectors, Union_querySelector_ret& retVal)
{
    return querySelectorImpl(selectors, false, retVal);
}

result_t XmlElement::querySelectorImpl(exlib::string selectors, bool includeRoot, Union_querySelector_ret& retVal)
{
    if (selectors.empty()) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'querySelector': The provided selector is empty.");
    }

    std::shared_ptr<SelectorList> selectorList = get_parsed_selectors(selectors);
    if (!selectorList) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'querySelector': The provided selector is invalid.");
    }

    obj_ptr<XmlNodeList> results = new XmlNodeList(NULL);
    if (!queryByIndex(this, *selectorList, results, true, m_isXml, includeRoot))
        queryElements(this, *selectorList, results, true, m_isXml, includeRoot);

    if (results->m_childs.size() > 0) {
        XmlNodeImpl* firstMatch = results->m_childs[0];
        if (firstMatch->m_type == xml_base::C_ELEMENT_NODE) {
            retVal = static_cast<XmlElement*>(firstMatch->m_node);
            return result_t();
        }
    }

    retVal = nullptr;
    return result_t::return_null();
}

result_t XmlElement::querySelectorAll(exlib::string selectors, Union_querySelectorAll_ret& retVal)
{
    return querySelectorAllImpl(selectors, false, retVal);
}

result_t XmlElement::querySelectorAllImpl(exlib::string selectors, bool includeRoot, Union_querySelectorAll_ret& retVal)
{
    if (selectors.empty()) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'querySelectorAll': The provided selector is empty.");
    }

    std::shared_ptr<SelectorList> selectorList = get_parsed_selectors(selectors);
    if (!selectorList) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_code("ERR_INVALID_SELECTOR").with_message("SyntaxError: Failed to execute 'querySelectorAll': The provided selector is invalid.");
    }

    obj_ptr<XmlNodeList> results = new XmlNodeList(NULL);
    if (!queryByIndex(this, *selectorList, results, false, m_isXml, includeRoot))
        queryElements(this, *selectorList, results, false, m_isXml, includeRoot);

    retVal = results;
    return result_t();
}

}
