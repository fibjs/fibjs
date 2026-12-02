/**
 * @file ts_strip.cpp
 * @brief TypeScript type stripping implementation (UTF-8 version)
 * 
 * This implementation strictly follows TypeRunner's parser logic.
 * Key functions are ported from TypeRunner/src/parser2.h
 */

#include "ts_strip.h"
#include "Scanner.h"
#include <vector>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <cstdio>
#include <cstdlib>
#include <stdexcept>

#if defined(__aarch64__)
#include <arm_neon.h>
#elif defined(__SSE2__)
#include <emmintrin.h>
#endif
namespace fibjs {
namespace ts_strip {

using namespace ts;

/**
 * Operator precedence levels (from TypeRunner/src/utilities.h)
 */
enum class OperatorPrecedence {
    Comma,
    Spread,
    Yield,
    Assignment,
    Conditional,
    Coalesce = Conditional,
    LogicalOR,
    LogicalAND,
    BitwiseOR,
    BitwiseXOR,
    BitwiseAND,
    Equality,
    Relational,
    Shift,
    Additive,
    Multiplicative,
    Exponentiation,
    Unary,
    Update,
    LeftHandSide,
    Member,
    Primary,
    Highest = Primary,
    Lowest = Comma,
    Invalid = -1,
};

/**
 * Get binary operator precedence (from TypeRunner/src/utilities.cpp)
 */
int getBinaryOperatorPrecedence(SyntaxKind kind) {
    switch (kind) {
        case SyntaxKind::QuestionQuestionToken: return (int)OperatorPrecedence::Coalesce;
        case SyntaxKind::BarBarToken: return (int)OperatorPrecedence::LogicalOR;
        case SyntaxKind::AmpersandAmpersandToken: return (int)OperatorPrecedence::LogicalAND;
        case SyntaxKind::BarToken: return (int)OperatorPrecedence::BitwiseOR;
        case SyntaxKind::CaretToken: return (int)OperatorPrecedence::BitwiseXOR;
        case SyntaxKind::AmpersandToken: return (int)OperatorPrecedence::BitwiseAND;
        case SyntaxKind::EqualsEqualsToken:
        case SyntaxKind::ExclamationEqualsToken:
        case SyntaxKind::EqualsEqualsEqualsToken:
        case SyntaxKind::ExclamationEqualsEqualsToken: return (int)OperatorPrecedence::Equality;
        case SyntaxKind::LessThanToken:
        case SyntaxKind::GreaterThanToken:
        case SyntaxKind::LessThanEqualsToken:
        case SyntaxKind::GreaterThanEqualsToken:
        case SyntaxKind::InstanceOfKeyword:
        case SyntaxKind::InKeyword:
        case SyntaxKind::AsKeyword:
        case SyntaxKind::SatisfiesKeyword: return (int)OperatorPrecedence::Relational;
        case SyntaxKind::LessThanLessThanToken:
        case SyntaxKind::GreaterThanGreaterThanToken:
        case SyntaxKind::GreaterThanGreaterThanGreaterThanToken: return (int)OperatorPrecedence::Shift;
        case SyntaxKind::PlusToken:
        case SyntaxKind::MinusToken: return (int)OperatorPrecedence::Additive;
        case SyntaxKind::AsteriskToken:
        case SyntaxKind::SlashToken:
        case SyntaxKind::PercentToken: return (int)OperatorPrecedence::Multiplicative;
        case SyntaxKind::AsteriskAsteriskToken: return (int)OperatorPrecedence::Exponentiation;
        default: return -1;
    }
}

// Single byte overwrite
struct Overwrite {
    int pos;
    uint8_t value;
    Overwrite(int p, uint8_t v) : pos(p), value(v) {}
};

// Result containing overwrites (replacements are now applied inline)
struct StripResult {
    std::vector<Overwrite> overwrites;
};

/**
 * TypeScript stripper - follows TypeRunner's parser logic (UTF-8 version)
 */
class TsStrip {
public:
    static constexpr int MAX_RECURSION_DEPTH = 500;

    TsStrip(uint8_t* src, size_t length, std::vector<Token> tokens)
        : m_src(src)
        , m_length(length)
        , m_tokens(std::move(tokens))
        , m_tokenIndex(0)
        , m_disallowInContext(false)
        , m_allowReturnTypeInArrowFunction(true)
        , m_ambientDeclaration(false)
        , m_firstBacktick(-1)
        , m_recursionDepth(0)
    {
        const uint8_t* backtick = (const uint8_t*)memchr(m_src, '`', m_length);
        if (backtick) {
            m_firstBacktick = (int)(backtick - m_src);
        }
    }
    
    void strip();

    // Parse and return replacements/overwrites without applying them
    StripResult parse();
    
private:
    uint8_t* m_src;
    size_t m_length;
    std::vector<Token> m_tokens;
    size_t m_tokenIndex;
    bool m_disallowInContext;
    bool m_allowReturnTypeInArrowFunction;  // Like TypeScript's allowReturnTypeInArrowFunction parameter

    // Scoped update of m_allowReturnTypeInArrowFunction. TypeScript threads this
    // value as a parameter of a single parseAssignmentExpressionOrHigher call:
    // it reaches the leading parenthesised/async arrow and the conditional's true
    // branch, while every nested expression context (object and array literals,
    // argument lists, parameter defaults, ...) starts a fresh scope with `true`.
    // Keeping the previous value and restoring it on exit gives the member the
    // same lifetime as TypeScript's parameter, so the false state of a ternary's
    // true branch cannot leak into the expressions nested inside it.
    struct ArrowReturnTypeScope {
        bool& m_flag;
        bool m_saved;
        ArrowReturnTypeScope(bool& flag, bool allow)
            : m_flag(flag)
            , m_saved(flag)
        {
            m_flag = allow;
        }
        ~ArrowReturnTypeScope()
        {
            m_flag = m_saved;
        }
    };

    // Inside `declare ...` / `export declare ...`: the declaration is erased as a
    // whole, so TS-only syntax in it (e.g. parameter properties) has no runtime
    // meaning and must not be rejected.
    bool m_ambientDeclaration;
    // Offset of the first backtick, or -1. Brace bookkeeping in scanAllTokens() only
    // changes token kinds inside a template expression, so a regex that starts before
    // any backtick cannot be affected by braces in its body.
    int m_firstBacktick;
    int m_recursionDepth;
    
    std::vector<Overwrite> m_overwrites;

    // Code that has to be inserted into the stripped source (parameter properties
    // are lowered into `this.x = x;` at the top of the constructor body, and an
    // in-place buffer cannot grow).
    struct Insertion {
        int pos;
        exlib::string text;
        Insertion(int p, exlib::string t)
            : pos(p)
            , text(std::move(t))
        {
        }
    };
    std::vector<Insertion> m_insertions;

    // Parameter property names collected by parseParameters() for the constructor
    // being parsed; lowered when its body starts.
    std::vector<exlib::string> m_paramProps;

    // The enum being parsed: its name (an initialiser may not reference it, and the
    // reverse mapping is written against it) and the members seen so far with their
    // values, so an initialiser referencing a sibling member can be spotted.
    exlib::string m_enumName;
    std::vector<std::pair<exlib::string, double>> m_enumValues;

    // Alias of the namespace body being parsed (`_N` for `namespace N`), empty
    // outside one. `export` members inside the body are attached to it.
    exlib::string m_namespaceAlias;

public:
    bool hasInsertions() const { return !m_insertions.empty(); }

    // Bytes the insertions add to the stripped source.
    size_t insertionsSize() const
    {
        size_t extra = 0;
        for (const auto& ins : m_insertions) {
            extra += ins.text.length();
        }
        return extra;
    }

    // Bytes the result needs: the source length, plus the lowered assignments.
    size_t resultSize() const { return m_length + insertionsSize(); }

                                                                                                                                /**
     * Write the stripped source with the insertions applied into `dst`, which must
     * hold resultSize() bytes.
     *
     * exlib::string grows to exactly the requested size - there is no geometric
     * slack - so assembling the result with append() in a loop reallocates and
     * recopies the whole prefix on every insertion, which is quadratic. Reserve once
     * and copy the pieces instead.
     */
    void buildInto(uint8_t* dst) const
    {
        if (m_insertions.empty()) {
            memcpy(dst, m_src, m_length);
            return;
        }

        std::vector<const Insertion*> sorted;
        sorted.reserve(m_insertions.size());
        for (const auto& ins : m_insertions) {
            sorted.push_back(&ins);
        }
        std::sort(sorted.begin(), sorted.end(),
            [](const Insertion* a, const Insertion* b) { return a->pos < b->pos; });

        size_t pos = 0;
        size_t written = 0;
        for (const Insertion* ins : sorted) {
            size_t at = ins->pos < 0 ? 0 : (size_t)ins->pos;
            if (at > m_length) {
                at = m_length;
            }
            if (at > pos) {
                memcpy(dst + written, m_src + pos, at - pos);
                written += at - pos;
                pos = at;
            }
            memcpy(dst + written, ins->text.c_str(), ins->text.length());
            written += ins->text.length();
        }
        if (pos < m_length) {
            memcpy(dst + written, m_src + pos, m_length - pos);
        }
    }

    // The stripped source with all insertions applied.
    exlib::string buildResult() const
    {
        if (m_insertions.empty()) {
            return exlib::string((const char*)m_src, m_length);
        }

        exlib::string out;
        out.resize(resultSize());
        buildInto((uint8_t*)out.data());
        return out;
    }

private:

    void checkRecursionDepth() {
        if (m_recursionDepth > MAX_RECURSION_DEPTH) {
            throw std::runtime_error("Maximum recursion depth exceeded");
        }
    }

    // ========== Token access (basic) ==========
    const Token& currentToken() const {
        if (m_tokenIndex >= m_tokens.size()) {
            return m_tokens.back();
        }
        return m_tokens[m_tokenIndex];
    }
    
    const Token& nextToken() {
        const int prevEnd = currentToken().end;
        if (m_tokenIndex < m_tokens.size() - 1) {
            m_tokenIndex++;
            // If the previous token was logically "rescanned" into a larger token span
            // (e.g. /.../g as RegularExpressionLiteral), skip any pre-scanned tokens
            // that fall within that merged span.
            while (m_tokenIndex < m_tokens.size() - 1 && m_tokens[m_tokenIndex].pos < prevEnd) {
                m_tokenIndex++;
            }
        }
        return currentToken();
    }

                                                                                                                                /**
     * Can the regex body [start, p) have invalidated the tokens that follow it?
     *
     * scanAllTokens() only carries state for template literals (brace depth) and it
     * consumes text inside strings / templates / comments. So the token stream after
     * a regex literal is still valid unless the body contains a quote, a backtick, a
     * brace, or a comment starter - i.e. regexes that match quotes, braces,
     * backticks or slashes. Plain bodies (letters, digits, spaces, punctuation) need
     * no repair at all.
     */
    bool regexBodyNeedsRescan(int start, int p) const {
        // A `/` right after the regex (i.e. the closing slash followed by `*` or `/`)
        // also starts a comment in the first pass, so it needs the rebuild too.
        if (p < (int)m_length && (m_src[p] == '*' || m_src[p] == '/')) {
            return true;
        }
        for (int i = start; i < p; i++) {
            switch (m_src[i]) {
                case '\'':
                case '"':
                case '`':
                    return true;
                case '{':
                case '}':
                    // Quantifiers like `/{1,3}/` are common; braces only matter when
                    // the scanner could be tracking a template expression here.
                    if (m_firstBacktick >= 0 && m_firstBacktick < start) {
                        return true;
                    }
                    break;
                case '/':
                    if (i + 1 < p && (m_src[i + 1] == '/' || m_src[i + 1] == '*')) {
                        return true;
                    }
                    break;
                default:
                    break;
            }
        }
        return false;
    }

    bool reScanSlashTokenAsRegularExpressionLiteral() {
        SyntaxKind k = token();
        if (k != SyntaxKind::SlashToken && k != SyntaxKind::SlashEqualsToken) {
            return false;
        }

        auto isUnicodeLineBreakAt = [&](int pos) -> bool {
            if (pos + 2 >= (int)m_length) {
                return false;
            }
            uint8_t b0 = m_src[pos];
            if (b0 != 0xE2) {
                return false;
            }
            uint8_t b1 = m_src[pos + 1];
            uint8_t b2 = m_src[pos + 2];
            return b1 == 0x80 && (b2 == 0xA8 || b2 == 0xA9); // U+2028/U+2029
        };

        Token& t = m_tokens[m_tokenIndex];
        const int start = t.pos;
        int p = start + 1;
        bool inEscape = false;
        bool inCharacterClass = false;

        const int end = (int)m_length;
        while (true) {
            if (p >= end) {
                return false;
            }

            const uint8_t ch = m_src[p];
            if (ch == '\n' || ch == '\r' || isUnicodeLineBreakAt(p)) {
                return false;
            }

            if (inEscape) {
                inEscape = false;
            } else if (ch == '/' && !inCharacterClass) {
                p++;
                break;
            } else if (ch == '[') {
                inCharacterClass = true;
            } else if (ch == '\\') {
                inEscape = true;
            } else if (ch == ']') {
                inCharacterClass = false;
            }

            p++;
        }

        // Scan flags (only valid ECMAScript regexp flags, avoid swallowing identifiers)
        uint16_t flagsMask = 0;
        auto flagBit = [](uint8_t ch) -> uint16_t {
            switch (ch) {
                case 'd': case 'D': return 1u << 0;
                case 'g': case 'G': return 1u << 1;
                case 'i': case 'I': return 1u << 2;
                case 'm': case 'M': return 1u << 3;
                case 's': case 'S': return 1u << 4;
                case 'u': case 'U': return 1u << 5;
                case 'v': case 'V': return 1u << 6;
                case 'y': case 'Y': return 1u << 7;
                default: return 0;
            }
        };
        while (p < end) {
            const uint8_t ch = m_src[p];
            if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
                uint16_t bit = flagBit(ch);
                if (bit == 0 || (flagsMask & bit)) {
                    break;
                }
                flagsMask |= bit;
                p++;
                continue;
            }
            break;
        }

        t.kind = SyntaxKind::RegularExpressionLiteral;
        const int oldEnd = t.end;
        t.end = p;
        
        // If the regex extends beyond the original token end, the original token stream
        // after the slash may already be corrupted. This is especially true inside
        // template expressions, where the scanner needs template nesting context to
        // correctly turn the closing `}` into TemplateMiddle/TemplateTail. Re-scan the
        // remaining suffix from the end of the regex with reconstructed template state.
        //
        // Re-scanning costs O(rest of file), so it is only done when the regex body can
        // actually have changed the scanner's state (see regexBodyNeedsRescan): doing it
        // for every regex made regex-heavy files quadratic (a 64 KB file with 4.5k
        // regexes took minutes).
        if (p > oldEnd && m_tokenIndex + 1 < m_tokens.size()) {
            if (!regexBodyNeedsRescan(start, p)) {
                // Cheap path: the following tokens are still valid, and nextToken()
                // already skips tokens whose pos falls inside the regex span. Absorb
                // those leftovers into the regex token so that neighbour lookups
                // (getPrevTokenEnd, fixASI) see a regex literal, exactly as they would
                // after a rebuild.
                for (size_t i = m_tokenIndex + 1; i < m_tokens.size(); i++) {
                    Token& leftover = m_tokens[i];
                    if (leftover.pos >= p) {
                        break;
                    }
                    if (leftover.end > p) {
                        // The closing slash of the regex merged with a following `=`
                        // (`/re/=`): the only `/`-prefixed multi-char token left, since
                        // `//` and `/*` are excluded above.
                        if (leftover.kind == SyntaxKind::SlashEqualsToken) {
                            leftover.kind = SyntaxKind::EqualsToken;
                            leftover.pos = p;
                        }
                        break;
                    }
                    leftover = t;
                }
                return true;
            }

            Scanner rescanner(m_src, m_length);
            rescanner.setTextPos(p);

            std::vector<int> templateDepthStack;
            int braceDepth = 0;
            for (size_t i = 0; i <= m_tokenIndex && i < m_tokens.size(); i++) {
                SyntaxKind existingKind = m_tokens[i].kind;
                if (existingKind == SyntaxKind::TemplateHead) {
                    templateDepthStack.push_back(braceDepth);
                } else if (existingKind == SyntaxKind::TemplateTail) {
                    if (!templateDepthStack.empty()) {
                        templateDepthStack.pop_back();
                    }
                } else if (existingKind == SyntaxKind::OpenBraceToken) {
                    braceDepth++;
                } else if (existingKind == SyntaxKind::CloseBraceToken) {
                    if (braceDepth > 0) {
                        braceDepth--;
                    }
                }
            }

            auto updateTemplateScannerState = [&](SyntaxKind& kind) {
                if (kind == SyntaxKind::TemplateHead) {
                    templateDepthStack.push_back(braceDepth);
                } else if (kind == SyntaxKind::TemplateTail) {
                    if (!templateDepthStack.empty()) {
                        templateDepthStack.pop_back();
                    }
                } else if (kind == SyntaxKind::OpenBraceToken) {
                    braceDepth++;
                } else if (kind == SyntaxKind::CloseBraceToken) {
                    if (!templateDepthStack.empty() && braceDepth == templateDepthStack.back()) {
                        rescanner.reScanTemplateToken();
                        kind = rescanner.getToken();
                        if (kind == SyntaxKind::TemplateTail) {
                            templateDepthStack.pop_back();
                        }
                    } else if (braceDepth > 0) {
                        braceDepth--;
                    }
                }
            };

            std::vector<Token> newTokens;
            while (true) {
                SyntaxKind kind = rescanner.scan();
                updateTemplateScannerState(kind);
                newTokens.push_back(Token(kind, rescanner.getTokenStart(), rescanner.getTokenEnd(), rescanner.hasPrecedingLineBreak()));
                if (kind == SyntaxKind::EndOfFileToken) {
                    break;
                }
            }

            m_tokens.erase(m_tokens.begin() + m_tokenIndex + 1, m_tokens.end());
            m_tokens.insert(m_tokens.end(), newTokens.begin(), newTokens.end());
        }
        
        return true;
    }
    
    const Token& peekToken(int offset = 1) const {
        size_t idx = m_tokenIndex + offset;
        if (idx >= m_tokens.size()) {
            return m_tokens.back();
        }
        return m_tokens[idx];
    }
    
    SyntaxKind token() const { return currentToken().kind; }
    int getNodePos() const { return currentToken().pos; }
    int getNodeEnd() const { return currentToken().end; }
    int getPrevTokenEnd() const {
        // Get end position of previous token
        if (m_tokenIndex > 0) {
            return m_tokens[m_tokenIndex - 1].end;
        }
        return 0;
    }

    /**
     * End of the span erased for a TypeScript fragment - an annotation, a type
     * argument list, a heritage clause without its type arguments, a modifier,
     * an `import { type A }` specifier.
     *
     * The span normally reaches the first byte of the next token, because a
     * rescan can leave part of the fragment inside that token: `Array<T>= []`
     * reads `>=` as one token, so the `>` has to be erased with its start.
     * A comment is not part of the fragment, though - it sits in the trivia
     * between the fragment and what follows, and every reference keeps it:
     *
     *     const a: number /* c *\/ = 1;   ->  const a         /* c *\/ = 1;
     *
     * The other half of the rule is that a whole erased statement ends at its
     * own last token (`getPrevTokenEnd()`), so the comments around it survive -
     * including the doc comment in front of the next declaration. A comment
     * inside erased *syntax* (a type, a type argument list, a whole interface)
     * is erased with it, which is what TypeScript, amaro and ts-blank-space do.
     */
    int erasureEnd() const {
        int end = getNodePos();
        for (int i = getPrevTokenEnd(); i + 1 < end; i++) {
            if (m_src[i] == '/' && (m_src[i + 1] == '/' || m_src[i + 1] == '*')) {
                return i;
            }
        }
        return end;
    }

                                                                                                                                /**
     * Index of the first token whose `pos` is >= `pos`, or m_tokens.size() when
     * there is no such token.
     *
     * Tokens are ordered by source position, so start from the current parse
     * cursor and walk outwards. Scanning from token 0 on every call used to make
     * stripping O(n^2) on large files (one scan per erased type declaration /
     * ASI fix): a 8 MB file took ~7 s instead of ~50 ms.
     */
    size_t tokenIndexAtOrAfter(int pos) const {
        if (m_tokens.empty()) {
            return 0;
        }
        const size_t last = m_tokens.size() - 1;
        size_t i = m_tokenIndex < last ? m_tokenIndex : last;
        while (i > 0 && m_tokens[i].pos >= pos) {
            i--;
        }
        if (m_tokens[i].pos >= pos) {
            return i; // reached index 0
        }
        while (i <= last && m_tokens[i].pos < pos) {
            i++;
        }
        return i;
    }

    bool isEOF() const { return token() == SyntaxKind::EndOfFileToken; }
    
    // ========== Replacement recording ==========
    //
    // Erase [start, end): every byte becomes a space, except line breaks (a
    // stripped type must not move the following line) and the bytes of
    // U+2028/U+2029 (they are line terminators too, and a multi-byte sequence
    // has to survive intact).
    //
    // This is the hot loop of the stripper: a type annotation is typically a
    // handful of bytes, but a whole erased declaration (an interface, a `declare
    // module` block) is one call over hundreds or thousands of bytes, and it is
    // where most of the strip time goes.
    void addReplacement(int start, int end) {
        int limit = end < (int)m_length ? end : (int)m_length;

        // The scalar body shared by every architecture, and the handler for a
        // window the vector loop cannot take. Returns where it stopped: a
        // U+2028/U+2029 that straddles a block boundary consumes bytes past `to`,
        // and the vector loop must not resume in the middle of that sequence.
        auto eraseScalar = [this](int from, int to) -> int {
            int k = from;
            for (; k < to; k++) {
                uint8_t ch = m_src[k];
                if (ch == 0xE2 && k + 2 < (int)m_length) {
                    uint8_t b1 = m_src[k + 1];
                    uint8_t b2 = m_src[k + 2];
                    if (b1 == 0x80 && (b2 == 0xA8 || b2 == 0xA9)) {
                        k += 2;
                        continue;
                    }
                }
                if (ch != '\n' && ch != '\r') {
                    m_src[k] = ' ';
                }
            }
            return k;
        };

        int i = start;

#if defined(__aarch64__)
        {
            const uint8x16_t nl = vdupq_n_u8('\n');
            const uint8x16_t cr = vdupq_n_u8('\r');
            const uint8x16_t sp = vdupq_n_u8(' ');
            const uint8x16_t e2 = vdupq_n_u8(0xE2);

            for (; i + 16 <= limit;) {
                uint8x16_t v = vld1q_u8(m_src + i);

                // A 0xE2 may begin U+2028/U+2029, which must be left alone. The
                // handler for those spans three bytes, so it cannot be expressed
                // lane by lane: only the block that contains one goes scalar.
                if (vmaxvq_u8(vceqq_u8(v, e2)) != 0) {
                    i = eraseScalar(i, i + 16);
                    continue;
                }

                uint8x16_t keep = vorrq_u8(vceqq_u8(v, nl), vceqq_u8(v, cr));
                vst1q_u8(m_src + i, vbslq_u8(keep, v, sp));
                i += 16;
            }
        }
#elif defined(__SSE2__)
        {
            const __m128i nl = _mm_set1_epi8('\n');
            const __m128i cr = _mm_set1_epi8('\r');
            const __m128i sp = _mm_set1_epi8(' ');
            const __m128i e2 = _mm_set1_epi8((char)0xE2);

            for (; i + 16 <= limit;) {
                __m128i v = _mm_loadu_si128((const __m128i*)(m_src + i));

                // A 0xE2 may begin U+2028/U+2029, which must be left alone. The
                // handler for those spans three bytes, so it cannot be expressed
                // lane by lane: only the block that contains one goes scalar.
                if (_mm_movemask_epi8(_mm_cmpeq_epi8(v, e2))) {
                    i = eraseScalar(i, i + 16);
                    continue;
                }

                __m128i keep = _mm_or_si128(_mm_cmpeq_epi8(v, nl), _mm_cmpeq_epi8(v, cr));
                // keep ? v : ' ' - andnot(keep, sp) preserves the line breaks.
                _mm_storeu_si128((__m128i*)(m_src + i),
                    _mm_or_si128(_mm_and_si128(keep, v), _mm_andnot_si128(keep, sp)));
                i += 16;
            }
        }
#endif
        eraseScalar(i, limit);
    }
    
    // Names declared so far in each scope currently being parsed, innermost
    // last. TypeScript merges declarations that share a name - enum with enum,
    // class with namespace, function with namespace - and emits them as one
    // binding, but fibjs lowers each declaration where it stands. A second one
    // therefore either collides or, worse, silently replaces the first:
    //
    //   enum E { A = 1 } enum E { B = 2 }   ->  var E={A:1}...; var E={B:2}...;
    //
    // The second `var` is legal JavaScript, so nothing complains and the first
    // enum's members are gone. Refusing is the only honest answer until the
    // merge is implemented.
    std::vector<std::vector<exlib::string>> m_scopes;
    // Class/function declarations are legal merge partners for a namespace, so
    // they are remembered separately: a namespace must not emit `let N;` when
    // that binding already exists.
    std::vector<std::vector<exlib::string>> m_valueScopes;

    void pushScope() {
        m_scopes.push_back(std::vector<exlib::string>());
        m_valueScopes.push_back(std::vector<exlib::string>());
    }
    void popScope()
    {
        if (!m_scopes.empty()) {
            m_scopes.pop_back();
        }
        if (!m_valueScopes.empty()) {
            m_valueScopes.pop_back();
        }
    }
    void declareName(const exlib::string& name);
    void declareValueName(const exlib::string& name);
    bool isValueNameDeclared(const exlib::string& name) const;

    void addOverwrite(int pos, uint8_t value) {
        m_overwrites.push_back(Overwrite(pos, value));
    }

    // Check if there's a line terminator in the source range [start, end)
    bool hasLineTerminatorInRange(int start, int end) const {
        for (int i = start; i < end && i < (int)m_length; i++) {
            if (m_src[i] == '\n' || m_src[i] == '\r')
                return true;
        }
        return false;
    }

    // Move `=>` up to just after the parameter list, keeping it on the line the
    // `)` is on. See the definition for why the line break matters.
    void moveArrowUp(int colonPos, int arrowPos);

    // Skip the return type of an arrow function.
    //
    // Unlike a type in any other position, this one ends at the `=>` that follows
    // it, so a parenthesised type must not swallow that arrow:
    //
    //   var t = (): (void) => { }    the return type is `(void)`, the body is `{}`
    //   type F = (void) => void;     here the arrow *is* part of the type
    //
    // The flag is what lets skipType() tell the two apart.
    bool m_inArrowReturnType = false;
    // True while skipType() parses the outermost group of an arrow's return
    // type. The speculative `(string) => T` decision only applies there:
    // nested skipType() calls (conditional branches, function-type return
    // types) are pure type contexts where `(T) => U` is always a function type.
    bool m_arrowReturnTypeAtStart = false;
    void skipArrowReturnType();

    // `throw`/`return` have a [no LineTerminator here] restriction before their
    // operand. When the operand starts with a type-only prefix (`<T>foo` or a
    // generic arrow), the prefix is erased; the line break between the prefix
    // and the real expression must not survive. These fields let the type
    // assertion and generic-arrow parsers blank those breaks and re-insert them
    // after the statement, so the total line count is unchanged.
    bool m_operandNoLineBreak = false;
    int m_operandPendingBreaks = 0;
    void removeOperandLineBreaks(int start, int end);
    void flushOperandLineBreaks();

    // ========== Core parsing helpers (from TypeRunner) ==========
    
                                                                                                                                /**
     * canParseSemicolon - from TypeRunner parser2.h line 1544
     */
    bool canParseSemicolon() const {
        // If there's a real semicolon, then we can always parse it out.
        if (token() == SyntaxKind::SemicolonToken) {
            return true;
        }
        // We can parse out an optional semicolon in ASI cases in the following cases.
        return token() == SyntaxKind::CloseBraceToken 
            || token() == SyntaxKind::EndOfFileToken 
            || currentToken().hadLineBreak;
    }
    
                                                                                                                                /**
     * tryParseSemicolon - from TypeRunner parser2.h line 1554
     */
    bool tryParseSemicolon() {
        if (!canParseSemicolon()) {
            return false;
        }
        if (token() == SyntaxKind::SemicolonToken) {
            // consume the semicolon if it was explicitly provided.
            nextToken();
        }
        return true;
    }
    
    bool parseOptional(SyntaxKind kind) {
        if (token() == kind) {
            nextToken();
            return true;
        }
        return false;
    }
    
    bool parseExpected(SyntaxKind kind) {
        if (token() == kind) {
            nextToken();
            return true;
        }
        return false;
    }

    bool isIdentifier() const {
        return token() == SyntaxKind::Identifier;
    }
    
    bool isKeyword(SyntaxKind t) const {
        // Keep this consistent with SyntaxKind::FirstKeyword..LastKeyword.
        // We intentionally delegate to the helper in syntax_kind.h to avoid
        // range drift when new keywords are added (e.g. AccessorKeyword).
        return ts::isKeyword(t);
    }
    
    // Check if token can be used as binding identifier (identifier or contextual keyword)
    bool isBindingIdentifier() const {
        return isBindingIdentifier(token());
    }
    
    // Check if a specific token kind can be used as binding identifier
    bool isBindingIdentifier(SyntaxKind t) const {
        if (t == SyntaxKind::Identifier) {
            return true;
        }
        // `global` is tokenized as GlobalKeyword but is valid as an identifier
        // in many JS/TS contexts (e.g., `class global {}` or `function f(global) {}`).
        if (t == SyntaxKind::GlobalKeyword) {
            return true;
        }
        // Contextual keywords (after LastReservedWord) can be used as identifiers
        // LastReservedWord is WithKeyword
        return t > SyntaxKind::WithKeyword && isKeyword(t);
    }
    
    bool inDisallowInContext() const {
        return m_disallowInContext;
    }

    // ========== Forward declarations ==========
    void parseSourceFile();
    void parseStatement();
    void parseExpressionOrLabeledStatement();
    void parseExpression();
    void parseAssignmentExpressionOrHigher(bool allowReturnTypeInArrowFunction = true);
    void parseBinaryExpressionOrHigher(int precedence);
    void parseBinaryExpressionRest(int precedence);
    void parseUnaryExpressionOrHigher();
    void parseUpdateExpression();
    void parseLeftHandSideExpressionOrHigher();
    void parseMemberExpressionOrHigher();
    void parsePrimaryExpression();
    void parseCallExpressionRest();
    bool trySkipTypeArgumentsAndCall();
    
    // Type stripping
    void skipType();
    void skipTypeArguments();
    void skipBalanced(SyntaxKind open, SyntaxKind close);
    bool skipBalancedEx(SyntaxKind open, SyntaxKind close);
    void skipBlock() { skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken); }
    void skipJsxElement();
    
