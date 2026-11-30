// LevelDB connection tests.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var {
    db, os, fs, path, coroutine, assert, vmid, sql_server, remove_db_files, _test
} = require('./_helpers');

describe("db", () => {
    describe("leveldb", () => {
        after(clear_db);

        function clear_db() {
            try {
                fs.readdir(path.join(__dirname, "testdb" + vmid)).forEach((s) => {
                    fs.unlink(path.join(__dirname, "testdb" + vmid, s));
                });

                fs.rmdir(path.join(__dirname, "testdb" + vmid));
            } catch (e) { };
        }

        it('open/close', () => {
            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            ldb.close();
            clear_db();
        });

        it('set/get', () => {
            var b = "bbbbb";
            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            ldb.set("test", b);
            assert.equal(ldb.get("test").toString(), "bbbbb");
            ldb.close();
            clear_db();
        });

        it('binary Key', () => {
            var b = "bbbbb1";
            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            ldb.set("test1", b);
            assert.equal(ldb.get("test1").toString(), "bbbbb1");
            ldb.close();
            clear_db();
        });

        it('multi set/get', () => {
            var data = {
                "aaa": "aaa value",
                "bbb": "bbb value",
                "ccc": "ccc value",
                "ddd": "ddd value"
            };

            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            ldb.mset(data);
            assert.equal(ldb.get("aaa").toString(), "aaa value");
            assert.equal(ldb.get("bbb").toString(), "bbb value");
            assert.equal(ldb.get("ccc").toString(), "ccc value");
            assert.equal(ldb.get("ddd").toString(), "ddd value");

            assert.deepEqual(ldb.mget(['aaa', 'ccc', 'eee']), [
                new Buffer('aaa value'), new Buffer('ccc value'), null
            ]);

            ldb.close();
            clear_db();
        });

        it('remove/has', () => {
            var b = "bbbbb";
            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            assert.isNull(ldb.get("not_exists"));
            assert.isFalse(ldb.has("not_exists"));
            ldb.set("not_exists", b);
            assert.isTrue(ldb.has("not_exists"));
            ldb.remove("not_exists");
            assert.isFalse(ldb.has("not_exists"));

            ldb.set("not_exists", b);
            assert.isTrue(ldb.has("not_exists"));
            ldb.remove("not_exists");
            assert.isFalse(ldb.has("not_exists"));
            ldb.close();
            clear_db();
        });

        it('batch remove', () => {
            var data = {
                "aaa": "aaa value",
                "bbb": "bbb value",
                "ccc": "ccc value",
                "ddd": "ddd value"
            };

            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            ldb.mset(data);

            ldb.mremove(["bbb", "ddd"]);

            assert.equal(ldb.get("aaa").toString(), "aaa value");
            assert.isNull(ldb.get("bbb"));
            assert.equal(ldb.get("ccc").toString(), "ccc value");
            assert.isNull(ldb.get("ddd"));

            ldb.close();
            clear_db();
        });

        it('begin/commit', () => {
            var b = "bbbbb";
            var c = "ccccc";
            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

            ldb.set("test", b);
            assert.equal(ldb.get("test").toString(), "bbbbb");

            var tr = ldb.begin();

            tr.set("test", c);
            assert.equal(ldb.get("test").toString(), "bbbbb");

            tr.commit();

            assert.equal(ldb.get("test").toString(), "ccccc");

            ldb.close();
            clear_db();
        });

        it('begin/close', () => {
            var b = "bbbbb";
            var c = "ccccc";
            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

            ldb.set("test", b);
            assert.equal(ldb.get("test").toString(), "bbbbb");

            var tr = ldb.begin();

            tr.set("test", c);
            assert.equal(ldb.get("test").toString(), "bbbbb");

            tr.close();

            assert.equal(ldb.get("test").toString(), "bbbbb");

            ldb.close();
            clear_db();
        });

        it('firstKey', () => {
            var data = {
                "ccc": "ccc value",
                "aaa": "aaa value",
                "bbb": "bbb value",
                "ddd": "ddd value"
            };

            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

            var count = 0;
            ldb.forEach((v, k) => {
                count++;
            });
            assert.equal(count, 0);

            ldb.mset(data);

            assert.equal(ldb.firstKey().toString(), "aaa");

            ldb.close();
            clear_db();
        });

        it('lastKey', () => {
            var data = {
                "ccc": "ccc value",
                "aaa": "aaa value",
                "bbb": "bbb value",
                "ddd": "ddd value"
            };

            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

            var count = 0;
            ldb.forEach((v, k) => {
                count++;
            });
            assert.equal(count, 0);

            ldb.mset(data);

            assert.equal(ldb.lastKey().toString(), "ddd");

            ldb.close();
            clear_db();
        });

        describe('forEach', () => {
            it('forEach()', () => {
                var data = {
                    "ccc": "ccc value",
                    "aaa": "aaa value",
                    "bbb": "bbb value",
                    "ddd": "ddd value"
                };

                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                var count = 0;
                ldb.forEach((v, k) => {
                    count++;
                });
                assert.equal(count, 0);

                ldb.mset(data);

                const keys = [];
                const values = [];
                ldb.forEach((v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['aaa', 'bbb', 'ccc', 'ddd']);
                assert.deepEqual(values, ['aaa value', 'bbb value', 'ccc value', 'ddd value']);

                ldb.close();
                clear_db();
            });

            it('forEach(from)', () => {
                var data = {
                    "ccc": "ccc value",
                    "aaa": "aaa value",
                    "bbb": "bbb value",
                    "ddd": "ddd value"
                };

                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                var count = 0;
                ldb.forEach((v, k) => {
                    count++;
                });
                assert.equal(count, 0);

                ldb.mset(data);

                var keys = [];
                var values = [];
                ldb.forEach("aab", (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['bbb', 'ccc', 'ddd']);
                assert.deepEqual(values, ['bbb value', 'ccc value', 'ddd value']);

                var keys = [];
                var values = [];
                ldb.forEach("bbb", (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['bbb', 'ccc', 'ddd']);
                assert.deepEqual(values, ['bbb value', 'ccc value', 'ddd value']);

                ldb.close();
                clear_db();
            });

            it('forEach(from, to)', () => {
                var data = {
                    "ccc": "ccc value",
                    "aaa": "aaa value",
                    "bbb": "bbb value",
                    "ddd": "ddd value"
                };

                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                var count = 0;
                ldb.forEach((v, k) => {
                    count++;
                });
                assert.equal(count, 0);

                ldb.mset(data);

                var keys = [];
                var values = [];
                ldb.forEach("aab", "ddd", (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['bbb', 'ccc']);
                assert.deepEqual(values, ['bbb value', 'ccc value']);

                var keys = [];
                var values = [];
                ldb.forEach("bbb", "ddc", (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['bbb', 'ccc']);
                assert.deepEqual(values, ['bbb value', 'ccc value']);

                ldb.close();
                clear_db();
            });

            describe('forEach(opt)', () => {
                it('skip', () => {
                    var data = {
                        "ccc": "ccc value",
                        "aaa": "aaa value",
                        "bbb": "bbb value",
                        "ddd": "ddd value"
                    };

                    var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                    var count = 0;
                    ldb.forEach((v, k) => {
                        count++;
                    });
                    assert.equal(count, 0);

                    ldb.mset(data);

                    var keys = [];
                    var values = [];
                    ldb.forEach({ skip: 1 }, (v, k) => {
                        keys.push(k.toString());
                        values.push(v.toString());
                    });

                    assert.deepEqual(keys, ['bbb', 'ccc', 'ddd']);
                    assert.deepEqual(values, ['bbb value', 'ccc value', 'ddd value']);

                    ldb.close();
                    clear_db();
                });
            });

            it('limit', () => {
                var data = {
                    "ccc": "ccc value",
                    "aaa": "aaa value",
                    "bbb": "bbb value",
                    "ddd": "ddd value"
                };

                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                var count = 0;
                ldb.forEach((v, k) => {
                    count++;
                });
                assert.equal(count, 0);

                ldb.mset(data);

                var keys = [];
                var values = [];
                ldb.forEach({ limit: 2 }, (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['aaa', 'bbb']);
                assert.deepEqual(values, ['aaa value', 'bbb value']);

                ldb.close();
                clear_db();
            });

            it('reverse', () => {
                var data = {
                    "ccc": "ccc value",
                    "aaa": "aaa value",
                    "bbb": "bbb value",
                    "ddd": "ddd value"
                };

                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                var count = 0;
                ldb.forEach((v, k) => {
                    count++;
                });
                assert.equal(count, 0);

                ldb.mset(data);

                var keys = [];
                var values = [];
                ldb.forEach({ reverse: true }, (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['ddd', 'ccc', 'bbb', 'aaa']);
                assert.deepEqual(values, ['ddd value', 'ccc value', 'bbb value', 'aaa value']);

                var keys = [];
                var values = [];
                ldb.forEach("ccc", { reverse: true }, (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['ccc', 'bbb', 'aaa']);
                assert.deepEqual(values, ['ccc value', 'bbb value', 'aaa value']);

                var keys = [];
                var values = [];
                ldb.forEach("ccd", { reverse: true }, (v, k) => {
                    keys.push(k.toString());
                    values.push(v.toString());
                });

                assert.deepEqual(keys, ['ccc', 'bbb', 'aaa']);
                assert.deepEqual(values, ['ccc value', 'bbb value', 'aaa value']);
                ldb.close();
                clear_db();
            });
        });

        describe('union keys (Buffer|String)', () => {
            it('accepts a string and a buffer as the same key', () => {
                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                ldb.set("str", "v1");
                assert.isTrue(ldb.has(Buffer.from("str")));
                assert.equal(ldb.get(Buffer.from("str")).toString(), "v1");

                ldb.set(Buffer.from("buf"), Buffer.from("v2"));
                assert.isTrue(ldb.has("buf"));
                assert.equal(ldb.get("buf").toString(), "v2");

                ldb.remove("str");
                assert.isFalse(ldb.has(Buffer.from("str")));

                ldb.close();
                clear_db();
            });

            it('keeps a binary or a multibyte key intact', () => {
                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                var key = Buffer.from([0xff, 0x00, 0xfe]);
                var value = Buffer.from([0x01, 0xff, 0x02]);
                ldb.set(key, value);

                var got = ldb.get(key);
                assert.equal(got.length, 3);
                assert.equal(got[0], 1);
                assert.equal(got[1], 255);
                assert.equal(got[2], 2);
                assert.isTrue(ldb.has(key));

                ldb.set("中文键", "中文值");
                assert.equal(ldb.get("中文键").toString(), "中文值");
                assert.isTrue(ldb.has(Buffer.from("中文键")));

                ldb.close();
                clear_db();
            });

            it('mget takes a string or a buffer per element', () => {
                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                ldb.mset({ "aaa": "aaa value", "bbb": "bbb value" });
                var values = ldb.mget(['aaa', Buffer.from('bbb'), 'missing']);
                assert.equal(values[0].toString(), "aaa value");
                assert.equal(values[1].toString(), "bbb value");
                assert.isNull(values[2]);

                ldb.close();
                clear_db();
            });

            it('forEach takes buffer bounds and the four-argument form', () => {
                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                ldb.mset({ "aaa": "1", "bbb": "2", "ccc": "3", "ddd": "4" });

                var fromBuffer = [];
                ldb.forEach(Buffer.from("bbb"), (v, k) => { fromBuffer.push(k.toString()); });
                assert.deepEqual(fromBuffer, ['bbb', 'ccc', 'ddd']);

                var range = [];
                ldb.forEach(Buffer.from("bbb"), Buffer.from("ddd"), (v, k) => { range.push(k.toString()); });
                assert.deepEqual(range, ['bbb', 'ccc']);

                var skipped = [];
                ldb.forEach("bbb", "ddd", { skip: 1 }, (v, k) => { skipped.push(k.toString()); });
                assert.deepEqual(skipped, ['ccc']);

                var limited = [];
                ldb.forEach(Buffer.from("bbb"), Buffer.from("ddd"), { limit: 1 }, (v, k) => { limited.push(k.toString()); });
                assert.deepEqual(limited, ['bbb']);

                ldb.close();
                clear_db();
            });

            it('rejects a value that is neither a string nor a buffer', () => {
                var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));

                assert.throws(() => ldb.has(123), { number: 20005 });
                assert.throws(() => ldb.has(null), { number: 20005 });
                assert.throws(() => ldb.has({}), { number: 20005 });
                assert.throws(() => ldb.set("k", {}), { number: 20005 });
                assert.throws(() => ldb.get(123), { number: 20005 });
                assert.throws(() => ldb.remove({}), { number: 20005 });

                ldb.close();
                clear_db();
            });
        });

        it('break', () => {
            var data = {
                "ccc": "ccc value",
                "aaa": "aaa value",
                "bbb": "bbb value",
                "ddd": "ddd value"
            };

            var data1 = {
                "aaa": "aaa value",
                "bbb": "bbb value"
            };

            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            ldb.mset(data);

            var count = 0;
            ldb.forEach((v, k) => {
                assert.equal(data1[k], v.toString());
                delete data1[k];
                count++;
                if (count == 2)
                    return true;
            });
            assert.equal(count, 2);

            ldb.close();
            clear_db();
        });

        it("FIX: levelDB.mget results in a segmentation fault", () => {
            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            ldb.close();
            assert.throws(() => {
                levelDB_AF = ldb.begin();
            }, { name: 'Error', number: 20009 })

            var ldb = db.openLevelDB(path.join(__dirname, "testdb" + vmid));
            levelDB_AF = ldb.begin();
            ldb.close();
            assert.throws(() => {
                levelDB_AF.mget(['str']);
            }, { name: 'Error', number: 20009 });

            ldb.close();
            clear_db();
        })
    });
});
