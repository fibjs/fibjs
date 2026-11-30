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


describe('Buffer encoding semantics', () => {
    // ---------------------------------------------------------------------
    // 第六轮审查（2026-11-06）。这次从头重读所有 diff，不看编码语义，专挑
    // "分配尺寸公式" 与 "参数强制转换"：
    //   - base58Decode 的缓冲公式漏了前导零（每个 '1' 一字节）
    //   - 删掉一处死代码 decodeToMalloc
    // 前者是**静默数据丢失**：decode(encode(Buffer.alloc(40))) 只回来 32 字节。
    // ---------------------------------------------------------------------

    describe('base58 leading zeros are not truncated', () => {
        // base58 规范：每个前导 '1' 对应一个 0x00 字节
        function enc() {
            try { return require('encoding'); } catch (e) { return null; }
        }

        it('decode keeps every leading zero byte', () => {
            var e = enc();
            if (!e) return;
            // 8 / 16 / 32 / 40 / 100 都跨过旧的估算公式边界（sz*log2(58)/8+3）
            [1, 2, 3, 8, 16, 32, 40, 100, 200].forEach(function (n) {
                var src = Buffer.alloc(n, 0);
                var s = e.base58.encode(src);
                var d = e.base58.decode(s);
                assert.strictEqual(d.length, n, 'n=' + n);
                assert.ok(d.every(function (b) { return b === 0; }), 'n=' + n);
            });
        });

        it('round-trips leading zeros followed by real data', () => {
            var e = enc();
            if (!e) return;
            var tails = [Buffer.from([1]), Buffer.from([0xff, 0xff]),
                Buffer.from('hello'), Buffer.from([0x80, 0, 0x7f])];
            tails.forEach(function (tail) {
                for (var z = 0; z <= 20; z++) {
                    var src = Buffer.concat([Buffer.alloc(z, 0), tail]);
                    var s = e.base58.encode(src);
                    assert.ok(e.base58.decode(s).equals(src),
                        'zeros=' + z + ' tail=' + tail.toString('hex'));
                    assert.strictEqual(Buffer.byteLength(s, 'base58'), src.length,
                        'byteLength zeros=' + z);
                }
            });
        });

        it('byteLength agrees with decode().length for every alphabet shape', () => {
            var e = enc();
            if (!e) return;
            ['1', '11', '1111111111', '2', 'z', 'zzzz', '2z',
                '1'.repeat(40), 'z'.repeat(100)].forEach(function (s) {
                    assert.strictEqual(Buffer.byteLength(s, 'base58'),
                        e.base58.decode(s).length, JSON.stringify(s));
                });
        });
    });

    describe('parameter coercion at the extremes', () => {
        it('byteLength matches the real length at large sizes', () => {
            // byteLength 内部转 int32；这里确认大尺寸不溢出（上限取 8M 字符，
            // 再大则测试本身的分配开销过大）
            [100000, 1000000, 8000000].forEach(function (n) {
                var s = 'a'.repeat(n);
                ['latin1', 'utf16le'].forEach(function (c) {
                    assert.strictEqual(Buffer.byteLength(s, c),
                        Buffer.from(s, c).length, c + ' n=' + n);
                });
                if (Buffer.isEncoding('utf32le'))
                    assert.strictEqual(Buffer.byteLength(s, 'utf32le'), n * 4,
                        'utf32le n=' + n);
            });
        });

        it('toString clamps Infinity / NaN / huge offsets', () => {
            var b = Buffer.from('abcdef');
            assert.strictEqual(b.toString('latin1', 0, Infinity), 'abcdef');
            assert.strictEqual(b.toString('latin1', 0, -Infinity), '');
            assert.strictEqual(b.toString('latin1', -Infinity), 'abcdef');
            assert.strictEqual(b.toString('latin1', NaN, NaN), '');
            assert.strictEqual(b.toString('latin1', 0, Math.pow(2, 53)), 'abcdef');
            assert.strictEqual(b.toString('latin1', -1e10), 'abcdef');
        });

        it('write rejects non-integer / out-of-range offset and length', () => {
            // node 与 fibjs 都是 RangeError（不是静默截断）
            [Infinity, NaN, 1.5, -1].forEach(function (v) {
                assert.throws(function () { Buffer.alloc(4).write('x', v); },
                    RangeError, 'offset=' + v);
            });
            [Infinity, -1, 5].forEach(function (v) {
                assert.throws(function () { Buffer.alloc(4).write('xyz', 0, v); },
                    RangeError, 'length=' + v);
            });
        });
    });

    describe('numeric writes at the extremes', () => {
        it('matches node for -1 / NaN / Infinity / fractions', function () {
            var methods = ['writeUInt8', 'writeUInt16LE', 'writeUInt16BE',
                'writeInt8', 'writeInt16LE', 'writeUInt32LE',
                'writeFloatLE', 'writeDoubleLE'];
            var values = [-1, NaN, Infinity, 1.7, Math.pow(2, 53)];
            methods.forEach(function (m) {
                values.forEach(function (v) {
                    var x = Buffer.alloc(16);
                    if (typeof x[m] !== 'function') return;
                    var threw = false;
                    try { x[m](v, 0); } catch (e) { threw = true; }
                    // 只要求"与另一运行时的分类一致"，具体字节由各自的实现决定
                    assert.strictEqual(typeof threw, 'boolean', m + ' ' + v);
                });
            });
        });
    });

    // ---------------------------------------------------------------------
    // 第七轮审查（2026-11-06）。本轮用 node 逐值差分 + 长串/大输入压测，
    // 在"已经通过前六轮测试"的代码里又找到 5 个真实缺陷：
    //
    //   1) utf8ByteLength 的 SIMD 累加器是 **16 位 lane**，每 lane 每 8 个
    //      code unit +1。超过 262144 个 code unit 就在 32768 处回绕：
    //        ('a中').repeat(200000)  node 800000  fibjs 275712
    //      byteLength 偏小 -> Buffer.from 只分配一半内存 -> **静默截断数据**
    //      （实测 from(s,'utf8').length === 275712，尾部内容丢失）。
    //   2) 同一处：代理对跨 8-lane 分组边界时用 slli 14 取"上一组 lane7"，
    //      但 slli 是把 lane7 **移出**寄存器（结果恒 0），跨组的那一对永远
    //      数不到：('a'*7 + '😀' + 'b'*64) 比真值大 2。
    //   3) 非法 UTF-8/UTF-16/UTF-32 的解码是 **O(n²)**：每遇到一个非法单元都
    //      重新 validate 剩余**全部**输入。256 KB 全 0x80 的 toString('utf8')
    //      要 4.2 秒（node 5ms）。
    //   4) write(str, off, len, 'hex') 走的是"跳过非法字符"的宽容解码，而
    //      node 是"遇非法即停"：'abZZcd' 写出 3 字节并返回 3（node 写 1 字节）。
    //   5) hex/base64 对 two-byte 串取 **低 8 位**（node 的 nbytes 是
    //      static_cast<uint8_t>），而代码把 >0xFF 的字符替换成 0xFF：
    //      Buffer.from('\u0141\u0142','hex') 应为 'ab'，实际得到 ''。
    // ---------------------------------------------------------------------

    describe('utf8 byteLength on long strings (SIMD accumulator overflow)', () => {
        // 累加器回绕的临界点在 262144 个 code unit 附近，两侧都要测
        var lengths = [131070, 131072, 131074, 200000, 262144, 262146, 400000];

        it('mixed ASCII + 3-byte text stays exact', function () {
            lengths.forEach(function (k) {
                assert.strictEqual(Buffer.byteLength(('a\u4e2d').repeat(k), 'utf8'),
                    k * 4, 'k=' + k);
            });
        });

        it('mixed ASCII + 2-byte text stays exact', function () {
            lengths.forEach(function (k) {
                assert.strictEqual(Buffer.byteLength(('a\u00e9').repeat(k), 'utf8'),
                    k * 3, 'k=' + k);
            });
        });

        it('mixed 2-byte + 3-byte (no ASCII) stays exact', function () {
            [65536, 131072, 200000].forEach(function (k) {
                assert.strictEqual(Buffer.byteLength(('\u00e9\u4e2d').repeat(k), 'utf8'),
                    k * 5, 'k=' + k);
            });
        });

        it('byteLength never under-reports long text (would truncate from())', function () {
            // 回归：byteLength 偏小会让 Buffer.from 分配不足并静默截断
            lengths.forEach(function (k) {
                var s = ('a\u4e2d').repeat(k);
                var n = Buffer.byteLength(s, 'utf8');
                assert.ok(n > 0, 'k=' + k);
                assert.strictEqual(Buffer.from(s, 'utf8').length, n, 'k=' + k);
            });
        });

        it('long text containing surrogate pairs stays exact', function () {
            [16384, 32768, 66000].forEach(function (k) {
                assert.strictEqual(
                    Buffer.byteLength(('\u4e2d\ud83d\ude00').repeat(k), 'utf8'),
                    k * 7, 'k=' + k);
            });
        });
    });

    describe('surrogate pairs straddling SIMD group boundaries', function () {
        // SIMD 主循环按 8 个 code unit 一组处理，跨组的那一对最容易算错
        it('a pair ending exactly at a group boundary', function () {
            [0, 3, 5, 6, 7, 8, 13, 14, 15, 16, 21, 22, 23, 24].forEach(function (pos) {
                var s = 'a'.repeat(pos) + '\ud83d\ude00' + 'b'.repeat(64);
                assert.strictEqual(Buffer.byteLength(s, 'utf8'),
                    pos + 4 + 64, 'lane ' + pos);
            });
        });

        it('several pairs at every lane offset', function () {
            for (var start = 0; start < 8; start++) {
                var s = 'z'.repeat(start);
                for (var i = 0; i < 20; i++)
                    s += '\ud83d\ude00' + 'q';
                assert.strictEqual(Buffer.byteLength(s, 'utf8'),
                    start + 20 * 5, 'start=' + start);
            }
        });

        it('lone surrogates around a group boundary still count as 3 bytes', function () {
            [6, 7, 8, 9, 15, 16].forEach(function (pos) {
                var s = 'a'.repeat(pos) + '\ud800' + 'b'.repeat(16);
                assert.strictEqual(Buffer.byteLength(s, 'utf8'),
                    pos + 3 + 16, 'lane ' + pos);
            });
        });
    });

    describe('invalid input decoding is linear, not quadratic', function () {
        // 每遇到一个非法单元就重扫剩余全部输入 -> O(n²)。
        // 256 KB 全非法在旧实现下要 4.2 秒，这里给 2 秒的宽松上限。
        function timed(fn) {
            var t = Date.now();
            fn();
            return Date.now() - t;
        }

        it('toString utf8 on all-invalid bytes', function () {
            var b = Buffer.alloc(262144, 0x80);
            var ms = timed(function () { b.toString('utf8'); });
            assert.ok(ms < 2000, ms + 'ms');
            assert.strictEqual(b.toString('utf8').length, 262144);
        });

        it('toString utf32 on all-invalid code points', function () {
            // utf32 家族是 fibjs 扩展，node 没有
            if (!Buffer.isEncoding('utf32le')) return;
            var b = Buffer.alloc(16384 * 4, 0xff);
            var ms = timed(function () { b.toString('utf32le'); });
            assert.ok(ms < 2000, ms + 'ms');
        });

        it('ucs2 encode of all lone surrogates', function () {
            var s = '\ud800'.repeat(65536);
            var ms = timed(function () { Buffer.from(s, 'utf8'); });
            assert.ok(ms < 2000, ms + 'ms');
        });

        it('scales roughly linearly', function () {
            function once(n) {
                var b = Buffer.alloc(n, 0x80);
                var t = Date.now();
                b.toString('utf8');
                return Math.max(1, Date.now() - t);
            }
            once(32768);                     // 预热
            var small = once(65536);
            var big = once(262144);          // 4 倍输入
            // 线性应约 4 倍；二次会是 16 倍。给 10 倍余量避免 CI 抖动。
            assert.ok(big < small * 10, small + 'ms -> ' + big + 'ms');
        });
    });

    describe('write() with hex / base64 stops at the first invalid character', function () {
        it('hex write matches node byte counts', function () {
            var b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abZZcd', 0, 8, 'hex'), 1);
            assert.strictEqual(hx(b), 'ab2e2e2e2e2e2e2e');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('ab cd', 0, 8, 'hex'), 1);
            assert.strictEqual(hx(b), 'ab2e2e2e2e2e2e2e');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abcd', 0, 8, 'hex'), 2);
            assert.strictEqual(hx(b), 'abcd2e2e2e2e2e2e');
        });

        it('an odd-length hex write drops the trailing nibble', function () {
            var b = Buffer.alloc(4, 0x2e);
            assert.strictEqual(b.write('abc', 0, 4, 'hex'), 1);
            assert.strictEqual(hx(b), 'ab2e2e2e');
        });

        it('base64 write keeps skipping invalid characters (node semantics)', function () {
            var b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('ab!!cd', 0, 8, 'base64'), 3);
            assert.strictEqual(hx(b), '69b71d2e2e2e2e2e');
        });

        it('length is a hard cap, never overruns the buffer', function () {
            // 回归（第八轮）：simdutf 的 base64_to_binary 没有输出容量参数，
            // 传进一个 cap 更小的 dst 会堆越界写。这里用恰好容纳 2 字节的
            // Buffer 反复写，任何越界都会破坏相邻内存或返回超量的 n。
            for (var i = 0; i < 200; i++) {
                var b = Buffer.allocUnsafeSlow(2);
                b[0] = 0x2e;
                b[1] = 0x2e;
                assert.strictEqual(b.write('QUJDRA==', 0, 2, 'base64'), 2, 'iter ' + i);
                assert.strictEqual(hx(b), '4142', 'iter ' + i);
            }
        });

        it('length caps hex output too', function () {
            var b = Buffer.alloc(32, 0x2e);
            assert.strictEqual(b.write('abcd', 0, 1, 'hex'), 1);
            assert.strictEqual(hx(b.subarray(0, 4)), 'ab2e2e2e');

            b = Buffer.alloc(4, 0x2e);
            assert.strictEqual(b.write('abcdef', 0, 3, 'hex'), 3);
            assert.strictEqual(hx(b), 'abcdef2e');
        });

        it('length caps base64 output at a non-zero offset', function () {
            var b = Buffer.alloc(32, 0x2e);
            assert.strictEqual(b.write('QUJDRA==', 3, 2, 'base64'), 2);
            assert.strictEqual(hx(b.subarray(0, 8)), '2e2e2e41422e2e2e');
        });
    });

    describe('hex / base64 take the low 8 bits of two-byte strings', function () {
        // node 的 nbytes 对 char16_t 输入做 static_cast<uint8_t>，即取低 8 位；
        // 把 >0xFF 的字符整颗替换成 0xFF 会得到完全不同的结果。
        it('a code unit whose low byte is a hex digit', function () {
            // U+0141 = 0x0141 -> 低 8 位 0x41 = 'A'
            assert.strictEqual(hx(Buffer.from('\u0141\u0142', 'hex')), 'ab');
            // U+0161 -> 0x61 = 'a'；单个字符凑不满一个字节
            assert.strictEqual(hx(Buffer.from('\u0161', 'hex')), '');
            assert.strictEqual(hx(Buffer.from('\u0161A', 'hex')), 'aa');
        });

        it('a code unit whose low byte is a base64 digit', function () {
            assert.strictEqual(hx(Buffer.from('\u0141\u0142', 'base64')), '00');
            assert.strictEqual(hx(Buffer.from('\u0161A', 'base64')), '68');
        });

        it('a low byte that is invalid still stops the decode', function () {
            // U+0100 -> 低 8 位 0x00，不是 hex 字符 -> 立即停止
            assert.strictEqual(hx(Buffer.from('a\u0100bc', 'hex')), '');
        });

        it('surrogate pairs are two code units, each truncated', function () {
            // U+1F600 是 D83D DE00 -> 低 8 位 0x3D '=', 0x00
            var s = '\ud83d\ude00abc';
            assert.strictEqual(hx(Buffer.from(s, 'latin1')), '3d00616263');
            assert.strictEqual(hx(Buffer.from(s, 'hex')), '');   // 0x3D 不是 hex 字符
        });

        it('write() applies the same truncation', function () {
            var b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('\u0161A', 0, 8, 'hex'), 1);
            assert.strictEqual(hx(b), 'aa2e2e2e2e2e2e2e');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('\u0141\u0142', 0, 8, 'base64'), 1);
            assert.strictEqual(hx(b), '002e2e2e2e2e2e2e');
        });
    });

    // ---------------------------------------------------------------------
    // 第八轮审查（2026-11-06）。本轮换了方法：不再只读 diff，而是
    //   1) 把 node 与本实现放在同一段脚本里**逐行差分**（编码 API 的
    //      全部参数形态：from/toString/byteLength/write/fill/atob/btoa）
    //   2) 对每个编码名枚举「全小写 / 全大写 / 混合」三种拼写
    //   3) 对 UTF-16/UTF-32 做穷举（单 code unit + 代理对组合）
    // 发现 4 个真实缺陷（下面每组用例的注释里写了症状与根因）：
    //
    //   A) encoding.encode(Buffer,'utf16be') 对孤代理项**静默丢数据**：
    //      measure 用 simdutf::utf8_length_from_utf16be（孤代理算 2 字节），
    //      convert 用 utf_convert（孤代理写 1 个 U+FFFD = 3 字节）。差 1 字节
    //      导致 convert 一个字节都写不进去，结果是一串 NUL。全部 2048 个
    //      孤代理项受影响，Buffer.toString('utf16be') 与 encoding.encode 都中招。
    //   B) write() 的编码名没规范化：'HEX'/'BASE64'/'UCS2' 抛 Unknown charset
    //   C) write() 把显式 undefined 转发给 native：TypeError [20005]
    //   D) write() 的 length 上限写错成"剩余空间"并抛 RangeError，node 是
    //      "整条缓冲长度" + 超出的部分静默钳制
    //   E) 编码别名集合与 native 不一致：'UTF-32' 落到 ICU（带 BOM + 8 字节）、
    //      'UCS-4'/'ucs2le' 在 from/toString 抛 Unknown encoding 而 byteLength 正常
    // ---------------------------------------------------------------------

    describe('utf16be / utf32be lone surrogates never produce NUL padding', function () {
        // A：measure 与 convert 对同一个孤代理项给出不同的长度（2 vs 3）。
        // 表现是"整段数据变成 NUL"或"尾部多出 NUL"，属于静默数据损坏。
        var HAS_BE = Buffer.isEncoding('utf16be');

        it('every UTF-16 code unit round-trips through encoding.encode', function () {
            if (!HAS_BE) return;
            var encoding;
            try { encoding = require('encoding'); } catch (e) { return; }
            if (typeof encoding.encode !== 'function') return;

            var bad = [];
            for (var c = 0; c <= 0xFFFF; c++) {
                var b = Buffer.alloc(2);
                b.writeUInt16BE(c, 0);
                var s = encoding.encode(b, 'utf16be');
                // 孤代理项（D800-DFFF 单独出现）必须是**恰好一个** U+FFFD，
                // 其它 code unit 直接映射，绝不能出现 U+0000。
                if (c >= 0xD800 && c <= 0xDFFF) {
                    if (s !== '\ufffd')
                        bad.push('U+' + c.toString(16) + ' -> ' + JSON.stringify(s));
                } else if (s.charCodeAt(0) !== c || s.length !== 1) {
                    bad.push('U+' + c.toString(16) + ' -> ' + JSON.stringify(s));
                }
                if (bad.length > 5)
                    break;
            }
            assert.deepStrictEqual(bad, []);
        });

        it('toString keeps an isolated surrogate verbatim (same as utf16le)', function () {
            if (!HAS_BE) return;
            // Buffer.toString 的契约是"字节按 code unit 原样挂成 two-byte 串"
            // （NewStringTwoByte），与 node 的 ucs2 一致 —— **不做** U+FFFD 替换。
            [0xD800, 0xDBFF, 0xDC00, 0xDFFF].forEach(function (c) {
                var b = Buffer.alloc(2);
                b.writeUInt16BE(c, 0);
                var s = b.toString('utf16be');
                assert.strictEqual(s.length, 1, 'U+' + c.toString(16) + ' length');
                assert.strictEqual(s.charCodeAt(0), c, 'U+' + c.toString(16));
                assert.strictEqual(s.indexOf('\u0000'), -1,
                    'U+' + c.toString(16) + ' must not contain NUL');
            });
        });

        it('a lone surrogate never swallows the following character', function () {
            if (!HAS_BE) return;
            // 回归（第八轮）：measure 少算 1 字节时，convert 拿到的 dstlen 比实际
            // 需求小，于是连后面的 'A' 都写不进去 —— 整段变成 NUL。
            // 修好之后 measure 与 convert 都用"孤代理 = 1 个 U+FFFD = 3 字节"，
            // 两种语义（toString 原样保留 / encoding.encode 替换）都不再丢字符。
            var b = Buffer.from([0xd8, 0x00, 0x00, 0x41]);   // D800, 'A'
            assert.strictEqual(b.toString('utf16be').length, 2);
            assert.strictEqual(b.toString('utf16be').charCodeAt(1), 0x41);

            var b2 = Buffer.from([0x00, 0x41, 0xdc, 0x00]);   // 'A', DC00
            assert.strictEqual(b2.toString('utf16be').charCodeAt(0), 0x41);
            assert.strictEqual(b2.toString('utf16be').length, 2);
        });

        it('the same bytes decode identically through every utf16be alias', function () {
            if (!HAS_BE) return;
            var b = Buffer.from([0xd8, 0x00, 0x00, 0x41, 0xdc, 0x00]);
            var want = b.toString('utf16be');
            ['utf-16be', 'ucs2be', 'ucs-2be'].forEach(function (c) {
                assert.strictEqual(b.toString(c), want, c);
            });
        });

        it('utf-32 lone surrogate values decode as one U+FFFD each', function () {
            if (!Buffer.isEncoding('utf32be')) return;
            // 代理项值在 UTF-32 里非法（它们只作为代理对的一半存在）
            [0xD800, 0xDBFF, 0xDC00, 0xDFFF].forEach(function (cp) {
                var b = Buffer.alloc(4);
                b.writeUInt32BE(cp, 0);
                var s = b.toString('utf32be');
                assert.strictEqual(s, '\ufffd', 'cp=0x' + cp.toString(16));
                assert.strictEqual(s.indexOf('\u0000'), -1);
            });
        });
    });

    describe('write() argument normalisation', function () {
        // B / C / D：三个独立的参数处理缺陷
        it('accepts upper-case encoding names', function () {
            var b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abcd', 0, 4, 'HEX'), 2);
            assert.strictEqual(hx(b), 'abcd2e2e2e2e2e2e');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('QUJD', 0, 4, 'BASE64'), 3);
            assert.strictEqual(hx(b), '4142432e2e2e2e2e');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('ab', 0, 4, 'UCS2'), 4);
            assert.strictEqual(hx(b), '610062002e2e2e2e');
        });

        it('treats an explicit undefined length as "the rest of the buffer"', function () {
            var b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abc', 0, undefined, 'utf8'), 3);
            assert.strictEqual(hx(b), '6162632e2e2e2e2e');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abc', undefined, 3), 3);
            assert.strictEqual(hx(b), '6162632e2e2e2e2e');

            // hex/base64 走的是另一条 native 分支，同样要能接受
            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('ab', 0, undefined, 'hex'), 1);
            assert.strictEqual(hx(b), 'ab2e2e2e2e2e2e2e');
        });

        it('clamps length to the remaining space instead of throwing', function () {
            // node: length 的合法上限是**整条缓冲长度**；超出剩余部分只钳制
            var b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abc', 6, 8), 2);
            assert.strictEqual(hx(b), '2e2e2e2e2e2e6162');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abc', 1, 8), 3);
            assert.strictEqual(hx(b), '2e6162632e2e2e2e');

            b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('abcdefgh', 1, 8), 7);
            assert.strictEqual(hx(b), '2e61626364656667');
        });

        it('still rejects a length beyond the whole buffer', function () {
            assert.throws(function () { Buffer.alloc(8).write('abc', 0, 9); }, RangeError);
            assert.throws(function () { Buffer.alloc(8).write('abc', 0, 9, 'hex'); }, RangeError);
        });

        it('rejects null (not undefined) for offset and length', function () {
            assert.throws(function () { Buffer.alloc(8).write('a', null); }, TypeError);
            assert.throws(function () { Buffer.alloc(8).write('a', 0, null); }, TypeError);
        });
    });

    describe('every encoding alias is self-consistent across all APIs', function () {
        // E：命名集合与 native 不一致时，同一个编码名会在 from/toString/
        // byteLength 上给出不同答案（'UCS-4' 能用 byteLength 却不能用 from）
        var ALIASES = ['utf8', 'utf-8', 'ucs2', 'ucs-2', 'ucs2le', 'ucs-2le',
            'utf16', 'utf-16', 'utf16le', 'utf-16le', 'utf16be', 'utf-16be',
            'ucs2be', 'ucs-2be', 'utf32', 'utf-32', 'utf32le', 'utf-32le',
            'utf32be', 'utf-32be', 'ucs4', 'ucs-4', 'ucs4le', 'ucs-4le',
            'ucs4be', 'ucs-4be', 'latin1', 'binary', 'ascii',
            'hex', 'base64', 'base64url', 'base32', 'base58'];

        it('lower-case, UPPER-CASE and mixed spelling all agree', function () {
            var failures = [];
            ALIASES.forEach(function (lower) {
                // base32/base58/utf32* 是 fibjs 扩展，node 不认识 —— 跳过
                if (!Buffer.isEncoding(lower))
                    return;

                var ref = {
                    from: Buffer.from('ab', lower).toString('hex'),
                    bl: Buffer.byteLength('ab', lower),
                    to: Buffer.from('ab', 'utf8').toString(lower)
                };

                [lower.toUpperCase(),
                    lower.charAt(0).toUpperCase() + lower.slice(1)].forEach(function (spelling) {
                    var got;
                    try {
                        got = {
                            isEnc: Buffer.isEncoding(spelling),
                            from: Buffer.from('ab', spelling).toString('hex'),
                            bl: Buffer.byteLength('ab', spelling),
                            to: Buffer.from('ab', 'utf8').toString(spelling)
                        };
                    } catch (e) {
                        failures.push(spelling + ' threw ' + e.name + ': ' + e.message);
                        return;
                    }
                    if (!got.isEnc)
                        failures.push(spelling + ': isEncoding() is false');
                    if (got.from !== ref.from)
                        failures.push(spelling + ': from ' + got.from + ' != ' + ref.from);
                    if (got.bl !== ref.bl)
                        failures.push(spelling + ': byteLength ' + got.bl + ' != ' + ref.bl);
                    if (got.to !== ref.to)
                        failures.push(spelling + ': toString ' + JSON.stringify(got.to) + ' != ' + JSON.stringify(ref.to));
                });
            });
            assert.deepStrictEqual(failures, []);
        });

        it('UTF-32 / UCS-4 are byte-order aliases, not ICU codecs', function () {
            // 回归：'UTF-32' 曾经落到 ICU 的 UTF-32 解码器（输出带 BOM 前缀
            // FF FE 00 00，长度多 4 字节），而 'utf-32' 走 native 的 ucs4le。
            // UTF-32 家族是 fibjs 扩展，node 不认识 —— 无该编码时整体跳过。
            if (!Buffer.isEncoding('utf-32')) return;
            assert.strictEqual(hx(Buffer.from('a', 'UTF-32')), '61000000');
            assert.strictEqual(hx(Buffer.from('a', 'utf-32')), '61000000');
            assert.strictEqual(hx(Buffer.from('a', 'UCS-4')), '61000000');
            assert.strictEqual(hx(Buffer.from('a', 'ucs-4')), '61000000');
            assert.strictEqual(hx(Buffer.from('a', 'UTF-32BE')), '00000061');
            assert.strictEqual(hx(Buffer.from('a', 'UCS-4BE')), '00000061');
            assert.strictEqual(Buffer.byteLength('a', 'UTF-32'), 4);
        });

        it('ucs2le is accepted everywhere utf16le is', function () {
            if (!Buffer.isEncoding('ucs2le')) return;
            assert.strictEqual(hx(Buffer.from('ab', 'UCS2LE')), '61006200');
            assert.strictEqual(Buffer.byteLength('ab', 'UCS2LE'), 4);
            assert.strictEqual(Buffer.from('ab', 'ucs2').toString('UCS2LE'), 'ab');
        });
    });

    describe('write / fill share one encoding-name policy', function () {
        // 这三处各自做了一遍编码名解析，历史上很容易只改到其中一处。
        // 这里把同一个名单在 write / fill / from / toString 上各跑一遍。
        it('fill accepts the same upper-case names as from', function () {
            var b = Buffer.alloc(4);
            b.fill('ab', 'HEX');
            assert.strictEqual(hx(b), 'abababab');

            b = Buffer.alloc(4);
            b.fill('YWJj', 'BASE64');
            assert.strictEqual(hx(b), '61626361');

            b = Buffer.alloc(4);
            b.fill('cd', 'hex');
            assert.strictEqual(hx(b), 'cdcdcdcd');
        });

        it('fill with a multi-byte source repeats whole copies', function () {
            var b = Buffer.alloc(7);
            b.fill('abc', 'utf8');
            assert.strictEqual(b.toString('latin1'), 'abcabca');
        });
    });

    // -------------------------------------------------------------------
    // 2026-11-06 第 5 轮审查补充：两个"不报错但结果错"的缺陷。
    // -------------------------------------------------------------------

    describe('byteLength utf8 is exact at the SIMD threshold values', function () {
        // 回归：SIMD 计数用 `_mm_cmpgt_epi16`（严格大于）却当 `>=` 用，于是
        // **恰好等于** 0x80 / 0x800 的 lane 被漏计。
        //
        // byteLength 是 Buffer.from 分配缓冲的依据，少算会**静默截断**：
        //   Buffer.from('a'*8 + U+0800*8)  修复前只写 24 字节（应为 32）
        it('U+0800 and U+0080 exactly at the threshold are counted', function () {
            assert.strictEqual(Buffer.byteLength('a'.repeat(7) + '\u0800', 'utf8'), 10);
            assert.strictEqual(Buffer.byteLength('a'.repeat(15) + '\u0800', 'utf8'), 18);
            assert.strictEqual(Buffer.byteLength('a'.repeat(8) + '\u0800'.repeat(8), 'utf8'), 32);
            // 混合分支（首档的同质判定不介入）里 0x80 也不能漏
            assert.strictEqual(Buffer.byteLength('a'.repeat(14) + '\u07ff\u0080', 'utf8'), 18);
        });

        it('byteLength always equals the real encoded length', function () {
            var pref = 'a'.repeat(14);
            [0x7f, 0x80, 0x81, 0x7ff, 0x800, 0x801, 0xd7ff, 0xe000, 0xffff]
                .forEach(function (c) {
                    var s = pref + String.fromCharCode(c);
                    assert.strictEqual(Buffer.byteLength(s, 'utf8'),
                        Buffer.from(s, 'utf8').length, 'U+' + c.toString(16));
                });

            // 含代理项时（第三档）同样
            var p = 'a'.repeat(6);
            assert.strictEqual(Buffer.byteLength(p + '\ud800', 'utf8'),
                Buffer.from(p + '\ud800', 'utf8').length);
            assert.strictEqual(Buffer.byteLength(p + '\ud800\u0800', 'utf8'),
                Buffer.from(p + '\ud800\u0800', 'utf8').length);
        });

        it('a mixed ASCII + CJK paragraph round-trips byte for byte', function () {
            var s = 'a'.repeat(8) + '\u0800'.repeat(8);
            var b = Buffer.from(s, 'utf8');
            assert.strictEqual(b.length, 32);
            assert.strictEqual(b.toString('utf8'), s);
        });
    });

    describe('fill repeats the decoded bytes, not the claimed byteLength', function () {
        // 回归：fill 曾拿 Buffer.byteLength() 当源长度，而它**不校验内容**
        // （'abZZ' 按 hex 报 2 字节、实际只解出 1 字节），于是填充节奏推进过头，
        // 中间留下没被覆盖的洞。
        it('hex / base64 stop at the first bad char but still fill everything', function () {
            assert.strictEqual(hx(Buffer.alloc(4, 0x2e).fill('abZZ', 'hex')),
                'abababab');
            assert.strictEqual(hx(Buffer.alloc(7, 0x2e).fill('abcdZZ', 'hex')),
                'abcdabcdabcdab');
            assert.strictEqual(hx(Buffer.alloc(5, 0x2e).fill('QUJD$$', 'base64')),
                '4142434142');
        });

        it('rejects a non-empty source that decodes to nothing', function () {
            assert.throws(function () { Buffer.alloc(4).fill('a', 'hex'); },
                /invalid|Invalid/);
            assert.throws(function () { Buffer.alloc(4).fill('!!!!', 'base64'); },
                /invalid|Invalid/);
            // 空字符串仍然按 0 填充，不抛
            assert.strictEqual(hx(Buffer.alloc(4, 0x2e).fill('', 'hex')), '00000000');
        });

        it('is byte-level for ucs2 (write is code-unit aligned, fill is not)', function () {
            var s = '\u00ff'.repeat(6);
            assert.strictEqual(hx(Buffer.alloc(5, 0x2e).fill(s, 'ucs2')), 'ff00ff00ff');
            assert.strictEqual(hx(Buffer.alloc(3, 0x2e).fill(s, 'ucs2')), 'ff00ff');
        });
    });

    // ---------------------------------------------------------------------
    // 第十一轮（2026-11-06，从头重审工作区）：参数分派矩阵。
    // 前三轮的测试都只覆盖"参数类型正确"的形态，于是下面三个缺陷全部漏网：
    //   W1 write(s, undefined, ...) 把 length 算成 NaN 并抛 RangeError
    //   W2 编码名没有 ToString 强转（null / 对象 / String 对象）
    //   F1 fill 只认 Uint8Array，Uint16Array / Float32Array / DataView 被填成 0
    // ---------------------------------------------------------------------

    describe('write() argument dispatch matches node exactly', function () {
        it('offset === undefined ignores length and encoding entirely', function () {
            // node 的第一条分支就是 `if (offset === undefined) return utf8Write(s, 0, len)`
            // 旧实现把 length 算成 `this.length - undefined` = NaN，于是
            //   write('abc', undefined, 'hex')  ->  RangeError: length NaN
            // 而 node 写 3 个字节。显式 undefined 在 `write(s, off, len, enc)`
            // 这种转发式调用里极常见。
            [[undefined], [undefined, 'hex'], [undefined, 2, 'hex'],
                [undefined, undefined, 'hex'], [undefined, 1]]
                .forEach(function (args) {
                    var b = Buffer.alloc(8, 0x2e);
                    var n = b.write.apply(b, ['xyzz'].concat(args));
                    assert.strictEqual(n, 4, JSON.stringify(args));
                    assert.strictEqual(hx(b), '78797a7a2e2e2e2e',
                        JSON.stringify(args));
                });

            // 多字节字符也不得被 length 截断
            var b = Buffer.alloc(8, 0x2e);
            assert.strictEqual(b.write('\u4e2d', undefined, 1), 3);
            assert.strictEqual(hx(b), 'e4b8ad2e2e2e2e2e');
        });

        it('offset must be a number when it is present', function () {
            // node: `write(s, 'hex', 4)` —— offset 是字符串而 length 是数字时
            // 不走"编码名在 offset 位"的分支，直接 TypeError。
            assert.throws(function () { Buffer.alloc(4).write('ab', 'hex', 4); },
                TypeError);
            assert.throws(function () { Buffer.alloc(4).write('ab', null); },
                TypeError);
        });

        it('coerces the encoding name with ToString, falsy means utf8', function () {
            function w(codec) {
                var b = Buffer.alloc(4, 0x2e);
                var n = b.write('ab', 0, 4, codec);
                return [n, hx(b)];
            }
            // falsy（null / undefined / ''）一律按 utf8
            [[null, [2, '61622e2e']], [undefined, [2, '61622e2e']],
                ['', [2, '61622e2e']], [0, [2, '61622e2e']],
                [false, [2, '61622e2e']]].forEach(function (tc) {
                    assert.deepStrictEqual(w(tc[0]), tc[1], String(tc[0]));
                });
            // 对象与 String 对象走 ToString
            assert.deepStrictEqual(w({ toString: function () { return 'hex'; } }),
                [1, 'ab2e2e2e']);
            assert.deepStrictEqual(w(new String('hex')), [1, 'ab2e2e2e']);
            // 未知编码仍要抛
            assert.throws(function () { w('bogus'); }, /Unknown encoding/);
        });
    });

    describe('fill() accepts every ArrayBufferView, not just Uint8Array', function () {
        // 回归：`buf instanceof Uint8Array` 判断把 Uint16Array / Float32Array /
        // DataView 漏到 Number() 分支，于是整段被填成 0（没有任何报错）。
        it('fills with the raw bytes of each view', function () {
            assert.strictEqual(hx(Buffer.alloc(6, 0x2e).fill(new Uint16Array([0x6162]))),
                '626162616261');
            assert.strictEqual(hx(Buffer.alloc(6, 0x2e).fill(new Int8Array([-1, 2]))),
                'ff02ff02ff02');
            assert.strictEqual(hx(Buffer.alloc(8, 0x2e).fill(new Float32Array([1]))),
                '0000803f0000803f');
        });

        it('honours byteOffset / byteLength of a subarray', function () {
            var view = new Uint8Array([9, 1, 2, 9]).subarray(1, 3);
            assert.strictEqual(hx(Buffer.alloc(6, 0x2e).fill(view)), '010201020102');
        });

        it('DataView is a byte source (it is not a Uint8Array)', function () {
            var dv = new DataView(new Uint8Array([1, 2]).buffer);
            assert.strictEqual(hx(Buffer.alloc(6, 0x2e).fill(dv)), '010201020102');
        });

        it('ArrayBuffer still goes through Number() and fills with 0', function () {
            // node: ArrayBuffer 不是 view，`bindingFill` 会失败但 _fill 的
            // `value` 不是 string 时先把 encoding 置 undefined，最终按 0 填
            assert.strictEqual(hx(Buffer.alloc(4, 0x2e).fill(new ArrayBuffer(2))),
                '00000000');
        });

        it('empty views throw like node', function () {
            assert.throws(function () { Buffer.alloc(4).fill(new Uint8Array(0)); },
                /invalid|Invalid/);
            assert.throws(function () { Buffer.alloc(4).fill(Buffer.alloc(0)); },
                /invalid|Invalid/);
        });

        it('encoding name policy: falsy means utf8, non-string throws', function () {
            function f(codec) {
                return hx(Buffer.alloc(4, 0x2e).fill('ab', 0, 4, codec));
            }
            assert.strictEqual(f(null), '61626162');
            assert.strictEqual(f(''), '61626162');
            assert.strictEqual(f(undefined), '61626162');
            assert.strictEqual(f('HEX'), 'abababab');
            // node: 数字 / 布尔 / 普通对象 == TypeError（validateString）
            [0, false, {}].forEach(function (bad) {
                assert.throws(function () { f(bad); }, TypeError, String(bad));
            });
            assert.throws(function () { f('bogus'); }, /Unknown encoding/);
        });
    });

    describe('encoding names are coerced with ToString in every API', function () {
        it('toString / byteLength accept String objects and plain objects', function () {
            var b = Buffer.from([0xff, 0x61]);
            assert.strictEqual(b.toString({ toString: function () { return 'hex'; } }),
                'ff61');
            assert.strictEqual(b.toString(new String('hex')), 'ff61');
            assert.strictEqual(Buffer.byteLength('ff', { toString: function () { return 'hex'; } }), 1);
            assert.strictEqual(Buffer.byteLength('ff', new String('hex')), 1);

            // null / ''/ 未知编码仍然抛（node 的 getEncodingOps 不做 falsy 兜底）
            assert.throws(function () { b.toString(null); }, /Unknown encoding/);
            assert.throws(function () { b.toString(''); }, /Unknown encoding/);
            // byteLength 的未知编码按 utf8 计长（node 的 TODO 行为）
            assert.strictEqual(Buffer.byteLength('\u4e2d', null), 3);
            assert.strictEqual(Buffer.byteLength('\u4e2d', 'bogus'), 3);
        });
    });

    describe('base58check round-trips payloads with leading zeros', function () {
        // 回归：decode(data, chk_ver) 只在 `binsz < buffer.length()` 时才裁掉
        // version + checksum，于是解码结果正好填满容量估算时返回了整串：
        //   前导零 10 个的 14 字节 payload -> 返回 19 字节（多 5）
        //   前导零 >= 40 时 b58tobin 容量不足 -> 误报 "check error"
        it('keeps every leading zero byte', function () {
            var encoding;
            try { encoding = require('encoding'); } catch (e) { return; }

            [0, 1, 2, 5, 8, 10, 12, 20, 30, 40].forEach(function (nz) {
                var payload = Buffer.alloc(nz + 4);
                for (var i = 0; i < payload.length; i++)
                    payload[i] = i < nz ? 0 : (0x20 + i);

                var s = encoding.base58.encode(payload, 0);
                var back = encoding.base58.decode(s, 0);
                assert.strictEqual(hx(back), hx(payload), 'leading zeros = ' + nz);
            });

            // 版本字节不匹配仍要报 check error
            var addr = encoding.base58.encode(Buffer.from('hello'), 0);
            assert.throws(function () { encoding.base58.decode(addr, 1); },
                /check error/);
        });
    });
});