    // Declarations
    void parseVariableStatement();
    void parseVariableDeclarationList();
    void parseVariableDeclaration();
    void parseObjectBindingPattern();
    void parseArrayBindingPattern();
    void parseFunctionDeclaration(int outerStart = -1);
    void parseClassDeclaration(bool isDeclaration = true);
    void parseInterfaceDeclaration(int start);
    void parseTypeAliasDeclaration(int start);
    void parseEnumDeclaration(int start, bool isDeclare = false, bool isConst = false);

    // Enum member values: the auto-increment counter and the reverse mapping both
    // need to know what a member's initialiser evaluates to.
    enum class EnumValueKind {
        Number, // a numeric constant: gets a reverse mapping, counter continues
        String, // a string constant: no reverse mapping, counter breaks
        Other   // cannot tell: TypeScript reverse-maps it and breaks the counter
    };
    EnumValueKind classifyEnumValue(size_t first, size_t last, double& value, bool& referencesMember) const;
    EnumValueKind evalConstExpr(size_t& i, size_t end, double& value) const;
    EnumValueKind evalConstBinary(size_t& i, size_t end, double& value, int minPrecedence) const;
    EnumValueKind evalConstUnary(size_t& i, size_t end, double& value) const;
    static int constBinaryPrecedence(SyntaxKind kind);
    static uint32_t toUint32(double value);
    static int32_t toInt32(double value) { return (int32_t)toUint32(value); }
    SyntaxKind shiftOperatorAt(size_t index, int& width) const;
    static bool parseNumericText(const uint8_t* text, size_t length, double& value);
    static exlib::string formatEnumNumber(double value);

    void parseModuleDeclaration(int start, bool isDeclare = false);
    void lowerNamespace(int start, const exlib::string& name);
    void parseNamespaceVariableExport();
    exlib::string namespaceMemberNameAfterDeclaration() const;
    void addNamespaceMemberAssign(const exlib::string& name);
    bool importExportTypeIsIdentifier() const;
    void parseImportDeclaration();
    void parseImportEqualsDeclaration();
    void parseExportDeclaration();
    void parseDeclaration();
    
    // Type-only namespace detection (see the implementation for why it is a token
    // scan rather than a parse)
    size_t matchingBrace(size_t openIndex) const;
    bool tokenRangeIsTypeOnly(size_t openIndex, size_t closeIndex) const;
    bool declarationHasValue(size_t from, size_t closeIndex) const;
    bool declareStartsValueDeclaration(size_t from) const;
    
    // Decorator
    void parseDecorator();
    
    // Class
    void parseClassBody();
    void parseClassMember();
    
    // Function
    void parseParameters();
    int constructorBodyInsertPos(size_t openBraceIndex);
    void addParameterPropertyAssignments();
    
    // Control flow
    void parseBlock();
    void parseForStatement();
    void parseSwitchStatement();
    void parseTryStatement();
    void parseTemplateLiteral();

    
    // Helpers
    bool isStartOfExpression() const;
    bool isStartOfStatement() const;
    bool isStartOfDeclaration() const;
    bool isLetDeclaration() const;
    
    // ASI fix
    void fixASI(int start, int end, bool isStatement = true);
    
    // Apply
    void applyReplacements();
};

// ========================================================================
// Implementation - Expression parsing (from TypeRunner parser2.h)
// ========================================================================

/**
 * parseExpression - from TypeRunner parser2.h line 6314
 * Expression[in]:
 *     AssignmentExpression[in]
 *     Expression[in] , AssignmentExpression[in]
 * 
 * TypeScript always calls parseAssignmentExpressionOrHigher(true) inside parseExpression.
 * This is important for parenthesized expressions: even if we're in the true branch of
 * a ternary (where allowReturnTypeInArrowFunction=false), entering a parenthesized
 * expression resets it to true.
 */
void TsStrip::parseExpression() {
    // TypeScript's parseExpression always calls
    // parseAssignmentExpressionOrHigher(/*allowReturnTypeInArrowFunction*/ true).
    // That fresh scope is what resets the flag for parenthesized expressions,
    // computed property names and template substitutions.
    parseAssignmentExpressionOrHigher();
    while (token() == SyntaxKind::CommaToken) {
        nextToken();
        parseAssignmentExpressionOrHigher();
    }
}

/**
 * parseAssignmentExpressionOrHigher - from TypeRunner parser2.h line 6778
 * For strip purposes, we just need to parse the expression structure
 *
 * allowReturnTypeInArrowFunction mirrors TypeScript's parser parameter: it is
 * false only for the true branch of a conditional expression. The value is
 * scoped to this call; recursive calls that are nested expression contexts use
 * the default `true`, while the assignment right-hand side, the conditional's
 * false branch and arrow bodies explicitly pass the current value through.
 */
void TsStrip::parseAssignmentExpressionOrHigher(bool allowReturnTypeInArrowFunction) {
    m_recursionDepth++;
    checkRecursionDepth();
    ArrowReturnTypeScope allowReturnTypeScope(m_allowReturnTypeInArrowFunction,
        allowReturnTypeInArrowFunction);
    
    // Parse binary expression first
    parseBinaryExpressionOrHigher((int)OperatorPrecedence::Lowest);

    // Handle conditional expression (a ? b : c)
    // TypeScript parser.ts line 5588: In true branch, allowReturnTypeInArrowFunction = false
    if (token() == SyntaxKind::QuestionToken) {
        nextToken();
        // In the true branch, disallow return type in arrow function to distinguish
        // `cond ? (a) : v => v` (ternary colon) from `cond ? (a): T => a : b` (return type)
        parseAssignmentExpressionOrHigher(/*allowReturnTypeInArrowFunction*/ false);
        parseExpected(SyntaxKind::ColonToken);
        // The false branch keeps the flag this assignment expression was entered with
        // (TypeScript passes allowReturnTypeInArrowFunction through to it).
        parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
    }
    
    // TypeRunner line 6823-6825: Handle simple arrow function (x => ...)
    // If we just parsed an identifier and see =>, it's a simple arrow function
    if (token() == SyntaxKind::EqualsGreaterThanToken) {
        nextToken(); // consume '=>'
        if (token() == SyntaxKind::OpenBraceToken) {
            parseBlock();
        } else {
            // TypeScript passes the flag into the arrow body
            parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
        }
        m_recursionDepth--;
        return;
    }
    
    // Handle assignment operators. `x >>= 1` arrives as `>` `>=`, so the shift
    // assignment has to be put back together here as well.
    int shiftWidth = 0;
    SyntaxKind shiftOp = shiftOperatorAt(m_tokenIndex, shiftWidth);
    switch (shiftOp != SyntaxKind::Unknown ? shiftOp : token()) {
        case SyntaxKind::EqualsToken:
        case SyntaxKind::PlusEqualsToken:
        case SyntaxKind::MinusEqualsToken:
        case SyntaxKind::AsteriskEqualsToken:
        case SyntaxKind::AsteriskAsteriskEqualsToken:
        case SyntaxKind::SlashEqualsToken:
        case SyntaxKind::PercentEqualsToken:
        case SyntaxKind::LessThanLessThanEqualsToken:
        case SyntaxKind::GreaterThanGreaterThanEqualsToken:
        case SyntaxKind::GreaterThanGreaterThanGreaterThanEqualsToken:
        case SyntaxKind::AmpersandEqualsToken:
        case SyntaxKind::BarEqualsToken:
        case SyntaxKind::CaretEqualsToken:
        case SyntaxKind::BarBarEqualsToken:
        case SyntaxKind::AmpersandAmpersandEqualsToken:
        case SyntaxKind::QuestionQuestionEqualsToken:
            for (int i = 0; i < (shiftWidth ? shiftWidth : 1); i++) {
                nextToken();
            }
            // TypeScript passes the flag through to the assignment right-hand side
            parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
            break;
        default:
            break;
    }
    
    m_recursionDepth--;
}

/**
 * parseBinaryExpressionOrHigher - from TypeRunner parser2.h line 5455
 */
void TsStrip::parseBinaryExpressionOrHigher(int precedence) {
    parseUnaryExpressionOrHigher();
    parseBinaryExpressionRest(precedence);
}

/**
 * parseBinaryExpressionRest - from TypeRunner parser2.h line 5462
 * This is the KEY function that handles `as` keyword!
 */
void TsStrip::parseBinaryExpressionRest(int precedence) {
    while (true) {
        int shiftWidth = 0;
        SyntaxKind shiftOp = shiftOperatorAt(m_tokenIndex, shiftWidth);
        SyntaxKind op = shiftOp != SyntaxKind::Unknown ? shiftOp : token();
        int newPrecedence = getBinaryOperatorPrecedence(op);
        
        // Check precedence for left/right associativity
        bool consumeCurrentOperator = op == SyntaxKind::AsteriskAsteriskToken
            ? newPrecedence >= precedence
            : newPrecedence > precedence;
        
        if (!consumeCurrentOperator) {
            break;
        }
        
        if (op == SyntaxKind::InKeyword && inDisallowInContext()) {
            break;
        }
        
        if (op == SyntaxKind::AsKeyword) {
            // TypeRunner parser2.h line 5503-5515
            // Make sure we *do* perform ASI for constructs like this:
            //    var x = foo
            //    as (Bar)
            // This should be parsed as an initialized variable, followed
            // by a function call to 'as' with the argument 'Bar'
            if (currentToken().hadLineBreak) {
                break;
            } else {
                int asStart = getNodePos();
                nextToken(); // consume 'as'
                
                // Handle 'as const'
                if (token() == SyntaxKind::ConstKeyword) {
                    nextToken();
                } else {
                    skipType();
                }
                int asEnd = getPrevTokenEnd();
                addReplacement(asStart, asEnd);
                
                // Check if we need a semicolon for ASI safety
                // e.g., const x = 10 as any\n(1) should become const x = 10 ;\n(1)
                if (currentToken().hadLineBreak) {
                    fixASI(asStart, asEnd, false);  // Expression-level
                }
            }
        } else if (op == SyntaxKind::SatisfiesKeyword) {
            // Handle 'satisfies Type' similarly
            if (currentToken().hadLineBreak) {
                break;
            } else {
                int satStart = getNodePos();
                nextToken();
                skipType();
                int satEnd = getPrevTokenEnd();
                addReplacement(satStart, satEnd);
                
                // Check if we need a semicolon for ASI safety
                if (currentToken().hadLineBreak) {
                    fixASI(satStart, satEnd, false);  // Expression-level
                }
            }
        } else {
            // Normal binary operator. A shift spans two or three tokens because
            // the scanner split it.
            for (int i = 0; i < (shiftWidth ? shiftWidth : 1); i++) {
                nextToken();
            }
            parseBinaryExpressionOrHigher(newPrecedence);
        }
    }
}

/**
 * parseUnaryExpressionOrHigher - from TypeRunner
 * 
 * Handles unary operators and <Type>expr type assertions.
 * Also handles generic arrow functions like <T>(x) => x
 * Note: JSX is NOT handled here - we're in strip-only mode for .ts files.
 */
void TsStrip::parseUnaryExpressionOrHigher() {
    switch (token()) {
        case SyntaxKind::PlusToken:
        case SyntaxKind::MinusToken:
        case SyntaxKind::TildeToken:
        case SyntaxKind::ExclamationToken:
            nextToken();
            parseUnaryExpressionOrHigher();
            return;
        case SyntaxKind::DeleteKeyword:
        case SyntaxKind::TypeOfKeyword:
        case SyntaxKind::VoidKeyword:
            nextToken();
            parseUnaryExpressionOrHigher();
            return;
        case SyntaxKind::LessThanToken:
            // Could be:
            // 1. <Type>expr - type assertion
            // 2. <T>(x) => expr - generic arrow function
            // 3. <T = D>(x) => expr - generic arrow function with default
            {
                // Look ahead to see if this could be a type assertion or generic arrow
                SyntaxKind next = peekToken().kind;
                // Type assertions/generics start with an identifier, a keyword,
                // a literal type (`<1>`, `<"a">`, `` <`x`> ``), a negative
                // literal, or a tuple/object/grouped type. `<` itself, `<=` and
                // `<<` stay operators.
                if (next == SyntaxKind::Identifier || isKeyword(next) ||
                    next == SyntaxKind::OpenParenToken || next == SyntaxKind::OpenBraceToken ||
                    next == SyntaxKind::OpenBracketToken ||
                    next == SyntaxKind::NumericLiteral || next == SyntaxKind::StringLiteral ||
                    next == SyntaxKind::BigIntLiteral || next == SyntaxKind::MinusToken ||
                    next == SyntaxKind::NoSubstitutionTemplateLiteral ||
                    next == SyntaxKind::TemplateHead) {
                    
                    // Save position for potential rollback
                    size_t startIndex = m_tokenIndex;
                    int start = getNodePos();
                    
                    // Skip the type parameter/argument list using skipTypeArguments
                    // which handles <T = Default, U extends V> correctly
                    skipTypeArguments();
                    
                    if (token() == SyntaxKind::OpenParenToken) {
                        // <T>(x) => expr - generic arrow function
                        // Strip the type parameters
                        addReplacement(start, erasureEnd());
                        removeOperandLineBreaks(start, erasureEnd());
                        // Now parse the rest as arrow function
                        // parsePrimaryExpression will handle (x) => expr
                        parsePrimaryExpression();
                        parseCallExpressionRest();
                        return;
                    } else {
                        // Rollback and try as type assertion
                        m_tokenIndex = startIndex;
                        nextToken(); // consume <
                        
                        // `<const>expr` is deliberately kept: in a .tsx file it
                        // is a JSX element, and strip() has no file name to tell
                        // the two apart. `<const T>` is still a type assertion.
                        if (token() == SyntaxKind::ConstKeyword) {
                            SyntaxKind nextAfterConst = peekToken().kind;
                            if (nextAfterConst == SyntaxKind::GreaterThanToken) {
                                // `<const>` - keep it; fall through to the
                                // expression path.
                                m_tokenIndex = startIndex;
                            } else {
                                skipType();
                                if (token() == SyntaxKind::GreaterThanToken) {
                                    nextToken(); // consume >
                                    addReplacement(start, erasureEnd());
                                    removeOperandLineBreaks(start, erasureEnd());
                                    parseUnaryExpressionOrHigher();
                                    return;
                                }
                                m_tokenIndex = startIndex;
                            }
                        } else {
                            // Regular type assertion <Type>
                            skipType();
                            if (token() == SyntaxKind::GreaterThanToken) {
                                nextToken(); // consume >
                                addReplacement(start, erasureEnd());
                                removeOperandLineBreaks(start, erasureEnd());
                                parseUnaryExpressionOrHigher();
                                return;
                            }
                            // Not a valid type assertion - rollback
                            m_tokenIndex = startIndex;
                            // Fall through to parseUpdateExpression
                        }
                    }
                }
            }
            break;
        default:
            break;
    }
    parseUpdateExpression();
}

/**
 * parseUpdateExpression - from TypeRunner parser2.h line 5526
 * 
 * Note: JSX detection is ONLY done when languageVariant == JSX in TypeRunner.
 * In strip-only mode for .ts files, we should NOT try to parse JSX here
 * because `< identifier` would conflict with comparison operators.
 * 
 * For now, we disable JSX detection entirely. If JSX support is needed,
 * it should be done in parsePrimaryExpression with proper lookahead to
 * distinguish JSX from comparison operators.
 */
void TsStrip::parseUpdateExpression() {
    if (token() == SyntaxKind::PlusPlusToken || token() == SyntaxKind::MinusMinusToken) {
        nextToken();
        parseLeftHandSideExpressionOrHigher();
        return;
    }
    
    // Note: TypeRunner checks languageVariant == JSX before treating < as JSX
    // Since we're in strip-only mode and can't reliably distinguish JSX from
    // comparison operators, we skip JSX detection here.
    // The binary expression parser will handle < as comparison operator.
    
    parseLeftHandSideExpressionOrHigher();
    
    // Postfix ++/--
    if ((token() == SyntaxKind::PlusPlusToken || token() == SyntaxKind::MinusMinusToken) 
        && !currentToken().hadLineBreak) {
        nextToken();
    }
}

/**
 * parseLeftHandSideExpressionOrHigher
 */
void TsStrip::parseLeftHandSideExpressionOrHigher() {
    parseMemberExpressionOrHigher();
    parseCallExpressionRest();
}

/**
 * parseMemberExpressionOrHigher
 */
void TsStrip::parseMemberExpressionOrHigher() {
    parsePrimaryExpression();
    
    while (true) {
        switch (token()) {
            case SyntaxKind::DotToken:
                nextToken();
                if (token() == SyntaxKind::Identifier || token() == SyntaxKind::PrivateIdentifier || isKeyword(token())) {
                    nextToken();
                }
                continue;
            case SyntaxKind::ExclamationToken:
                // Non-null assertion `expr!` - remove if no line break
                if (!currentToken().hadLineBreak) {
                    int start = getNodePos();
                    nextToken();
                    addReplacement(start, erasureEnd());
                    continue;
                }
                return;
            case SyntaxKind::QuestionDotToken:
                nextToken();
                if (token() == SyntaxKind::Identifier || token() == SyntaxKind::PrivateIdentifier || isKeyword(token())) {
                    nextToken();
                }
                continue;
            case SyntaxKind::OpenBracketToken:
                nextToken();
                parseExpression();
                parseExpected(SyntaxKind::CloseBracketToken);
                continue;
            case SyntaxKind::NoSubstitutionTemplateLiteral:
            case SyntaxKind::TemplateHead:
                // Tagged template
                parseTemplateLiteral();
                continue;
            default:
                return;
        }
    }
}

/**
 * trySkipTypeArgumentsAndCall - Try to parse <TypeArgs>( pattern
 * Returns true if successfully parsed type arguments followed by (, false otherwise.
 * On false, caller should treat < as comparison operator.
 * 
 * This is a conservative approach: only treat <...> as type arguments when
 * IMMEDIATELY followed by ( (function call).
 */
bool TsStrip::trySkipTypeArgumentsAndCall() {
    if (token() != SyntaxKind::LessThanToken && token() != SyntaxKind::LessThanLessThanToken) {
        return false;
    }
    
    // Save position for potential rollback
    size_t startIndex = m_tokenIndex;
    int start = getNodePos();
    
    // Check if this is << (LessThanLessThanToken) - handle as depth=2
    int depth = (token() == SyntaxKind::LessThanLessThanToken) ? 2 : 1;
    
    // Quick check: next token should look like start of a type
    SyntaxKind next = peekToken().kind;
    if (next != SyntaxKind::Identifier && 
        next != SyntaxKind::GreaterThanToken &&
        next != SyntaxKind::OpenParenToken &&
        next != SyntaxKind::OpenBracketToken &&
        next != SyntaxKind::OpenBraceToken &&
        next != SyntaxKind::KeyOfKeyword &&
        next != SyntaxKind::TypeOfKeyword &&
        next != SyntaxKind::ReadonlyKeyword &&
        next != SyntaxKind::UniqueKeyword &&
        next != SyntaxKind::InferKeyword &&
        next != SyntaxKind::StringLiteral &&
        next != SyntaxKind::NumericLiteral &&
        next != SyntaxKind::BigIntLiteral &&
        next != SyntaxKind::TrueKeyword &&
        next != SyntaxKind::FalseKeyword &&
        next != SyntaxKind::NullKeyword &&
        next != SyntaxKind::UndefinedKeyword &&
        next != SyntaxKind::VoidKeyword &&
        next != SyntaxKind::NeverKeyword &&
        next != SyntaxKind::UnknownKeyword &&
        next != SyntaxKind::AnyKeyword &&
        next != SyntaxKind::MinusToken &&
        next != SyntaxKind::NoSubstitutionTemplateLiteral &&
        next != SyntaxKind::TemplateHead &&
        next != SyntaxKind::BarToken &&  // Union type can start with |
        next != SyntaxKind::AmpersandToken &&  // Intersection type can start with &
        !isKeyword(next)) {
        return false;
    }
    
    // Try to skip the type argument list
    nextToken(); // consume < or <<
    
    while (!isEOF() && depth > 0) {
        SyntaxKind t = token();
        
        // Check for tokens that can't appear in type arguments
        // These indicate we've gone past a valid type argument list
        if (t == SyntaxKind::SemicolonToken ||
            t == SyntaxKind::EndOfFileToken ||
            // Binary logical operators can't appear in type arguments
            t == SyntaxKind::BarBarToken ||        // ||
            t == SyntaxKind::AmpersandAmpersandToken ||  // &&
            t == SyntaxKind::QuestionQuestionToken) {   // ??
            // Definitely not type arguments - rollback
            m_tokenIndex = startIndex;
            return false;
        }
        
        switch (t) {
            case SyntaxKind::LessThanToken:
                depth++;
                nextToken();
                break;
            case SyntaxKind::GreaterThanToken:
                depth--;
                nextToken();
                break;
            case SyntaxKind::GreaterThanGreaterThanToken:
                depth -= 2;
                if (depth < 0) depth = 0;
                nextToken();
                break;
            case SyntaxKind::GreaterThanGreaterThanGreaterThanToken:
                depth -= 3;
                if (depth < 0) depth = 0;
                nextToken();
                break;
            case SyntaxKind::OpenParenToken:
                // ( inside type args - like arrow function type: <T>(x: T) => T
                skipBalanced(SyntaxKind::OpenParenToken, SyntaxKind::CloseParenToken);
                break;
            case SyntaxKind::OpenBraceToken:
                skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken);
                break;
            case SyntaxKind::OpenBracketToken:
                skipBalanced(SyntaxKind::OpenBracketToken, SyntaxKind::CloseBracketToken);
                break;
            default:
                nextToken();
                break;
        }
    }
    
    // CRITICAL: If depth > 0, we didn't find the closing >, so this is NOT type arguments
    // This handles cases like `i < n` where `n` is followed by EOF or other non-type tokens
    if (depth > 0) {
        m_tokenIndex = startIndex;
        return false;
    }
    
    // After closing >, check what follows
    // Type arguments are valid if followed by:
    // 1. ( - function call: func<T>()
    // 2. Template literal - tagged template: func<T>`str`
    // 3. Expression terminators - instantiation expression: func<T>; func<T>, etc.
    // 4. Assignment operators - instantiation expression: func<T> = x
    if (token() == SyntaxKind::OpenParenToken) {
        // func<T>() - this is definitely type arguments for function call
        addReplacement(start, erasureEnd());
        return true;
    } else if (token() == SyntaxKind::NoSubstitutionTemplateLiteral ||
               token() == SyntaxKind::TemplateHead) {
        // func<T>`template` - tagged template with type args
        addReplacement(start, erasureEnd());
        return true;
    } else if (token() == SyntaxKind::QuestionDotToken) {
        // func<T>?.() - instantiation expression with optional call
        addReplacement(start, erasureEnd());
        return true;
    } else if (token() == SyntaxKind::SemicolonToken ||
               token() == SyntaxKind::CommaToken ||
               token() == SyntaxKind::CloseParenToken ||
               token() == SyntaxKind::CloseBraceToken ||
               token() == SyntaxKind::CloseBracketToken ||
               token() == SyntaxKind::EndOfFileToken ||
               token() == SyntaxKind::EqualsToken ||
               token() == SyntaxKind::PlusEqualsToken ||
               token() == SyntaxKind::MinusEqualsToken ||
               token() == SyntaxKind::AsteriskEqualsToken ||
               token() == SyntaxKind::SlashEqualsToken ||
               token() == SyntaxKind::PercentEqualsToken ||
               token() == SyntaxKind::AmpersandEqualsToken ||
               token() == SyntaxKind::BarEqualsToken ||
               token() == SyntaxKind::CaretEqualsToken ||
               token() == SyntaxKind::BarBarEqualsToken ||
               token() == SyntaxKind::AmpersandAmpersandEqualsToken ||
               token() == SyntaxKind::QuestionQuestionEqualsToken ||
               token() == SyntaxKind::InstanceOfKeyword ||
               token() == SyntaxKind::InKeyword ||
               currentToken().hadLineBreak) {
        // Instantiation expression: func<T>; or func<T>, or func<T>) or func<T> = x etc.
        // Also handles: func<T> instanceof x, func<T> in x
        // These are valid TypeScript 4.7+ instantiation expressions
        addReplacement(start, erasureEnd());
        return true;
    } else {
        // Followed by something that continues expression (like .)
        // This was a comparison, not type args
        // Rollback and treat as comparison
        m_tokenIndex = startIndex;
        return false;
    }
}

/**
 * parseCallExpressionRest - handle function calls and type arguments
 * 
 * TypeScript type arguments in expressions (like func<T>()) need careful handling
 * to distinguish from comparison operators (like i < n).
 * 
 * Conservative approach: only treat <...> as type arguments when followed by (
 */
void TsStrip::parseCallExpressionRest() {
    while (true) {
        size_t savedIndex = m_tokenIndex; // Track position to detect no progress
        
        switch (token()) {
            case SyntaxKind::LessThanToken:
            case SyntaxKind::LessThanLessThanToken:
                // Could be type arguments like func<T>() or comparison operator x < y
                // Also handle << which scanner tokenizes as LessThanLessThanToken
                // Use conservative approach: only treat as type args if followed by (
                if (trySkipTypeArgumentsAndCall()) {
                    // Successfully parsed <TypeArgs> - type args have been replaced
                    if (token() == SyntaxKind::OpenParenToken) {
                        // func<T>() - parse call arguments
                        nextToken();
                        while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
                            parseAssignmentExpressionOrHigher();
                            if (token() == SyntaxKind::CommaToken) {
                                nextToken();
                            } else {
                                break;
                            }
                        }
                        parseExpected(SyntaxKind::CloseParenToken);
                        continue;
                    } else if (token() == SyntaxKind::NoSubstitutionTemplateLiteral ||
                               token() == SyntaxKind::TemplateHead) {
                        // Tagged template: func<T>`str`
                        parseTemplateLiteral();
                        continue;
                    }
                    // Instantiation expression: func<T> followed by other tokens
                    // Type args already replaced, just return to let binary parsing handle rest
                    return;
                }
                // Not type arguments - this is comparison operator, exit
                return;

            case SyntaxKind::OpenParenToken:
                nextToken();
                while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
                    parseAssignmentExpressionOrHigher();
                    if (token() == SyntaxKind::CommaToken) {
                        nextToken();
                    } else {
                        break;
                    }
                }
                parseExpected(SyntaxKind::CloseParenToken);
                continue;
            case SyntaxKind::DotToken:
                nextToken();
                if (token() == SyntaxKind::Identifier || token() == SyntaxKind::PrivateIdentifier || isKeyword(token())) {
                    nextToken();
                }
                continue;
            case SyntaxKind::QuestionDotToken:
                nextToken();
                if (token() == SyntaxKind::OpenBracketToken) {
                    nextToken();
                    parseExpression();
                    parseExpected(SyntaxKind::CloseBracketToken);
                } else if (token() == SyntaxKind::OpenParenToken) {
                    nextToken();
                    while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
                        parseAssignmentExpressionOrHigher();
                        if (token() == SyntaxKind::CommaToken) {
                            nextToken();
                        } else {
                            break;
                        }
                    }
                    parseExpected(SyntaxKind::CloseParenToken);
                } else if (token() == SyntaxKind::Identifier || token() == SyntaxKind::PrivateIdentifier || isKeyword(token())) {
                    nextToken();
                }
                continue;
            case SyntaxKind::OpenBracketToken:
                nextToken();
                parseExpression();
                parseExpected(SyntaxKind::CloseBracketToken);
                continue;
            case SyntaxKind::ExclamationToken:
                // Non-null assertion after call expression: func()!
                if (!currentToken().hadLineBreak) {
                    int start = getNodePos();
                    nextToken();
                    addReplacement(start, erasureEnd());
                    continue;
                }
                return;
            case SyntaxKind::NoSubstitutionTemplateLiteral:
            case SyntaxKind::TemplateHead:
                parseTemplateLiteral();
                continue;
            default:
                return;
        }
    }
}

void TsStrip::parseTemplateLiteral() {
    if (token() == SyntaxKind::NoSubstitutionTemplateLiteral) {
        nextToken();
        return;
    }
    // TemplateHead
    nextToken();
    while (!isEOF()) {
        parseExpression();
        if (token() == SyntaxKind::TemplateMiddle) {
            nextToken();
            // Continue parsing template expressions
        } else if (token() == SyntaxKind::TemplateTail) {
            nextToken();
            break;
        } else {
            break;
        }
    }
}

/**
 * parsePrimaryExpression - from TypeRunner
 */
