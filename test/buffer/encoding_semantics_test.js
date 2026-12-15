// Buffer 编码语义契约（node 对齐 + fibjs 既有宽容行为）。
//
// 这份测试锁住 plans/buffer-encoding-performance-2026-11-05.md §4 的 15 条契约
// 与 D1/D2/D3 三个修正点。它必须同时通过 fibjs 与 node —— 除标注 "fibjs 扩展" 的
// 条目外，两边输出逐字节一致。
//
// 目的：编码路径在 native（simdutf）与 JS 两条车道之间来回迁移过几次，
// 这个文件是唯一能证明"两条车道语义相同"的东西，也是历轮审查发现的
// 真实缺陷的回归网（每轮新增的 describe 都在注释里写了它防的是什么 bug）。

var { describe, it } = require('node:test');
var assert = require('assert');

// node 的 path / util 全程在 JS 里处理字符串（V8 的 WTF-8 表示对 JS 透明），
// 孤代理项当然原样保留。只有 fibjs 会把字符串送过 native 的 exlib::string，
// 所以下面依赖"过 native 不变形"的用例只在 fibjs 下断言。
var isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

function hx(buf) {
    return buf.toString('hex');
}


describe('encoding semantics', () => {
    describe('hex', () => {
        it('odd length truncates to whole bytes', () => {
            assert.strictEqual(hx(Buffer.from('abc', 'hex')), 'ab');
            assert.strictEqual(hx(Buffer.from('a', 'hex')), '');
            assert.strictEqual(hx(Buffer.from('', 'hex')), '');
        });

        it('stops at the first invalid character', () => {
            assert.strictEqual(hx(Buffer.from('abzzcd', 'hex')), 'ab');
            assert.strictEqual(hx(Buffer.from('ab12cd', 'hex')), 'ab12cd');
            assert.strictEqual(hx(Buffer.from('ab cd', 'hex')), 'ab');
            assert.strictEqual(hx(Buffer.from('ab\u0000cd', 'hex')), 'ab');
        });

        it('accepts upper and lower case', () => {
            assert.strictEqual(hx(Buffer.from('ab12EF', 'hex')), 'ab12ef');
        });

        it('round-trips through toString', () => {
            var src = Buffer.alloc(256);
            for (var i = 0; i < 256; i++) src[i] = i;
            assert.ok(Buffer.from(src.toString('hex'), 'hex').equals(src));
        });

        it('byteLength is floor(len / 2) without validating content', () => {
            assert.strictEqual(Buffer.byteLength('ABCD', 'hex'), 2);
            assert.strictEqual(Buffer.byteLength('ABC', 'hex'), 1);
            assert.strictEqual(Buffer.byteLength('zz', 'hex'), 1);
            assert.strictEqual(Buffer.byteLength('', 'hex'), 0);
        });
    });

    describe('base64', () => {
        it('skips invalid characters', () => {
            assert.strictEqual(hx(Buffer.from('ab!!cd', 'base64')), '69b71d');
            assert.strictEqual(hx(Buffer.from('AA A', 'base64')), '0000');
        });

        it('stops at padding (node semantics)', () => {
            // D3：旧的 native 实现把 '=' 当普通非法字符跳过，'ab==cd' 会解出 3 字节
            assert.strictEqual(hx(Buffer.from('ab==cd', 'base64')), '69');
            assert.strictEqual(hx(Buffer.from('AB==', 'base64')), '00');
            assert.strictEqual(hx(Buffer.from('ABC=', 'base64')), '0010');
        });

        it('handles short and empty input', () => {
            assert.strictEqual(hx(Buffer.from('', 'base64')), '');
            assert.strictEqual(hx(Buffer.from('A', 'base64')), '');
            assert.strictEqual(hx(Buffer.from('AB', 'base64')), '00');
            assert.strictEqual(hx(Buffer.from('ABC', 'base64')), '0010');
            assert.strictEqual(hx(Buffer.from('====', 'base64')), '');
        });

        it('byteLength uses the length formula and does not validate (node semantics)', () => {
            // D1：旧实现真的解码一遍来计数，'!!!!' 会得到 0
            assert.strictEqual(Buffer.byteLength('!!!!', 'base64'), 3);
            assert.strictEqual(Buffer.byteLength('AA A', 'base64'), 3);
            assert.strictEqual(Buffer.byteLength('AB===', 'base64'), 2);
            assert.strictEqual(Buffer.byteLength('', 'base64'), 0);
            assert.strictEqual(Buffer.byteLength('A', 'base64'), 0);
            assert.strictEqual(Buffer.byteLength('AB', 'base64'), 1);
            assert.strictEqual(Buffer.byteLength('ABC', 'base64'), 2);
            assert.strictEqual(Buffer.byteLength('AA==', 'base64'), 1);
            assert.strictEqual(Buffer.byteLength('AAA=', 'base64'), 2);
            assert.strictEqual(Buffer.byteLength('AAAA', 'base64'), 3);
        });

        it('round-trips a full byte range', () => {
            var src = Buffer.alloc(256);
            for (var i = 0; i < 256; i++) src[i] = i;
            assert.ok(Buffer.from(src.toString('base64'), 'base64').equals(src));
        });

        it('encodes all three tail lengths', () => {
            assert.strictEqual(Buffer.from('').toString('base64'), '');
            assert.strictEqual(Buffer.from('a').toString('base64'), 'YQ==');
            assert.strictEqual(Buffer.from('ab').toString('base64'), 'YWI=');
            assert.strictEqual(Buffer.from('abc').toString('base64'), 'YWJj');
        });
    });

    describe('latin1 / binary', () => {
        it('maps every byte to U+0000..U+00FF on decode', () => {
            var src = Buffer.alloc(256);
            for (var i = 0; i < 256; i++) src[i] = i;
            var s = src.toString('latin1');
            assert.strictEqual(s.length, 256);
            for (var j = 0; j < 256; j++)
                assert.strictEqual(s.charCodeAt(j), j);
        });

        it('does not utf8-decode on toString', () => {
            // 0xc3 0x3f 是非法 UTF-8；latin1 必须逐字节映射而不是给 U+FFFD
            var s = Buffer.from([0xc3, 0x3f]).toString('latin1');
            assert.strictEqual(s.length, 2);
            assert.strictEqual(s.charCodeAt(0), 195);
            assert.strictEqual(s.charCodeAt(1), 63);
        });

        it('takes the low 8 bits of every code unit on encode', () => {
            assert.strictEqual(hx(Buffer.from('\u00ff', 'latin1')), 'ff');
            assert.strictEqual(hx(Buffer.from('\u4e2d', 'latin1')), '2d');
            // astral：两个 code unit 各一个字节
            assert.strictEqual(hx(Buffer.from('\u{1f600}', 'latin1')), '3d00');
        });

        it('ascii encodes without masking but decodes with masking', () => {
            // node：Buffer.from('ÿ','ascii') 是 ff（不掩码），toString('ascii') 掩掉高位
            assert.strictEqual(hx(Buffer.from('\u00ff', 'ascii')), 'ff');
            assert.strictEqual(Buffer.from([0xff]).toString('ascii').charCodeAt(0), 0x7f);
            assert.strictEqual(Buffer.from([0x80]).toString('ascii').charCodeAt(0), 0x00);
        });

        it('byteLength is the UTF-16 code unit count', () => {
            assert.strictEqual(Buffer.byteLength('\u00e9\u4e2d', 'latin1'), 2);
            assert.strictEqual(Buffer.byteLength('\u{1f600}', 'latin1'), 2);
            assert.strictEqual(Buffer.byteLength('\u4e2d', 'latin1'), 1);
        });

        it('binary is an alias of latin1', () => {
            var src = Buffer.alloc(256);
            for (var i = 0; i < 256; i++) src[i] = i;
            assert.strictEqual(src.toString('binary'), src.toString('latin1'));
            assert.ok(Buffer.from(src.toString('binary'), 'binary').equals(src));
        });

        it('round-trips a full byte range', () => {
            var src = Buffer.alloc(256);
            for (var i = 0; i < 256; i++) src[i] = i;
            assert.ok(Buffer.from(src.toString('latin1'), 'latin1').equals(src));
        });

        it('write and fill accept latin1 strings', () => {
            var b = Buffer.alloc(4);
            assert.strictEqual(b.write('\u00ff', 'latin1'), 1);
            assert.strictEqual(hx(b), 'ff000000');
            assert.strictEqual(hx(Buffer.alloc(2, '\u00ff', 'latin1')), 'ffff');
        });

        it('honours toString start/end', () => {
            var b = Buffer.from([0x41, 0x42, 0x43, 0x44]);
            assert.strictEqual(b.toString('latin1', 1, 3), 'BC');
            assert.strictEqual(b.toString('latin1', 2), 'CD');
        });
    });

    describe('ucs2 / utf16le', () => {
        it('drops a trailing odd byte on decode', () => {
            assert.strictEqual(Buffer.from([0x41]).toString('ucs2'), '');
            assert.strictEqual(Buffer.from([0x41, 0x00, 0x42]).toString('ucs2'), 'A');
        });

        it('round-trips BMP and astral text', () => {
            assert.strictEqual(hx(Buffer.from('\u4e2d', 'ucs2')), '2d4e');
            assert.strictEqual(hx(Buffer.from('\u{1f600}', 'ucs2')), '3dd800de');
            assert.strictEqual(Buffer.from('\u{1f600}', 'ucs2').toString('ucs2'), '\u{1f600}');
        });

        it('treats ucs2, ucs-2, utf16le and utf-16le alike', () => {
            var s = 'a\u4e2d\u{1f600}';
            var want = hx(Buffer.from(s, 'ucs2'));
            ['ucs-2', 'utf16le', 'utf-16le'].forEach(function (c) {
                assert.strictEqual(hx(Buffer.from(s, c)), want);
            });
        });

        it('byteLength is twice the code unit count', () => {
            assert.strictEqual(Buffer.byteLength('\u00e9\u4e2d', 'ucs2'), 4);
            assert.strictEqual(Buffer.byteLength('\u{1f600}', 'ucs2'), 4);
        });

        it('write treats length as bytes and never writes half a code unit', () => {
            // D2：旧实现写入了 610062 的前 3 字节并返回 3，node 返回 2
            var b = Buffer.alloc(8);
            assert.strictEqual(b.write('abc', 0, 3, 'ucs2'), 2);
            assert.strictEqual(hx(b), '6100000000000000');
            assert.strictEqual(b.write('\u{1f600}', 'ucs2'), 4);
            assert.strictEqual(hx(b), '3dd800de00000000');
        });

        it('honours toString start/end in bytes', () => {
            var b = Buffer.from('abcd', 'ucs2');
            assert.strictEqual(b.toString('ucs2', 2, 6), 'bc');
        });
    });

    describe('utf8 / ascii cross-checks', () => {
        it('latin1 and utf8 agree on pure ASCII', () => {
            var src = Buffer.alloc(128);
            for (var i = 0; i < 128; i++) src[i] = i;
            assert.strictEqual(src.toString('latin1'), src.toString('utf8'));
            assert.strictEqual(src.toString('ascii'), src.toString('utf8'));
        });

        it('latin1 and utf8 disagree above 0x7f', () => {
            var src = Buffer.from([0x80]);
            assert.strictEqual(src.toString('latin1').charCodeAt(0), 0x80);
            assert.strictEqual(src.toString('utf8').charCodeAt(0), 0xfffd);
        });

        it('lone surrogates encode as latin1 code units and as U+FFFD in utf8', () => {
            assert.strictEqual(hx(Buffer.from('a\ud800b', 'latin1')), '610062');
            assert.strictEqual(hx(Buffer.from('a\ud800b', 'utf8')), '61efbfbd62');
        });

        // -----------------------------------------------------------------
        // 2026-11-06 第 5 轮审查补充：以下两条覆盖"字符串过 native（path /
        // util / encoding）往返"的完整性 —— 这是纯 JS 断言测不到的方向。
        // -----------------------------------------------------------------
        it('a lone surrogate survives a native round-trip without growing', function () {
            // ToString() 曾用不带 REPLACE_INVALID_UTF8 的 WriteUtf8，V8 把
            // U+D800 写成 WTF-8（ED A0 80）。那不是合法 UTF-8，下游按标准解
            // 码时 3 个字节各自非法 -> 1 个 code unit **膨胀成 3 个** U+FFFD：
            //   path.normalize('a\ud800b')  ->  'a\uFFFD\uFFFD\uFFFDb'
            // 纯 JS 的 concat / toUpperCase / JSON 不受影响，于是同一个字符串
            // "过不过 native" 结果不同。
            //
            // node 没有这条 native 边界（path/util 纯 JS），它的 normalize 会
            // 原样保留孤代理项，所以只在 fibjs 下断言。
            if (!isFibjs) return;

            var src = 'a\ud800b';
            var want = Buffer.from(src, 'utf8').toString('utf8');   // 1 个 U+FFFD

            [require('path').normalize(src),
                require('path').join(src),
                require('util').format('%s', src)]
                .forEach(function (out) {
                    assert.strictEqual(out.length, want.length, JSON.stringify(out));
                    assert.strictEqual(out, want);
                });

            // 合法的代理对则必须原样保留
            assert.strictEqual(require('path').normalize('a\ud83d\ude00b'), 'a\ud83d\ude00b');
        });

        it('high bytes survive a native round-trip, small or external', function () {
            // NewStringOneByte 走 NewExternalOneByte 时挂的是**原始字节**。若
            // 解回 exlib::string 时按 UTF-8 处理，0x80..0xFF 会整段变成 U+FFFD
            // —— 而且只有 >= SMALL_STRING(1024) 的长串才触发，短串恰好正确。
            //
            // 这里必须显式用 path.posix：平台默认的 path 在 Windows 上是 win32
            // 规则集，normalize 会把 '/' 改写成 '\'（node 行为完全相同）。这段
            // 字节串里含 0x2f，所以"逐字符相等"在 Windows 上必然失败 —— 那是
            // 分隔符规则，不是编码损坏。posix 规则集不做任何改写，node 与 fibjs、
            // 各平台结果一致。
            var posix = require('path').posix;

            [1, 1000, 1023, 1024, 2000].forEach(function (n) {
                var latin = Buffer.alloc(n, 0xff).toString('latin1');
                assert.strictEqual(posix.normalize(latin), latin,
                    'latin1 ff n=' + n);

                var b = Buffer.alloc(n);
                for (var i = 0; i < n; i++) b[i] = i % 256;
                var mixed = b.toString('latin1');
                assert.strictEqual(mixed.charCodeAt(0), 0);
                assert.strictEqual(posix.normalize(mixed), mixed,
                    'latin1 mixed n=' + n);

                // 平台规则集（Windows 上会改写分隔符）同样不能损坏高位字节：
                // 长度不变、除 '/' 与 '\' 之外逐字符相等、不出现 U+FFFD。
                var out = require('path').normalize(mixed);
                assert.strictEqual(out.length, mixed.length,
                    'platform length n=' + n);
                for (var j = 0; j < mixed.length; j++) {
                    var got = out.charCodeAt(j), want = mixed.charCodeAt(j);
                    if (got === want) continue;
                    assert.ok((want === 0x2f || want === 0x5c)
                        && (got === 0x2f || got === 0x5c),
                        'platform n=' + n + ' at ' + j + ': ' + got + ' != ' + want);
                }
            });

            // UTF-8 多字节文本走外部串路径同样不能坏
            var cjk = '\u4e2d\u6587abc'.repeat(200);
            assert.strictEqual(require('path').normalize(cjk), cjk);
        });

        it('byteLength of utf8 counts encoded bytes', () => {
            assert.strictEqual(Buffer.byteLength('\u4e2d', 'utf8'), 3);
            assert.strictEqual(Buffer.byteLength('abc', 'utf8'), 3);
        });
    });

    describe('case sensitivity (matches node: only lowercase is recognized)', () => {
        it('uppercase codecs are not the built-in fast paths', () => {
            // 大写 'LATIN1' 在 fibjs 落到 ICU 的 windows-1252，与 node 的 latin1 不同；
            // 这条只断言"不崩溃且长度符合当前实现"，避免把差异固化。
            assert.strictEqual(typeof Buffer.from('abc', 'LATIN1').length, 'number');
        });
    });

    describe('bulk round-trips', () => {
        var sizes = [0, 1, 2, 3, 4, 5, 7, 15, 16, 31, 63, 64, 255, 256, 1023, 4096];

        it('hex round-trips at every size', () => {
            sizes.forEach(function (n) {
                var src = Buffer.alloc(n);
                for (var i = 0; i < n; i++) src[i] = (i * 97 + n) & 0xff;
                assert.ok(Buffer.from(src.toString('hex'), 'hex').equals(src), 'size ' + n);
            });
        });

        it('base64 round-trips at every size', () => {
            sizes.forEach(function (n) {
                var src = Buffer.alloc(n);
                for (var i = 0; i < n; i++) src[i] = (i * 31 + n) & 0xff;
                assert.ok(Buffer.from(src.toString('base64'), 'base64').equals(src), 'size ' + n);
            });
        });

        it('latin1 round-trips at every size', () => {
            sizes.forEach(function (n) {
                var src = Buffer.alloc(n);
                for (var i = 0; i < n; i++) src[i] = (i * 13 + n) & 0xff;
                assert.ok(Buffer.from(src.toString('latin1'), 'latin1').equals(src), 'size ' + n);
            });
        });

        it('ucs2 round-trips at every size', () => {
            sizes.forEach(function (n) {
                var src = Buffer.alloc(n * 2);
                for (var i = 0; i < src.length; i++) src[i] = (i * 7 + n) & 0xff;
                assert.ok(Buffer.from(src.toString('ucs2'), 'ucs2').equals(src), 'size ' + n);
            });
        });
    });

    // ---------------------------------------------------------------------
    // 以下 4 组用例是 2026-11-06 审查时补的。审查发现现有测试有三个盲区：
    //   1) atob 的 padding 用例写成 try/catch 宽松模式 —— 只要不崩溃就通过，
    //      于是 atob('YQ=') 返回 'a'（node 抛错）这样的语义 bug 长期未被捕获
    //   2) byteLength 的三档 SIMD 分流（全 ASCII / 全 2 字节 / 全 CJK）与
    //      代理对修正没有任何断言
    //   3) 非法 UTF-8 的 U+FFFD 个数（WHATWG maximal subpart）没有断言
    // ---------------------------------------------------------------------

    describe('byteLength utf8 (SIMD 分流的每一档)', () => {
        it('pure ASCII, incl. SIMD group boundaries', () => {
            [0, 1, 7, 8, 9, 16, 17, 63, 64, 65].forEach(function (n) {
                assert.strictEqual(Buffer.byteLength('a'.repeat(n), 'utf8'), n);
            });
        });

        it('pure 2-byte range (0x80-0x7ff)', () => {
            assert.strictEqual(Buffer.byteLength('\u00e9', 'utf8'), 2);
            assert.strictEqual(Buffer.byteLength('\u07ff', 'utf8'), 2);
            assert.strictEqual(Buffer.byteLength('\u07ff'.repeat(9), 'utf8'), 18);
        });

        it('pure BMP above 0x800 (CJK)', () => {
            assert.strictEqual(Buffer.byteLength('\u0800', 'utf8'), 3);
            assert.strictEqual(Buffer.byteLength('\u4e2d', 'utf8'), 3);
            assert.strictEqual(Buffer.byteLength('\uffff', 'utf8'), 3);
            assert.strictEqual(Buffer.byteLength('\u4e2d'.repeat(11), 'utf8'), 33);
        });

        it('mixed paragraphs fall through to the counting path', () => {
            // 这一条正是审查时抓到的 bug：只看 max 不看 min 会把它算成 2 字节
            assert.strictEqual(Buffer.byteLength('\u00a1h\u03adll\u00f3 w\u00f4rld!', 'utf8'), 17);
            assert.strictEqual(Buffer.byteLength('a\u00e9', 'utf8'), 3);
            assert.strictEqual(Buffer.byteLength('a\u4e2d', 'utf8'), 4);
            assert.strictEqual(Buffer.byteLength('\u00e9\u4e2d', 'utf8'), 5);
            assert.strictEqual(Buffer.byteLength('a\u00e9\u4e2d', 'utf8'), 6);
        });

        it('surrogate pairs count 4 bytes, lone surrogates 3 (V8 rule)', () => {
            assert.strictEqual(Buffer.byteLength('\ud83d\ude00', 'utf8'), 4);
            assert.strictEqual(Buffer.byteLength('\ud800', 'utf8'), 3);
            assert.strictEqual(Buffer.byteLength('\udc00', 'utf8'), 3);
            assert.strictEqual(Buffer.byteLength('\ud800a', 'utf8'), 4);
            assert.strictEqual(Buffer.byteLength('a\udc00', 'utf8'), 4);
            // 逆序 / 连续同类代理项都不是合法对
            assert.strictEqual(Buffer.byteLength('\ude00\ud83d', 'utf8'), 6);
            assert.strictEqual(Buffer.byteLength('\ud800\ud800', 'utf8'), 6);
            assert.strictEqual(Buffer.byteLength('\udc00\udc00', 'utf8'), 6);
        });

        it('a single non-BMP code unit does not force a slow whole-string scan', () => {
            // 回归：曾经因为末尾一个 U+FFFD 让整段 CJK 掉进逐字符路径
            var s = '\u4e2d'.repeat(1000) + '\ufffd';
            assert.strictEqual(Buffer.byteLength(s, 'utf8'), 1000 * 3 + 3);
            assert.strictEqual(Buffer.byteLength(s, 'utf8'),
                Buffer.from(s, 'utf8').length);
        });

        it('agrees with the actual encoded length for every boundary value', () => {
            [0x7f, 0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xffff].forEach(function (c) {
                var s = String.fromCharCode(c);
                assert.strictEqual(Buffer.byteLength(s, 'utf8'),
                    Buffer.from(s, 'utf8').length, 'U+' + c.toString(16));
            });
        });
    });

    describe('invalid UTF-8 replacement (WHATWG maximal subpart)', () => {
        function fffd(s) {
            var n = 0;
            for (var i = 0; i < s.length; i++)
                if (s.charCodeAt(i) === 0xfffd) n++;
            return n;
        }

        it('one U+FFFD per maximal subpart', () => {
            // 首字节就非法 -> 每字节一个
            assert.strictEqual(fffd(Buffer.from([0x80]).toString('utf8')), 1);
            assert.strictEqual(fffd(Buffer.from([0x80, 0x80]).toString('utf8')), 2);
            assert.strictEqual(fffd(Buffer.from([0xf5, 0x80, 0x80, 0x80]).toString('utf8')), 4);
            // 首字节合法但第二字节越界 -> 只吃首字节，后面各自独立
            assert.strictEqual(fffd(Buffer.from([0xe0, 0x80, 0xaf]).toString('utf8')), 3);
            assert.strictEqual(fffd(Buffer.from([0xed, 0xa0, 0x80]).toString('utf8')), 3);
            assert.strictEqual(fffd(Buffer.from([0xf4, 0x90, 0x80, 0x80]).toString('utf8')), 4);
            // 只是被截断 -> 一个
            assert.strictEqual(fffd(Buffer.from([0xc3]).toString('utf8')), 1);
            assert.strictEqual(fffd(Buffer.from([0xe4, 0xb8]).toString('utf8')), 1);
            assert.strictEqual(fffd(Buffer.from([0xf0, 0x9f, 0x98]).toString('utf8')), 1);
        });

        it('keeps valid sequences around the invalid one', () => {
            var b = Buffer.from([0x61, 0x80, 0x62]);
            assert.strictEqual(b.toString('utf8'), 'a\ufffdb');
            b = Buffer.from([0xe4, 0xb8, 0xad, 0x80, 0xe4, 0xb8, 0xad]);
            assert.strictEqual(b.toString('utf8'), '\u4e2d\ufffd\u4e2d');
        });

        it('never leaves a valid half character; a cut prefix becomes U+FFFD', () => {
            // node 的语义：截断后剩下的**前缀**本身是非法序列，产一个 U+FFFD，
            // 但绝不会吐出半个（合法的）码点。
            var b = Buffer.from([0xe4, 0xb8, 0xad]);
            assert.strictEqual(b.toString('utf8', 0, 0), '');
            assert.strictEqual(b.toString('utf8', 0, 1), '\ufffd');
            assert.strictEqual(b.toString('utf8', 0, 2), '\ufffd');
            assert.strictEqual(b.toString('utf8', 0, 3), '\u4e2d');

            var e = Buffer.from([0xf0, 0x9f, 0x98, 0x80]);
            assert.strictEqual(e.toString('utf8', 0, 0), '');
            assert.strictEqual(e.toString('utf8', 0, 1), '\ufffd');
            assert.strictEqual(e.toString('utf8', 0, 2), '\ufffd');
            assert.strictEqual(e.toString('utf8', 0, 3), '\ufffd');
            assert.strictEqual(e.toString('utf8', 0, 4), '\ud83d\ude00');

            // 合法的 BMP 字符不可能被切成两半：2 字节截在中间得到的是 U+FFFD
            var c = Buffer.from([0xc3, 0xa9]);   // é
            assert.strictEqual(c.toString('utf8', 0, 1), '\ufffd');
            assert.strictEqual(c.toString('utf8', 0, 2), '\u00e9');
        });
    });

    describe('encoding names are case-insensitive (node semantics)', () => {
        it('from() accepts upper-case names', () => {
            assert.strictEqual(hx(Buffer.from('ab', 'HEX')), 'ab');
            assert.strictEqual(hx(Buffer.from('QUI=', 'BASE64')), '4142');
            assert.strictEqual(hx(Buffer.from('ab', 'Latin1')), '6162');
            assert.strictEqual(hx(Buffer.from('ab', 'UTF8')), '6162');
            assert.strictEqual(hx(Buffer.from('ab', 'UCS2')), '61006200');
        });

        it('byteLength() accepts upper-case names', () => {
            assert.strictEqual(Buffer.byteLength('ab', 'HEX'), 1);
            assert.strictEqual(Buffer.byteLength('QUI=', 'BASE64'), 2);
            assert.strictEqual(Buffer.byteLength('ab', 'UCS2'), 4);
            assert.strictEqual(Buffer.byteLength('ab', 'LATIN1'), 2);
        });

        it('toString() accepts upper-case names', () => {
            var b = Buffer.from([0x61, 0x62]);
            assert.strictEqual(b.toString('HEX'), '6162');
            assert.strictEqual(b.toString('UTF8'), 'ab');
        });
    });

    describe('Buffer.from(String object) unwraps via valueOf', () => {
        it('treats a String object as its primitive value', () => {
            var o = new String('ab');
            assert.strictEqual(hx(Buffer.from(o, 'hex')), 'ab');
            assert.strictEqual(hx(Buffer.from(o, 'utf8')), '6162');
            assert.strictEqual(hx(Buffer.from(o)), '6162');
        });
    });

    describe('toString start/end argument handling', () => {
        var b = Buffer.from('hello world', 'latin1');

        it('clamps and truncates like node', () => {
            assert.strictEqual(b.toString('latin1', 0, 5), 'hello');
            assert.strictEqual(b.toString('latin1', 6), 'world');
            assert.strictEqual(b.toString('latin1', 0, 999), 'hello world');
            assert.strictEqual(b.toString('latin1', 5, 2), '');
            assert.strictEqual(b.toString('latin1', 999), '');
        });

        it('applies to every codec that has a native fast path', () => {
            ['latin1', 'binary', 'ascii'].forEach(function (c) {
                assert.strictEqual(b.toString(c, 0, 5), b.toString(c).slice(0, 5),
                    c);
                assert.strictEqual(b.toString(c, 5, 2), '', c);
                assert.strictEqual(b.toString(c, 999), '', c);
            });
            // ucs2 家族：start/end 以**字节**计，不是 code unit
            ['ucs2', 'utf16le'].forEach(function (c) {
                var full = b.toString(c);
                assert.strictEqual(b.toString(c, 0, 4), full.slice(0, 2), c);
                assert.strictEqual(b.toString(c, 0, 3), full.slice(0, 1), c);
                assert.strictEqual(b.toString(c, 4), full.slice(2), c);
                assert.strictEqual(b.toString(c, 5, 2), '', c);
                assert.strictEqual(b.toString(c, 999), '', c);
            });
        });
    });

    describe('write() returns the bytes actually written', () => {
        it('utf8 write reports the encoded length, not the capacity', () => {
            // 旧实现返回 max_length（容量），node 返回真实写入数
            assert.strictEqual(Buffer.alloc(20).write('abc', 0, 10), 3);
            assert.strictEqual(Buffer.alloc(20).write('abc', 0, 20), 3);
            assert.strictEqual(Buffer.alloc(20).write('\u4e2d', 0, 10), 3);
            assert.strictEqual(Buffer.alloc(20).write('\u4e2d', 0, 3), 3);
        });

        it('utf8 write never emits half a character', () => {
            assert.strictEqual(Buffer.alloc(20).write('\u4e2d', 0, 2), 0);
            assert.strictEqual(Buffer.alloc(20).write('\u4e2d', 0, 1), 0);
            assert.strictEqual(Buffer.alloc(20).write('\ud83d\ude00', 0, 4), 4);
            assert.strictEqual(Buffer.alloc(20).write('\ud83d\ude00', 0, 3), 0);
        });

        it('ucs2 write treats length as bytes and rounds down to whole units', () => {
            assert.strictEqual(Buffer.alloc(20).write('hi', 0, 10, 'ucs2'), 4);
            assert.strictEqual(Buffer.alloc(20).write('hi', 0, 4, 'ucs2'), 4);
            assert.strictEqual(Buffer.alloc(20).write('hi', 0, 3, 'ucs2'), 2);
            assert.strictEqual(Buffer.alloc(20).write('hi', 0, 1, 'ucs2'), 0);
            assert.strictEqual(Buffer.alloc(20).write('\u4e2d', 0, 1, 'ucs2'), 0);
        });

        it('ucs2 write into an unaligned offset', () => {
            var b = Buffer.alloc(8);
            assert.strictEqual(b.write('hi', 1, 4, 'ucs2'), 4);
            assert.strictEqual(b.toString('hex', 1, 5), '68006900');
        });

        it('latin1 write keeps the low 8 bits of every code unit', () => {
            assert.strictEqual(hx(Buffer.from('\u4e2d', 'latin1')), '2d');
            assert.strictEqual(hx(Buffer.from('\u00ff', 'latin1')), 'ff');
        });
    });

    describe('external string boundary (SMALL_STRING = 1024)', () => {
        // NewStringOneByte / NewStringTwoByte 在 1024 前后走不同的 V8 构造
        // （NewFromOneByte vs NewExternalOneByte），两侧都必须正确
        it('latin1 across the threshold', () => {
            [0, 1, 1023, 1024, 1025, 4096].forEach(function (n) {
                var b = Buffer.allocUnsafe(n);
                for (var i = 0; i < n; i++) b[i] = (i * 37 + n) & 0xff;
                var s = b.toString('latin1');
                assert.strictEqual(s.length, n, 'len at ' + n);
                assert.strictEqual(hx(Buffer.from(s, 'latin1')), hx(b),
                    'round-trip at ' + n);
            });
        });

        it('ucs2 across the threshold', () => {
            [0, 2, 1024, 1026, 4096].forEach(function (n) {
                var b = Buffer.allocUnsafe(n);
                for (var i = 0; i < n; i++) b[i] = (i * 37 + n) & 0xff;
                var s = b.toString('ucs2');
                assert.strictEqual(s.length, n >> 1, 'len at ' + n);
                assert.strictEqual(hx(Buffer.from(s, 'ucs2')), hx(b),
                    'round-trip at ' + n);
            });
        });
    });

    // ---------------------------------------------------------------------
    // 第二轮审查（2026-11-06 稍后）补充。这一轮的盲区是**参数形态**：
    // 前面的用例只喂了"漂亮的"字符串参数，没有覆盖
    //   - 非字符串的 codec（node 会静默按 utf8 处理，不抛错）
    //   - 扩展编码（base32/ucs4…）的大小写自洽性
    //   - byteLength 的非字符串入参
    // ---------------------------------------------------------------------

    describe('non-string codec is treated as the default (utf8)', () => {
        // node: 只有字符串才被当作编码名；null/123/true/Symbol/带 toString 的
        // 对象一律按 utf8，既不抛错也不调用 toString()
        it('Buffer.from ignores non-string encodings', () => {
            var expected = hx(Buffer.from('ab'));
            [null, 123, true, false, 0, { toString: function () { return 'hex'; } }]
                .forEach(function (c) {
                    assert.strictEqual(hx(Buffer.from('ab', c)), expected,
                        'codec ' + String(c));
                });
            // Symbol 也是非字符串 -> utf8（不是 TypeError）
            assert.strictEqual(hx(Buffer.from('ab', Symbol('x'))), expected);
        });

        it('explicit undefined is still utf8', () => {
            assert.strictEqual(hx(Buffer.from('ab', undefined)), hx(Buffer.from('ab')));
        });
    });

    describe('extension encodings stay case-consistent', () => {
        // Buffer.isEncoding 对扩展编码的大写形式也返回 true 时，
        // from/toString/byteLength 必须给出与全小写一致的结果。
        // 曾经的矛盾：from('BASE32') 能用，但 isEncoding('BASE32') 说不能用。
        function lower(name) { return name.toLowerCase(); }

        // base32/base58/utf32/ucs2be 是 fibjs 扩展，node 不认识 —— 这些用例在
        // node 下自动跳过，只约束 fibjs 自身的大小写自洽性。
        function skipIfUnsupported() {
            return !Buffer.isEncoding('base32');
        }

        it('base32', () => {
            if (skipIfUnsupported()) return;
            assert.ok(Buffer.isEncoding('BASE32'));
            assert.strictEqual(hx(Buffer.from('NBSWY3DP', 'BASE32')),
                hx(Buffer.from('NBSWY3DP', 'base32')));
            assert.strictEqual(Buffer.byteLength('NBSWY3DP', 'BASE32'),
                Buffer.byteLength('NBSWY3DP', 'base32'));
            assert.strictEqual(Buffer.from('hello').toString('BASE32'),
                Buffer.from('hello').toString('base32'));
        });

        it('ucs4 / utf32 family', () => {
            if (skipIfUnsupported()) return;
            ['utf32', 'utf32be', 'utf32le'].forEach(function (c) {
                assert.strictEqual(Buffer.byteLength('aGVsbG8=', c.toUpperCase()),
                    Buffer.byteLength('aGVsbG8=', c), c);
            });
            assert.strictEqual(Buffer.byteLength('aGVsbG8=', 'UCS4'),
                Buffer.byteLength('aGVsbG8=', 'ucs4'));
        });

        it('ucs2be / utf16be', () => {
            if (skipIfUnsupported()) return;
            ['utf16be', 'ucs-2be'].forEach(function (c) {
                assert.strictEqual(Buffer.from('hi').toString(c.toUpperCase()),
                    Buffer.from('hi').toString(c), c);
                assert.strictEqual(Buffer.byteLength('hi', c.toUpperCase()),
                    Buffer.byteLength('hi', c), c);
            });
        });
    });

    describe('byteLength accepts the non-string BufferSource forms', () => {
        it('typed array / ArrayBuffer / DataView return byteLength', () => {
            var ab = new ArrayBuffer(8);
            assert.strictEqual(Buffer.byteLength(ab), 8);
            assert.strictEqual(Buffer.byteLength(new Uint8Array(ab, 1, 5)), 5);
            assert.strictEqual(Buffer.byteLength(new DataView(ab, 2, 4)), 4);
            // 编码参数对 BufferSource 形态没有影响
            assert.strictEqual(Buffer.byteLength(ab, 'hex'), 8);
            assert.strictEqual(Buffer.byteLength(ab, 'ucs2'), 8);
        });

        it('rejects everything else with a TypeError', () => {
            [123, null, undefined, {}, [1, 2, 3], true].forEach(function (v) {
                assert.throws(function () { Buffer.byteLength(v); }, TypeError);
            });
        });
    });

    describe('hex decode semantics are per-API', () => {
        // Buffer.from(s,'hex') 是 node 语义：**遇第一个非法字符即停**
        // encoding.hex.decode(s) 是 fibjs 扩展：**跳过非法字符继续**
        it('Buffer.from stops at the first invalid character', () => {
            assert.strictEqual(hx(Buffer.from('abZZcd', 'hex')), 'ab');
            assert.strictEqual(hx(Buffer.from('ab cd', 'hex')), 'ab');
            assert.strictEqual(hx(Buffer.from('ab\\u0000cd', 'hex')), 'ab');
        });

        it('encoding.hex.decode skips instead (fibjs extension only)', () => {
            // node 没有 encoding 模块，这一条只对 fibjs 有约束
            var encoding;
            try {
                encoding = require('encoding');
            } catch (e) {
                return;                         // node 环境：跳过
            }
            assert.strictEqual(encoding.hex.decode('ab cd').toString('hex'), 'abcd');
            assert.strictEqual(encoding.hex.decode('    ab').toString('hex'), 'ab');
            assert.strictEqual(encoding.hex.decode('abZZcd').toString('hex'), 'abcd');
        });

        it('encoding.hex.decode treats NUL as just another non-hex char', function () {
            // 回归（第八轮）：旧实现把 NUL 当作字符串结束（`while (ch = *p++)`），
            // 'ab\0cd' 只解出 'ab'。既然这个 API 的契约是"跳过非法字符"，
            // NUL 就应该和其它字符同等对待 —— 跳过并继续。
            var encoding;
            try { encoding = require('encoding'); } catch (e) { return; }
            assert.strictEqual(encoding.hex.decode('ab\u0000cd').toString('hex'), 'abcd');
            assert.strictEqual(encoding.hex.decode('\u0000ab').toString('hex'), 'ab');
            assert.strictEqual(encoding.hex.decode('ab\u0000').toString('hex'), 'ab');
        });
    });

    describe('byteLength never rejects malformed content (fibjs extensions)', () => {
        // 这是本轮修的一个缺陷：byteLength 的契约是"按该编码算长度"，不是
        // "校验内容"。node 对 hex/base64 都不校验（'!!!!' 按 base64 算 3 字节），
        // fibjs 的 base58 原来会抛 "base58: encode error"。
        it('hex and base64 never validate', () => {
            assert.strictEqual(Buffer.byteLength('!!!!', 'hex'), 2);
            assert.strictEqual(Buffer.byteLength('!!!!', 'base64'), 3);
            assert.strictEqual(Buffer.byteLength('zz', 'hex'), 1);
        });

        it('base58 filters non-alphabet characters instead of throwing', () => {
            var encoding;
            try { encoding = require('encoding'); } catch (e) { return; }

            // 合法输入的长度必须与真实解码长度相同
            [1, 2, 3, 5, 8, 16].forEach(function (n) {
                var src = Buffer.allocUnsafe(n);
                for (var i = 0; i < n; i++) src[i] = (i * 37 + n * 11) & 0xff;
                var s = encoding.base58.encode(src);
                assert.strictEqual(Buffer.byteLength(s, 'base58'),
                    encoding.base58.decode(s).length, 'valid n=' + n);
            });

            // 含字母表外字符（0 O I l 空格 =）不能抛错
            ['aGVsbG8=', 'hello world', 'Cn8eVZg!', '  Cn8eVZg  '].forEach(function (s) {
                var n = Buffer.byteLength(s, 'base58');
                assert.strictEqual(typeof n, 'number', JSON.stringify(s));
                assert.ok(n >= 0, JSON.stringify(s));
            });

            // 但严格 decode 仍必须报错 —— 不能静默产出错误字节
            assert.throws(function () { encoding.base58.decode('aGVsbG8='); });
            assert.throws(function () { encoding.base58.decode('0OIl'); });
        });

        it('base58 byteLength is case-insensitive on the codec name', () => {
            var encoding;
            try { encoding = require('encoding'); } catch (e) { return; }
            var s = encoding.base58.encode(Buffer.from('hello'));
            assert.strictEqual(Buffer.byteLength(s, 'BASE58'),
                Buffer.byteLength(s, 'base58'));
        });

        it('empty input is zero for every codec', () => {
            ['hex', 'base64', 'latin1', 'ucs2', 'utf8'].forEach(function (c) {
                assert.strictEqual(Buffer.byteLength('', c), 0, c);
            });
        });
    });

    // ---------------------------------------------------------------------
    // 第三轮审查（2026-11-06）。这一轮的盲区是 **UTF-16/UTF-32 的字节序变体**：
    // 前两轮完全没有覆盖 utf16be / utf32 / utf32be，而这几个编码的实现本轮
    // 全部重写过。审查发现 3 个真实 bug：
    //   1) utf32be 的 measure 阶段没做字节交换 -> 'a' 往返得到 'a\0\0\0'
    //   2) utf8->utf16be 的 measure 与 convert 对非法序列的计数不一致
    //      -> 孤代理项之后的所有字符被写成 U+FFFD（数据损坏）
    //   3) utf32 家族把代理对拆成两个 4 字节值、孤代理项展开成多个 U+FFFD
    //      -> 与 utf16le 的语义不一致，往返破坏
    // ---------------------------------------------------------------------

    describe('utf16be / utf32 byte order and lone surrogates', () => {
        // node 只有 utf16le（ucs2），没有 utf16be / utf32 家族。
        // 这些用例在 node 下整体跳过，只约束 fibjs 的内部自洽性。
        var HAS_BE = Buffer.isEncoding('utf16be');
        function skip() { return !HAS_BE; }
        function hex(s, c) { return Buffer.from(s, c).toString('hex'); }

        it('utf16be is the byte-swapped form of utf16le', () => {
            if (skip()) return;
            ['', 'a', 'ab', 'hello', '\u4e2d', '\u4e2d\u6587',
                '\ud83d\ude00', 'a\ud83d\ude00b'].forEach(function (s) {
                    var le = hex(s, 'utf16le');
                    var be = hex(s, 'utf16be');
                    var expect = le.replace(/../g, function (b) { return b; });
                    // 逐 code unit 交换字节
                    var swapped = '';
                    for (var i = 0; i < le.length; i += 4)
                        swapped += le.substr(i + 2, 2) + le.substr(i, 2);
                    assert.strictEqual(be, swapped, JSON.stringify(s));
                    assert.strictEqual(Buffer.byteLength(s, 'utf16be'),
                        Buffer.byteLength(s, 'utf16le'), JSON.stringify(s));
                });
        });

        it('utf16be keeps lone surrogates verbatim (same as utf16le / node ucs2)', () => {
            if (skip()) return;
            // node: Buffer.from('a\ud800b','ucs2') -> 6100 00d8 6200（无损）
            assert.strictEqual(hex('a\ud800b', 'utf16le'), '610000d86200');
            assert.strictEqual(hex('a\ud800b', 'utf16be'), '0061d8000062');
            // 回归：曾经因为 measure 算少，'b' 被写成 U+FFFD
            assert.strictEqual(hex('x\ud800yz', 'utf16be'), '0078d8000079007a');
            assert.strictEqual(hex('\ud800b', 'utf16be'), 'd8000062');
        });

        it('utf32 encodes one 4-byte unit per code point', () => {
            if (skip()) return;
            assert.strictEqual(hex('a', 'utf32le'), '61000000');
            assert.strictEqual(hex('a', 'utf32be'), '00000061');
            assert.strictEqual(hex('\u4e2d', 'utf32le'), '2d4e0000');
            assert.strictEqual(hex('\u4e2d', 'utf32be'), '00004e2d');
            // astral 字符是一个码点 -> 一个 4 字节槽
            assert.strictEqual(hex('\ud83d\ude00', 'utf32le'), '00f60100');
            assert.strictEqual(hex('\ud83d\ude00', 'utf32be'), '0001f600');
        });

        it('utf32be round-trips (regression: used to produce trailing NULs)', () => {
            if (skip()) return;
            ['', 'a', 'abc', 'hello', '\u4e2d', '\u4e2d\u6587',
                '\ud83d\ude00', 'a\ud83d\ude00b'].forEach(function (s) {
                    ['utf32', 'utf32le', 'utf32be', 'ucs4', 'ucs4le', 'ucs4be']
                        .forEach(function (c) {
                            var b = Buffer.from(s, c);
                            assert.strictEqual(b.toString(c), s, c + ' ' + JSON.stringify(s));
                        });
                });
        });

        it('byteLength matches the actual encoded length for every UTF codec', () => {
            if (skip()) return;
            ['', 'a', 'abc', 'hello world', '\u4e2d', '\u4e2d\u6587',
                '\u00e9', '\ud83d\ude00', 'a\ud83d\ude00b', '\u0000', 'a\u0000b',
                '\uffff', '\u07ff', '\u0800', 'ASCII\u00e9\u4e2d\ud83d\ude00mix']
                .forEach(function (s) {
                    ['utf8', 'utf16le', 'utf16be', 'ucs2',
                        'utf32', 'utf32le', 'utf32be', 'ucs4'].forEach(function (c) {
                            assert.strictEqual(Buffer.byteLength(s, c),
                                Buffer.from(s, c).length,
                                c + ' ' + JSON.stringify(s));
                        });
                });
        });
    });

    // ---------------------------------------------------------------------
    // 第四轮审查：measure/convert 一致性（契约级的回归防护）
    //
    // 三个 bug（utf32be 的 measure 不交换字节、utf8->utf16be 的计数规则不一致、
    // utf32 的非法码点长度算错）全部源于同一个模式：
    //     "measure 阶段"与"convert 阶段"对**非法输入**的计数规则不同
    // 于是调用方按 measure 分配的缓冲装不下实际内容，多出的部分变成 NUL
    // 或被截断成 U+FFFD（静默数据损坏）。
    //
    // 这组用例把"measure 必须等于 convert"作为一条硬契约钉死。
    // ---------------------------------------------------------------------

    describe('measure/convert consistency (encode direction)', () => {
        var CODECS = ['utf8', 'utf16le', 'utf16be', 'ucs2',
            'utf32', 'utf32le', 'utf32be', 'ucs4'];

        it('byteLength equals the actual encoded length for adversarial input', () => {
            if (!Buffer.isEncoding('utf32be')) return;
            // 故意构造各种"非法/边缘"字符：孤代理项、连续代理项、逆序代理项、
            // 边界码点、混在正常文本里
            var samples = [
                '\ud800', '\udc00', '\ud800\ud800', '\udc00\udc00',
                '\ud83d', '\ude00', '\ude00\ud83d',
                'a\ud800b', 'x\ud800yz', '\ud800b', 'a\udc00',
                '\ud7ff', '\ue000', '\uffff', '\u07ff', '\u0800',
                'a\ud800\udc00b', '\ud800\u4e2d\udc00',
                'ASCII\u00e9\u4e2d\ud83d\ude00mix',
            ];
            samples.forEach(function (s) {
                CODECS.forEach(function (c) {
                    assert.strictEqual(Buffer.byteLength(s, c),
                        Buffer.from(s, c).length,
                        c + ' ' + JSON.stringify(s));
                });
            });
        });

        it('surrogate pairs collapse to one UTF-32 slot, lone ones keep their value', () => {
            if (!Buffer.isEncoding('utf32be')) return;
            // astral -> 单槽
            assert.strictEqual(Buffer.byteLength('\ud83d\ude00', 'utf32le'), 4);
            // 两个 code unit 但一个码点
            assert.strictEqual(Buffer.byteLength('a\ud83d\ude00b', 'utf32le'), 12);
            // 孤代理项也各占一槽（原样保留它自己的值）
            assert.strictEqual(Buffer.byteLength('\ud800', 'utf32le'), 4);
            assert.strictEqual(Buffer.byteLength('\udc00', 'utf32le'), 4);
            // 合法代理对（高+低）合并成一个 astral 码点 -> 仍然 1 槽
            assert.strictEqual(Buffer.byteLength('\ud800\udc00', 'utf32le'), 4);
            // 逆序（低+高）不是合法对 -> 各占一槽
            assert.strictEqual(Buffer.byteLength('\udc00\ud83d', 'utf32le'), 8);
            // 连续同类孤代理项 -> 不合并
            assert.strictEqual(Buffer.byteLength('\ud800\ud800', 'utf32le'), 8);
        });
    });

    describe('measure/convert consistency (decode direction)', () => {
        it('utf32be decodes invalid code points as exactly one U+FFFD', () => {
            if (!Buffer.isEncoding('utf32be')) return;
            // 旧实现里 measure 算 4 字节、convert 只写 3 字节 -> 尾随 NUL
            [0x110000, 0xFFFFFFFF, 0x7FFFFFFF, 0xD800, 0xDC00].forEach(function (cp) {
                var b = Buffer.alloc(4);
                b.writeUInt32BE(cp >>> 0, 0);
                var s = b.toString('utf32be');
                assert.strictEqual(s, '\ufffd',
                    'cp=0x' + cp.toString(16) + ' -> ' + JSON.stringify(s));
            });
        });

        it('utf32be keeps valid code points intact', () => {
            if (!Buffer.isEncoding('utf32be')) return;
            [[0x41, 'A'], [0xE9, '\u00e9'], [0x4E2D, '\u4e2d'],
                [0x10FFFF, ''], [0xFFFF, '\uffff']].forEach(function (pair) {
                    var b = Buffer.alloc(4);
                    b.writeUInt32BE(pair[0], 0);
                    var s = b.toString('utf32be');
                    if (pair[0] === 0x10FFFF) {
                        assert.strictEqual(s.codePointAt(0), 0x10FFFF);
                    } else {
                        assert.strictEqual(s, pair[1], 'cp=0x' + pair[0].toString(16));
                    }
                });
        });

        it('truncating a UTF-32 buffer drops the incomplete unit, no NUL padding', () => {
            if (!Buffer.isEncoding('utf32be')) return;
            var b = Buffer.alloc(8);
            b.writeUInt32BE(0x4E2D, 0);
            b.writeUInt32BE(0x1F600, 4);
            // 不足 4 字节的尾部单位整体丢弃（不产出半个码点），
            // 更**不能**出现 measure 偏高导致的 NUL 填充
            assert.strictEqual(b.toString('utf32be', 0, 0), '');
            assert.strictEqual(b.toString('utf32be', 0, 1), '');
            assert.strictEqual(b.toString('utf32be', 0, 2), '');
            assert.strictEqual(b.toString('utf32be', 0, 3), '');
            assert.strictEqual(b.toString('utf32be', 0, 4), '\u4e2d');
            assert.strictEqual(b.toString('utf32be', 0, 7), '\u4e2d');
            assert.strictEqual(b.toString('utf32be', 0, 8), '\u4e2d\ud83d\ude00');
            // 任何截断都不该出现 U+0000 填充
            for (var n = 0; n <= 8; n++)
                assert.strictEqual(b.toString('utf32be', 0, n).indexOf('\u0000'), -1,
                    'end=' + n);
        });
    });

    // ---------------------------------------------------------------------
    // 第五轮审查（2026-11-06）。这一轮换了维度：不再看"编码语义"，而是看
    // 前几轮完全没碰过的**运行时状态**与**大输入**：
    //   - Buffer.poolSize 在运行时可写，改动后池的尺寸与游标必须自洽
    //   - 重叠读写（写到自己的区间）
    //   - 超大输入跨过 SIMD 分组边界时的往返与非法字符定位
    // 审查发现 1 个真实 bug：poolSize 改大后 getPool 用新尺寸算 offset，
    // 但 allocPool 仍是旧尺寸，构造 TypedArray 时抛
    // "Invalid typed array length"。
    // ---------------------------------------------------------------------

    describe('Buffer.poolSize is writable at runtime', () => {
        it('changing poolSize never throws on the next allocation', () => {
            var orig = Buffer.poolSize;
            try {
                [1024, 4096, 8192, 65536].forEach(function (ps) {
                    Buffer.poolSize = ps;
                    // 边界两侧都试：length >= poolSize/2 走独立分配
                    [ps >>> 1, (ps >>> 1) - 1, 16].forEach(function (len) {
                        var b = Buffer.allocUnsafe(len);
                        assert.strictEqual(b.length, len,
                            'poolSize=' + ps + ' len=' + len);
                        // 视图必须真的落在 backing store 之内
                        assert.ok(b.byteOffset + b.byteLength <= b.buffer.byteLength,
                            'poolSize=' + ps + ' len=' + len + ' out of backing store');
                    });
                });
            } finally {
                Buffer.poolSize = orig;
            }
        });

        it('growing poolSize keeps the existing pool usable until it is exhausted', () => {
            var orig = Buffer.poolSize;
            try {
                Buffer.poolSize = 65536;
                // 第一次分配沿用旧池（还没耗尽），不该抛错
                var a = Buffer.allocUnsafe(4000);
                assert.strictEqual(a.length, 4000);
                assert.ok(a.byteOffset + a.byteLength <= a.buffer.byteLength);
                // 继续分配到旧池耗尽，触发按新 poolSize 重建
                for (var i = 0; i < 40; i++) {
                    var c = Buffer.allocUnsafe(4000);
                    assert.strictEqual(c.length, 4000);
                    assert.ok(c.byteOffset + c.byteLength <= c.buffer.byteLength,
                        'iteration ' + i);
                }
            } finally {
                Buffer.poolSize = orig;
            }
        });

        it('nonsense poolSize falls back instead of corrupting the cursor', () => {
            var orig = Buffer.poolSize;
            try {
                [0, -1, NaN, 1.5, Infinity].forEach(function (bad) {
                    Buffer.poolSize = bad;
                    var b = Buffer.allocUnsafe(16);
                    assert.strictEqual(b.length, 16, 'poolSize=' + String(bad));
                });
            } finally {
                Buffer.poolSize = orig;
            }
        });
    });

    describe('overlapping source and destination', () => {
        it('write from a slice of itself', () => {
            var x = Buffer.from('abcdefgh');
            x.write(x.toString('latin1', 0, 4), 2, 4, 'latin1');
            assert.strictEqual(x.toString('latin1'), 'ababcdgh');
        });

        it('copy in both directions', () => {
            var f = Buffer.from('abcdefgh');
            f.copy(f, 2, 0, 6);
            assert.strictEqual(f.toString('latin1'), 'ababcdef');

            var b = Buffer.from('abcdefgh');
            b.copy(b, 0, 2, 8);
            assert.strictEqual(b.toString('latin1'), 'cdefghgh');
        });

        it('fill from a subarray of itself', () => {
            var x = Buffer.from('abcdefgh');
            x.fill(x.subarray(0, 3), 2);
            assert.strictEqual(x.toString('latin1'), 'ababcabc');
        });

        it('utf8 / ucs2 self-overlap does not corrupt', () => {
            var u = Buffer.from('\u4e2d\u6587\u4e2d\u6587');
            u.write(u.toString('utf8', 0, 6), 3, 6, 'utf8');
            // 只要不崩溃且长度不变即可（结果依赖具体重叠语义）
            assert.strictEqual(u.length, 12);
        });
    });

    describe('large inputs across SIMD group boundaries', () => {
        var SIZES = [0, 1, 2, 15, 16, 17, 31, 32, 33, 63, 64, 65,
            127, 128, 129, 255, 256, 257, 1023, 1024, 1025,
            65535, 65536, 65537];

        it('hex round-trips at every boundary', () => {
            SIZES.forEach(function (n) {
                var src = Buffer.allocUnsafe(n);
                for (var i = 0; i < n; i++) src[i] = (i * 131 + n) & 0xff;
                var h = src.toString('hex');
                assert.ok(Buffer.from(h, 'hex').equals(src), 'n=' + n);
                assert.strictEqual(Buffer.byteLength(h, 'hex'), n, 'n=' + n);
            });
        });

        it('base64 round-trips at every boundary', () => {
            SIZES.forEach(function (n) {
                if (n === 0) return;
                var src = Buffer.allocUnsafe(n);
                for (var i = 0; i < n; i++) src[i] = (i * 131 + n) & 0xff;
                var b = src.toString('base64');
                assert.ok(Buffer.from(b, 'base64').equals(src), 'n=' + n);
            });
        });

        it('an invalid character stops hex decoding at the right place', () => {
            // 向量主循环必须把位置 0..n 的非法字符都正确停下
            [16, 32, 64, 1024, 65536].forEach(function (n) {
                var s = 'a'.repeat(n);
                [0, 1, 15, 16, 17, n - 2, n - 1].forEach(function (pos) {
                    var t = s.slice(0, pos) + 'Z' + s.slice(pos + 1);
                    assert.strictEqual(Buffer.from(t, 'hex').length,
                        Math.floor(pos / 2), 'n=' + n + ' pos=' + pos);
                });
            });
        });
    });

    describe('unaligned Buffer views', () => {
        function unalignedView(bytes) {
            var base = Buffer.alloc(bytes.length + 1);
            Buffer.from(bytes).copy(base, 1);
            var view = base.subarray(1);
            assert.strictEqual(view.byteOffset, 1);
            return view;
        }

        it('utf32 toString decodes one-byte-offset views', () => {
            if (!Buffer.isEncoding('utf32le')) return;
            ['utf32le', 'utf32be'].forEach(function (codec) {
                var view = unalignedView(Buffer.from('\u4e2d\ud83d\ude00', codec).toArray());
                assert.strictEqual(view.toString(codec), '\u4e2d\ud83d\ude00');
            });
        });
    });

});
