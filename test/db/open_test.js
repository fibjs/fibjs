// db.open protocol handling.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var {
    db, os, fs, path, coroutine, assert, vmid, sql_server, remove_db_files, _test
} = require('./_helpers');

describe("db", () => {
    describe("open", () => {
        it("returns a db connection for sql protocol", () => {
            var dbFile = path.join(__dirname, 'test.db' + vmid);
            var conn = db.open('sqlite:' + dbFile);
            assert.equal(typeof conn.execute, 'function');
            assert.equal(typeof conn.begin, 'function');
            assert.equal(conn.type, 'SQLite');
            conn.close();
            remove_db_files(dbFile);
        });

        it("rejects non-sql protocols", () => {
            assert.throws(() => {
                db.open("redis://127.0.0.1");
            }, /unknown protocol/);

            assert.throws(() => {
                db.open("leveldb:test.db");
            }, /unknown protocol/);

            assert.throws(() => {
                db.open("unknown:test.db");
            }, /unknown protocol/);
        });
    });
});