void TsStrip::parsePrimaryExpression() {
    switch (token()) {
        case SyntaxKind::NumericLiteral:
        case SyntaxKind::BigIntLiteral:
        case SyntaxKind::StringLiteral:
        case SyntaxKind::RegularExpressionLiteral:
        case SyntaxKind::NoSubstitutionTemplateLiteral:
            nextToken();
            return;
        case SyntaxKind::TemplateHead:
            parseTemplateLiteral();
            return;
        case SyntaxKind::ThisKeyword:
        case SyntaxKind::SuperKeyword:
        case SyntaxKind::NullKeyword:
        case SyntaxKind::TrueKeyword:
        case SyntaxKind::FalseKeyword:
            nextToken();
            return;
        case SyntaxKind::Identifier:
            nextToken();
            return;
        case SyntaxKind::OpenParenToken:
            // Parenthesized expression or arrow function parameters
            // We need to distinguish between:
            // 1. (expr) - parenthesized expression
            // 2. () => body - arrow function
            // 3. (params) => body - arrow function with params
            // 4. (params: types) => body - arrow function with typed params
            // 
            // Strategy: Parse as expression, but track type annotations for potential arrow function
            {
                nextToken();
                const size_t contentStartIndex = m_tokenIndex;
                bool reparsedAsExpression = false;
                bool retriedExpression = false;
                
                // Empty parens - definitely arrow function
                if (token() == SyntaxKind::CloseParenToken) {
                    nextToken();
                    // Check for return type
                    if (token() == SyntaxKind::ColonToken) {
                        int start = getNodePos();
                        nextToken();
                        skipArrowReturnType();
                        int arrowPos = getNodePos();
                        addReplacement(start, arrowPos);
                        // If return type contains newlines, move => to right after )
                        // to satisfy [no LineTerminator here] between ArrowParameters and =>
                        if (hasLineTerminatorInRange(start, arrowPos)) {
                            moveArrowUp(start, arrowPos);
                        }
                    }
                    // Must be arrow function
                    if (token() == SyntaxKind::EqualsGreaterThanToken) {
                        nextToken();
                        if (token() == SyntaxKind::OpenBraceToken) {
                            parseBlock();
                        } else {
                            // TypeScript passes the flag into the arrow body
                            parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
                        }
                    }
                    return;
                }
                
                // Track if we see parameter-like syntax (type annotations)
                // Parse contents allowing for both expression and parameter syntax
                while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
                    if (token() == SyntaxKind::CommaToken) {
                        nextToken();
                        continue;
                    }
                    if (token() == SyntaxKind::DotDotDotToken) {
                        // Rest - could be rest param or spread
                        nextToken();
                    }
                    
                    // Parse either parameter or expression
                    if (isBindingIdentifier()) {
                        nextToken();
                        // Optional '?' - arrow function param
                        // BUT: only if followed by ':', ',', ')' or '='
                        // If followed by something else, it's a ternary operator
                        if (token() == SyntaxKind::QuestionToken) {
                            SyntaxKind next = peekToken().kind;
                            if (next == SyntaxKind::ColonToken || 
                                next == SyntaxKind::CommaToken || 
                                next == SyntaxKind::CloseParenToken ||
                                next == SyntaxKind::EqualsToken) {
                                // This is optional parameter marker
                                int start = getNodePos();
                                nextToken();
                                addReplacement(start, erasureEnd());
                            } else {
                                // This is likely a ternary operator - reparse as expression
                                m_tokenIndex = contentStartIndex;
                                reparsedAsExpression = true;
                                parseExpression();
                                break;
                            }
                        }
                        // Type annotation ': Type' - could be arrow param or type assertion style
                        if (token() == SyntaxKind::ColonToken) {
                            int start = getNodePos();
                            nextToken();
                            skipType();
                            addReplacement(start, erasureEnd());
                        }
                        // Handle as/satisfies after identifier (part of expression)
                        while (token() == SyntaxKind::AsKeyword || token() == SyntaxKind::SatisfiesKeyword) {
                            if (currentToken().hadLineBreak) break;
                            int asStart = getNodePos();
                            nextToken();
                            if (token() == SyntaxKind::ConstKeyword) {
                                nextToken();
                            } else {
                                skipType();
                            }
                            addReplacement(asStart, erasureEnd());
                        }
                        // Default value '= expr'
                        if (token() == SyntaxKind::EqualsToken) {
                            nextToken();
                            parseAssignmentExpressionOrHigher();
                            // After parsing default value, we've committed to expression parsing
                            // Don't backtrack to avoid exponential complexity
                            reparsedAsExpression = true;
                        }
                    } else if (token() == SyntaxKind::OpenBraceToken || token() == SyntaxKind::OpenBracketToken) {
                        // Destructuring pattern in parameter
                        if (token() == SyntaxKind::OpenBraceToken) {
                            parseObjectBindingPattern();
                        } else {
                            parseArrayBindingPattern();
                        }
                        // Type annotation after destructuring
                        if (token() == SyntaxKind::ColonToken) {
                            int start = getNodePos();
                            nextToken();
                            skipType();
                            addReplacement(start, erasureEnd());
                        }
                        // Default value
                        if (token() == SyntaxKind::EqualsToken) {
                            nextToken();
                            parseAssignmentExpressionOrHigher();
                            reparsedAsExpression = true;
                        }
                    } else {
                        // Some other expression (e.g., nested parentheses with arrow function)
                        // This means the parentheses contain an expression, not a parameter list
                        // Use parseExpression() to reset allowReturnTypeInArrowFunction like TypeScript does
                        reparsedAsExpression = true;
                        parseExpression();
                    }
                    // Check for comma or close paren
                    if (token() != SyntaxKind::CommaToken && token() != SyntaxKind::CloseParenToken) {
                        // If we didn't end at ',' or ')', this can't be a well-formed arrow
                        // parameter list. Re-parse the whole parenthesized contents as a full
                        // expression to correctly consume operators like calls, property access,
                        // and nested conditionals. Allow one retry even after an earlier
                        // expression parse: a parameter-default candidate such as
                        // `(a = 1, b.c, 40)` stops at the dot after `b`.
                        if (!reparsedAsExpression || !retriedExpression) {
                            m_tokenIndex = contentStartIndex;
                            reparsedAsExpression = true;
                            retriedExpression = true;
                            parseExpression();
                        }
                        break;
                    }
                }
                parseExpected(SyntaxKind::CloseParenToken);

                // Check for arrow function return type annotation: (params): ReturnType => body
                // This follows TypeScript's logic in parseParenthesizedArrowFunctionExpression
                //
                // Key insight from TypeScript (parser.ts line 5517-5528):
                // In ternary's true branch (allowReturnTypeInArrowFunction=false), if we see 
                // `: Type =>` pattern but no following `:` for the false branch, then the colon
                // was the ternary separator, not a return type annotation.
                //
                // Examples:
                //   `cond ? (a) : v => v`     - `:` is ternary separator, `v => v` is false branch
                //   `cond ? (a): T => a : b`  - `: T` is return type, `: b` is false branch
                if (token() == SyntaxKind::ColonToken) {
                    // Save position for potential rollback
                    size_t savedIndex = m_tokenIndex;
                    int start = getNodePos();
                    nextToken(); // consume ':'
                    skipArrowReturnType();
                    
                    if (token() == SyntaxKind::EqualsGreaterThanToken) {
                        // We have `: Type =>` pattern
                        if (!m_allowReturnTypeInArrowFunction) {
                            // We're in a context where return types are disallowed
                            // (e.g., true branch of a ternary at the top level).
                            // Need to check if there's a following `:` for the false branch.
                            // TypeScript parses the arrow body first, then checks.
                            int typeEnd = erasureEnd();
                            nextToken(); // consume '=>'
                            if (token() == SyntaxKind::OpenBraceToken) {
                                parseBlock();
                            } else {
                                parseAssignmentExpressionOrHigher();
                            }
                            // After parsing arrow body, check if followed by `:` (false branch)
                            // In practice the conditional `:` may appear after one or more
                            // closing parens/brackets when the arrow is nested inside a call
                            // or parenthesized expression.
                            size_t lookaheadIndex = m_tokenIndex;
                            while (lookaheadIndex < m_tokens.size()) {
                                SyntaxKind lk = m_tokens[lookaheadIndex].kind;
                                if (lk == SyntaxKind::CloseParenToken || lk == SyntaxKind::CloseBracketToken) {
                                    lookaheadIndex++;
                                    continue;
                                }
                                break;
                            }

                            if (lookaheadIndex < m_tokens.size() && m_tokens[lookaheadIndex].kind == SyntaxKind::ColonToken) {
                                // Yes, there's a following `:` for the false branch
                                // So `: Type` was a return type annotation - add replacement
                                addReplacement(start, typeEnd);
                                // If return type contains newlines, move => to right after )
                                if (hasLineTerminatorInRange(start, typeEnd)) {
                                    moveArrowUp(start, typeEnd);
                                }
                            }
                            // If no `:`, this means we parsed `cond ? (a) : v => v` incorrectly.
                            // The `:` was the ternary separator. But we can't rollback now since
                            // we've already parsed the arrow body. This is okay because:
                            // - For `cond ? (a) : v => v`, we parsed `v` as type, `v` as body
                            // - The original was: ternary's false branch is `v => v` 
                            // - We're not stripping anything (no addReplacement if no following `:`)
                            // - The parsed structure is equivalent for stripping purposes
                            return;  // Already parsed body above
                        }
                        // allowReturnTypeInArrowFunction is true - this is definitely a return type
                        int arrowPos = getNodePos();
                        addReplacement(start, arrowPos);
                        // If return type contains newlines, move => to right after )
                        if (hasLineTerminatorInRange(start, arrowPos)) {
                            moveArrowUp(start, arrowPos);
                        }
                    } else {
                        // No =>, this was a ternary colon, not a return type annotation
                        // Restore position
                        m_tokenIndex = savedIndex;
                        return;  // Just a parenthesized expression
                    }
                }
                // Check for arrow function body
                if (token() == SyntaxKind::EqualsGreaterThanToken) {
                    nextToken();
                    if (token() == SyntaxKind::OpenBraceToken) {
                        parseBlock();
                    } else {
                        // TypeScript passes the flag into the arrow body
                        parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
                    }
                }
            }
            return;
        case SyntaxKind::OpenBracketToken:
            // Array literal
            nextToken();
            while (!isEOF() && token() != SyntaxKind::CloseBracketToken) {
                if (token() == SyntaxKind::CommaToken) {
                    nextToken();
                    continue;
                }
                if (token() == SyntaxKind::DotDotDotToken) {
                    nextToken();
                }
                parseAssignmentExpressionOrHigher();
                if (token() == SyntaxKind::CommaToken) {
                    nextToken();
                }
            }
            parseExpected(SyntaxKind::CloseBracketToken);
            return;
        case SyntaxKind::OpenBraceToken:
            // Object literal
            nextToken();
            while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
                size_t beforeIndex = m_tokenIndex;
                // Property
                if (token() == SyntaxKind::DotDotDotToken) {
                    nextToken();
                    parseAssignmentExpressionOrHigher();
                } else if (token() == SyntaxKind::GetKeyword || token() == SyntaxKind::SetKeyword ||
                           token() == SyntaxKind::AsyncKeyword) {
                    // get/set/async could be:
                    // 1. Accessor/async method: get foo() {}, async bar() {}
                    // 2. Property with get/set/async as name: { get: value, set: value }
                    // 3. async arrow function property: { callback: async (args) => body } - but only for async
                    
                    SyntaxKind keyword = token();
                    nextToken();
                    
                    // If followed by ':', it's a simple property like { get: value }
                    if (token() == SyntaxKind::ColonToken) {
                        nextToken();
                        parseAssignmentExpressionOrHigher();
                        if (!parseOptional(SyntaxKind::CommaToken)) {
                            break;
                        }
                        continue;
                    }
                    
                    // For async specifically: if followed by '(' or '<', it could be an async arrow function property
                    // Check if there's a method name. If not, treat as value expression.
                    if (keyword == SyntaxKind::AsyncKeyword && 
                        (token() == SyntaxKind::OpenParenToken || 
                         (token() == SyntaxKind::LessThanToken && peekToken().kind != SyntaxKind::GreaterThanToken))) {
                        // This is likely: callback: async (args) => body
                        // or: callback: async <T>(args) => body
                        // Already consumed 'async', now parse the rest as expression
                        parseAssignmentExpressionOrHigher();
                        if (!parseOptional(SyntaxKind::CommaToken)) {
                            break;
                        }
                        continue;
                    }
                    
                    if (token() == SyntaxKind::AsteriskToken) {
                        nextToken(); // async generator
                    }
                    // Property name (identifier, keyword, string, number, or computed)
                    if (token() == SyntaxKind::OpenBracketToken) {
                        nextToken();
                        parseExpression();
                        parseExpected(SyntaxKind::CloseBracketToken);
                    } else if (token() == SyntaxKind::Identifier || isKeyword(token()) 
                               || token() == SyntaxKind::StringLiteral 
                               || token() == SyntaxKind::NumericLiteral) {
                        nextToken();
                    }
                    // Type parameters for get/set/async method
                    if (token() == SyntaxKind::LessThanToken) {
                        int start = getNodePos();
                        skipTypeArguments();
                        addReplacement(start, erasureEnd());
                    }
                    if (token() == SyntaxKind::OpenParenToken) {
                        parseParameters();
                        if (token() == SyntaxKind::ColonToken) {
                            int start = getNodePos();
                            nextToken();
                            skipType();
                            addReplacement(start, erasureEnd());
                        }
                        if (token() == SyntaxKind::OpenBraceToken) {
                            parseBlock();
                        }
                    }
                } else if (token() == SyntaxKind::AsteriskToken) {
                    // Generator method
                    nextToken();
                    // Property name (identifier, keyword, string, number, or computed)
                    if (token() == SyntaxKind::OpenBracketToken) {
                        nextToken();
                        parseExpression();
                        parseExpected(SyntaxKind::CloseBracketToken);
                    } else if (token() == SyntaxKind::Identifier || isKeyword(token()) 
                               || token() == SyntaxKind::StringLiteral 
                               || token() == SyntaxKind::NumericLiteral) {
                        nextToken();
                    }
                    // Type parameters for generator method
                    if (token() == SyntaxKind::LessThanToken) {
                        int start = getNodePos();
                        skipTypeArguments();
                        addReplacement(start, erasureEnd());
                    }
                    if (token() == SyntaxKind::OpenParenToken) {
                        parseParameters();
                        if (token() == SyntaxKind::ColonToken) {
                            int start = getNodePos();
                            nextToken();
                            skipType();
                            addReplacement(start, erasureEnd());
                        }
                        if (token() == SyntaxKind::OpenBraceToken) {
                            parseBlock();
                        }
                    }
                } else if (token() == SyntaxKind::OpenBracketToken) {
                    // Computed property
                    nextToken();
                    parseExpression();
                    parseExpected(SyntaxKind::CloseBracketToken);
                    if (token() == SyntaxKind::ColonToken) {
                        nextToken();
                        parseAssignmentExpressionOrHigher();
                    } else if (token() == SyntaxKind::LessThanToken) {
                        // Computed property method with type params: { [key]<T>(params) { } }
                        int start = getNodePos();
                        skipTypeArguments();
                        addReplacement(start, erasureEnd());
                        if (token() == SyntaxKind::OpenParenToken) {
                            parseParameters();
                            if (token() == SyntaxKind::ColonToken) {
                                int retStart = getNodePos();
                                nextToken();
                                skipType();
                                addReplacement(retStart, erasureEnd());
                            }
                            if (token() == SyntaxKind::OpenBraceToken) {
                                parseBlock();
                            }
                        }
                    } else if (token() == SyntaxKind::OpenParenToken) {
                        // Computed property method: { [key](params) { } }
                        parseParameters();
                        if (token() == SyntaxKind::ColonToken) {
                            int start = getNodePos();
                            nextToken();
                            skipType();
                            addReplacement(start, erasureEnd());
                        }
                        if (token() == SyntaxKind::OpenBraceToken) {
                            parseBlock();
                        }
                    }
                } else if (token() == SyntaxKind::Identifier || isKeyword(token()) 
                           || token() == SyntaxKind::StringLiteral 
                           || token() == SyntaxKind::NumericLiteral) {
                    nextToken();
                    if (token() == SyntaxKind::ColonToken) {
                        nextToken();
                        parseAssignmentExpressionOrHigher();
                    } else if (token() == SyntaxKind::LessThanToken) {
                        // Method shorthand with type params: { method<T>(params) { } }
                        int start = getNodePos();
                        skipTypeArguments();
                        addReplacement(start, erasureEnd());
                        if (token() == SyntaxKind::OpenParenToken) {
                            parseParameters();
                            if (token() == SyntaxKind::ColonToken) {
                                int retStart = getNodePos();
                                nextToken();
                                skipType();
                                addReplacement(retStart, erasureEnd());
                            }
                            if (token() == SyntaxKind::OpenBraceToken) {
                                parseBlock();
                            }
                        }
                    } else if (token() == SyntaxKind::OpenParenToken) {
                        // Method shorthand
                        parseParameters();
                        if (token() == SyntaxKind::ColonToken) {
                            int start = getNodePos();
                            nextToken();
                            skipType();
                            addReplacement(start, erasureEnd());
                        }
                        if (token() == SyntaxKind::OpenBraceToken) {
                            parseBlock();
                        }
                    }
                    // else shorthand property
                }
                // In valid JS object literals, only ',' is a separator.
                // However, when we desync (or when parsing TS-like constructs in
                // strip mode), we may encounter ';' here. Consume it to avoid
                // getting stuck.
                if (token() == SyntaxKind::CommaToken || token() == SyntaxKind::SemicolonToken) {
                    nextToken();
                }

                // Safety: ensure we always make progress in this loop.
                if (m_tokenIndex == beforeIndex) {
                    nextToken();
                }
            }
            parseExpected(SyntaxKind::CloseBraceToken);
            return;
        case SyntaxKind::FunctionKeyword:
            // Function expression
            nextToken();
            if (token() == SyntaxKind::AsteriskToken) {
                nextToken();
            }
            if (token() == SyntaxKind::Identifier) {
                nextToken();
            }
            if (token() == SyntaxKind::LessThanToken) {
                int start = getNodePos();
                skipTypeArguments();
                addReplacement(start, erasureEnd());
            }
            parseParameters();
            if (token() == SyntaxKind::ColonToken) {
                int start = getNodePos();
                nextToken();
                skipType();
                addReplacement(start, erasureEnd());
            }
            if (token() == SyntaxKind::OpenBraceToken) {
                parseBlock();
            }
            return;
        case SyntaxKind::ClassKeyword:
            // Class expression
            parseClassDeclaration(false);
            return;
        case SyntaxKind::NewKeyword:
            nextToken();
            if (token() == SyntaxKind::DotToken) {
                // new.target
                nextToken();
                if (token() == SyntaxKind::Identifier) {
                    nextToken();
                }
                return;
            }
            parseMemberExpressionOrHigher();
            if (token() == SyntaxKind::LessThanToken) {
                int start = getNodePos();
                skipTypeArguments();
                addReplacement(start, erasureEnd());
            }
            if (token() == SyntaxKind::OpenParenToken) {
                nextToken();
                while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
                    parseAssignmentExpressionOrHigher();
                    if (token() == SyntaxKind::CommaToken) {
                        nextToken();
                    } else {
                        break;
                    }
                }
                parseExpected(SyntaxKind::CloseParenToken);
            }
            return;
        case SyntaxKind::SlashToken:
        case SyntaxKind::SlashEqualsToken:
            // RegExp literal - re-scan from raw text (like TypeRunner reScanSlashToken)
            if (reScanSlashTokenAsRegularExpressionLiteral()) {
                nextToken();
                return;
            }
            nextToken();
            return;
        case SyntaxKind::AsyncKeyword:
            nextToken();
            if (token() == SyntaxKind::FunctionKeyword && !currentToken().hadLineBreak) {
                // async function
                nextToken();
                if (token() == SyntaxKind::AsteriskToken) {
                    nextToken();
                }
                if (token() == SyntaxKind::Identifier) {
                    nextToken();
                }
                if (token() == SyntaxKind::LessThanToken) {
                    int start = getNodePos();
                    skipTypeArguments();
                    addReplacement(start, erasureEnd());
                }
                parseParameters();
                if (token() == SyntaxKind::ColonToken) {
                    int start = getNodePos();
                    nextToken();
                    skipArrowReturnType();
                    addReplacement(start, erasureEnd());
                }
                if (token() == SyntaxKind::OpenBraceToken) {
                    parseBlock();
                }
            } else if (token() == SyntaxKind::LessThanToken && !currentToken().hadLineBreak) {
                // async <T>(v: T) => v - async arrow function with type parameters
                int start = getNodePos();
                skipTypeArguments();
                addReplacement(start, erasureEnd());
                if (token() == SyntaxKind::OpenParenToken) {
                    // `async` and the parameter list have to stay on one line -
                    // JavaScript has a [no LineTerminator here] restriction between
                    // them - and erasing a type parameter list that spans lines
                    // leaves a line break in between. Put the `(` where the `<` was
                    // and blank the original one, so the length and the line count
                    // are both unchanged.
                    if (hasLineTerminatorInRange(start, getNodePos())) {
                        addOverwrite(start, '(');
                        addOverwrite(getNodePos(), ' ');
                    }
                    parseParameters();
                    if (token() == SyntaxKind::ColonToken) {
                        start = getNodePos();
                        nextToken();
                        skipArrowReturnType();
                        int arrowPos2 = getNodePos();
                        addReplacement(start, arrowPos2);
                        // If return type contains newlines, move => to right after )
                        if (hasLineTerminatorInRange(start, arrowPos2)) {
                            moveArrowUp(start, arrowPos2);
                        }
                    }
                    if (token() == SyntaxKind::EqualsGreaterThanToken) {
                        nextToken();
                        if (token() == SyntaxKind::OpenBraceToken) {
                            parseBlock();
                        } else {
                            // Use parseAssignmentExpressionOrHigher instead of parseExpression
                            // to avoid parsing comma-separated expressions as part of the arrow body.
                            parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
                        }
                    }
                }
            } else if (token() == SyntaxKind::OpenParenToken && !currentToken().hadLineBreak) {
                // async (url: string) => {} - async arrow function
                parseParameters();
                if (token() == SyntaxKind::ColonToken) {
                    if (!m_allowReturnTypeInArrowFunction) {
                        // In the true branch of a ternary a colon can be the
                        // ternary separator, not an async-arrow return type.
                        // Parse `: T => body` and erase it only when another
                        // ':' follows (the false branch); otherwise leave the
                        // source untouched, as `a ? async (b) : c => d` is
                        // valid JavaScript.
                        size_t savedIndex = m_tokenIndex;
                        int start = getNodePos();
                        nextToken(); // ':'
                        skipArrowReturnType();
                        if (token() == SyntaxKind::EqualsGreaterThanToken) {
                            int typeEnd = erasureEnd();
                            nextToken(); // '=>'
                            if (token() == SyntaxKind::OpenBraceToken) {
                                parseBlock();
                            } else {
                                // TypeScript passes the flag into the arrow body
                                parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
                            }
                            size_t look = m_tokenIndex;
                            while (look < m_tokens.size() &&
                                   (m_tokens[look].kind == SyntaxKind::CloseParenToken ||
                                    m_tokens[look].kind == SyntaxKind::CloseBracketToken)) {
                                look++;
                            }
                            if (look < m_tokens.size() &&
                                m_tokens[look].kind == SyntaxKind::ColonToken) {
                                addReplacement(start, typeEnd);
                                if (hasLineTerminatorInRange(start, typeEnd)) {
                                    moveArrowUp(start, typeEnd);
                                }
                            }
                            return;
                        }
                        m_tokenIndex = savedIndex;
                        return;
                    }
                    int start = getNodePos();
                    nextToken();
                    skipArrowReturnType();
                    int arrowPos = getNodePos();
                    addReplacement(start, arrowPos);
                    // If return type contains newlines, move => to right after )
                    if (hasLineTerminatorInRange(start, arrowPos)) {
                        moveArrowUp(start, arrowPos);
                    }
                }
                if (token() == SyntaxKind::EqualsGreaterThanToken) {
                    nextToken();
                    if (token() == SyntaxKind::OpenBraceToken) {
                        parseBlock();
                    } else {
                        // Use parseAssignmentExpressionOrHigher instead of parseExpression
                        // to avoid parsing comma-separated expressions as part of the arrow body.
                        // In object literals like { fn: async () => 1, x: 2 }, the comma should
                        // be a property separator, not part of the arrow function body.
                        parseAssignmentExpressionOrHigher(m_allowReturnTypeInArrowFunction);
                    }
                }
            }
            // else 'async' as identifier
            return;
        case SyntaxKind::YieldKeyword:
            nextToken();
            if (!currentToken().hadLineBreak) {
                parseOptional(SyntaxKind::AsteriskToken);
                if (isStartOfExpression()) {
                    parseAssignmentExpressionOrHigher();
                }
            }
            return;
        case SyntaxKind::AwaitKeyword:
            nextToken();
            parseUnaryExpressionOrHigher();
            return;
        case SyntaxKind::ImportKeyword:
            nextToken();
            if (token() == SyntaxKind::DotToken) {
                // import.meta
                nextToken();
                if (token() == SyntaxKind::Identifier) {
                    nextToken();
                }
            } else if (token() == SyntaxKind::OpenParenToken) {
                // Dynamic import: import(specifier[, options])
                nextToken();
                if (token() != SyntaxKind::CloseParenToken) {
                    parseAssignmentExpressionOrHigher();
                    while (parseOptional(SyntaxKind::CommaToken)) {
                        parseAssignmentExpressionOrHigher();
                    }
                }
                parseExpected(SyntaxKind::CloseParenToken);
            }
            return;
        case SyntaxKind::AtToken:
            // Decorated class expression: @decorator class { }
            // Parse all decorators first
            while (token() == SyntaxKind::AtToken) {
                parseDecorator();
            }
            // Now parse the class expression
            if (token() == SyntaxKind::ClassKeyword) {
                parseClassDeclaration(false);
            }
            return;
        default:
            // Check for contextual keywords used as identifiers
            if (isKeyword(token())) {
                nextToken();
                return;
            }
            // Unknown token - skip
            nextToken();
            return;
    }
}

/**
 * isStartOfExpression - from TypeRunner
 */
bool TsStrip::isStartOfExpression() const {
    switch (token()) {
        case SyntaxKind::NumericLiteral:
        case SyntaxKind::BigIntLiteral:
        case SyntaxKind::StringLiteral:
        case SyntaxKind::NoSubstitutionTemplateLiteral:
        case SyntaxKind::TemplateHead:
        case SyntaxKind::ThisKeyword:
        case SyntaxKind::SuperKeyword:
        case SyntaxKind::NullKeyword:
        case SyntaxKind::TrueKeyword:
        case SyntaxKind::FalseKeyword:
        case SyntaxKind::Identifier:
        case SyntaxKind::OpenParenToken:
        case SyntaxKind::OpenBracketToken:
        case SyntaxKind::OpenBraceToken:
        case SyntaxKind::FunctionKeyword:
        case SyntaxKind::ClassKeyword:
        case SyntaxKind::NewKeyword:
        case SyntaxKind::SlashToken:
        case SyntaxKind::SlashEqualsToken:
        case SyntaxKind::PlusToken:
        case SyntaxKind::MinusToken:
        case SyntaxKind::TildeToken:
        case SyntaxKind::ExclamationToken:
        case SyntaxKind::DeleteKeyword:
        case SyntaxKind::TypeOfKeyword:
        case SyntaxKind::VoidKeyword:
        case SyntaxKind::PlusPlusToken:
        case SyntaxKind::MinusMinusToken:
        case SyntaxKind::LessThanToken:
        case SyntaxKind::AwaitKeyword:
        case SyntaxKind::YieldKeyword:
        case SyntaxKind::AsyncKeyword:
        case SyntaxKind::ImportKeyword:
            return true;
        default:
            // Contextual keywords can be identifiers
            if (isKeyword(token())) {
                return true;
            }
            return false;
    }
}

/**
 * isLetDeclaration - check if 'let' starts a declaration
 */
bool TsStrip::isLetDeclaration() const {
    // 'let' is a declaration if followed by identifier, keyword (as var name), {, or [
    // Note: contextual keywords like 'symbol', 'type', 'get', 'set' can be variable names
    SyntaxKind next = peekToken().kind;
    return next == SyntaxKind::Identifier 
        || isKeyword(next)
        || next == SyntaxKind::OpenBraceToken
        || next == SyntaxKind::OpenBracketToken;
}

// ========================================================================
// Statement parsing (from TypeRunner parser2.h line 7315)
// ========================================================================

/**
 * parseStatement - from TypeRunner parser2.h line 7315
 */
void TsStrip::parseStatement() {
    switch (token()) {
        case SyntaxKind::SemicolonToken:
            // Empty statement
            nextToken();
            return;
        case SyntaxKind::OpenBraceToken:
            parseBlock();
            return;
        case SyntaxKind::VarKeyword:
            parseVariableStatement();
            return;
        case SyntaxKind::LetKeyword:
            if (isLetDeclaration()) {
                parseVariableStatement();
                return;
            }
            break;
        case SyntaxKind::FunctionKeyword:
            parseFunctionDeclaration();
            return;
        case SyntaxKind::ClassKeyword:
            parseClassDeclaration();
            return;
        case SyntaxKind::IfKeyword:
            nextToken();
            parseExpected(SyntaxKind::OpenParenToken);
            parseExpression();
            parseExpected(SyntaxKind::CloseParenToken);
            parseStatement();
            if (parseOptional(SyntaxKind::ElseKeyword)) {
                parseStatement();
            }
            return;
        case SyntaxKind::DoKeyword:
            nextToken();
            parseStatement();
            parseExpected(SyntaxKind::WhileKeyword);
            parseExpected(SyntaxKind::OpenParenToken);
            parseExpression();
            parseExpected(SyntaxKind::CloseParenToken);
            tryParseSemicolon();
            return;
        case SyntaxKind::WhileKeyword:
            nextToken();
            parseExpected(SyntaxKind::OpenParenToken);
            parseExpression();
            parseExpected(SyntaxKind::CloseParenToken);
            parseStatement();
            return;
        case SyntaxKind::ForKeyword:
            parseForStatement();
            return;
        case SyntaxKind::ContinueKeyword:
        case SyntaxKind::BreakKeyword:
            nextToken();
            if (!canParseSemicolon() && token() == SyntaxKind::Identifier) {
                nextToken();
            }
            tryParseSemicolon();
            return;
        case SyntaxKind::ReturnKeyword: {
            nextToken();
            bool savedNoLineBreak = m_operandNoLineBreak;
            int savedPending = m_operandPendingBreaks;
            m_operandNoLineBreak = token() == SyntaxKind::LessThanToken && !currentToken().hadLineBreak;
            m_operandPendingBreaks = 0;
            if (!canParseSemicolon() && isStartOfExpression()) {
                parseExpression();
            }
            tryParseSemicolon();
            flushOperandLineBreaks();
            m_operandNoLineBreak = savedNoLineBreak;
            m_operandPendingBreaks = savedPending;
            return;
        }
        case SyntaxKind::WithKeyword:
            nextToken();
            parseExpected(SyntaxKind::OpenParenToken);
            parseExpression();
            parseExpected(SyntaxKind::CloseParenToken);
            parseStatement();
            return;
        case SyntaxKind::SwitchKeyword:
            parseSwitchStatement();
            return;
        case SyntaxKind::ThrowKeyword: {
            nextToken();
            bool savedNoLineBreak = m_operandNoLineBreak;
            int savedPending = m_operandPendingBreaks;
            m_operandNoLineBreak = token() == SyntaxKind::LessThanToken && !currentToken().hadLineBreak;
            m_operandPendingBreaks = 0;
            if (!currentToken().hadLineBreak) {
                parseExpression();
            }
            tryParseSemicolon();
            flushOperandLineBreaks();
            m_operandNoLineBreak = savedNoLineBreak;
            m_operandPendingBreaks = savedPending;
            return;
        }
        case SyntaxKind::TryKeyword:
            parseTryStatement();
            return;
        case SyntaxKind::DebuggerKeyword:
            nextToken();
            tryParseSemicolon();
            return;
        case SyntaxKind::AtToken:
            // Decorator
            parseDeclaration();
            return;
        case SyntaxKind::ConstKeyword:
            if (peekToken().kind == SyntaxKind::EnumKeyword) {
                // const enum
                int start = getNodePos();
                nextToken(); // const
                nextToken(); // enum
                parseEnumDeclaration(start, false, true);
                return;
            }
            parseVariableStatement();
            return;
        // TypeScript declarations
        case SyntaxKind::InterfaceKeyword: {
            // If there's a line break after 'interface', it should be treated as identifier (ASI).
            // `interface = t => 0` is an expression statement: only a name can
            // start an interface declaration.
            SyntaxKind next = peekToken().kind;
            if (!peekToken().hadLineBreak &&
                (next == SyntaxKind::Identifier || isKeyword(next))) {
                int start = getNodePos();
                nextToken();
                parseInterfaceDeclaration(start);
                return;
            }
            break;
        }
        case SyntaxKind::TypeKeyword: {
            // Type alias name can be identifier or any keyword (like 'default', 'type', 'class', etc.)
            // If there's a line break after 'type', it should be treated as identifier (ASI)
            SyntaxKind next = peekToken().kind;
            if (!peekToken().hadLineBreak && (next == SyntaxKind::Identifier || isKeyword(next))) {
                int start = getNodePos();
                nextToken();
                parseTypeAliasDeclaration(start);
                return;
            }
            break;
        }
        case SyntaxKind::EnumKeyword: {
            int start = getNodePos();
            nextToken();
            parseEnumDeclaration(start);
            return;
        }
        case SyntaxKind::NamespaceKeyword:
        case SyntaxKind::ModuleKeyword: {
            // module X { } or module "x" { } is a module declaration
            // module.x or module[0] is using module as a variable name
            // module in {} is using 'in' operator, not module declaration
            // If there's a line break after 'module', it should be treated as identifier (ASI)
            SyntaxKind next = peekToken().kind;
            if (!peekToken().hadLineBreak &&
                next != SyntaxKind::InKeyword &&  // 'module in {}' is 'in' operator, not module decl
                (next == SyntaxKind::Identifier || next == SyntaxKind::StringLiteral ||
                next == SyntaxKind::OpenBraceToken || next == SyntaxKind::GlobalKeyword || isKeyword(next))) {
                int start = getNodePos();
                nextToken();
                parseModuleDeclaration(start);
                return;
            }
            // Otherwise, module is being used as an identifier (e.g., module.exports)
            break;
        }
        case SyntaxKind::DeclareKeyword: {
            // Check if this is a declare declaration or just 'declare' as identifier
            // If there's a line break after 'declare', it should be treated as identifier (ASI)
            SyntaxKind next = peekToken().kind;
            if (!peekToken().hadLineBreak &&
                (next == SyntaxKind::VarKeyword || next == SyntaxKind::LetKeyword ||
                next == SyntaxKind::ConstKeyword || next == SyntaxKind::FunctionKeyword ||
                next == SyntaxKind::ClassKeyword || next == SyntaxKind::EnumKeyword ||
                next == SyntaxKind::InterfaceKeyword || next == SyntaxKind::TypeKeyword ||
                next == SyntaxKind::ModuleKeyword || next == SyntaxKind::NamespaceKeyword ||
                next == SyntaxKind::GlobalKeyword || next == SyntaxKind::AbstractKeyword ||
                next == SyntaxKind::AsyncKeyword)) {
                int start = getNodePos();
                nextToken();
                bool savedAmbient = m_ambientDeclaration;
                m_ambientDeclaration = true;
                parseDeclaration();
                m_ambientDeclaration = savedAmbient;
                // Use getPrevTokenEnd() to avoid erasing comments after the declaration
                addReplacement(start, getPrevTokenEnd());
                fixASI(start, getPrevTokenEnd());
                return;
            }
            // Otherwise, 'declare' is being used as an identifier
            break;
        }
        case SyntaxKind::ImportKeyword:
            parseImportDeclaration();
            return;
        case SyntaxKind::ExportKeyword:
            parseExportDeclaration();
            return;
        case SyntaxKind::AbstractKeyword:
            // Only treat as class modifier if class keyword is on the same line
            // If there's a line break, 'abstract' is a standalone identifier (ASI)
            if (peekToken().kind == SyntaxKind::ClassKeyword && !peekToken().hadLineBreak) {
                int start = getNodePos();
                nextToken();
                addReplacement(start, erasureEnd());
                parseClassDeclaration();
                return;
            }
            break;
        case SyntaxKind::GlobalKeyword: {
            // global { } - global scope augmentation, should be erased
            // e.g., global { interface Array<T> { x } }
            SyntaxKind next = peekToken().kind;
            if (next == SyntaxKind::OpenBraceToken) {
                int start = getNodePos();
                nextToken(); // consume 'global'
                skipBlock(); // skip the block
                addReplacement(start, getPrevTokenEnd());
                fixASI(start, getPrevTokenEnd());
                return;
            }
            // Otherwise, 'global' is being used as an identifier
            break;
        }
        case SyntaxKind::AsyncKeyword:
            if (peekToken().kind == SyntaxKind::FunctionKeyword && !peekToken().hadLineBreak) {
                parseFunctionDeclaration();
                return;
            }
            break;
        default:
            break;
    }
    // Default: expression or labeled statement
    parseExpressionOrLabeledStatement();
}

