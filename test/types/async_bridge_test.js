var { describe, it } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');
var zlib = require('zlib');
var mq = require('mq');

// The three members below are the P6b template spike: a zero-argument void
// member, a static member with two arguments and a return value, and a mixed
// overload group. They run the same paths the ASYNC_* macros do, so every
// call form is exercised here.
describe('async bridges', () => {
    describe('FileHandle.sync (0 args, void)', () => {
        var file = path.join(os.tmpdir(), 'fibjs_async_bridge_' + process.pid + '.txt');

        it('runs synchronously without a callback', () => {
            var fh = fs.open(file, 'w+');
            try {
                fh.write('payload');
                fh.sync();
                fh.datasync();
            } finally {
                fh.close();
                fs.unlink(file);
            }
        });

        it('delivers a callback', (ctx, done) => {
            var fh = fs.open(file, 'w+');
            fh.write('payload');
            fh.sync((err) => {
                try {
                    assert.ok(!err, err);
                    fh.datasync((err) => {
                        try {
                            assert.ok(!err, err);
                            fh.close();
                            fs.unlink(file);
                            done();
                        } catch (e) {
                            done(e);
                        }
                    });
                } catch (e) {
                    done(e);
                }
            });
        });
    });

    describe('zlib.deflate (static, union arguments)', () => {
        it('runs synchronously without a callback', () => {
            var packed = zlib.deflate('hello, world');
            assert.equal(zlib.inflate(packed).toString(), 'hello, world');
        });

        it('runs synchronously with an options argument', () => {
            var packed = zlib.deflate('hello, world', 9);
            assert.equal(zlib.inflate(packed).toString(), 'hello, world');
        });

        it('delivers a callback', (ctx, done) => {
            zlib.deflate('hello, world', (err, packed) => {
                try {
                    assert.ok(!err, err);
                    assert.equal(zlib.inflate(packed).toString(), 'hello, world');
                    done();
                } catch (e) {
                    done(e);
                }
            });
        });

        it('delivers a callback with an options argument', (ctx, done) => {
            zlib.deflate('hello, world', 9, (err, packed) => {
                try {
                    assert.ok(!err, err);
                    assert.equal(zlib.inflate(packed).toString(), 'hello, world');
                    done();
                } catch (e) {
                    done(e);
                }
            });
        });
    });

    describe('Message.text (mixed void/value overloads)', () => {
        it('keeps the writing form void and the reading form typed', () => {
            var m = new mq.Message();

            assert.equal(m.text('hello'), undefined);
            assert.equal(m.text(), 'hello');
        });

        it('delivers the writing form through a callback', (ctx, done) => {
            var m = new mq.Message();

            m.text('hello', (err) => {
                try {
                    assert.ok(!err, err);
                    assert.equal(m.text(), 'hello');
                    done();
                } catch (e) {
                    done(e);
                }
            });
        });

        it('delivers the reading form through a callback', (ctx, done) => {
            var m = new mq.Message();
            m.text('hello');

            m.text((err, text) => {
                try {
                    assert.ok(!err, err);
                    assert.equal(text, 'hello');
                    done();
                } catch (e) {
                    done(e);
                }
            });
        });
    });
});