/**
 * parseExpressionOrLabeledStatement - from TypeRunner parser2.h line 7084
 * This is the KEY function that properly handles expression statements!
 */
void TsStrip::parseExpressionOrLabeledStatement() {
    // A labeled statement is: identifier ':' statement
    // We need to check if the current identifier is followed DIRECTLY by ':'
    // NOT: fn2() : void  (function call followed by colon - not a label!)
    // YES: myLabel: statement
    
    // Check for labeled statement BEFORE parsing the expression
    if (token() == SyntaxKind::Identifier && peekToken().kind == SyntaxKind::ColonToken) {
        // This is a labeled statement: label: statement
        nextToken(); // consume identifier
        nextToken(); // consume ':'
        parseStatement();
        return;
    }
    
    // Parse as expression statement
    parseExpression();
    if (!tryParseSemicolon()) {
        // Error: missing semicolon, but continue
    }
}

/**
 * parseBlock - from TypeRunner
 */
void TsStrip::parseBlock() {
    parseExpected(SyntaxKind::OpenBraceToken);
    // Every block is its own scope, which is what keeps `enum E {}` inside two
    // different functions from looking like a merge.
    pushScope();
    while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
        size_t beforeIndex = m_tokenIndex;
        parseStatement();
        if (m_tokenIndex == beforeIndex) {
            nextToken();
        }
    }
    popScope();
    parseExpected(SyntaxKind::CloseBraceToken);
}

/**
 * parseForStatement
 */
void TsStrip::parseForStatement() {
    nextToken(); // 'for'
    bool isAwait = parseOptional(SyntaxKind::AwaitKeyword);
    parseExpected(SyntaxKind::OpenParenToken);
    
    // Initializer
    if (token() != SyntaxKind::SemicolonToken) {
        if (token() == SyntaxKind::VarKeyword || token() == SyntaxKind::LetKeyword || token() == SyntaxKind::ConstKeyword) {
            nextToken(); // Skip var/let/const
            parseVariableDeclarationList();
        } else {
            size_t initToken = m_tokenIndex;
            m_disallowInContext = true;
            parseExpression();
            m_disallowInContext = false;
            // `for (async as any of ...)` strips to `for (async of ...)`, which
            // JavaScript rejects (the [lookahead != async of] restriction).
            // Parenthesise the identifier when its type suffix was erased.
            if ((token() == SyntaxKind::OfKeyword || token() == SyntaxKind::InKeyword) &&
                initToken + 1 < m_tokens.size() &&
                m_tokens[initToken].kind == SyntaxKind::AsyncKeyword) {
                SyntaxKind second = m_tokens[initToken + 1].kind;
                if (second == SyntaxKind::AsKeyword ||
                    second == SyntaxKind::SatisfiesKeyword ||
                    second == SyntaxKind::ExclamationToken) {
                    m_insertions.push_back(
                        Insertion(m_tokens[initToken].pos, exlib::string("(")));
                    m_insertions.push_back(
                        Insertion(m_tokens[initToken].end, exlib::string(")")));
                }
            }
        }
    }
    
    // Check for for-in or for-of
    if (parseOptional(SyntaxKind::InKeyword)) {
        parseExpression();
        parseExpected(SyntaxKind::CloseParenToken);
        parseStatement();
        return;
    }
    if (parseOptional(SyntaxKind::OfKeyword)) {
        parseAssignmentExpressionOrHigher();
        parseExpected(SyntaxKind::CloseParenToken);
        parseStatement();
        return;
    }
    
    // Regular for loop
    parseExpected(SyntaxKind::SemicolonToken);
    if (token() != SyntaxKind::SemicolonToken) {
        parseExpression();
    }
    parseExpected(SyntaxKind::SemicolonToken);
    if (token() != SyntaxKind::CloseParenToken) {
        parseExpression();
    }
    parseExpected(SyntaxKind::CloseParenToken);
    parseStatement();
}

/**
 * parseSwitchStatement
 */
void TsStrip::parseSwitchStatement() {
    nextToken(); // 'switch'
    parseExpected(SyntaxKind::OpenParenToken);
    parseExpression();
    parseExpected(SyntaxKind::CloseParenToken);
    parseExpected(SyntaxKind::OpenBraceToken);
    
    while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
        if (token() == SyntaxKind::CaseKeyword || token() == SyntaxKind::DefaultKeyword) {
            bool isDefault = (token() == SyntaxKind::DefaultKeyword);
            nextToken();
            if (!isDefault) {
                parseExpression();
            }
            parseExpected(SyntaxKind::ColonToken);
            // Parse statements until next case/default/}
            while (!isEOF() && token() != SyntaxKind::CaseKeyword 
                   && token() != SyntaxKind::DefaultKeyword 
                   && token() != SyntaxKind::CloseBraceToken) {
                parseStatement();
            }
        } else {
            break;
        }
    }
    parseExpected(SyntaxKind::CloseBraceToken);
}

/**
 * parseTryStatement
 */
void TsStrip::parseTryStatement() {
    nextToken(); // 'try'
    parseBlock();
    
    if (token() == SyntaxKind::CatchKeyword) {
        nextToken();
        if (parseOptional(SyntaxKind::OpenParenToken)) {
            // Catch binding
            if (token() == SyntaxKind::Identifier || token() == SyntaxKind::OpenBraceToken || token() == SyntaxKind::OpenBracketToken) {
                if (token() == SyntaxKind::Identifier) {
                    nextToken();
                } else {
                    skipBalanced(token(), token() == SyntaxKind::OpenBraceToken ? SyntaxKind::CloseBraceToken : SyntaxKind::CloseBracketToken);
                }
                // Type annotation
                if (token() == SyntaxKind::ColonToken) {
                    int start = getNodePos();
                    nextToken();
                    skipType();
                    addReplacement(start, erasureEnd());
                }
            }
            parseExpected(SyntaxKind::CloseParenToken);
        }
        parseBlock();
    }
    
    if (parseOptional(SyntaxKind::FinallyKeyword)) {
        parseBlock();
    }
}

// ========================================================================
// Variable and Function declarations
// ========================================================================

/**
 * parseVariableStatement
 */
void TsStrip::parseVariableStatement() {
    nextToken(); // var/let/const
    parseVariableDeclarationList();
    tryParseSemicolon();
}

/**
 * parseVariableDeclarationList
 */
void TsStrip::parseVariableDeclarationList() {
    // Parse first declaration
    parseVariableDeclaration();
    
    // Parse additional declarations
    while (parseOptional(SyntaxKind::CommaToken)) {
        parseVariableDeclaration();
    }
}

/**
 * parseVariableDeclaration - from TypeRunner parser2.h
 */
void TsStrip::parseVariableDeclaration() {
    // Binding pattern or identifier
    // Note: contextual keywords like 'symbol', 'type' can also be variable names
    if (token() == SyntaxKind::Identifier || isKeyword(token())) {
        nextToken();
    } else if (token() == SyntaxKind::OpenBraceToken) {
        parseObjectBindingPattern();
    } else if (token() == SyntaxKind::OpenBracketToken) {
        parseArrayBindingPattern();
    }
    
    // Definite assignment assertion `!`
    if (token() == SyntaxKind::ExclamationToken && !currentToken().hadLineBreak) {
        int start = getNodePos();
        nextToken();
        addReplacement(start, getPrevTokenEnd());
    }
    
    // Type annotation
    if (token() == SyntaxKind::ColonToken) {
        int start = getNodePos();
        nextToken();
        skipType();
        // tsc/Bun accept a postfix `!` after the type (`let x: number! = y`)
        // and erase it with the annotation; leaving it behind is invalid JS.
        if (token() == SyntaxKind::ExclamationToken && !currentToken().hadLineBreak) {
            nextToken();
        }
        addReplacement(start, erasureEnd());
    }
    
    // Initializer
    if (parseOptional(SyntaxKind::EqualsToken)) {
        parseAssignmentExpressionOrHigher();
    }
}

void TsStrip::parseObjectBindingPattern() {
    parseExpected(SyntaxKind::OpenBraceToken);
    while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
        if (token() == SyntaxKind::DotDotDotToken) {
            nextToken();
        }
        // Property name can be any identifier OR keyword (including reserved words)
        // e.g., { enum: x, function: fn, class: c } is valid JavaScript
        // This is different from binding identifier which has restrictions
        if (token() == SyntaxKind::Identifier || isKeyword(token())) {
            nextToken();
            if (parseOptional(SyntaxKind::ColonToken)) {
                // propertyName: bindingName
                if (isBindingIdentifier()) {
                    nextToken();
                } else if (token() == SyntaxKind::OpenBraceToken) {
                    parseObjectBindingPattern();
                } else if (token() == SyntaxKind::OpenBracketToken) {
                    parseArrayBindingPattern();
                }
            }
        } else if (token() == SyntaxKind::OpenBracketToken) {
            // Computed property name
            nextToken();
            parseExpression();
            parseExpected(SyntaxKind::CloseBracketToken);
            parseExpected(SyntaxKind::ColonToken);
            if (isBindingIdentifier()) {
                nextToken();
            } else if (token() == SyntaxKind::OpenBraceToken) {
                parseObjectBindingPattern();
            } else if (token() == SyntaxKind::OpenBracketToken) {
                parseArrayBindingPattern();
            }
        } else if (token() == SyntaxKind::StringLiteral || token() == SyntaxKind::NumericLiteral) {
            // String or number property name: { "prop": x } or { 123: x }
            nextToken();
            parseExpected(SyntaxKind::ColonToken);
            if (isBindingIdentifier()) {
                nextToken();
            } else if (token() == SyntaxKind::OpenBraceToken) {
                parseObjectBindingPattern();
            } else if (token() == SyntaxKind::OpenBracketToken) {
                parseArrayBindingPattern();
            }
        }
        
        // Default value
        if (parseOptional(SyntaxKind::EqualsToken)) {
            parseAssignmentExpressionOrHigher();
        }
        
        if (!parseOptional(SyntaxKind::CommaToken)) {
            break;
        }
    }
    parseExpected(SyntaxKind::CloseBraceToken);
}

void TsStrip::parseArrayBindingPattern() {
    parseExpected(SyntaxKind::OpenBracketToken);
    while (!isEOF() && token() != SyntaxKind::CloseBracketToken) {
        if (token() == SyntaxKind::CommaToken) {
            nextToken();
            continue;
        }
        if (token() == SyntaxKind::DotDotDotToken) {
            nextToken();
        }
        // Use isBindingIdentifier() to support contextual keywords
        if (isBindingIdentifier()) {
            nextToken();
        } else if (token() == SyntaxKind::OpenBraceToken) {
            parseObjectBindingPattern();
        } else if (token() == SyntaxKind::OpenBracketToken) {
            parseArrayBindingPattern();
        }
        
        // Default value
        if (parseOptional(SyntaxKind::EqualsToken)) {
            parseAssignmentExpressionOrHigher();
        }
        
        if (!parseOptional(SyntaxKind::CommaToken)) {
            break;
        }
    }
    parseExpected(SyntaxKind::CloseBracketToken);
}

/**
 * parseFunctionDeclaration
 */
void TsStrip::parseFunctionDeclaration(int outerStart) {
    int declStart = getNodePos();
    bool hasBody = false;
    
    // async?
    if (token() == SyntaxKind::AsyncKeyword) {
        nextToken();
    }
    
    parseExpected(SyntaxKind::FunctionKeyword);
    
    // Generator *
    parseOptional(SyntaxKind::AsteriskToken);
    
    // Name (can be identifier or contextual keyword like 'satisfies')
    exlib::string functionName;
    if (isBindingIdentifier()) {
        functionName.assign((const char*)m_src + currentToken().pos, currentToken().end - currentToken().pos);
        nextToken();
    }
    
    // Type parameters
    if (token() == SyntaxKind::LessThanToken) {
        int start = getNodePos();
        skipTypeArguments();
        addReplacement(start, erasureEnd());
    }
    
    // Parameters
    parseParameters();
    
    // Return type
    if (token() == SyntaxKind::ColonToken) {
        int start = getNodePos();
        nextToken();
        skipType();
        addReplacement(start, erasureEnd());
    }
    
    // Body or semicolon (overload)
    if (token() == SyntaxKind::OpenBraceToken) {
        hasBody = true;
        parseBlock();
    } else {
        tryParseSemicolon();
    }
    
    // If no body, remove entire overload signature
    // Use outerStart if provided (e.g., for 'export function ...')
    if (!hasBody) {
        int eraseStart = (outerStart >= 0) ? outerStart : declStart;
        addReplacement(eraseStart, getPrevTokenEnd());
        fixASI(eraseStart, getPrevTokenEnd());
    } else if (!functionName.empty()) {
        declareValueName(functionName);
    }
}

/**
 * parseParameters - from TypeRunner
 */
/**
 * Position in the constructor body where parameter property assignments go: right
 * after the opening brace, or after a leading `super(...)` call, because touching
 * `this` before `super()` throws.
 *
 * @param openBraceIndex Index of the body's `{` token in m_tokens
 */
int TsStrip::constructorBodyInsertPos(size_t openBraceIndex) {
    int afterBrace = m_tokens[openBraceIndex].end;

    size_t i = openBraceIndex + 1;
    if (i + 1 >= m_tokens.size() || m_tokens[i].kind != SyntaxKind::SuperKeyword
        || m_tokens[i + 1].kind != SyntaxKind::OpenParenToken) {
        return afterBrace;
    }

    // Skip `super` `(` ... `)` and an optional semicolon behind it
    size_t j = i + 1;
    int depth = 0;
    while (j < m_tokens.size()) {
        SyntaxKind kind = m_tokens[j].kind;
        if (kind == SyntaxKind::OpenParenToken) {
            depth++;
        } else if (kind == SyntaxKind::CloseParenToken) {
            depth--;
            if (depth == 0) {
                break;
            }
        }
        j++;
    }
    if (j >= m_tokens.size()) {
        return afterBrace;
    }

    if (j + 1 < m_tokens.size() && m_tokens[j + 1].kind == SyntaxKind::SemicolonToken) {
        j++;
    }
    return m_tokens[j].end;
}

/**
 * Lower the parameter properties collected by parseParameters() into
 * `this.x = x;` assignments at the top of the constructor body.
 */
void TsStrip::addParameterPropertyAssignments() {
    if (m_paramProps.empty()) {
        return;
    }

    int pos = constructorBodyInsertPos(m_tokenIndex);
    // A semicolon is only needed when the insertion point is not already behind `{`
    // or `;` (a `super()` written without one).
    bool needsSemicolon = pos > 0 && m_src[pos - 1] != '{' && m_src[pos - 1] != ';';

    exlib::string text;
    if (needsSemicolon) {
        text += ';';
    }
    for (const auto& name : m_paramProps) {
        text += "this.";
        text += name;
        text += '=';
        text += name;
        text += ';';
    }
    m_paramProps.clear();

    m_insertions.push_back(Insertion(pos, std::move(text)));
}

void TsStrip::parseParameters() {
    parseExpected(SyntaxKind::OpenParenToken);
    
    bool isFirstParameter = true;
    
    while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
        // Mark the start of this parameter (including any decorators)
        int paramStart = getNodePos();
        
        // Decorators (skip but don't erase - amaro also preserves parameter decorators)
        // Exception: decorators on 'this' parameter should be removed with the parameter
        while (token() == SyntaxKind::AtToken) {
            nextToken();
            if (token() == SyntaxKind::Identifier) {
                nextToken();
            }
            while (token() == SyntaxKind::DotToken) {
                nextToken();
                if (token() == SyntaxKind::Identifier) {
                    nextToken();
                }
            }
            // Parse decorator arguments as expressions to strip type annotations
            // inside them (e.g., @dec((x: T) => x))
            if (token() == SyntaxKind::OpenParenToken) {
                nextToken();
                while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
                    parseAssignmentExpressionOrHigher();
                    if (token() == SyntaxKind::CommaToken) {
                        nextToken();
                    } else {
                        break;
                    }
                }
                parseExpected(SyntaxKind::CloseParenToken);
            }
        }
        
        // Check for `this` parameter (TypeScript only)
        // In TypeScript, `this` parameter can only be the first parameter
        // JavaScript does not allow `this` as a parameter name, so any first parameter
        // that is `this` must be a TypeScript this-parameter and should always be erased.
        if (isFirstParameter && token() == SyntaxKind::ThisKeyword) {
            nextToken();
            parseOptional(SyntaxKind::QuestionToken);
            if (token() == SyntaxKind::ColonToken) {
                nextToken();
                skipType();
            }
            // Remove this param including comma and any preceding decorators
            parseOptional(SyntaxKind::CommaToken);
            addReplacement(paramStart, erasureEnd());
            // isFirstParameter remains true since this param was removed
            continue; // Skip to next parameter
        }
        
        // Modifiers (parameter properties in constructor)
        // Only treat as modifiers if followed by a parameter name (identifier or binding pattern)
        int modStart = getNodePos();
        bool hasModifier = false;
        while (token() == SyntaxKind::PublicKeyword || token() == SyntaxKind::PrivateKeyword ||
             token() == SyntaxKind::ProtectedKeyword || token() == SyntaxKind::ReadonlyKeyword ||
             token() == SyntaxKind::OverrideKeyword) {
            // Check if this is a modifier or a parameter name
            // It's a modifier only if followed by:
            // - another modifier keyword
            // - identifier (parameter name)
            // - binding pattern { or [
            // - ... (rest parameter)
            SyntaxKind next = peekToken().kind;
            if (next == SyntaxKind::PublicKeyword || next == SyntaxKind::PrivateKeyword ||
                next == SyntaxKind::ProtectedKeyword || next == SyntaxKind::ReadonlyKeyword ||
                next == SyntaxKind::OverrideKeyword || next == SyntaxKind::DotDotDotToken ||
                next == SyntaxKind::OpenBraceToken || next == SyntaxKind::OpenBracketToken ||
                isBindingIdentifier(next)) {
                // This is a modifier; erase the keyword itself and leave the
                // trivia around it, so a comment between two modifiers stays.
                hasModifier = true;
                int modEnd = currentToken().end;
                nextToken();
                addReplacement(modStart, modEnd);
                modStart = getNodePos();
            } else {
                // This keyword is being used as a parameter name, not a modifier
                break;
            }
        }
        if (hasModifier) {
            // `constructor(private x: number)` is a parameter property: TypeScript
            // declares the field and assigns it in the constructor, so the modifiers
            // are erased here and the assignment is added to the constructor body by
            // addParameterPropertyAssignments(). Inside an ambient declaration
            // (`declare class`) the whole declaration is erased instead.
            if (!m_ambientDeclaration && isBindingIdentifier()) {
                m_paramProps.push_back(exlib::string((const char*)m_src + getNodePos(),
                    currentToken().end - getNodePos()));
            }
        }
        
        // Rest parameter
        parseOptional(SyntaxKind::DotDotDotToken);
        
        // Parameter name or binding pattern
        // Note: `this` can be used as parameter name in non-first position (unusual but valid)
        if (isBindingIdentifier() || token() == SyntaxKind::ThisKeyword) {
            nextToken();
        } else if (token() == SyntaxKind::OpenBraceToken) {
            parseObjectBindingPattern();
        } else if (token() == SyntaxKind::OpenBracketToken) {
            parseArrayBindingPattern();
        }
        
        // Optional ?
        if (token() == SyntaxKind::QuestionToken) {
            int start = getNodePos();
            nextToken();
            addReplacement(start, erasureEnd());
        }
        
        // Type annotation
        if (token() == SyntaxKind::ColonToken) {
            int start = getNodePos();
            nextToken();
            skipType();
            addReplacement(start, erasureEnd());
        }
        
        // Default value
        if (parseOptional(SyntaxKind::EqualsToken)) {
            parseAssignmentExpressionOrHigher();
        }
        
        // Mark that we've processed a parameter, so next one is not the first
        isFirstParameter = false;
        
        if (!parseOptional(SyntaxKind::CommaToken)) {
            break;
        }
    }
    
    parseExpected(SyntaxKind::CloseParenToken);
}

// ========================================================================
// Class declaration
// ========================================================================

/**
 * parseClassDeclaration
 */
void TsStrip::parseClassDeclaration(bool isDeclaration) {
    parseExpected(SyntaxKind::ClassKeyword);
    
    // Name
    // Keep this narrow: treating contextual keywords as class names breaks
    // `class implements I {}` class expressions where `implements` starts a clause.
    exlib::string className;
    if (token() == SyntaxKind::Identifier || token() == SyntaxKind::GlobalKeyword) {
        className.assign((const char*)m_src + currentToken().pos, currentToken().end - currentToken().pos);
        nextToken();
    }
    
    // Type parameters
    if (token() == SyntaxKind::LessThanToken) {
        int start = getNodePos();
        skipTypeArguments();
        addReplacement(start, erasureEnd());
    }
    
    // extends
    if (parseOptional(SyntaxKind::ExtendsKeyword)) {
        // Base class expression (keep)
        parseLeftHandSideExpressionOrHigher();
        // Type arguments on base class (remove)
        if (token() == SyntaxKind::LessThanToken) {
            int start = getNodePos();
            skipTypeArguments();
            addReplacement(start, erasureEnd());
        }
    }
    
    // implements (remove entirely)
    if (token() == SyntaxKind::ImplementsKeyword) {
        int start = getNodePos();
        nextToken();
        // Skip types until we reach class body {
        // Need to handle balanced < > and nested { } in type expressions
        int depth = 0;
        while (!isEOF()) {
            if (token() == SyntaxKind::OpenBraceToken && depth == 0) {
                break;
            }
            if (token() == SyntaxKind::LessThanToken) {
                depth++;
            } else if (token() == SyntaxKind::GreaterThanToken) {
                if (depth > 0) depth--;
            }
            nextToken();
        }
        addReplacement(start, erasureEnd());
    }
    
    // Body
    if (token() == SyntaxKind::OpenBraceToken) {
        parseClassBody();
    }

    if (isDeclaration && !className.empty()) {
        declareValueName(className);
    }
}

/**
 * parseDecorator - parse a single decorator and its arguments
 * Properly handles type assertions in decorator arguments like @deco(x as T)
 */
void TsStrip::parseDecorator() {
    nextToken(); // consume @
    
    // Decorator name (possibly dotted: @namespace.decorator)
    // with optional non-null assertions between parts: @x!.y
    if (token() == SyntaxKind::Identifier) {
        nextToken();
    }
    
    // Loop to handle interleaved dots, non-null assertions, and type arguments
    while (true) {
        if (token() == SyntaxKind::DotToken) {
            nextToken();
            if (token() == SyntaxKind::Identifier) {
                nextToken();
            }
            continue;
        }
        
        // Remove non-null assertions (!) - can appear after any member access
        if (token() == SyntaxKind::ExclamationToken) {
            int start = getNodePos();
            nextToken();
            addReplacement(start, getPrevTokenEnd());
            continue;
        }
        
        // Remove type arguments: @decorator<T>()
        if (token() == SyntaxKind::LessThanToken || token() == SyntaxKind::LessThanLessThanToken) {
            int start = getNodePos();
            skipTypeArguments();
            addReplacement(start, getPrevTokenEnd());
            continue;
        }
        
        break;
    }
    
    // Decorator arguments
    if (token() == SyntaxKind::OpenParenToken) {
        nextToken();
        // Parse argument list as expressions to handle 'as' type assertions
        while (!isEOF() && token() != SyntaxKind::CloseParenToken) {
            parseAssignmentExpressionOrHigher();
            if (token() == SyntaxKind::CommaToken) {
                nextToken();
            } else {
                break;
            }
        }
        parseExpected(SyntaxKind::CloseParenToken);
    }
}

/**
 * parseClassBody
 */
void TsStrip::parseClassBody() {
    parseExpected(SyntaxKind::OpenBraceToken);
    while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
        parseClassMember();
    }
    parseExpected(SyntaxKind::CloseBraceToken);
}

/**
 * parseClassMember
 */
void TsStrip::parseClassMember() {
    int memberStart = getNodePos();
    
    // Decorators
    while (token() == SyntaxKind::AtToken) {
        parseDecorator();
    }
    
    int modifierStart = getNodePos();
    
    // Track positions for separate replacement of TS-only modifiers
    std::vector<std::pair<int, int>> tsModifierRanges;
    
    // Modifiers
    bool hasTsModifiers = false;
    bool isAbstract = false;
    bool isDeclare = false;
    bool isStatic = false;
    bool hasDecorators = (modifierStart != memberStart);
    
    // Track TS-only modifiers to detect duplicates used as property names
    bool hasPublic = false;
    bool hasPrivate = false;
    bool hasProtected = false;
    bool hasReadonly = false;
    bool hasOverride = false;
    
    // For ASI safety: track if a JS modifier keyword (static/get/set) is used as property name
    bool jsModifierAsPropertyName = false;
    
    while (true) {
        int modStart = getNodePos();
        switch (token()) {
            case SyntaxKind::PublicKeyword:
                // If already has public, this second 'public' is a property name
                if (hasPublic) {
                    // Don't set jsModifierAsPropertyName - the first modifier provides spacing
                    break; // Exit modifier loop
                }
                hasPublic = true;
                hasTsModifiers = true;
                nextToken();
                tsModifierRanges.push_back({modStart, getPrevTokenEnd()});
                continue;
            case SyntaxKind::PrivateKeyword:
                // If already has private, this second 'private' is a property name
                if (hasPrivate) {
                    break; // Exit modifier loop
                }
                hasPrivate = true;
                hasTsModifiers = true;
                nextToken();
                tsModifierRanges.push_back({modStart, getPrevTokenEnd()});
                continue;
            case SyntaxKind::ProtectedKeyword:
                // If already has protected, this second 'protected' is a property name
                if (hasProtected) {
                    break; // Exit modifier loop
                }
                hasProtected = true;
                hasTsModifiers = true;
                nextToken();
                tsModifierRanges.push_back({modStart, getPrevTokenEnd()});
                continue;
            case SyntaxKind::ReadonlyKeyword:
                // If already has readonly, this second 'readonly' is a property name
                if (hasReadonly) {
                    break; // Exit modifier loop
                }
                hasReadonly = true;
                hasTsModifiers = true;
                nextToken();
                tsModifierRanges.push_back({modStart, getPrevTokenEnd()});
                continue;
            case SyntaxKind::OverrideKeyword:
                // If already has override, this second 'override' is a property name
                if (hasOverride) {
                    break; // Exit modifier loop
                }
                nextToken();
                // Check if override is used as property name (followed by : ? ! = ; } or EOF)
                if (token() == SyntaxKind::ColonToken || token() == SyntaxKind::QuestionToken ||
                    token() == SyntaxKind::ExclamationToken || token() == SyntaxKind::EqualsToken ||
                    token() == SyntaxKind::SemicolonToken || token() == SyntaxKind::CloseBraceToken ||
                    isEOF()) {
                    // override is the property name, not a modifier
                    break; // Exit modifier loop
                }
                hasOverride = true;
                hasTsModifiers = true;
                tsModifierRanges.push_back({modStart, getPrevTokenEnd()});
                continue;
            case SyntaxKind::AbstractKeyword:
                nextToken();
                // Check if abstract is used as property name (followed by : ? ! = ; } or EOF)
                if (token() == SyntaxKind::ColonToken || token() == SyntaxKind::QuestionToken ||
                    token() == SyntaxKind::ExclamationToken || token() == SyntaxKind::EqualsToken ||
                    token() == SyntaxKind::SemicolonToken || token() == SyntaxKind::CloseBraceToken ||
                    isEOF()) {
                    // abstract is the property name, not a modifier
                    break; // Exit modifier loop
                }
                hasTsModifiers = true;
                isAbstract = true;
                tsModifierRanges.push_back({modStart, getPrevTokenEnd()});
                continue;
            case SyntaxKind::DeclareKeyword:
                hasTsModifiers = true;
                isDeclare = true;
                nextToken();
                tsModifierRanges.push_back({modStart, getPrevTokenEnd()});
                continue;
            case SyntaxKind::StaticKeyword:
                // If already static, this second 'static' is a property name, not a modifier
                if (isStatic) {
                    jsModifierAsPropertyName = true;
                    break; // Exit modifier loop - static is the property name
                }
                isStatic = true;
                nextToken();
                // Check if static is used as property name (followed by : ? ! = ; } or EOF)
                if (token() == SyntaxKind::ColonToken || token() == SyntaxKind::QuestionToken ||
                    token() == SyntaxKind::ExclamationToken || token() == SyntaxKind::EqualsToken ||
                    token() == SyntaxKind::SemicolonToken || token() == SyntaxKind::CloseBraceToken ||
                    isEOF()) {
                    jsModifierAsPropertyName = true;
                    break; // Exit modifier loop - static is the property name
                }
                // static is JS valid, don't add to tsModifierRanges
                continue;
            case SyntaxKind::AsyncKeyword:
                nextToken();
                // async is JS valid, don't add to tsModifierRanges
                continue;
            case SyntaxKind::AccessorKeyword:
                nextToken();
                // accessor is JS valid, don't add to tsModifierRanges
                continue;
            default:
                break;
        }
        break;
    }
    
    int keyStart = getNodePos();
    
    // Static block: static { ... }
    if (isStatic && token() == SyntaxKind::OpenBraceToken) {
        parseBlock();
        return;
    }
    
    // Index signature [key: type]: type
    // Check BEFORE applying modifier replacements, because if it's an index signature,
    // we remove the entire member including modifiers without any ASI semicolon
    if (token() == SyntaxKind::OpenBracketToken) {
        size_t savedIndex = m_tokenIndex;
        int bracketStart = getNodePos();
        nextToken();
        
        // Check if index signature (has : inside)
        if (token() == SyntaxKind::Identifier) {
            nextToken();
            if (token() == SyntaxKind::ColonToken) {
                // Index signature - skip and remove entirely (including modifiers)
                while (!isEOF() && token() != SyntaxKind::CloseBracketToken) {
                    nextToken();
                }
                parseExpected(SyntaxKind::CloseBracketToken);
                if (token() == SyntaxKind::ColonToken) {
                    nextToken();
                    skipType();
                }
                tryParseSemicolon();
                // Remove from memberStart to include any modifiers like 'readonly'
                addReplacement(memberStart, getPrevTokenEnd());
                // An erased index signature followed by `[` or `*` has the same
                // ASI hazard as an erased overload.
                fixASI(memberStart, getPrevTokenEnd());
                return;
            }
        }
        // Not an index signature - restore position and continue
        m_tokenIndex = savedIndex;
    }
    
    // Danger check for stripping modifiers (SWC logic)
    // Check if removing TS modifiers would cause ASI issues
    bool isDangerous = false;
    if (hasTsModifiers && !isStatic && !hasDecorators) {
        SyntaxKind firstKeyToken = token();
        // Direct dangerous tokens
        if (firstKeyToken == SyntaxKind::OpenBracketToken || 
            firstKeyToken == SyntaxKind::AsteriskToken ||
            firstKeyToken == SyntaxKind::InKeyword || 
            firstKeyToken == SyntaxKind::InstanceOfKeyword) {
            isDangerous = true;
        }
        // Check for get/set followed by computed property
        // e.g., `public get [Symbol.toStringTag]()` -> `; get [Symbol.toStringTag]()`
        else if (firstKeyToken == SyntaxKind::GetKeyword || firstKeyToken == SyntaxKind::SetKeyword) {
            // Peek next token to see if it's a computed property
            SyntaxKind nextTok = peekToken().kind;
            if (nextTok == SyntaxKind::OpenBracketToken) {
                isDangerous = true;
            }
        }
    }
    
    // Strip TS-only modifiers (preserve static, async, accessor). Each modifier
    // is erased on its own, so a comment between two of them survives.
    for (const auto& range : tsModifierRanges) {
        addReplacement(range.first, range.second);
    }
    // Only insert dangerous semicolon if the member will NOT be entirely removed
    // (If member is abstract/declare, it will be fully erased at the end, so no semicolon needed)
    if (isDangerous && !tsModifierRanges.empty() && !isAbstract && !isDeclare) {
        addOverwrite(tsModifierRanges[0].first, ';');
    }
    
    // Computed property [expr]
    if (token() == SyntaxKind::OpenBracketToken) {
        nextToken();
        while (!isEOF() && token() != SyntaxKind::CloseBracketToken) {
            parseExpression();
        }
        parseExpected(SyntaxKind::CloseBracketToken);
    }
    
    // Constructor
    if (token() == SyntaxKind::ConstructorKeyword) {
        int ctorDeclStart = memberStart;
        nextToken();
        m_paramProps.clear();
        parseParameters();
        
        if (token() == SyntaxKind::ColonToken) {
            int start = getNodePos();
            nextToken();
            skipType();
            addReplacement(start, erasureEnd());
        }
        
        if (token() == SyntaxKind::OpenBraceToken) {
            addParameterPropertyAssignments();
            parseBlock();
        } else {
            // Constructor overload - remove
            m_paramProps.clear();
            tryParseSemicolon();
            addReplacement(ctorDeclStart, getPrevTokenEnd());
            fixASI(ctorDeclStart, getPrevTokenEnd());
        }
        return;
    }
    
    // Property or method name
    bool isGenerator = false;
    bool isGetter = false;
    bool isSetter = false;
    
    if (token() == SyntaxKind::AsteriskToken) {
        isGenerator = true;
        nextToken();
    }
    
    if (token() == SyntaxKind::GetKeyword || token() == SyntaxKind::SetKeyword) {
        SyntaxKind accessor = token();
        nextToken();
        // Could be get/set as property name if followed by other name or (
        if (token() == SyntaxKind::Identifier || token() == SyntaxKind::StringLiteral ||
            token() == SyntaxKind::NumericLiteral || token() == SyntaxKind::OpenBracketToken ||
            token() == SyntaxKind::PrivateIdentifier) {
            isGetter = (accessor == SyntaxKind::GetKeyword);
            isSetter = (accessor == SyntaxKind::SetKeyword);
        } else {
            // get/set is the property name, already consumed
            // Need semicolon for ASI safety
            jsModifierAsPropertyName = true;
        }
    }
    
    // Member name
    if (token() == SyntaxKind::Identifier || token() == SyntaxKind::StringLiteral ||
        token() == SyntaxKind::NumericLiteral || token() == SyntaxKind::PrivateIdentifier ||
        isKeyword(token())) {
        nextToken();
    } else if (token() == SyntaxKind::OpenBracketToken) {
        // Computed property
        nextToken();
        parseExpression();
        parseExpected(SyntaxKind::CloseBracketToken);
    } else if (token() != SyntaxKind::OpenParenToken && token() != SyntaxKind::ColonToken &&
               token() != SyntaxKind::EqualsToken && token() != SyntaxKind::SemicolonToken &&
               token() != SyntaxKind::CloseBraceToken && token() != SyntaxKind::LessThanToken &&
               token() != SyntaxKind::QuestionToken && token() != SyntaxKind::ExclamationToken) {
        // Unrecognized token - skip to avoid infinite loop on syntax errors
        nextToken();
        return;
    }
    
    // Optional ?
    if (token() == SyntaxKind::QuestionToken) {
        int start = getNodePos();
        nextToken();
        addReplacement(start, erasureEnd());
    }
    
    // Definite assignment !
    if (token() == SyntaxKind::ExclamationToken) {
        if (!currentToken().hadLineBreak) {
            int start = getNodePos();
            nextToken();
            addReplacement(start, erasureEnd());
        } else {
            // ExclamationToken at line start is a syntax error - skip to avoid infinite loop
            nextToken();
            return;
        }
    }
    
    // Type parameters
    if (token() == SyntaxKind::LessThanToken) {
        int start = getNodePos();
        skipTypeArguments();
        addReplacement(start, erasureEnd());
    }
    
    // Method
    if (token() == SyntaxKind::OpenParenToken) {
        int methodDeclStart = memberStart;
        parseParameters();
        
        // Return type
        if (token() == SyntaxKind::ColonToken) {
            int start = getNodePos();
            nextToken();
            skipType();
            addReplacement(start, erasureEnd());
        }
        
        // Body
        if (token() == SyntaxKind::OpenBraceToken) {
            if (isAbstract || isDeclare) {
                parseBlock();
                addReplacement(methodDeclStart, getPrevTokenEnd());
            } else {
                parseBlock();
            }
        } else {
            // Method overload signature - remove
            tryParseSemicolon();
            addReplacement(methodDeclStart, getPrevTokenEnd());
            fixASI(methodDeclStart, getPrevTokenEnd());
        }
        return;
    }
    
    // Property
    // Type annotation
    int typeAnnotationStart = -1;
    int typeAnnotationEnd = -1;
    bool hadTypeAnnotation = false;
    if (token() == SyntaxKind::ColonToken) {
        typeAnnotationStart = getNodePos();
        nextToken();
        skipType();
        typeAnnotationEnd = erasureEnd();
        addReplacement(typeAnnotationStart, typeAnnotationEnd);
        hadTypeAnnotation = true;
    }
    
    // Initializer
    bool hadInitializer = false;
    if (parseOptional(SyntaxKind::EqualsToken)) {
        parseAssignmentExpressionOrHigher();
        hadInitializer = true;
    }
    
    // For ASI safety: if property name is static/get/set and type was erased,
    // we need a semicolon to prevent the property name from being parsed as a modifier
    // for the next member (e.g., "static: any\nfoo() {}" would become "static\nfoo() {}"
    // which parses as "static foo() {}" instead of property "static" + method "foo")
    // Note: We insert semicolon regardless of whether original code has one,
    // because the type annotation position needs the semicolon for correct ASI.
    // Example: "set: boolean;" -> "set;       ;" (semicolon at colon position)
    if (jsModifierAsPropertyName && hadTypeAnnotation && !hadInitializer) {
        addOverwrite(typeAnnotationStart, ';');
    }
    
    tryParseSemicolon();
    
    // If abstract/declare, remove entire member
    if (isAbstract || isDeclare) {
        addReplacement(memberStart, getPrevTokenEnd());
        fixASI(memberStart, getPrevTokenEnd());
    }
}

// ========================================================================
// TypeScript-only declarations (to be fully removed)
// ========================================================================

/**
 * parseInterfaceDeclaration - completely erase interface declaration
 * 
 * Replaces the entire declaration (including export/declare if present) with spaces.
 */
void TsStrip::parseInterfaceDeclaration(int start) {
    // interface Name<T> extends ... { ... }
    // At this point, 'interface' keyword has been consumed, current token is the name
    // 'start' points to either 'interface' or 'export' (if exported)
    
    // Interface name can be an identifier or contextual keyword (like 'abstract', 'type', etc.)
    if (token() == SyntaxKind::Identifier || isKeyword(token())) {
        nextToken();
    }
    
    if (token() == SyntaxKind::LessThanToken) {
        skipTypeArguments();
    }
    if (parseOptional(SyntaxKind::ExtendsKeyword)) {
        // Parse heritage clauses: extends Type1, Type2, ...
        do {
            skipType();
        } while (parseOptional(SyntaxKind::CommaToken));
    }
    if (token() == SyntaxKind::OpenBraceToken) {
        skipBlock();
    }
    
    int declEnd = getPrevTokenEnd();
    
    // Completely erase the entire interface declaration
    addReplacement(start, declEnd);
    
    fixASI(start, declEnd);
}

/**
 * parseTypeAliasDeclaration - handle type alias
 * 
 * Completely erase the declaration (replace with spaces).
 */
void TsStrip::parseTypeAliasDeclaration(int start) {
    // type Name<T> = Type;
    // At this point, 'type' keyword has been consumed, current token is the name
    // 'start' points to either 'type' or 'export' (if exported)
    
    // Type alias name can be an identifier or contextual keyword
    if (token() == SyntaxKind::Identifier || isKeyword(token())) {
        nextToken();
    }
    
    if (token() == SyntaxKind::LessThanToken) {
        skipTypeArguments();
    }
    if (parseOptional(SyntaxKind::EqualsToken)) {
        skipType();
    }
    tryParseSemicolon();
    
    int declEnd = getPrevTokenEnd();
    
    // Completely erase the entire type alias declaration
    addReplacement(start, declEnd);
    fixASI(start, declEnd);
}

/**
 * Read a numeric literal the way an enum initialiser can spell one: decimal, hex,
 * octal, binary, float, with `_` separators. BigInt is rejected - it is not an enum
 * member value.
 */
bool TsStrip::parseNumericText(const uint8_t* text, size_t length, double& value) {
    char buf[64];
    size_t j = 0;
    for (size_t i = 0; i < length; i++) {
        if (text[i] == '_') {
            continue;
        }
        if (j + 1 >= sizeof(buf)) {
            return false;
        }
        buf[j++] = (char)text[i];
    }
    buf[j] = 0;
    if (j == 0 || buf[j - 1] == 'n') {
        return false;
    }

    char* end = nullptr;
    if (j > 2 && buf[0] == '0') {
        int base = 0;
        if (buf[1] == 'x' || buf[1] == 'X') {
            base = 16;
        } else if (buf[1] == 'o' || buf[1] == 'O') {
            base = 8;
        } else if (buf[1] == 'b' || buf[1] == 'B') {
            base = 2;
        }
        if (base) {
            long long v = strtoll(buf + 2, &end, base);
            if (end != buf + j) {
                return false;
            }
            value = (double)v;
            return true;
        }
    }

    double v = strtod(buf, &end);
    if (end != buf + j) {
        return false;
    }
    value = v;
    return true;
}

/**
 * Record a name declared in the innermost scope, refusing a repeat.
 *
 * Only the declarations fibjs lowers are recorded - enums and namespaces. A
 * class or function merging with a namespace is not caught here and still ends
 * up as a plain `SyntaxError: Identifier 'X' has already been declared`, which
 * is at least loud; the silent case is enum-with-enum.
 */
void TsStrip::declareName(const exlib::string& name)
{
    if (m_scopes.empty()) {
        return;
    }
    std::vector<exlib::string>& scope = m_scopes.back();
    if (std::find(scope.begin(), scope.end(), name) != scope.end()) {
        throw std::runtime_error("TypeScript declaration merging (a second '" + name
            + "' in the same scope) is not supported in strip-only mode.");
    }
    scope.push_back(name);
}

/**
 * Record a class/function binding so a following namespace merge does not
 * redeclare it. Unlike declareName(), a repeat is allowed: it is the same
 * binding, which is exactly what declaration merging means.
 */
void TsStrip::declareValueName(const exlib::string& name)
{
    if (m_valueScopes.empty() || name.empty()) {
        return;
    }
    std::vector<exlib::string>& scope = m_valueScopes.back();
    if (std::find(scope.begin(), scope.end(), name) == scope.end()) {
        scope.push_back(name);
    }
}

bool TsStrip::isValueNameDeclared(const exlib::string& name) const
{
    if (m_valueScopes.empty()) {
        return false;
    }
    const std::vector<exlib::string>& scope = m_valueScopes.back();
    return std::find(scope.begin(), scope.end(), name) != scope.end();
}

/**
 * Move `=>` up to sit just after the parameter list.
 *
 * JavaScript has a [no LineTerminator here] restriction between ArrowParameters
 * and `=>`, so when a return type is written across several lines the arrow ends
 * up on a line of its own and the output is not valid. The fix is to put it back
 * on the line the `)` is on, using the bytes the `:` and the start of the return
 * type already occupy - `addReplacement()` has erased them to spaces by the time
 * this runs.
 *
 * The one thing that must not be overwritten is a line break. `):` followed by a
 * newline is a common shape, and putting the `>` in the newline's place deletes
 * it: every following line moves up by one and stack traces stop pointing at the
 * right place. There is no room in the line, so the arrow is inserted instead -
 * two bytes longer, line count unchanged.
 */
void TsStrip::moveArrowUp(int colonPos, int arrowPos)
{
    // The original `=>` goes away either way.
    addOverwrite(arrowPos, ' ');
    addOverwrite(arrowPos + 1, ' ');

    if (colonPos + 1 < arrowPos
        && m_src[colonPos + 1] != '\n' && m_src[colonPos + 1] != '\r') {
        addOverwrite(colonPos, '=');
        addOverwrite(colonPos + 1, '>');
        return;
    }

    m_insertions.push_back(Insertion(colonPos + 1, exlib::string("=>")));
}

/**
 * `throw` and `return` have a [no LineTerminator here] restriction before their
 * operand. A type-only prefix (`<T>foo`, `<T>(v) => v`) is erased, but the line
 * break that separated it from the real expression has to go too: otherwise
 * `throw<T>\n(v) => v` becomes `throw\n(v) => v`, a SyntaxError, and `return`
 * silently returns undefined.
 *
 * The breaks are blanked here and remembered, then re-inserted after the
 * statement so line numbers do not move.
 */
void TsStrip::removeOperandLineBreaks(int start, int end)
{
    if (!m_operandNoLineBreak) {
        return;
    }
    m_operandNoLineBreak = false;

    for (int i = start; i < end && i < (int)m_length; i++) {
        if (m_src[i] == '\r') {
            addOverwrite(i, ' ');
            if (i + 1 < end && m_src[i + 1] == '\n') {
                addOverwrite(i + 1, ' ');
                i++;
            }
            m_operandPendingBreaks++;
        } else if (m_src[i] == '\n') {
            addOverwrite(i, ' ');
            m_operandPendingBreaks++;
        }
    }
}

void TsStrip::flushOperandLineBreaks()
{
    if (m_operandPendingBreaks == 0) {
        return;
    }

    exlib::string breaks;
    for (int i = 0; i < m_operandPendingBreaks; i++) {
        breaks += '\n';
    }
    m_insertions.push_back(Insertion(getPrevTokenEnd(), std::move(breaks)));
    m_operandPendingBreaks = 0;
}

exlib::string TsStrip::formatEnumNumber(double value) {    char buf[48];
    // JavaScript spells these out; C's %g would write "inf" and "nan".
    if (std::isnan(value)) {
        return exlib::string("NaN");
    }
    if (std::isinf(value)) {
        return exlib::string(value > 0 ? "Infinity" : "-Infinity");
    }
    if (value == (double)(long long)value && value >= -1e15 && value <= 1e15) {
        snprintf(buf, sizeof(buf), "%lld", (long long)value);
    } else {
        snprintf(buf, sizeof(buf), "%.17g", value);
    }
    return exlib::string(buf);
}

/**
 * JavaScript's ToUint32: truncate, take it modulo 2^32, and let NaN and the
 * infinities become 0. The bitwise operators are the only place the folder needs
 * it, but they need it properly - a plain cast of a negative double is undefined
 * and `-8 >>> 1` is 2147483644, not 0.
 */
uint32_t TsStrip::toUint32(double value) {
    if (!std::isfinite(value))
        return 0;
    double m = fmod(trunc(value), 4294967296.0);
    if (m < 0)
        m += 4294967296.0;
    return (uint32_t)m;
}

/**
 * The scanner emits one `>` per character, so `>>` arrives as two tokens and the
 * parser has to put the shift operator back together. TypeScript's scanner does
 * the opposite - it scans `>>` as one token and splits it when closing nested
 * type arguments - and the type-argument code here already copes with a `>>`
 * token, so the two halves meet in the middle.
 *
 * Only adjacent `>` characters count. `a > > b` is not a shift and neither is
 * `a > >= b`, and `A<B<C>>` in a *type* never reaches the expression parser.
 *
 * Returns the operator and how many tokens it spans, or SyntaxKind::Unknown when
 * this position does not start one.
 */
SyntaxKind TsStrip::shiftOperatorAt(size_t index, int& width) const {
    width = 0;
    if (index + 1 >= m_tokens.size())
        return SyntaxKind::Unknown;

    const Token& first = m_tokens[index];
    if (first.kind != SyntaxKind::GreaterThanToken)
        return SyntaxKind::Unknown;

    const Token& second = m_tokens[index + 1];
    if (second.pos != first.end)
        return SyntaxKind::Unknown;

    if (second.kind == SyntaxKind::GreaterThanEqualsToken) {
        width = 2;
        return SyntaxKind::GreaterThanGreaterThanEqualsToken;
    }
    if (second.kind != SyntaxKind::GreaterThanToken)
        return SyntaxKind::Unknown;

    if (index + 2 < m_tokens.size()) {
        const Token& third = m_tokens[index + 2];
        if (third.pos == second.end) {
            if (third.kind == SyntaxKind::GreaterThanEqualsToken) {
                width = 3;
                return SyntaxKind::GreaterThanGreaterThanGreaterThanEqualsToken;
            }
            if (third.kind == SyntaxKind::GreaterThanToken) {
                width = 3;
                return SyntaxKind::GreaterThanGreaterThanGreaterThanToken;
            }
        }
    }

    width = 2;
    return SyntaxKind::GreaterThanGreaterThanToken;
}

/**
 * Precedence of the binary operators that can appear in a constant enum
 * initialiser. Comparisons are deliberately absent: they evaluate to a boolean,
 * which is neither a number nor a string, so the folder stops there and the
 * member is treated as undecidable - the same answer as not folding at all.
 */
int TsStrip::constBinaryPrecedence(SyntaxKind kind) {
    switch (kind) {
    case SyntaxKind::BarToken:
        return 1;
    case SyntaxKind::CaretToken:
        return 2;
    case SyntaxKind::AmpersandToken:
        return 3;
    case SyntaxKind::LessThanLessThanToken:
    case SyntaxKind::GreaterThanGreaterThanToken:
    case SyntaxKind::GreaterThanGreaterThanGreaterThanToken:
        return 5;
    case SyntaxKind::PlusToken:
    case SyntaxKind::MinusToken:
        return 6;
    case SyntaxKind::AsteriskToken:
    case SyntaxKind::SlashToken:
    case SyntaxKind::PercentToken:
        return 7;
    case SyntaxKind::AsteriskAsteriskToken:
        return 8;
    default:
        return -1;
    }
}

/**
 * Fold one operand: a literal, a parenthesised expression, or a unary operator
 * applied to one. Advances `i` past what it consumed.
 */
TsStrip::EnumValueKind TsStrip::evalConstUnary(size_t& i, size_t end, double& value) const {
    if (i >= end) {
        return EnumValueKind::Other;
    }

    SyntaxKind k = m_tokens[i].kind;

    if (k == SyntaxKind::MinusToken || k == SyntaxKind::PlusToken || k == SyntaxKind::TildeToken) {
        i++;
        double v = 0;
        if (evalConstUnary(i, end, v) != EnumValueKind::Number) {
            return EnumValueKind::Other;
        }
        value = k == SyntaxKind::MinusToken ? -v : k == SyntaxKind::TildeToken ? (double)(~(long long)v) : v;
        return EnumValueKind::Number;
    }

    if (k == SyntaxKind::OpenParenToken) {
        i++;
        EnumValueKind inner = evalConstExpr(i, end, value);
        if (i < end && m_tokens[i].kind == SyntaxKind::CloseParenToken) {
            i++;
        }
        return inner;
    }

    if (k == SyntaxKind::NumericLiteral) {
        const Token& t = m_tokens[i];
        i++;
        // parseNumericText() rejects a trailing `n`, which is what TypeScript
        // does too: a bigint member is not a number and the counter stops.
        return parseNumericText(m_src + t.pos, t.end - t.pos, value) ? EnumValueKind::Number : EnumValueKind::Other;
    }

    if (k == SyntaxKind::StringLiteral || k == SyntaxKind::NoSubstitutionTemplateLiteral) {
        i++;
        return EnumValueKind::String;
    }

    // A template with substitutions is still a string; the value is not needed.
    if (k == SyntaxKind::TemplateHead) {
        i++;
        while (i < end && m_tokens[i].kind != SyntaxKind::TemplateTail) {
            i++;
        }
        if (i < end) {
            i++;
        }
        return EnumValueKind::String;
    }

    // Not something we can fold - consume the rest so the caller cannot loop.
    i = end;
    return EnumValueKind::Other;
}

/**
 * Fold a constant expression, precedence climbing so that `1 + 2 * 3` is 7 and
 * not 9. Advances `i` past the whole expression.
 */
TsStrip::EnumValueKind TsStrip::evalConstExpr(size_t& i, size_t end, double& value) const {
    return evalConstBinary(i, end, value, 0);
}

TsStrip::EnumValueKind TsStrip::evalConstBinary(size_t& i, size_t end, double& value, int minPrecedence) const {
    EnumValueKind left = evalConstUnary(i, end, value);

    while (i < end) {
        // The scanner split a shift into two or three `>` tokens, so put it back
        // together the same way the expression parser does. A shift that runs
        // past the initialiser is not ours to fold.
        int shiftWidth = 0;
        SyntaxKind shiftOp = shiftOperatorAt(i, shiftWidth);
        if (shiftOp != SyntaxKind::Unknown && i + shiftWidth > end) {
            shiftOp = SyntaxKind::Unknown;
            shiftWidth = 0;
        }
        SyntaxKind op = shiftOp != SyntaxKind::Unknown ? shiftOp : m_tokens[i].kind;
        int prec = constBinaryPrecedence(op);
        if (prec < 0 || prec < minPrecedence) {
            break;
        }
        i += shiftWidth ? shiftWidth : 1;

        // `**` is right-associative, the rest are left-associative.
        double rhs = 0;
        EnumValueKind right = evalConstBinary(i, end, rhs, op == SyntaxKind::AsteriskAsteriskToken ? prec : prec + 1);

        // `+` is the only operator that survives a string operand, and it
        // produces a string: `"1" + 2` is `"12"`, so the member still gets no
        // reverse mapping.
        if (left == EnumValueKind::String || right == EnumValueKind::String) {
            left = op == SyntaxKind::PlusToken ? EnumValueKind::String : EnumValueKind::Other;
            continue;
        }

        if (left != EnumValueKind::Number || right != EnumValueKind::Number) {
            left = EnumValueKind::Other;
            continue;
        }

        double l = value;
        switch (op) {
        case SyntaxKind::PlusToken:
            value = l + rhs;
            break;
        case SyntaxKind::MinusToken:
            value = l - rhs;
            break;
        case SyntaxKind::AsteriskToken:
            value = l * rhs;
            break;
        case SyntaxKind::SlashToken:
            value = l / rhs;
            break;
        case SyntaxKind::PercentToken:
            value = fmod(l, rhs);
            break;
        case SyntaxKind::AsteriskAsteriskToken:
            value = pow(l, rhs);
            break;
        case SyntaxKind::LessThanLessThanToken:
            value = (double)(int32_t)(toUint32(l) << (toUint32(rhs) & 31));
            break;
        case SyntaxKind::GreaterThanGreaterThanToken:
            value = (double)(toInt32(l) >> (toUint32(rhs) & 31));
            break;
        case SyntaxKind::GreaterThanGreaterThanGreaterThanToken:
            value = (double)(toUint32(l) >> (toUint32(rhs) & 31));
            break;
        case SyntaxKind::AmpersandToken:
            value = (double)(toInt32(l) & toInt32(rhs));
            break;
        case SyntaxKind::BarToken:
            value = (double)(toInt32(l) | toInt32(rhs));
            break;
        case SyntaxKind::CaretToken:
            value = (double)(toInt32(l) ^ toInt32(rhs));
            break;
        default:
            left = EnumValueKind::Other;
            continue;
        }
        left = EnumValueKind::Number;
    }

    return left;
}

/**
 * What does an enum member initialiser evaluate to?
 *
 * The answer decides two things: a numeric value continues the auto-increment
 * counter, and a value known to be a string gets no reverse mapping. TypeScript
 * folds constant expressions before asking either question, so `1 + 2` numbers
 * like a literal and `"1" + "2"` is still a string - a member is only
 * reverse-mapped when its value is *not known* to be a string.
 *
 * Everything that cannot be folded is `Other`: reverse-map it, but the counter
 * cannot continue. `referencesMember` is set when the initialiser names a
 * sibling member or the enum itself. Those cannot be written inside the object
 * literal the enum becomes: the name is not in scope there, so the output would
 * throw at run time.
 */
TsStrip::EnumValueKind TsStrip::classifyEnumValue(size_t first, size_t last, double& value, bool& referencesMember) const {
    referencesMember = false;
    if (last <= first) {
        return EnumValueKind::Other;
    }

    for (size_t i = first; i < last; i++) {
        SyntaxKind k = m_tokens[i].kind;
        if (k != SyntaxKind::Identifier && !isKeyword(k)) {
            continue;
        }
        exlib::string name((const char*)m_src + m_tokens[i].pos, m_tokens[i].end - m_tokens[i].pos);
        if (name == m_enumName) {
            referencesMember = true;
        }
        for (const auto& kv : m_enumValues) {
            if (kv.first == name) {
                referencesMember = true;
            }
        }
    }

    size_t i = first;
    EnumValueKind kind = evalConstExpr(i, last, value);

    // Only fold when the whole initialiser was consumed: a trailing token means
    // this is an expression the folder only understood in part.
    return i == last ? kind : EnumValueKind::Other;
}

/**
 * parseEnumDeclaration - handle enum
 * isDeclare: if true, we're in a declare context so just erase it
 * isConst: if true, the source already has `const`, so only `enum` has to go
 */
void TsStrip::parseEnumDeclaration(int start, bool isDeclare, bool isConst) {
    if (isDeclare) {
        // declare enum / declare const enum - skip the name and body, then erase
        if (token() == SyntaxKind::Identifier) {
            nextToken();
        }
        if (token() == SyntaxKind::OpenBraceToken) {
            skipBlock();
        }
        // Use getPrevTokenEnd() to avoid erasing comments after the declaration
        addReplacement(start, getPrevTokenEnd());
        fixASI(start, getPrevTokenEnd());
        return;
    }

    // enum Foo { A = 0, B }  ->  var  Foo={ A : 0, B : 1 };Foo[Foo.A]="A";Foo[Foo.B]="B";
    //
    // The forward mapping is an object literal: `enum` becomes `var` (or goes away
    // when the source already has `const`), the name stays where it is, `=` goes
    // into the gap before `{`, and every member's `=` becomes `:`. The reverse
    // mapping TypeScript emits for numeric members is one statement per member,
    // inserted after the closing brace.
    //
    // Neither half disturbs a line break: addReplacement() leaves `\n`/`\r` alone,
    // the insertion text contains no line break, and `=` is placed on a byte that is
    // not a line break - with a one-byte insertion as the fallback for `enum E{`,
    // where there is no gap to reuse. The line count is the same before and after.

    if (token() != SyntaxKind::Identifier) {
        throw std::runtime_error("Expected identifier in enum declaration.");
    }

    int nameStart = currentToken().pos;
    int nameEnd = currentToken().end;
    m_enumName.assign((const char*)m_src + nameStart, nameEnd - nameStart);
    declareName(m_enumName);

    // 'enum' keyword position (previous token)
    int enumPos = m_tokens[m_tokenIndex - 1].pos;

    nextToken(); // skip name, now at '{'

    if (token() != SyntaxKind::OpenBraceToken) {
        throw std::runtime_error("Expected '{' in enum declaration.");
    }
    int bracePos = getNodePos();

    // Drop `enum`; `var` goes into its first three bytes when there is no `const`.
    addReplacement(enumPos, nameStart);
    if (!isConst) {
        addOverwrite(enumPos, 'v');
        addOverwrite(enumPos + 1, 'a');
        addOverwrite(enumPos + 2, 'r');
    }

    // `=` has to sit between the name and `{`. Reuse the byte that is already there
    // (usually one space) and never a line break; `enum E{` has no gap at all, so it
    // gets a one-byte insertion.
    int eqPos = -1;
    for (int i = bracePos - 1; i >= nameEnd; i--) {
        if (m_src[i] != '\n' && m_src[i] != '\r') {
            eqPos = i;
            break;
        }
    }
    if (eqPos >= 0) {
        addOverwrite(eqPos, '=');
    } else {
        m_insertions.push_back(Insertion(bracePos, exlib::string("=")));
    }

    // Parse the body: rewrite the members and collect the reverse mapping.
    nextToken(); // skip '{'

    exlib::string reverse;
    m_enumValues.clear();
    double nextAuto = 0;
    bool autoIsNumber = true;

    while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
        exlib::string key; // as written, for the reverse mapping
        bool keyIsString = false;
        int nameTokenEnd = -1;

        if (token() == SyntaxKind::Identifier || isKeyword(token()) || token() == SyntaxKind::StringLiteral) {
            const Token& t = currentToken();
            key.assign((const char*)m_src + t.pos, t.end - t.pos);
            keyIsString = t.kind == SyntaxKind::StringLiteral;
            nameTokenEnd = t.end;
            nextToken();
        } else if (token() == SyntaxKind::OpenBracketToken) {
            // Computed name. The key only exists at run time, so the reverse mapping
            // can only be written when it is a plain string literal.
            nextToken();
            if (token() == SyntaxKind::StringLiteral) {
                const Token& t = currentToken();
                key.assign((const char*)m_src + t.pos, t.end - t.pos);
                keyIsString = true;
            }
            parseAssignmentExpressionOrHigher();
            parseExpected(SyntaxKind::CloseBracketToken);
        } else {
            break;
        }

        EnumValueKind kind = EnumValueKind::Number;
        double value = 0;
        bool referencesMember = false;
        // An auto member that got `void 0` is not a number, so it must not
        // restart the counter the way a real numeric value does.
        bool gotVoidZero = false;

        if (token() == SyntaxKind::EqualsToken) {
            // Overwrite '=' with ':'
            addOverwrite(getNodePos(), ':');
            nextToken(); // skip '='
            size_t first = m_tokenIndex;
            parseAssignmentExpressionOrHigher();
            size_t last = m_tokenIndex;
            kind = classifyEnumValue(first, last, value, referencesMember);
        } else {
            // No initialiser: write out the value the counter reached. Once a member's
            // value is not a number TypeScript gives the rest `void 0` - and still
            // reverse-maps them, as `E[undefined]`.
            exlib::string text = ":";
            if (autoIsNumber) {
                value = nextAuto;
                text += formatEnumNumber(nextAuto);
            } else {
                text += "void 0";
            }
            kind = EnumValueKind::Number; // auto members are always reverse-mapped
            gotVoidZero = !autoIsNumber;
            m_insertions.push_back(Insertion(nameTokenEnd, text));
        }

        if (referencesMember) {
            throw std::runtime_error(
                "TypeScript enum member referencing another member is not supported in strip-only mode.");
        }

        // TypeScript reverse-maps everything except a string-valued member:
        //   `A`     -> `E[E.A]="A";`      (read the value back, use the name as key)
        //   `"a-b"` -> `E[E["a-b"]]="a-b";`  (the name is not an identifier)
        if (kind != EnumValueKind::String && !key.empty()) {
            reverse += m_enumName;
            reverse += '[';
            reverse += m_enumName;
            if (keyIsString) {
                reverse += '[';
                reverse += key;
                reverse += ']';
            } else {
                reverse += '.';
                reverse += key;
            }
            reverse += "]=";
            if (!keyIsString) {
                reverse += '"';
            }
            reverse += key;
            if (!keyIsString) {
                reverse += '"';
            }
            reverse += ';';
        }

        // Advance the counter. Any value that is not a number breaks it, and it
        // stays broken until a member states a numeric value again - that is
        // what TypeScript does, so `enum E { A = f(), B, C }` gives B and C
        // `void 0`, while `enum E { A = f(), B = 3, C }` gives C 4.
        if (kind == EnumValueKind::Number) {
            m_enumValues.push_back(std::make_pair(key, value));
            if (!gotVoidZero) {
                nextAuto = value + 1;
                autoIsNumber = true;
            }
        } else {
            autoIsNumber = false;
        }

        parseOptional(SyntaxKind::CommaToken);
    }

    parseExpected(SyntaxKind::CloseBraceToken);
    int closeBraceEnd = getPrevTokenEnd();

    // The reverse mapping goes right after the closing brace; its leading `;` also
    // stops `var E = {...}` from swallowing a following `(` or `[`.
    if (!reverse.empty()) {
        exlib::string text(";");
        text += reverse;
        m_insertions.push_back(Insertion(closeBraceEnd, text));
    }

    tryParseSemicolon();
}

/**
 * Index of the `}` matching the `{` at `openIndex`, or m_tokens.size() if the
 * braces are unbalanced (the file is broken, which the caller reports elsewhere).
 */
size_t TsStrip::matchingBrace(size_t openIndex) const {
    int depth = 0;
    for (size_t i = openIndex; i < m_tokens.size(); i++) {
        SyntaxKind k = m_tokens[i].kind;
        if (k == SyntaxKind::OpenBraceToken) {
            depth++;
        } else if (k == SyntaxKind::CloseBraceToken) {
            depth--;
            if (depth == 0) {
                return i;
            }
        } else if (k == SyntaxKind::EndOfFileToken) {
            break;
        }
    }
    return m_tokens.size();
}

/**
 * Does the declaration whose first token is `from` introduce a runtime value?
 *
 * A variable counts when it has an initializer and a function when it has a body.
 * Declaration files are made of the opposite - `const x: T;`, `function f(): T;` -
 * which declare a shape and nothing else, so a namespace holding only those has no
 * runtime value either. Treating them as values would reject the file; treating
 * them as types erases it, which is what the other strippers do. A `declare` in
 * front says the opposite - a binding that exists at run time without a local
 * initializer - which is why declareStartsValueDeclaration() answers it separately.
 */
bool TsStrip::declarationHasValue(size_t from, size_t closeIndex) const {
    SyntaxKind keyword = m_tokens[from].kind;
    int paren = 0, bracket = 0, brace = 0;

    // What a declaration means when the statement ends without an initializer and
    // without a body: `let x;` and `var x;` are valid declarations whose value is
    // undefined, so the namespace still exists. `const x;` and a function with no
    // body are not valid JavaScript at all - only a declaration file writes them,
    // and there they declare a shape and nothing else.
    auto valueWithoutInitializer = [&]() { return keyword == SyntaxKind::LetKeyword || keyword == SyntaxKind::VarKeyword; };

    for (size_t i = from + 1; i < closeIndex; i++) {
        switch (m_tokens[i].kind) {
        case SyntaxKind::OpenParenToken:
            paren++;
            break;
        case SyntaxKind::CloseParenToken:
            if (paren) paren--;
            break;
        case SyntaxKind::OpenBracketToken:
            bracket++;
            break;
        case SyntaxKind::CloseBracketToken:
            if (bracket) bracket--;
            break;
        case SyntaxKind::OpenBraceToken:
            // For a function this is the body, unless it belongs to a destructured
            // parameter.
            if (keyword == SyntaxKind::FunctionKeyword && paren == 0) {
                return true;
            }
            brace++;
            break;
        case SyntaxKind::CloseBraceToken:
            if (brace == 0) {
                return valueWithoutInitializer(); // the enclosing body ended
            }
            brace--;
            break;
        case SyntaxKind::EqualsToken:
            if (keyword != SyntaxKind::FunctionKeyword && paren == 0 && bracket == 0 && brace == 0) {
                return true;
            }
            break;
        case SyntaxKind::SemicolonToken:
            if (paren == 0 && bracket == 0 && brace == 0) {
                return valueWithoutInitializer();
            }
            break;
        case SyntaxKind::EndOfFileToken:
            return valueWithoutInitializer();
        default:
            break;
        }
    }
    return valueWithoutInitializer();
}

/**
 * Does the `declare` at `from` introduce a value declaration?
 *
 * `namespace N { declare const x: number }` still instantiates `N`: TypeScript
 * emits the `var N; (function (N) { })(N || (N = {}));` wrapper and merely drops
 * the member, so `N` exists at run time as an empty object. Only `declare
 * interface`, `declare type` and `declare global` add nothing but types, and they
 * leave the namespace a pure type container that every stripper erases.
 */
bool TsStrip::declareStartsValueDeclaration(size_t from) const {
    size_t i = from + 1;
    // Modifiers can sit between `declare` and the declaration keyword:
    // `declare abstract class`, `declare async function`.
    while (i < m_tokens.size()
        && (m_tokens[i].kind == SyntaxKind::AbstractKeyword || m_tokens[i].kind == SyntaxKind::AsyncKeyword)) {
        i++;
    }
    if (i >= m_tokens.size()) {
        return false;
    }
    switch (m_tokens[i].kind) {
    case SyntaxKind::ConstKeyword:
    case SyntaxKind::LetKeyword:
    case SyntaxKind::VarKeyword:
    case SyntaxKind::FunctionKeyword:
    case SyntaxKind::ClassKeyword:
    case SyntaxKind::EnumKeyword:
    case SyntaxKind::NamespaceKeyword:
    case SyntaxKind::ModuleKeyword:
        return true;
    default:
        return false;
    }
}

/**
 * Does the brace-delimited range hold only type declarations?
 *
 * `namespace N { export interface I {} }` has no runtime value at all, so every
 * other stripper drops it. Deciding that needs a look at the statements in the
 * body, and a token scan is enough - with two things it has to get right:
 *
 * 1. `const` / `let` / `var` / `function` / `class` / `enum` can only start a
 *    statement at this level. Inside a type they would be a property name, and
 *    property names live one brace deeper, so seeing one means the namespace
 *    declares a value no matter what the statement tracking thinks.
 * 2. A `}` closes a statement only when it closed a *statement's* brace. A type
 *    like `type T = { a: number } | ...` has braces of its own, and treating their
 *    `}` as the end of the statement makes the next line look like a statement
 *    start - which is how `namespace partialUtil { export type DeepPartial<...> }`
 *    used to be rejected even though it is all types.
 * 3. `declare` is read from the token after it rather than from the statement
 *    tracking, for the same reason as point 2: a preceding `declare interface` or
 *    `export type` leaves the tracking inside its own braces and would hide the
 *    ambient value member that follows.
 *
 * The answer stays conservative: anything not recognised counts as a runtime
 * value, which keeps the namespace rejected rather than silently erasing one that
 * had members. Nested namespaces are scanned recursively, so a runtime member two
 * levels down is still found.
 */
bool TsStrip::tokenRangeIsTypeOnly(size_t openIndex, size_t closeIndex) const {
    int depth = 0;
    bool atStatementStart = true;
    SyntaxKind statementStart = SyntaxKind::Unknown;
    // One entry per open brace: did it open a statement's body (so its `}` ends the
    // statement) or is it part of a type or expression?
    std::vector<bool> statementBrace;

    for (size_t i = openIndex; i < closeIndex; i++) {
        SyntaxKind k = m_tokens[i].kind;

        if (k == SyntaxKind::OpenBraceToken) {
            depth++;
            if (depth == 1) {
                // An interface body ends its statement; the braces inside a type
                // alias or an object literal do not.
                statementBrace.push_back(atStatementStart || statementStart == SyntaxKind::InterfaceKeyword);
                atStatementStart = true; // a statement starts right after the body's `{`
            } else {
                statementBrace.push_back(false);
            }
            continue;
        }
        if (k == SyntaxKind::CloseBraceToken) {
            depth--;
            if (depth == 0) {
                return true; // end of the namespace body
            }
            bool endsStatement = !statementBrace.empty() && statementBrace.back();
            if (!statementBrace.empty()) {
                statementBrace.pop_back();
            }
            if (endsStatement) {
                atStatementStart = true;
            }
            continue;
        }
        if (depth != 1) {
            continue;
        }

        // (1) A value keyword at this level is a statement, whatever else is going on.
        switch (k) {
        case SyntaxKind::ConstKeyword:
        case SyntaxKind::LetKeyword:
        case SyntaxKind::VarKeyword:
        case SyntaxKind::FunctionKeyword:
            // A `declare`-modified member instantiated the namespace already (see
            // the `DeclareKeyword` case below); a bare declaration without
            // initializer or body is the .d.ts shape and declares nothing at run
            // time.
            if (declarationHasValue(i, closeIndex)) {
                return false;
            }
            break;
        case SyntaxKind::ClassKeyword:
        case SyntaxKind::EnumKeyword:
            return false;
        case SyntaxKind::DeclareKeyword:
            // See declareStartsValueDeclaration() and point 3 above.
            if (declareStartsValueDeclaration(i)) {
                return false;
            }
            break;
        default:
            break;
        }

        if (k == SyntaxKind::SemicolonToken) {
            atStatementStart = true;
            continue;
        }
        if (!atStatementStart) {
            continue;
        }
        // First token of a statement at the namespace's own level.
        if (i + 1 >= closeIndex) {
            return true;
        }
        SyntaxKind next = m_tokens[i + 1].kind;
        bool isNamespaceKeyword = false;

        switch (k) {
        case SyntaxKind::InterfaceKeyword:
        case SyntaxKind::TypeKeyword:
        case SyntaxKind::DeclareKeyword:
        case SyntaxKind::GlobalKeyword:
            break; // type-only on its own
        case SyntaxKind::ConstKeyword:
        case SyntaxKind::LetKeyword:
        case SyntaxKind::VarKeyword:
        case SyntaxKind::FunctionKeyword:
            break; // ambient: declarationHasValue() above already said so
        case SyntaxKind::ImportKeyword:
            // `import type { A } from "m"` is type-only; any other import is not.
            if (next != SyntaxKind::TypeKeyword) {
                return false;
            }
            break;
        case SyntaxKind::NamespaceKeyword:
        case SyntaxKind::ModuleKeyword:
            isNamespaceKeyword = true;
            break;
        case SyntaxKind::ExportKeyword:
            switch (next) {
            case SyntaxKind::InterfaceKeyword:
            case SyntaxKind::TypeKeyword:
            case SyntaxKind::DeclareKeyword:
                break;
            case SyntaxKind::ConstKeyword:
            case SyntaxKind::LetKeyword:
            case SyntaxKind::VarKeyword:
            case SyntaxKind::FunctionKeyword:
                // Ambient exports are type-only too.
                if (declarationHasValue(i + 1, closeIndex)) {
                    return false;
                }
                break;
            case SyntaxKind::NamespaceKeyword:
            case SyntaxKind::ModuleKeyword:
                isNamespaceKeyword = true;
                break;
            default:
                // `export const` / `function` / `class` / `enum` / `{ ... }` /
                // `export * from` / `export import` all produce a value.
                return false;
            }
            break;
        default:
            return false; // an expression statement, or a declaration this does not know
        }

        if (isNamespaceKeyword) {
            // Find this nested namespace's body and scan it; then continue after it.
            size_t nestedOpen = i + 1;
            while (nestedOpen < closeIndex && m_tokens[nestedOpen].kind != SyntaxKind::OpenBraceToken
                && m_tokens[nestedOpen].kind != SyntaxKind::SemicolonToken
                && m_tokens[nestedOpen].kind != SyntaxKind::EndOfFileToken) {
                nestedOpen++;
            }
            if (nestedOpen >= closeIndex || m_tokens[nestedOpen].kind != SyntaxKind::OpenBraceToken) {
                // `namespace A.B;` with no body - nothing to check.
                atStatementStart = false;
                continue;
            }
            size_t nestedClose = matchingBrace(nestedOpen);
            if (nestedClose > closeIndex || !tokenRangeIsTypeOnly(nestedOpen, nestedClose)) {
                return false;
            }
            i = nestedClose;
            atStatementStart = true;
            continue;
        }

        statementStart = k;
        atStatementStart = false;
    }

    return true;
}

/**
 * Name declared after a modifier prefix: `async function* g`, `abstract class C`,
 * `const enum E`. Used when lowering an exported namespace member, where the
 * binding sits behind a different number of tokens for each declaration kind.
 */
exlib::string TsStrip::namespaceMemberNameAfterDeclaration() const {
    size_t idx = m_tokenIndex;
    while (idx < m_tokens.size()) {
        SyntaxKind kind = m_tokens[idx].kind;
        if (kind == SyntaxKind::AsteriskToken || kind == SyntaxKind::AsyncKeyword
            || kind == SyntaxKind::FunctionKeyword || kind == SyntaxKind::ClassKeyword
            || kind == SyntaxKind::AbstractKeyword || kind == SyntaxKind::EnumKeyword
            || kind == SyntaxKind::ConstKeyword) {
            idx++;
            continue;
        }
        if (kind == SyntaxKind::Identifier || isKeyword(kind)) {
            const Token& t = m_tokens[idx];
            return exlib::string((const char*)m_src + t.pos, t.end - t.pos);
        }
        break;
    }
    return exlib::string();
}

/**
 * `function f() {}` and `class C {}` are already declarations inside the wrapper,
 * so the namespace only needs the assignment TypeScript appends after them.
 */
void TsStrip::addNamespaceMemberAssign(const exlib::string& name) {
    if (name.empty()) {
        return;
    }
    exlib::string stmt = m_namespaceAlias + "." + name + " = " + name + ";";
    m_insertions.push_back(Insertion(getPrevTokenEnd(), stmt));
}

/**
 * `export const k = 1` inside a namespace body.
 *
 * TypeScript keeps the local binding and assigns it onto the namespace object, so
 * each initializer gains a `_N.k = ` in front of it. The `export ` prefix is
 * erased by the caller.
 *
 * Called with the current token on `const` / `let` / `var`.
 */
void TsStrip::parseNamespaceVariableExport() {
    SyntaxKind keyword = token();
    nextToken(); // const / let / var

    while (!isEOF()) {
        if (token() != SyntaxKind::Identifier && !isKeyword(token())) {
            // Destructuring bindings would each need their own assignment.
            throw std::runtime_error("TypeScript namespace member is not supported in strip-only mode.");
        }
        exlib::string name((const char*)m_src + currentToken().pos, currentToken().end - currentToken().pos);
        nextToken();

        // Type annotation
        if (token() == SyntaxKind::ColonToken) {
            int typeStart = getNodePos();
            nextToken();
            skipType();
            addReplacement(typeStart, erasureEnd());
        }

        if (token() == SyntaxKind::EqualsToken) {
            nextToken();
            exlib::string assign = m_namespaceAlias + "." + name + " = ";
            m_insertions.push_back(Insertion(getNodePos(), assign));
            parseAssignmentExpressionOrHigher();
        } else if (keyword == SyntaxKind::ConstKeyword) {
            // `const x;` is not valid JavaScript, and only an ambient body writes
            // one - those are erased as a whole before they get here.
            throw std::runtime_error("TypeScript namespace member is not supported in strip-only mode.");
        }
        // `let x;` / `var x;` keep their declaration and attach nothing, which is
        // what TypeScript emits for them as well.

        if (!parseOptional(SyntaxKind::CommaToken)) {
            break;
        }
    }

    tryParseSemicolon();
}

/**
 * `namespace N { ... }`  ->  `let N;(function(_N){ ... })(N||(N={}));`
 *
 * The body stays exactly where it is. `namespace N ` (and a leading `export`) is
 * erased to spaces, the wrapper is inserted around the body's braces, and every
 * exported member gains an assignment onto the namespace object. Nothing inserted
 * contains a line break, so the line count is unchanged.
 *
 * A nested namespace is mounted on its parent, the way TypeScript emits it:
 * `})(B||(B=_A.B||(_A.B={})));`.
 */
void TsStrip::lowerNamespace(int start, const exlib::string& name) {
    int bracePos = getNodePos();

    declareName(name);

    // `export namespace N` has to keep exporting the binding.
    bool isExported = false;
    for (int p = start; p + 6 <= bracePos; p++) {
        if (m_src[p] == ' ' || m_src[p] == '\t') {
            continue;
        }
        isExported = memcmp(m_src + p, "export", 6) == 0;
        break;
    }

    exlib::string alias("_");
    alias += name;

    bool nested = m_namespaceAlias.length() != 0;
    // Only an exported nested namespace is mounted on its parent; a plain one stays
    // private to the enclosing body, the way TypeScript emits it.
    exlib::string mount;
    if (nested && isExported) {
        mount = m_namespaceAlias;
        mount += ".";
        mount += name;
    }

    // `namespace N ` -> spaces; the wrapper goes in front of the body's `{`.
    addReplacement(start, bracePos);

    exlib::string head;
    // A class or function with this name already declares the binding; TS
    // merges them and emits no second declaration.
    if (!isValueNameDeclared(name)) {
        if (!nested && isExported) {
            head += "export var ";
        } else {
            head += "let ";
        }
        head += name;
        head += ";";
    }
    head += "(function(";
    head += alias;
    head += ")";
    m_insertions.push_back(Insertion(bracePos, head));

    // Parse the body with the alias in scope, so `export` members attach to it.
    exlib::string savedAlias = m_namespaceAlias;
    m_namespaceAlias = alias;
    parseBlock();
    m_namespaceAlias = savedAlias;

    int closeEnd = getPrevTokenEnd();
    // The namespace's own `}` is the function's closing brace, so the tail only
    // adds the call.
    exlib::string tail(")(");
    tail += name;
    tail += "||(";
    tail += name;
    tail += "=";
    if (!mount.empty()) {
        tail += mount;
        tail += "||(";
        tail += mount;
        tail += "={})";
    } else {
        tail += "{}";
    }
    tail += "));";    m_insertions.push_back(Insertion(closeEnd, tail));
}

/**
 * parseModuleDeclaration - handle namespace/module
 * isDeclare: if true, we're in a declare context so just erase it
 */
void TsStrip::parseModuleDeclaration(int start, bool isDeclare) {
    // namespace/module Name { ... } or declare module "foo" { ... }
    // Name can be dotted: namespace Foo.Bar.Baz { ... }
    // "global" is a keyword but can be used as namespace name: namespace global { }
    exlib::string nsName;
    bool dotted = false;

    if (token() == SyntaxKind::Identifier || token() == SyntaxKind::GlobalKeyword || isKeyword(token())) {
        nsName.assign((const char*)m_src + currentToken().pos, currentToken().end - currentToken().pos);
        nextToken();
        // Handle dotted names like Foo.Bar.Baz
        while (token() == SyntaxKind::DotToken) {
            dotted = true;
            nextToken(); // consume .
            if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                nsName.assign((const char*)m_src + currentToken().pos, currentToken().end - currentToken().pos);
                nextToken();
            }
        }
    } else if (token() == SyntaxKind::StringLiteral) {
        nextToken();
    }

    if (token() == SyntaxKind::OpenBraceToken) {
        // Check if the body is empty (uninstantiated)
        // If empty, just erase it; if non-empty and not declare, throw error
        if (peekToken().kind == SyntaxKind::CloseBraceToken) {
            // Empty body - uninstantiated namespace, just erase
            skipBlock();
        } else if (isDeclare) {
            // declare module/namespace - just skip the body and erase everything
            skipBlock();
        } else if (tokenRangeIsTypeOnly(m_tokenIndex, matchingBrace(m_tokenIndex))) {
            // A namespace whose members are all types declares nothing at runtime, so
            // TypeScript, oxc and amaro all drop the whole declaration. Erasing it is
            // both correct and free: no insertion, no shift.
            skipBlock();
        } else if (nsName.length() && !dotted) {
            // A namespace with runtime members becomes the IIFE TypeScript emits.
            // Dotted names (`namespace A.B`) would need the enclosing namespace
            // synthesised as well, which nothing in practice needs.
            lowerNamespace(start, nsName);
            return;
        } else {
            // Runtime namespace/module with body - not supported
            throw std::runtime_error("TypeScript namespace/module with body is not supported in strip-only mode.");
        }
    } else {
        // No body - consume optional semicolon (e.g., "declare module 'foo';")
        tryParseSemicolon();
    }
    
    // When called from parseStatement directly (for standalone namespace/module),
    // apply replacement and fixASI.
    // When called from parseDeclaration (for declare namespace/module),
    // the caller will handle replacement and fixASI.
    if (!isDeclare) {
        // Use getPrevTokenEnd() to avoid erasing comments after the declaration
        addReplacement(start, getPrevTokenEnd());
        fixASI(start, getPrevTokenEnd());
    }
}

/**
 * parseDeclaration - for decorated declarations
 */
void TsStrip::parseDeclaration() {
    // Skip decorators first
    while (token() == SyntaxKind::AtToken) {
        parseDecorator();
    }
    
    switch (token()) {
        case SyntaxKind::ExportKeyword:
            parseExportDeclaration();
            break;
        case SyntaxKind::VarKeyword:
        case SyntaxKind::LetKeyword:
            parseVariableStatement();
            break;
        case SyntaxKind::ConstKeyword:
            // Check for const enum
            if (peekToken().kind == SyntaxKind::EnumKeyword) {
                int start = getNodePos();
                nextToken(); // const
                nextToken(); // enum
                parseEnumDeclaration(start, true, true);  // In declare context, just erase
            } else {
                parseVariableStatement();
            }
            break;
        case SyntaxKind::FunctionKeyword:
            parseFunctionDeclaration();
            break;
        case SyntaxKind::ClassKeyword:
            parseClassDeclaration();
            break;
        case SyntaxKind::InterfaceKeyword: {
            int start = getNodePos();
            nextToken();
            parseInterfaceDeclaration(start);
            break;
        }
        case SyntaxKind::TypeKeyword: {
            int start = getNodePos();
            nextToken();
            parseTypeAliasDeclaration(start);
            break;
        }
        case SyntaxKind::EnumKeyword: {
            int start = getNodePos();
            nextToken();
            parseEnumDeclaration(start, true);  // In declare context, just erase
            break;
        }
        case SyntaxKind::NamespaceKeyword:
        case SyntaxKind::ModuleKeyword: {
            int start = getNodePos();
            nextToken();
            parseModuleDeclaration(start, true);  // In declare context, just erase
            break;
        }
        case SyntaxKind::GlobalKeyword:
            nextToken();
            if (token() == SyntaxKind::OpenBraceToken) {
                skipBlock();
            }
            break;
        case SyntaxKind::AsyncKeyword:
            nextToken();
            if (token() == SyntaxKind::FunctionKeyword) {
                parseFunctionDeclaration();
            }
            break;
        case SyntaxKind::AbstractKeyword:
            nextToken();
            if (token() == SyntaxKind::ClassKeyword) {
                parseClassDeclaration();
            }
            break;
        default:
            while (!isEOF() && token() != SyntaxKind::SemicolonToken) {
                nextToken();
            }
            tryParseSemicolon();
            break;
    }
}

// ========================================================================
// Import/Export declarations
// ========================================================================

/**
 * `import X = require("m")` -> `const X = require("m")`
 * `import X = A.B`          -> `var X = A.B`
 *
 * This is TypeScript's own emit, and it fits exactly where the source already is:
 * `import` is six bytes and both replacement keywords are six bytes, so nothing
 * after the statement moves and no insertion is needed.
 *
 * Called with the current token on the binding name.
 */
void TsStrip::parseImportEqualsDeclaration() {
    // `import` is the token before the binding name.
    int importPos = m_tokens[m_tokenIndex - 1].pos;

    nextToken(); // binding name
    parseExpected(SyntaxKind::EqualsToken);

    // `require("m")` is an external module reference; anything else is a name
    // (`A.B.C`). TypeScript emits `const` for the first and `var` for the second.
    // (`require` has its own token kind, so match on the text, not on Identifier.)
    const Token& ref = currentToken();
    bool isRequire = ref.end - ref.pos == 7
        && memcmp(m_src + ref.pos, "require", 7) == 0
        && peekToken().kind == SyntaxKind::OpenParenToken;

    const char* keyword = isRequire ? "const " : "var   ";
    for (int i = 0; i < 6; i++) {
        addOverwrite(importPos + i, (uint8_t)keyword[i]);
    }

    if (isRequire) {
        nextToken(); // require
        parseExpected(SyntaxKind::OpenParenToken);
        if (token() == SyntaxKind::StringLiteral) {
            nextToken();
        }
        parseExpected(SyntaxKind::CloseParenToken);
    } else {
        if (token() == SyntaxKind::Identifier || isKeyword(token())) {
            nextToken();
        }
        while (token() == SyntaxKind::DotToken) {
            nextToken();
            if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                nextToken();
            }
        }
    }

    tryParseSemicolon();
}

/**
 * In a named import/export list, decide whether the `type` token at the cursor
 * is the imported/exported name itself rather than a type-only modifier.
 * TypeScript's grammar turns on the next two tokens:
 *
 *   { type }            value named `type`
 *   { type as X }       value named `type`, aliased to X
 *   { type as as }      value named `type`, aliased to `as`
 *   { type as }         type-only specifier named `as`
 *   { type as as X }    type-only specifier named `as`, aliased to X
 *   { type X }          type-only specifier named X
 */
bool TsStrip::importExportTypeIsIdentifier() const
{
    SyntaxKind next = peekToken().kind;
    if (next == SyntaxKind::CommaToken || next == SyntaxKind::CloseBraceToken) {
        return true;
    }
    if (next != SyntaxKind::AsKeyword) {
        return false;
    }

    SyntaxKind afterAs = m_tokenIndex + 2 < m_tokens.size()
        ? m_tokens[m_tokenIndex + 2].kind : SyntaxKind::EndOfFileToken;
    if (afterAs == SyntaxKind::CloseBraceToken || afterAs == SyntaxKind::CommaToken) {
        return false;
    }
    if (afterAs != SyntaxKind::AsKeyword) {
        return true;
    }

    SyntaxKind afterSecondAs = m_tokenIndex + 3 < m_tokens.size()
        ? m_tokens[m_tokenIndex + 3].kind : SyntaxKind::EndOfFileToken;
    return !isBindingIdentifier(afterSecondAs);
}

/**
 * parseImportDeclaration
 */
void TsStrip::parseImportDeclaration() {
    int start = getNodePos();
    nextToken(); // 'import'
    
    // import type - check if 'type' is a modifier or a default import name
    if (token() == SyntaxKind::TypeKeyword) {
        // Check what follows 'type'
        // - import type from './type.js' - 'type' is the default import name (JS)
        // - import type from from '...' - 'type' is a modifier, 'from' is the import name (TS)
        // - import type X from '...' - 'type' is a modifier (TS)
        // - import type { A } from '...' - 'type' is a modifier (TS)
        // - import type * as X from '...' - 'type' is a modifier (TS)
        SyntaxKind next = peekToken().kind;
        if (next == SyntaxKind::CommaToken) {
            // import type, { ... } or import type, * as ...
            // 'type' is a default import name - treat as regular import
            nextToken(); // consume 'type' as identifier
            parseOptional(SyntaxKind::CommaToken);
            // Continue to parse named imports below
        } else if (next == SyntaxKind::FromKeyword) {
            // Could be:
            // - import type from '...' - 'type' is default import, 'from' is keyword
            // - import type from from '...' - 'type' is modifier, first 'from' is import name
            // - import type from = require('..') - 'type' is modifier, 'from' is import alias
            // Need to look two tokens ahead
            nextToken(); // consume 'type'
            nextToken(); // consume first 'from'
            if (token() == SyntaxKind::FromKeyword || token() == SyntaxKind::EqualsToken) {
                // import type from from '...' or import type from = require('..')
                // 'type' is modifier - This is a type-only import, erase entire statement
                // Skip to end of statement
                while (!isEOF() && token() != SyntaxKind::SemicolonToken && !currentToken().hadLineBreak) {
                    nextToken();
                }
                tryParseSemicolon();
                addReplacement(start, getPrevTokenEnd());
                fixASI(start, getPrevTokenEnd());
                return;
            } else {
                // import type from '...' - 'type' is default import name
                // 'from' already consumed, just need module specifier
                goto parse_from_clause;
            }
        } else if (next == SyntaxKind::EqualsToken) {
            // `import type = require("mod")`: here `type` is the binding name, so
            // this is an import-equals declaration, not a type-only import.
            parseImportEqualsDeclaration();
            return;
        } else {
            // 'type' is a modifier - remove entire statement
            nextToken(); // consume 'type'
            // Handle: import type X from "..."
            // Handle: import type { A, B } from "..."
            // Handle: import type * as X from "..."
            // Handle: import type defer * as X from "..." (with defer modifier)
            if (token() == SyntaxKind::OpenBraceToken) {
                // import type { ... } - skip to matching brace
                skipBlock();
            } else if (token() == SyntaxKind::AsteriskToken) {
                // import type * as X
                nextToken(); // *
                parseOptional(SyntaxKind::AsKeyword);
                if (isBindingIdentifier()) {
                    nextToken();
                }
            } else if (isBindingIdentifier()) {
                // import type X or import type defer ...
                nextToken();
                if (token() == SyntaxKind::EqualsToken) {
                    // `import type X = require("mod")`: the `type` modifier makes the
                    // whole declaration type-only, and TypeScript erases it.
                    while (!isEOF() && token() != SyntaxKind::SemicolonToken && !currentToken().hadLineBreak) {
                        nextToken();
                    }
                    tryParseSemicolon();
                    addReplacement(start, getPrevTokenEnd());
                    fixASI(start, getPrevTokenEnd());
                    return;
                }
                // Check if there's more after (import type defer * as X)
                if (token() == SyntaxKind::CommaToken) {
                    nextToken();
                }
                if (token() == SyntaxKind::AsteriskToken) {
                    nextToken(); // *
                    parseOptional(SyntaxKind::AsKeyword);
                    if (isBindingIdentifier()) {
                        nextToken();
                    }
                } else if (token() == SyntaxKind::OpenBraceToken) {
                    skipBlock();
                }
            }
            // from clause
            if (parseOptional(SyntaxKind::FromKeyword)) {
                if (token() == SyntaxKind::StringLiteral) {
                    nextToken();
                }
            }
            // assert/with clause
            if (token() == SyntaxKind::AssertKeyword || token() == SyntaxKind::WithKeyword) {
                nextToken();
                if (token() == SyntaxKind::OpenBraceToken) {
                    skipBlock();
                }
            }
            tryParseSemicolon();
            addReplacement(start, getPrevTokenEnd());
            fixASI(start, getPrevTokenEnd());
            return;
        }
    } else if (token() == SyntaxKind::Identifier) {
        // `import foo = require("mod")` / `import foo = A.B` is an import-equals
        // declaration rather than a default import; the `=` gives it away.
        if (peekToken().kind == SyntaxKind::EqualsToken) {
            parseImportEqualsDeclaration();
            return;
        }
        // Default import
        nextToken();
        if (parseOptional(SyntaxKind::CommaToken)) {
            // import default, { ... } or import default, * as ...
        }
    }
    
    // `import <name> = ...` where the binding is a contextual keyword (`type`,
    // `from`, `as`, ...) is still an import-equals declaration.
    if (peekToken().kind == SyntaxKind::EqualsToken) {
        parseImportEqualsDeclaration();
        return;
    }

    if (token() == SyntaxKind::AsteriskToken) {
        // import * as name
        nextToken();
        parseExpected(SyntaxKind::AsKeyword);
        if (isBindingIdentifier()) {
            nextToken();
        }
    } else if (token() == SyntaxKind::OpenBraceToken) {
        // Named imports. A `type` modifier erases that one specifier and nothing
        // else: `import { type X } from 'x'` is still a *value* import, so the
        // module is resolved and evaluated even though every binding it brings in
        // is a type. The same goes for `import {} from 'x'` and for a default
        // import alongside type-only names. Only a statement-level `import type`
        // makes the declaration as a whole erasable, and that is handled above.
        nextToken();
        while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
            if (token() == SyntaxKind::TypeKeyword) {
                // `type` is a modifier unless it names the binding; see
                // importExportTypeIsIdentifier().
                if (importExportTypeIsIdentifier()) {
                    // 'type' is an identifier, treat as regular import
                    nextToken();
                    if (parseOptional(SyntaxKind::AsKeyword)) {
                        if (isBindingIdentifier()) {
                            nextToken();
                        }
                    }
                    parseOptional(SyntaxKind::CommaToken);
                } else {
                    // type specifier - remove
                    int typeStart = getNodePos();
                    nextToken();
                    while (!isEOF() && token() != SyntaxKind::CommaToken && token() != SyntaxKind::CloseBraceToken) {
                        nextToken();
                    }
                    int typeEnd = erasureEnd();
                    if (token() == SyntaxKind::CommaToken) {
                        nextToken();
                        typeEnd = getNodePos();
                    }
                    addReplacement(typeStart, typeEnd);
                }
            } else {
                // Regular import specifier
                if (isBindingIdentifier()) {
                    nextToken();
                }
                if (parseOptional(SyntaxKind::AsKeyword)) {
                    if (isBindingIdentifier()) {
                        nextToken();
                    }
                }
                if (!parseOptional(SyntaxKind::CommaToken)) {
                    // Skip unexpected token to avoid infinite loop on syntax errors
                    if (token() != SyntaxKind::CloseBraceToken) {
                        nextToken();
                    }
                }
            }
        }
        parseExpected(SyntaxKind::CloseBraceToken);
    }
    
parse_from_clause:
    // from clause
    if (parseOptional(SyntaxKind::FromKeyword)) {
        if (token() == SyntaxKind::StringLiteral) {
            nextToken();
        }
    } else if (token() == SyntaxKind::StringLiteral) {
        // import "module" (side-effect import)
        nextToken();
    }
    
    // assert/with clause
    if (token() == SyntaxKind::AssertKeyword || token() == SyntaxKind::WithKeyword) {
        nextToken();
        if (token() == SyntaxKind::OpenBraceToken) {
            skipBlock();
        }
    }
    
    // A leftover `=` means the declaration was not recognised as an import-equals
    // above, which should not happen; reject it rather than emit JavaScript the
    // engine rejects.
    if (token() == SyntaxKind::EqualsToken) {
        throw std::runtime_error("TypeScript import equals declaration is not supported in strip-only mode.");
    }

    tryParseSemicolon();
}

/**
 * parseExportDeclaration
 */
void TsStrip::parseExportDeclaration() {
    int start = getNodePos();
    nextToken(); // 'export'
    
    // export as namespace X; - a UMD global declaration. It only tells the type
    // checker about a global, so there is nothing to emit and leaving it behind
    // produces JavaScript the engine rejects.
    if (token() == SyntaxKind::AsKeyword) {
        nextToken(); // consume 'as'
        if (parseOptional(SyntaxKind::NamespaceKeyword)) {
            if (token() == SyntaxKind::Identifier) {
                nextToken();
            }
        }
        tryParseSemicolon();
        addReplacement(start, getPrevTokenEnd());
        fixASI(start, getPrevTokenEnd());
        return;
    }
    
    // export type ...
    // NOTE: do NOT scan until the next semicolon. Type literals can contain
    // semicolons inside `{ ... }`, e.g. `export type X = { a: any; };`.
    // We must parse enough structure to safely reach the statement terminator.
    if (token() == SyntaxKind::TypeKeyword) {
        nextToken(); // consume 'type'

        // export type * from "m"; / export type * as ns from "m";
        // The `type` and the line break between it and `*` must not stop the
        // whole statement from being erased.
        if (token() == SyntaxKind::AsteriskToken) {
            nextToken();
            if (parseOptional(SyntaxKind::AsKeyword)) {
                if (isBindingIdentifier()) {
                    nextToken();
                }
            }
            parseExpected(SyntaxKind::FromKeyword);
            if (token() == SyntaxKind::StringLiteral) {
                nextToken();
            }
            if (token() == SyntaxKind::AssertKeyword || token() == SyntaxKind::WithKeyword) {
                nextToken();
                if (token() == SyntaxKind::OpenBraceToken) {
                    skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken);
                }
            }
            tryParseSemicolon();
            addReplacement(start, getPrevTokenEnd());
            fixASI(start, getPrevTokenEnd());
            return;
        }

        // export type Name = ...;
        if (token() == SyntaxKind::Identifier) {
            parseTypeAliasDeclaration(start);  // completely erase
            return;
        }

        // export type { A, B as C } [from "..."];  (type-only export => remove entire stmt)
        if (token() == SyntaxKind::OpenBraceToken) {
            nextToken();
            while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
                if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                    nextToken();
                }
                if (parseOptional(SyntaxKind::AsKeyword)) {
                    if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                        nextToken();
                    }
                }
                if (!parseOptional(SyntaxKind::CommaToken)) {
                    // Skip unexpected token to avoid infinite loop on syntax errors
                    if (token() != SyntaxKind::CloseBraceToken) {
                        nextToken();
                    }
                }
            }
            parseExpected(SyntaxKind::CloseBraceToken);
            if (parseOptional(SyntaxKind::FromKeyword)) {
                if (token() == SyntaxKind::StringLiteral) {
                    nextToken();
                }
            }
            // Handle assert/with clause
            if (token() == SyntaxKind::AssertKeyword || token() == SyntaxKind::WithKeyword) {
                nextToken();
                if (token() == SyntaxKind::OpenBraceToken) {
                    skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken);
                }
            }
            tryParseSemicolon();

            addReplacement(start, getPrevTokenEnd());
            fixASI(start, getPrevTokenEnd());
            return;
        }

        // Fallback: conservatively skip the rest of the statement.
        while (!isEOF() && token() != SyntaxKind::SemicolonToken && !currentToken().hadLineBreak) {
            nextToken();
        }
        tryParseSemicolon();
        addReplacement(start, getPrevTokenEnd());
        fixASI(start, getPrevTokenEnd());
        return;
    }
    
    // export default
    if (parseOptional(SyntaxKind::DefaultKeyword)) {
        // export default class/function/expression
        if (token() == SyntaxKind::ClassKeyword) {
            parseClassDeclaration();
        } else if (token() == SyntaxKind::FunctionKeyword || 
                   (token() == SyntaxKind::AsyncKeyword && peekToken().kind == SyntaxKind::FunctionKeyword)) {
            parseFunctionDeclaration(start);  // Pass export start for overload erasure
        } else if (token() == SyntaxKind::AbstractKeyword && peekToken().kind == SyntaxKind::ClassKeyword) {
            int absStart = getNodePos();
            nextToken();
            addReplacement(absStart, erasureEnd());
            parseClassDeclaration();
        } else if (token() == SyntaxKind::InterfaceKeyword) {
            // export default interface X { } - erase entirely including "export default"
            nextToken();
            parseInterfaceDeclaration(start);  // Use export start to erase everything
        } else if (token() == SyntaxKind::TypeKeyword && 
                   (peekToken().kind == SyntaxKind::Identifier || isKeyword(peekToken().kind))) {
            // export default type X = ... -> completely erased
            nextToken();
            parseTypeAliasDeclaration(start);  // completely erase
        } else {
            parseAssignmentExpressionOrHigher();
            tryParseSemicolon();
        }
        return;
    }
    
    switch (token()) {
        case SyntaxKind::VarKeyword:
        case SyntaxKind::LetKeyword:
        case SyntaxKind::ConstKeyword:
            if (peekToken().kind == SyntaxKind::EnumKeyword) {
                // export const enum
                if (m_namespaceAlias.length()) {
                    exlib::string ename = namespaceMemberNameAfterDeclaration();
                    addReplacement(start, erasureEnd()); // erase `export `
                    int enumStart = getNodePos();
                    nextToken(); // const
                    nextToken(); // enum
                    parseEnumDeclaration(enumStart, false, true);
                    addNamespaceMemberAssign(ename);
                } else {
                    int enumStart = getNodePos();
                    nextToken(); // const
                    nextToken(); // enum
                    parseEnumDeclaration(enumStart, false, true);
                }
            } else if (m_namespaceAlias.length()) {
                // `export const k = 1` -> `const k = _N.k = 1`
                addReplacement(start, erasureEnd()); // the `export ` prefix
                parseNamespaceVariableExport();
            } else {
                parseVariableStatement();
            }
            break;
        case SyntaxKind::FunctionKeyword:
            if (m_namespaceAlias.length()) {
                // `export function f() {}` -> `function f() {} _N.f = f;`
                // The after-declaration form also skips the `*` of a generator:
                // `export function* g() {}` has to attach `_N.g`.
                exlib::string fname = namespaceMemberNameAfterDeclaration();
                addReplacement(start, erasureEnd());
                parseFunctionDeclaration();
                addNamespaceMemberAssign(fname);
            } else {
                parseFunctionDeclaration(start);  // Pass export start for overload erasure
            }
            break;
        case SyntaxKind::ClassKeyword:
            if (m_namespaceAlias.length()) {
                exlib::string cname = namespaceMemberNameAfterDeclaration();
                addReplacement(start, erasureEnd());
                parseClassDeclaration();
                addNamespaceMemberAssign(cname);
            } else {
                parseClassDeclaration();
            }
            break;
        case SyntaxKind::AsyncKeyword:
            if (peekToken().kind == SyntaxKind::FunctionKeyword) {
                if (m_namespaceAlias.length()) {
                    // `export async function f() {}` -> `async function f() {}
                    // _N.f = f;`
                    exlib::string fname = namespaceMemberNameAfterDeclaration();
                    addReplacement(start, erasureEnd());
                    parseFunctionDeclaration();
                    addNamespaceMemberAssign(fname);
                } else {
                    parseFunctionDeclaration(start);  // Pass export start for overload erasure
                }
            }
            break;
        case SyntaxKind::AbstractKeyword:
            if (peekToken().kind == SyntaxKind::ClassKeyword) {
                if (m_namespaceAlias.length()) {
                    exlib::string cname = namespaceMemberNameAfterDeclaration();
                    addReplacement(start, erasureEnd());
                    int absStart = getNodePos();
                    nextToken();
                    addReplacement(absStart, erasureEnd());
                    parseClassDeclaration();
                    addNamespaceMemberAssign(cname);
                } else {
                    int absStart = getNodePos();
                    nextToken();
                    addReplacement(absStart, erasureEnd());
                    parseClassDeclaration();
                }
            }
            break;
        case SyntaxKind::InterfaceKeyword: {
            nextToken();
            parseInterfaceDeclaration(start);
            break;
        }
        case SyntaxKind::TypeKeyword:
            if (peekToken().kind == SyntaxKind::Identifier) {
                nextToken();
                parseTypeAliasDeclaration(start);  // completely erase
            } else if (peekToken().kind == SyntaxKind::OpenBraceToken) {
                // export type { ... }
                nextToken();
                goto parseNamedExports;
            }
            break;
        case SyntaxKind::EnumKeyword: {
            if (m_namespaceAlias.length()) {
                // `export enum E {}` -> `var E = {...}; _N.E = E;`
                exlib::string ename = namespaceMemberNameAfterDeclaration();
                addReplacement(start, erasureEnd());
                nextToken();
                parseEnumDeclaration(start, false, false);
                addNamespaceMemberAssign(ename);
            } else {
                nextToken();
                parseEnumDeclaration(start);
            }
            break;
        }
        case SyntaxKind::NamespaceKeyword:
        case SyntaxKind::ModuleKeyword: {
            nextToken();
            parseModuleDeclaration(start);
            break;
        }
        case SyntaxKind::DeclareKeyword: {
            nextToken();
            // For interface and type, completely erase (including export and declare)
            if (token() == SyntaxKind::InterfaceKeyword) {
                // export declare interface X { } -> completely erased
                nextToken();
                parseInterfaceDeclaration(start);
            } else if (token() == SyntaxKind::TypeKeyword) {
                // export declare type X = ... -> completely erased
                nextToken();
                parseTypeAliasDeclaration(start);
            } else {
                bool savedAmbient = m_ambientDeclaration;
                m_ambientDeclaration = true;
                parseDeclaration();
                m_ambientDeclaration = savedAmbient;
                addReplacement(start, getPrevTokenEnd());
            }
            break;
        }
        case SyntaxKind::ImportKeyword:
            // `export import X = require(...)` is an import-equals, which
            // strip-only cannot emit. The type-only form
            // `export import type X = require(...)` is erased whole, exactly
            // like the non-exported `import type X = require(...)`.
            if (peekToken().kind == SyntaxKind::TypeKeyword) {
                nextToken(); // import
                nextToken(); // type
                if (isBindingIdentifier()) {
                    nextToken(); // binding name
                    if (token() == SyntaxKind::EqualsToken) {
                        while (!isEOF() && token() != SyntaxKind::SemicolonToken &&
                               !currentToken().hadLineBreak) {
                            nextToken();
                        }
                        tryParseSemicolon();
                        addReplacement(start, getPrevTokenEnd());
                        fixASI(start, getPrevTokenEnd());
                        return;
                    }
                }
            }
            throw std::runtime_error(
                "TypeScript import equals declaration is not supported in strip-only mode.");
        case SyntaxKind::AsteriskToken:
            // export * from "..."
            nextToken();
            if (parseOptional(SyntaxKind::AsKeyword)) {
                if (isBindingIdentifier()) {
                    nextToken();
                }
            }
            parseExpected(SyntaxKind::FromKeyword);
            if (token() == SyntaxKind::StringLiteral) {
                nextToken();
            }
            // Handle assert/with clause
            if (token() == SyntaxKind::AssertKeyword || token() == SyntaxKind::WithKeyword) {
                nextToken();
                if (token() == SyntaxKind::OpenBraceToken) {
                    skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken);
                }
            }
            tryParseSemicolon();
            break;
        case SyntaxKind::OpenBraceToken:
        parseNamedExports: {
            // export { ... }
            if (m_namespaceAlias.length()) {
                // Inside a namespace this re-exports members, which would have to
                // become one assignment per specifier.
                throw std::runtime_error("TypeScript namespace member is not supported in strip-only mode.");
            }
            // As with imports, a `type` modifier erases only that specifier. The
            // statement stays even when nothing is left: `export {}` and
            // `export { type X }` are what marks the file as a module, and the
            // module system follows from that. Erasing them changes the meaning
            // of every top-level `var` and of `this`.
            nextToken();
            while (!isEOF() && token() != SyntaxKind::CloseBraceToken) {
                if (token() == SyntaxKind::TypeKeyword) {
                    // Same disambiguation as the import side; see
                    // importExportTypeIsIdentifier().
                    if (importExportTypeIsIdentifier()) {
                        // 'type' is an identifier, treat as regular export
                        nextToken();
                        if (parseOptional(SyntaxKind::AsKeyword)) {
                            if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                                nextToken();
                            }
                        }
                        parseOptional(SyntaxKind::CommaToken);
                    } else {
                        // type specifier - remove
                        int typeStart = getNodePos();
                        nextToken();
                        while (!isEOF() && token() != SyntaxKind::CommaToken && token() != SyntaxKind::CloseBraceToken) {
                            nextToken();
                        }
                        int typeEnd = erasureEnd();
                        if (token() == SyntaxKind::CommaToken) {
                            nextToken();
                            typeEnd = getNodePos();
                        }
                        addReplacement(typeStart, typeEnd);
                    }
                } else {
                    if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                        nextToken();
                    }
                    if (parseOptional(SyntaxKind::AsKeyword)) {
                        if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                            nextToken();
                        }
                    }
                    if (!parseOptional(SyntaxKind::CommaToken)) {
                        // Skip unexpected token to avoid infinite loop on syntax errors
                        if (token() != SyntaxKind::CloseBraceToken) {
                            nextToken();
                        }
                    }
                }
            }
            parseExpected(SyntaxKind::CloseBraceToken);
            if (parseOptional(SyntaxKind::FromKeyword)) {
                if (token() == SyntaxKind::StringLiteral) {
                    nextToken();
                }
            }
            // Handle assert/with clause
            if (token() == SyntaxKind::AssertKeyword || token() == SyntaxKind::WithKeyword) {
                nextToken();
                if (token() == SyntaxKind::OpenBraceToken) {
                    skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken);
                }
            }
            tryParseSemicolon();
            break;
        }
        case SyntaxKind::EqualsToken:
            // `export = expr` is TypeScript-only syntax that needs a real
            // transform (`module.exports = expr`). Emitting it unchanged leaves
            // JavaScript the engine rejects, so fail loudly instead - the same
            // way Node's strip-only mode (amaro) does.
            throw std::runtime_error("TypeScript export assignment is not supported in strip-only mode.");
        default:
            if (m_namespaceAlias.length()) {
                // `export import X = Y`, `export * from` and the like are re-exports
                // inside a namespace, each of which would need its own assignment.
                throw std::runtime_error("TypeScript namespace member is not supported in strip-only mode.");
            }
            break;
    }
}

// ========================================================================
// Type skipping (for types that need to be removed)
// ========================================================================

/**
 * skipType - skip over a type annotation
 */
/**
 * The keywords that name a built-in type and can never name a parameter, which
 * is what makes `(void)` a parenthesised type rather than a parameter list.
 * `this` is deliberately absent - it can be a `this` parameter.
 */
static bool isPrimitiveTypeKeyword(SyntaxKind kind)
{
    switch (kind) {
    case SyntaxKind::VoidKeyword:
    case SyntaxKind::NeverKeyword:
    case SyntaxKind::AnyKeyword:
    case SyntaxKind::UnknownKeyword:
    case SyntaxKind::BooleanKeyword:
    case SyntaxKind::NumberKeyword:
    case SyntaxKind::StringKeyword:
    case SyntaxKind::SymbolKeyword:
    case SyntaxKind::BigIntKeyword:
    case SyntaxKind::ObjectKeyword:
    case SyntaxKind::UndefinedKeyword:
    case SyntaxKind::NullKeyword:
        return true;
    default:
        return false;
    }
}

// Keywords that can head a parenthesised type in return-type position. They
// cannot be a parameter name followed by another type token, so
// `(): (keyof T) => { }` is an arrow returning `keyof T`, not a function type
// whose parameter list happens to start with the keyword.
static bool isTypeLeadingKeyword(SyntaxKind kind)
{
    switch (kind) {
    case SyntaxKind::KeyOfKeyword:
    case SyntaxKind::TypeOfKeyword:
    case SyntaxKind::InferKeyword:
    case SyntaxKind::ReadonlyKeyword:
    case SyntaxKind::UniqueKeyword:
    case SyntaxKind::NewKeyword:
    case SyntaxKind::ImportKeyword:
    case SyntaxKind::AssertsKeyword:
    case SyntaxKind::AbstractKeyword:
        return true;
    default:
        return false;
    }
}

// Tokens that make a parenthesised group a type rather than a parameter list
// when they follow its head: `(string[])`, `(Foo | Bar)`, `(Foo.Bar)`,
// `(Foo<T>)`, `(string extends ...)`, `(x is T)`.
static bool isTypeContinuation(SyntaxKind kind)
{
    switch (kind) {
    case SyntaxKind::BarToken:
    case SyntaxKind::AmpersandToken:
    case SyntaxKind::OpenBracketToken:
    case SyntaxKind::DotToken:
    case SyntaxKind::LessThanToken:
    case SyntaxKind::LessThanLessThanToken:
    case SyntaxKind::ExtendsKeyword:
    case SyntaxKind::IsKeyword:
        return true;
    default:
        return false;
    }
}

void TsStrip::skipArrowReturnType()
{
    bool saved = m_inArrowReturnType;
    bool savedAtStart = m_arrowReturnTypeAtStart;
    m_inArrowReturnType = true;
    m_arrowReturnTypeAtStart = true;
    skipType();
    m_inArrowReturnType = saved;
    m_arrowReturnTypeAtStart = savedAtStart;
}

void TsStrip::skipType() {
    // The speculative parenthesised-function-type decision below belongs to
    // the outermost group of an arrow return type; recursive skipType() calls
    // parse pure type contexts and must always consume a following `=>`.
    bool atArrowReturnTypeStart = m_arrowReturnTypeAtStart;
    m_arrowReturnTypeAtStart = false;

    // Handle leading | or & for union/intersection types that start with operator
    // e.g., type X = | A | B; or type Y = & A & B;
    while (token() == SyntaxKind::BarToken || token() == SyntaxKind::AmpersandToken) {
        nextToken();
    }
    
    // Handle leading modifiers (but typeof needs special handling for member access)
    while (token() == SyntaxKind::ReadonlyKeyword || 
           token() == SyntaxKind::UniqueKeyword ||
           token() == SyntaxKind::KeyOfKeyword ||
           token() == SyntaxKind::InferKeyword ||
           token() == SyntaxKind::AbstractKeyword) {
        // `const x: unique = y` uses `unique` as the whole type (tsc accepts
        // it); consuming it as a modifier would let skipType() eat the `=`.
        if (token() == SyntaxKind::UniqueKeyword &&
            peekToken().kind == SyntaxKind::EqualsToken) {
            break;
        }
        nextToken();
    }
    
    // Handle typeof specially - it can be followed by qualified names like typeof this.foo
    if (token() == SyntaxKind::TypeOfKeyword) {
        nextToken(); // consume 'typeof'
        // typeof can be followed by: identifier, this, or import(...)
        // Check for import(...) first since 'import' is also a keyword
        if (token() == SyntaxKind::ImportKeyword) {
            // typeof import("module")
            nextToken();
            if (token() == SyntaxKind::OpenParenToken) {
                skipBalanced(SyntaxKind::OpenParenToken, SyntaxKind::CloseParenToken);
            }
            while (token() == SyntaxKind::DotToken) {
                nextToken();
                if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                    nextToken();
                } else {
                    break;
                }
            }
            // Handle type arguments for instantiation expressions
            if (token() == SyntaxKind::LessThanToken || token() == SyntaxKind::LessThanLessThanToken) {
                skipTypeArguments();
            }
        } else if (token() == SyntaxKind::Identifier || token() == SyntaxKind::ThisKeyword || isKeyword(token())) {
            nextToken();
            // Handle member access: typeof this.foo.bar or typeof x.y.z
            while (token() == SyntaxKind::DotToken) {
                nextToken();
                if (token() == SyntaxKind::Identifier || isKeyword(token()) ||
                    token() == SyntaxKind::PrivateIdentifier) {
                    nextToken();
                } else {
                    break;
                }
            }
            // Handle type arguments
            if (token() == SyntaxKind::LessThanToken || token() == SyntaxKind::LessThanLessThanToken) {
                skipTypeArguments();
            }
        }
        // Go to postfix handling below (skip the switch)
        goto handlePostfix;
    }
    
    // Primary type
    switch (token()) {
        case SyntaxKind::VoidKeyword:
        case SyntaxKind::NeverKeyword:
        case SyntaxKind::AnyKeyword:
        case SyntaxKind::UnknownKeyword:
        case SyntaxKind::BooleanKeyword:
        case SyntaxKind::NumberKeyword:
        case SyntaxKind::StringKeyword:
        case SyntaxKind::SymbolKeyword:
        case SyntaxKind::BigIntKeyword:
        case SyntaxKind::ObjectKeyword:
        case SyntaxKind::UndefinedKeyword:
        case SyntaxKind::NullKeyword:
        case SyntaxKind::ThisKeyword:
            nextToken();
            // A primitive name can still head a qualified name: `string.X` is
            // valid when a namespace named `string` exists, and the `.X` must
            // be erased with the rest of the annotation.
            while (token() == SyntaxKind::DotToken) {
                nextToken();
                if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                    nextToken();
                } else {
                    break;
                }
            }
            // A keyword can still be given type arguments, and they have to be
            // skipped: `constructor<T, U>` is real - it is the type of `Object` -
            // and leaving the `<T, U>` behind splits whatever follows.
            if (token() == SyntaxKind::LessThanToken || token() == SyntaxKind::LessThanLessThanToken) {
                skipTypeArguments();
            }
            break;
        case SyntaxKind::Identifier:
            nextToken();
            while (token() == SyntaxKind::DotToken) {
                nextToken();
                // After dot, can be identifier or any keyword as property name
                if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                    nextToken();
                }
            }
            // Check for type arguments - can be < or << (when followed by another <)
            if (token() == SyntaxKind::LessThanToken || token() == SyntaxKind::LessThanLessThanToken) {
                skipTypeArguments();
            }
            break;
        case SyntaxKind::OpenParenToken: {
            // Parse parenthesized type
            // Two cases:
            // 1. (Type) - parenthesized type grouping, e.g., (() => T)
            // 2. (param: Type) => ReturnType - function type parameters
            // 
            // To distinguish: if parentheses contain "identifier :" pattern at the start,
            // it's function parameters, and outer => is part of this function type.
            // Otherwise, it's a grouping, and we should not parse outer =>.
            
            // Save position to peek at content
            size_t savedIndex = m_tokenIndex;
            nextToken(); // consume '('
            
            bool isFunctionParams = false;
            bool contentStartsWithParen = false;
            // `(void)` is a parenthesised type, not a parameter list: `void` cannot
            // name a parameter. So a `=>` after it belongs to whatever is being
            // annotated - `(): (void) => { }` is an arrow returning `void` whose body
            // is `{}`, not a function type. TypeScript reads it that way too.
            bool contentIsType = false;
            
            // Check if this looks like function parameters: starts with identifier (or keyword) followed by :
            // or is empty () or has rest parameter ...
            if (token() == SyntaxKind::CloseParenToken) {
                // Empty () - if followed by =>, it's a function type () => T
                isFunctionParams = true;
            } else if (token() == SyntaxKind::DotDotDotToken) {
                // Rest parameter like (...args: T[])
                isFunctionParams = true;
            } else if (token() == SyntaxKind::OpenParenToken) {
                // Content starts with ( - likely a grouped type like (() => T)
                contentStartsWithParen = true;
                isFunctionParams = false;
            } else if (isPrimitiveTypeKeyword(token())) {
                // `void` and `null` cannot name a parameter, so a standalone
                // `(void)` / `(null)` is a parenthesised type. The other
                // primitive keywords can name one: TypeScript reads
                // `(string) => T` as a function type, so only a type
                // continuation after the keyword makes the group a type
                // (`(string[])`, `(string | number)`, `(string extends ...)`).
                SyntaxKind next = peekToken().kind;
                bool reservedName = token() == SyntaxKind::VoidKeyword ||
                    token() == SyntaxKind::NullKeyword;
                if (reservedName) {
                    if (next != SyntaxKind::ColonToken && next != SyntaxKind::QuestionToken &&
                        next != SyntaxKind::CommaToken && next != SyntaxKind::DotDotDotToken &&
                        next != SyntaxKind::EqualsToken) {
                        contentIsType = true;
                    }
                } else if (isTypeContinuation(next)) {
                    contentIsType = true;
                }
            } else if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                // Check if followed by : or ? or , (parameter with type annotation or separator)
                SyntaxKind next = peekToken().kind;
                if (next == SyntaxKind::ColonToken || next == SyntaxKind::QuestionToken ||
                    next == SyntaxKind::CommaToken) {
                    // identifier: or identifier? or identifier, - likely function params
                    isFunctionParams = true;
                } else if (isTypeContinuation(next)) {
                    // `(Foo | Bar)`, `(Foo[])`, `(Foo.Bar)`, `(Foo<T>)`, `(A extends B ? C : D)`
                    contentIsType = true;
                } else if (isTypeLeadingKeyword(token()) &&
                           next != SyntaxKind::CloseParenToken &&
                           next != SyntaxKind::EqualsToken) {
                    // `(keyof T)`, `(typeof this.#x)`, `(new () => T)`,
                    // `(abstract new () => T)`, `(import("x").T)`,
                    // `(readonly string[])`, `(unique symbol)`, `(asserts x is T)`, `(infer U)`.
                    // Bare `(keyof)` / `(readonly)` / `(asserts)` stay parameter
                    // lists, as TypeScript parses them.
                    contentIsType = true;
                } else if (token() == SyntaxKind::TrueKeyword ||
                           token() == SyntaxKind::FalseKeyword) {
                    // Boolean literal types; `true`/`false` cannot name a parameter.
                    contentIsType = true;
                }
            } else if (token() == SyntaxKind::NumericLiteral ||
                       token() == SyntaxKind::StringLiteral ||
                       token() == SyntaxKind::BigIntLiteral ||
                       token() == SyntaxKind::NoSubstitutionTemplateLiteral ||
                       token() == SyntaxKind::TemplateHead ||
                       token() == SyntaxKind::MinusToken ||
                       token() == SyntaxKind::BarToken ||
                       token() == SyntaxKind::AmpersandToken) {
                // Literal and leading-operator types: `(1)`, `(-1)`, `(| A | B)`.
                contentIsType = true;
            }
            
            // Restore and skip the balanced parens
            m_tokenIndex = savedIndex;
            bool hasArrowInside = skipBalancedEx(SyntaxKind::OpenParenToken, SyntaxKind::CloseParenToken);
            
            // Now check for =>
            if (token() == SyntaxKind::EqualsGreaterThanToken) {
                if (isFunctionParams) {
                    // This is definitely function type: (params) => ReturnType
                    nextToken();
                    skipType();
                } else if (m_inArrowReturnType && (contentIsType || contentStartsWithParen)) {
                    // A parenthesised type, and we are skipping the return type of an
                    // arrow function - so the `=>` is the arrow's, not this type's.
                    // Leave it for the caller. A group that starts with `(` cannot
                    // be a parameter list either, so `((A))` takes this path too.
                } else if (contentStartsWithParen && hasArrowInside) {
                    // Content starts with ( and has arrow inside - likely (() => T)
                    // The outer => is not part of this type
                    // Don't consume the outer =>
                } else if (atArrowReturnTypeStart) {
                    // A group that could be a parameter list (`(string)`,
                    // `(Foo)`) heads a function type when another `=>` follows:
                    // `(): (string) => T => body` has the return type
                    // `(string) => T`, which is how TypeScript and strip-only
                    // Node read it. Without that second arrow the source is not
                    // valid TypeScript; keep the earlier recovery and leave this
                    // `=>` for the arrow being annotated. skipType() never adds
                    // replacements, so restoring the token index is enough.
                    size_t savedIndex = m_tokenIndex;
                    nextToken(); // '=>'
                    skipType();
                    if (token() != SyntaxKind::EqualsGreaterThanToken) {
                        m_tokenIndex = savedIndex;
                    }
                } else {
                    // For other cases like (T) => ..., treat as function type
                    nextToken();
                    skipType();
                }
            }
            break;
        }
        case SyntaxKind::OpenBraceToken:
            skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken);
            break;
        case SyntaxKind::OpenBracketToken:
            skipBalanced(SyntaxKind::OpenBracketToken, SyntaxKind::CloseBracketToken);
            break;
        case SyntaxKind::TypeOfKeyword:
            nextToken();
            // typeof expr.member.access or typeof this.member
            if (token() == SyntaxKind::Identifier || token() == SyntaxKind::ThisKeyword) {
                nextToken();
                while (token() == SyntaxKind::DotToken) {
                    nextToken();
                    if (token() == SyntaxKind::Identifier || isKeyword(token()) ||
                        token() == SyntaxKind::PrivateIdentifier) {
                        nextToken();
                    } else {
                        break;
                    }
                }
            }
            if (token() == SyntaxKind::LessThanToken) {
                skipTypeArguments();
            }
            break;
        case SyntaxKind::NewKeyword:
            nextToken();
            // Handle type parameters: new <T>() => type
            if (token() == SyntaxKind::LessThanToken) {
                skipTypeArguments();
            }
            if (token() == SyntaxKind::OpenParenToken) {
                skipBalanced(SyntaxKind::OpenParenToken, SyntaxKind::CloseParenToken);
            }
            if (token() == SyntaxKind::EqualsGreaterThanToken) {
                nextToken();
                skipType();
            }
            break;
        case SyntaxKind::LessThanToken:
            skipTypeArguments();
            if (token() == SyntaxKind::OpenParenToken) {
                skipBalanced(SyntaxKind::OpenParenToken, SyntaxKind::CloseParenToken);
            }
            if (token() == SyntaxKind::EqualsGreaterThanToken) {
                nextToken();
                skipType();
            }
            break;
        case SyntaxKind::StringLiteral:
        case SyntaxKind::NumericLiteral:
        case SyntaxKind::BigIntLiteral:
        case SyntaxKind::TrueKeyword:
        case SyntaxKind::FalseKeyword:
            nextToken();
            break;
        case SyntaxKind::MinusToken:
            nextToken();
            if (token() == SyntaxKind::NumericLiteral || token() == SyntaxKind::BigIntLiteral) {
                nextToken();
            }
            break;
        case SyntaxKind::ImportKeyword:
            nextToken();
            if (token() == SyntaxKind::OpenParenToken) {
                skipBalanced(SyntaxKind::OpenParenToken, SyntaxKind::CloseParenToken);
            }
            // Handle dotted access: import("foo").bar.baz (bar can be keyword like 'default')
            while (token() == SyntaxKind::DotToken) {
                nextToken();
                if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                    nextToken();
                } else {
                    break;
                }
            }
            // Handle type arguments: import("foo").Bar<T> or import("foo").Bar<<T>...>
            if (token() == SyntaxKind::LessThanToken || token() == SyntaxKind::LessThanLessThanToken) {
                skipTypeArguments();
            }
            break;
        case SyntaxKind::AssertsKeyword:
            nextToken();
            if (token() == SyntaxKind::ThisKeyword || token() == SyntaxKind::Identifier) {
                nextToken();
            }
            if (parseOptional(SyntaxKind::IsKeyword)) {
                skipType();
            }
            break;
        case SyntaxKind::NoSubstitutionTemplateLiteral:
        case SyntaxKind::TemplateHead:
            // Template literal type
            if (token() == SyntaxKind::NoSubstitutionTemplateLiteral) {
                nextToken();
            } else {
                nextToken();
                while (!isEOF()) {
                    skipType();
                    if (token() == SyntaxKind::CloseBraceToken) {
                        nextToken();
                    }
                    if (token() == SyntaxKind::TemplateTail) {
                        nextToken();
                        break;
                    } else if (token() == SyntaxKind::TemplateMiddle) {
                        nextToken();
                    } else {
                        break;
                    }
                }
            }
            break;
        default:
            // Error recovery: ensure progress when asked to skip a type.
            // If we hit a likely terminator, leave it for the caller.
            if (isKeyword(token())) {
                // A keyword used as a type name - `constructor` is the one that
                // turns up - behaves like any other type reference: it can be
                // qualified and it can take type arguments.
                nextToken();
                while (token() == SyntaxKind::DotToken) {
                    nextToken();
                    if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                        nextToken();
                    }
                }
                if (token() == SyntaxKind::LessThanToken || token() == SyntaxKind::LessThanLessThanToken) {
                    skipTypeArguments();
                }
            } else {
                switch (token()) {
                    case SyntaxKind::CloseParenToken:
                    case SyntaxKind::CloseBracketToken:
                    case SyntaxKind::CloseBraceToken:
                    case SyntaxKind::CommaToken:
                    case SyntaxKind::SemicolonToken:
                    case SyntaxKind::ColonToken:
                    case SyntaxKind::QuestionToken:
                    case SyntaxKind::EqualsGreaterThanToken:
                    case SyntaxKind::EndOfFileToken:
                        break;
                    default:
                        nextToken();
                        break;
                }
            }
            break;
    }
    
handlePostfix:
    // Postfix type operators
    while (!isEOF()) {
        if (token() == SyntaxKind::OpenBracketToken) {
            // Array type suffix like T[] or indexed access type T[K]
            // But if [ is on a new line, it's likely the start of a new statement
            // e.g., declare const x: any\n[].push(...) - the [] is array literal, not type suffix
            if (currentToken().hadLineBreak) {
                break;
            }
            nextToken();
            if (token() != SyntaxKind::CloseBracketToken) {
                skipType();
            }
            parseExpected(SyntaxKind::CloseBracketToken);
        } else if (token() == SyntaxKind::BarToken || token() == SyntaxKind::AmpersandToken) {
            nextToken();
            skipType();
        } else if (token() == SyntaxKind::ExtendsKeyword) {
            nextToken();
            skipType();
            if (parseOptional(SyntaxKind::QuestionToken)) {
                skipType();
                if (parseOptional(SyntaxKind::ColonToken)) {
                    skipType();
                }
            }
        } else if (token() == SyntaxKind::IsKeyword) {
            nextToken();
            skipType();
        } else {
            break;
        }
    }
}

/**
 * skipTypeArguments - skip <T, U, V>
 */
void TsStrip::skipTypeArguments() {
    if (token() != SyntaxKind::LessThanToken && token() != SyntaxKind::LessThanLessThanToken) {
        return;
    }
    
    int depth = 1;
    
    // Handle << token - it's two < tokens merged by the scanner
    // We need to increase depth by 2 and stay on current token (will be handled as second <)
    if (token() == SyntaxKind::LessThanLessThanToken) {
        depth = 2;
        nextToken();
    } else {
        nextToken();
    }
    
    while (!isEOF() && depth > 0) {
        switch (token()) {
            case SyntaxKind::LessThanToken:
                depth++;
                nextToken();
                break;
            case SyntaxKind::GreaterThanToken:
                depth--;
                nextToken();
                break;
            case SyntaxKind::GreaterThanGreaterThanToken:
                depth -= 2;
                if (depth < 0) depth = 0;
                nextToken();
                break;
            case SyntaxKind::GreaterThanGreaterThanGreaterThanToken:
                depth -= 3;
                if (depth < 0) depth = 0;
                nextToken();
                break;
            // Handle >= >>= >>>= tokens by "rescanning" them
            // When we need to consume just the > part, we modify the token to keep the = part
            case SyntaxKind::GreaterThanEqualsToken:
                // >= is > followed by =. Consume one > (depth--), leave = for next token.
                depth--;
                if (depth <= 0) {
                    // Rescan: change >= to = by adjusting token pos
                    m_tokens[m_tokenIndex].kind = SyntaxKind::EqualsToken;
                    m_tokens[m_tokenIndex].pos += 1; // Skip the '>'
                    depth = 0;
                } else {
                    nextToken();
                }
                break;
            case SyntaxKind::GreaterThanGreaterThanEqualsToken:
                // >>= is >> followed by =. Consume two > (depth-=2).
                depth -= 2;
                if (depth < 0) {
                    // Only needed one >, rescan to keep >= 
                    m_tokens[m_tokenIndex].kind = SyntaxKind::GreaterThanEqualsToken;
                    m_tokens[m_tokenIndex].pos += 1; // Skip one '>'
                    depth = 0;
                } else if (depth == 0) {
                    // Needed exactly two >, rescan to keep =
                    m_tokens[m_tokenIndex].kind = SyntaxKind::EqualsToken;
                    m_tokens[m_tokenIndex].pos += 2; // Skip '>>'
                } else {
                    nextToken();
                }
                break;
            case SyntaxKind::GreaterThanGreaterThanGreaterThanEqualsToken:
                // >>>= is >>> followed by =. Consume three > (depth-=3).
                depth -= 3;
                if (depth == -2) {
                    // Only needed one >, rescan to keep >>=
                    m_tokens[m_tokenIndex].kind = SyntaxKind::GreaterThanGreaterThanEqualsToken;
                    m_tokens[m_tokenIndex].pos += 1; // Skip one '>'
                    depth = 0;
                } else if (depth == -1) {
                    // Needed two >, rescan to keep >=
                    m_tokens[m_tokenIndex].kind = SyntaxKind::GreaterThanEqualsToken;
                    m_tokens[m_tokenIndex].pos += 2; // Skip '>>'
                    depth = 0;
                } else if (depth == 0) {
                    // Needed exactly three >, rescan to keep =
                    m_tokens[m_tokenIndex].kind = SyntaxKind::EqualsToken;
                    m_tokens[m_tokenIndex].pos += 3; // Skip '>>>'
                } else {
                    nextToken();
                }
                break;
            case SyntaxKind::OpenParenToken:
                skipBalanced(SyntaxKind::OpenParenToken, SyntaxKind::CloseParenToken);
                break;
            case SyntaxKind::OpenBraceToken:
                skipBalanced(SyntaxKind::OpenBraceToken, SyntaxKind::CloseBraceToken);
                break;
            case SyntaxKind::OpenBracketToken:
                skipBalanced(SyntaxKind::OpenBracketToken, SyntaxKind::CloseBracketToken);
                break;
            // Handle template strings (both `...` and `...${...}...`)
            case SyntaxKind::NoSubstitutionTemplateLiteral:
                // Simple template string without ${}, just skip it
                nextToken();
                break;
            case SyntaxKind::TemplateHead:
                // Template string with ${}, need to recursively process expressions inside
                nextToken(); // consume template head
                while (!isEOF()) {
                    // Recursively parse expression inside ${}, which will handle types
                    parseExpression();
                    
                    // After expression, we should be at TemplateMiddle or TemplateTail
                    if (token() == SyntaxKind::TemplateMiddle) {
                        // More template parts, continue
                        nextToken();
                    } else if (token() == SyntaxKind::TemplateTail) {
                        // End of template string
                        nextToken();
                        break;
                    } else {
                        // Unexpected token, bail out
                        break;
                    }
                }
                break;
            default:
                nextToken();
                break;
        }
    }
}

/**
 * skipJsxElement - skip JSX element like <div>...</div> or <Component />
 */
void TsStrip::skipJsxElement() {
    if (token() != SyntaxKind::LessThanToken) {
        return;
    }
    
    nextToken(); // consume <
    
    // Check for fragment <>...</>
    if (token() == SyntaxKind::GreaterThanToken) {
        nextToken(); // consume >
        // Skip children until </>
        while (!isEOF()) {
            if (token() == SyntaxKind::LessThanToken) {
                SyntaxKind next = peekToken().kind;
                if (next == SyntaxKind::SlashToken) {
                    // Closing fragment </>
                    nextToken(); // <
                    nextToken(); // /
                    parseExpected(SyntaxKind::GreaterThanToken);
                    return;
                }
                // Nested JSX element
                skipJsxElement();
            } else if (token() == SyntaxKind::OpenBraceToken) {
                // JSX expression {expr}
                nextToken();
                if (token() != SyntaxKind::CloseBraceToken) {
                    parseExpression();
                }
                parseExpected(SyntaxKind::CloseBraceToken);
            } else {
                nextToken();
            }
        }
        return;
    }
    
    // Parse tag name (identifier, namespaced, or member expression)
    if (token() == SyntaxKind::Identifier || isKeyword(token())) {
        nextToken();
        // Handle namespaced name or member expression: Foo.Bar, ns:name
        while (token() == SyntaxKind::DotToken || token() == SyntaxKind::ColonToken) {
            nextToken();
            if (token() == SyntaxKind::Identifier || isKeyword(token())) {
                nextToken();
            }
        }
    }
    
    // Skip type arguments <Component<T> ...>
    if (token() == SyntaxKind::LessThanToken) {
        int start = getNodePos();
        skipTypeArguments();
        addReplacement(start, erasureEnd());
    }
    
    // Parse attributes until > or />
    while (!isEOF() && token() != SyntaxKind::GreaterThanToken && token() != SyntaxKind::SlashToken) {
        if (token() == SyntaxKind::OpenBraceToken) {
            // Spread attribute {...props}
            nextToken();
            if (token() == SyntaxKind::DotDotDotToken) {
                nextToken();
            }
            parseExpression();
            parseExpected(SyntaxKind::CloseBraceToken);
        } else if (token() == SyntaxKind::Identifier || isKeyword(token())) {
            nextToken(); // attribute name
            if (token() == SyntaxKind::EqualsToken) {
                nextToken();
                if (token() == SyntaxKind::StringLiteral) {
                    nextToken();
                } else if (token() == SyntaxKind::OpenBraceToken) {
                    nextToken();
                    if (token() != SyntaxKind::CloseBraceToken) {
                        parseExpression();
                    }
                    parseExpected(SyntaxKind::CloseBraceToken);
                } else if (token() == SyntaxKind::LessThanToken) {
                    // JSX element as attribute value
                    skipJsxElement();
                }
            }
        } else {
            break;
        }
    }
    
    // Self-closing tag />
    if (token() == SyntaxKind::SlashToken) {
        nextToken();
        parseExpected(SyntaxKind::GreaterThanToken);
        return;
    }
    
    // Opening tag >
    parseExpected(SyntaxKind::GreaterThanToken);
    
    // Parse children until closing tag
    while (!isEOF()) {
        if (token() == SyntaxKind::LessThanToken) {
            SyntaxKind next = peekToken().kind;
            if (next == SyntaxKind::SlashToken) {
                // Closing tag </tag>
                nextToken(); // <
                nextToken(); // /
                // Skip tag name
                while (token() == SyntaxKind::Identifier || isKeyword(token()) || token() == SyntaxKind::DotToken) {
                    nextToken();
                }
                parseExpected(SyntaxKind::GreaterThanToken);
                return;
            }
            // Nested JSX element
            skipJsxElement();
        } else if (token() == SyntaxKind::OpenBraceToken) {
            // JSX expression {expr}
            nextToken();
            if (token() != SyntaxKind::CloseBraceToken) {
                parseExpression();
            }
            parseExpected(SyntaxKind::CloseBraceToken);
        } else {
            nextToken();
        }
    }
}

/**
 * skipBalanced - skip balanced tokens like { }, [ ], ( )
 */
void TsStrip::skipBalanced(SyntaxKind open, SyntaxKind close) {
    skipBalancedEx(open, close);
}

/**
 * skipBalancedEx - skip balanced tokens and return whether arrow was found inside
 * @return true if '=>' was found at the top level (depth = 1) inside the balanced region
 *         This is used to detect if a parenthesized type contains a function type
 *         e.g., in `(() => T)`, the arrow is at depth 2 (inside inner parens)
 *         while in `(T) =>` the arrow would be at depth 1 (direct child)
 */
bool TsStrip::skipBalancedEx(SyntaxKind open, SyntaxKind close) {
    if (token() != open) {
        return false;
    }
    
    int depth = 1;
    bool hasArrowAtTopLevel = false;
    nextToken();
    
    while (!isEOF() && depth > 0) {
        if (token() == open) {
            depth++;
        } else if (token() == close) {
            depth--;
        } else if (token() == SyntaxKind::EqualsGreaterThanToken && depth == 1) {
            // Arrow found at the top level (depth 1) means this is a function type
            // e.g., (x) => T where the arrow is directly inside the parens
            hasArrowAtTopLevel = true;
        }
        nextToken();
    }
    return hasArrowAtTopLevel;
}

// ========================================================================
// ASI fix
// ========================================================================

/**
 * fixASI - insert semicolon when needed after type erasure
 * @param start - start position of the erased type
 * @param end - end position of the erased type  
 * @param isStatement - true if this is a statement-level erasure (type/interface)
 *                      false if this is an expression-level erasure (as/satisfies)
 */
void TsStrip::fixASI(int start, int end, bool isStatement) {
    // After removing a type declaration, we may need to insert a semicolon
    // to prevent ASI hazards. Example:
    //   if (false) type Foo = string
    //   console.log("Hello");
    // Should become:
    //   if (false) ;
    //   console.log("Hello");
    // Without the semicolon, console.log would become the body of if.
    
    bool needsSemicolon = false;
    
    // For statement-level: check if we're the body of a control flow statement
    // (like if/while/for without braces)
    // In these cases, we ALWAYS need a semicolon to provide an empty statement
    // Example: while (false) interface X { } -> while (false) ;
    // This check is done BEFORE hadLineBreak because control flow body needs semicolon
    // regardless of line breaks
    if (isStatement && start > 0) {
        // Find the token before 'start'
        size_t idx = tokenIndexAtOrAfter(start);
        
        if (idx > 0) {
            const Token& prevTok = m_tokens[idx - 1];
            if (prevTok.kind == SyntaxKind::CloseParenToken) {
                // Check if this ')' belongs to a control flow statement
                // by looking for matching '(' and then the keyword before it
                int parenDepth = 1;
                size_t openParenIdx = idx - 1;
                while (openParenIdx > 0) {
                    openParenIdx--;
                    if (m_tokens[openParenIdx].kind == SyntaxKind::CloseParenToken) {
                        parenDepth++;
                    } else if (m_tokens[openParenIdx].kind == SyntaxKind::OpenParenToken) {
                        parenDepth--;
                        if (parenDepth == 0) {
                            break;
                        }
                    }
                }
                
                if (parenDepth == 0 && openParenIdx > 0) {
                    // Check the token before the open paren
                    const Token& beforeParen = m_tokens[openParenIdx - 1];
                    if (beforeParen.kind == SyntaxKind::IfKeyword ||
                        beforeParen.kind == SyntaxKind::WhileKeyword ||
                        beforeParen.kind == SyntaxKind::ForKeyword ||
                        beforeParen.kind == SyntaxKind::WithKeyword) {
                        needsSemicolon = true;
                    }
                }
            }
        }
    }
    
    // Nothing to terminate at the start of a block or class body. Without this
    // an erased first member (`class C { m(): void\n*[Symbol.iterator]() {} }`)
    // would get a leading `;`, which is legal but changes the output.
    if (isStatement) {
        size_t idx = tokenIndexAtOrAfter(start);
        if (idx > 0 && m_tokens[idx - 1].kind == SyntaxKind::OpenBraceToken) {
            return;
        }
    }

    // If not a control flow body, check hadLineBreak for regular ASI
    if (!needsSemicolon) {
        // Only need semicolon if next token has line break (SWC logic)
        if (!currentToken().hadLineBreak) {
            return;
        }
        
        // Check if the next token could cause ASI problems
        SyntaxKind nextTok = token();
        
        // ASI hazard tokens for expressions: tokens that could change semantics
        // For as/satisfies, only certain tokens are problematic
        
        if (!isStatement) {
            // Expression-level erasure (as/satisfies)
            // Only insert semicolon for truly hazardous tokens
            switch (nextTok) {
                case SyntaxKind::OpenParenToken:    // Could be function call
                case SyntaxKind::OpenBracketToken:  // Could be array subscript
                case SyntaxKind::SlashToken:        // Could be regex (not division)
                case SyntaxKind::NoSubstitutionTemplateLiteral:
                case SyntaxKind::TemplateHead:      // Could be tagged template
                    needsSemicolon = true;
                    break;
                default:
                    // +, - are safe because they just continue the expression
                    needsSemicolon = false;
                    break;
            }
        } else {
            // Statement-level erasure (type/interface declarations)
            // More tokens are problematic here
            switch (nextTok) {
                case SyntaxKind::OpenParenToken:    // Could be function call
                case SyntaxKind::OpenBracketToken:  // Could be array subscript
                case SyntaxKind::SlashToken:        // Could be division (or regex)
                case SyntaxKind::AsteriskToken:     // Could be multiplication
                case SyntaxKind::PlusToken:         // Could be unary +
                case SyntaxKind::MinusToken:        // Could be unary -
                case SyntaxKind::NoSubstitutionTemplateLiteral:
                case SyntaxKind::TemplateHead:      // Could be tagged template
                    needsSemicolon = true;
                    break;
                default:
                    needsSemicolon = false;
                    break;
            }
        }
    }
    
    if (needsSemicolon && start < (int)m_length) {
        int insertPos = start;
        // For expression-level erasure followed by a regex on a new line,
        // place the semicolon at the end of the erased span to preserve spacing.
        if (!isStatement && token() == SyntaxKind::SlashToken && currentToken().hadLineBreak) {
            int candidate = end - 1;
            while (candidate >= start && candidate < (int)m_length) {
                uint8_t ch = m_src[candidate];
                // Skip Unicode line separators (U+2028/U+2029)
                if (candidate - 2 >= 0 && m_src[candidate - 2] == 0xE2 && m_src[candidate - 1] == 0x80
                    && (ch == 0xA8 || ch == 0xA9)) {
                    candidate -= 3;
                    continue;
                }
                if (candidate - 1 >= 0 && m_src[candidate - 1] == 0xE2 && ch == 0x80
                    && candidate + 1 < (int)m_length
                    && (m_src[candidate + 1] == 0xA8 || m_src[candidate + 1] == 0xA9)) {
                    candidate -= 2;
                    continue;
                }
                if (ch == 0xE2 && candidate + 2 < (int)m_length && m_src[candidate + 1] == 0x80
                    && (m_src[candidate + 2] == 0xA8 || m_src[candidate + 2] == 0xA9)) {
                    candidate -= 1;
                    continue;
                }
                if (ch != '\n' && ch != '\r') {
                    insertPos = candidate;
                    break;
                }
                candidate--;
            }
        }

        // SWC logic: check the token before 'start'
        // 1. If there's no token before (first statement), don't insert semicolon
        // 2. If the token before is a semicolon, overwrite it with ';' (to preserve it after replacement)
        // 3. Otherwise, insert semicolon at start
        
        // Find the token that is at or starts before 'start'
        size_t idx = tokenIndexAtOrAfter(start);
        
        // If this is the first token (no token before), skip
        if (idx == 0) {
            return;
        }
        
        // Check if the token before is a semicolon
        // If so, we need to overwrite it with ';' to preserve it after replacement
        // (because the semicolon might be within the replaced range)
        // HOWEVER, if the semicolon is at the END of the erased range (the statement's own semicolon),
        // and there's NO code before the erased range, we should NOT preserve it
        // because it would leave a dangling semicolon at the start of the file.
        if (m_tokens[idx - 1].kind == SyntaxKind::SemicolonToken) {
            int semicolonPos = m_tokens[idx - 1].pos;
            // Only preserve the semicolon if it's NOT the trailing semicolon of an erased statement
            // at the start of the file or after other erased statements
            if (semicolonPos >= start && semicolonPos < end) {
                // Semicolon is within erased range
                // Check if there's any actual code BEFORE the erased range
                bool hasCodeBefore = false;
                for (size_t i = 0; i < idx - 1; i++) {
                    int tokPos = m_tokens[i].pos;
                    int tokEnd = (i + 1 < m_tokens.size()) ? m_tokens[i + 1].pos : m_length;
                    // Only consider tokens that end BEFORE the erased range starts
                    if (tokEnd <= start) {
                        // Check if this token is actual code (not comment/whitespace)
                        SyntaxKind k = m_tokens[i].kind;
                        if (k != SyntaxKind::SingleLineCommentTrivia &&
                            k != SyntaxKind::MultiLineCommentTrivia) {
                            hasCodeBefore = true;
                            break;
                        }
                    }
                }
                if (hasCodeBefore) {
                    addOverwrite(semicolonPos, ';');
                }
                // If no code before, don't preserve the semicolon
                return;
            } else {
                // Semicolon is outside erased range, always preserve
                addOverwrite(semicolonPos, ';');
                return;
            }
        }

        addOverwrite(insertPos, ';');
    }
}

// ========================================================================
// Main entry points
// ========================================================================

void TsStrip::parseSourceFile() {
    pushScope();
    while (!isEOF()) {
        size_t beforeIndex = m_tokenIndex;
        parseStatement();
        // If we didn't advance, force advance to prevent infinite loop
        if (m_tokenIndex == beforeIndex) {
            nextToken();
        }
    }
    popScope();
}

void TsStrip::applyReplacements() {
    // Replacements are now applied inline in addReplacement()
    // Only apply overwrites here (so semicolons aren't erased by inline replacements)
    for (const auto& ow : m_overwrites) {
        if (ow.pos >= 0 && ow.pos < (int)m_length) {
            m_src[ow.pos] = ow.value;
        }
    }
}

void TsStrip::strip() {
    parseSourceFile();
    applyReplacements();
}

StripResult TsStrip::parse() {
    parseSourceFile();
    return StripResult { std::move(m_overwrites) };
}

// Public API
exlib::string strip(const exlib::string& source) {
    // Make a mutable copy
    exlib::string result = source;
    
    Scanner scanner((uint8_t*)result.data(), result.length());
    std::vector<Token> tokens = scanner.scanAllTokens();
    
    TsStrip stripper((uint8_t*)result.data(), result.length(), std::move(tokens));
    stripper.strip();

    // Parameter properties are lowered into the constructor body, which needs an
    // insertion; everything else fits in the buffer.
    if (stripper.hasInsertions()) {
        return stripper.buildResult();
    }
    return result;
}

obj_ptr<Buffer_base> stripToBuffer(const uint8_t* source, size_t length) {
    // The erasing happens in place, so it needs a buffer of its own: callers hand
    // over memory they do not own (the loaders pass the buffer from the isolate's
    // file cache, which every sandbox shares).
    obj_ptr<Buffer> work = new Buffer(source, length);

    Scanner scanner(work->data(), work->length());
    std::vector<Token> tokens = scanner.scanAllTokens();

    TsStrip stripper(work->data(), work->length(), std::move(tokens));
    stripper.strip();

    if (!stripper.hasInsertions()) {
        return work;
    }

    // A parameter property is lowered into `this.x = x;` at the top of the
    // constructor body, which does not fit in the erased buffer: the result is
    // longer than the source, so it goes into a buffer of its own.
    obj_ptr<Buffer> result = new Buffer(nullptr, stripper.resultSize());
    stripper.buildInto(result->data());
    return result;
}

} // namespace ts_strip
} // namespace fibjs
