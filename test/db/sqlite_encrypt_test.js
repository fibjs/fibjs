// SQLite3MC connection encryption (SQLite.setKey) tests.
var { describe, it, before, after } = require('node:test');
var { db, os, fs, path, assert, remove_db_files } = require('./_helpers');

describe("sqlite encryption", () => {
    var dir;
    var file;

    before(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-enc-'));
        file = path.join(dir, 'secret.db');
    });

    after(() => {
        remove_db_files(file);
        fs.rmSync(dir, { recursive: true, force: true });
    });

    it("encrypts a new database and reopens it with the key", () => {
        var conn = db.openSQLite(file);
        conn.setKey('secret');
        conn.execute('CREATE TABLE note (body TEXT)');
        conn.execute('INSERT INTO note (body) VALUES (?)', 'classified payload');
        conn.close();

        var raw = fs.readFileSync(file);
        assert.notEqual(raw.slice(0, 15).toString(), 'SQLite format 3');
        assert.equal(raw.toString('latin1').indexOf('classified payload'), -1);

        conn = db.openSQLite(file);
        conn.setKey('secret');
        assert.equal(conn.execute('SELECT body FROM note')[0].body, 'classified payload');
        conn.close();
    });

    it("rejects a missing or wrong key on an encrypted database", () => {
        var enc = path.join(dir, 'missing-key.db');
        var conn = db.openSQLite(enc);
        conn.setKey('secret');
        conn.execute('CREATE TABLE note (body TEXT)');
        conn.execute('INSERT INTO note (body) VALUES (?)', 'kept');
        conn.close();

        conn = db.openSQLite(enc);
        assert.throws(() => {
            conn.execute('SELECT body FROM note');
        }, (err) => {
            assert.equal(err.errno, 26); // SQLITE_NOTADB
            return true;
        });
        conn.close();

        conn = db.openSQLite(enc);
        conn.setKey('wrong');
        assert.throws(() => {
            conn.execute('SELECT body FROM note');
        }, (err) => {
            assert.equal(err.errno, 26); // SQLITE_NOTADB
            return true;
        });
        conn.close();
        remove_db_files(enc);
    });

    it("keeps plaintext databases unchanged when setKey is never called", () => {
        var plain = path.join(dir, 'plain.db');
        var conn = db.openSQLite(plain);
        conn.execute('CREATE TABLE t (v TEXT)');
        conn.execute('INSERT INTO t VALUES (?)', 'plain');
        assert.equal(conn.execute('PRAGMA journal_mode;')[0].journal_mode, 'wal');
        conn.close();

        assert.equal(fs.readFileSync(plain).slice(0, 15).toString(), 'SQLite format 3');

        conn = db.openSQLite(plain);
        assert.equal(conn.execute('SELECT v FROM t')[0].v, 'plain');
        conn.close();
        remove_db_files(plain);
    });

    it("validates setKey arguments and call order", () => {
        var conn = db.openSQLite(path.join(dir, 'state.db'));

        assert.throws(() => {
            conn.setKey('');
        }, (err) => {
            assert.equal(err.code, 'ERR_INVALID_ARG_VALUE');
            return true;
        });

        conn.setKey('first');
        assert.throws(() => {
            conn.setKey('second');
        }, (err) => {
            assert.equal(err.code, 'ERR_INVALID_STATE');
            return true;
        });
        conn.close();

        conn = db.openSQLite(path.join(dir, 'late.db'));
        conn.execute('CREATE TABLE t (v TEXT)');
        assert.throws(() => {
            conn.setKey('late');
        }, (err) => {
            assert.equal(err.code, 'ERR_INVALID_STATE');
            return true;
        });
        conn.close();
        remove_db_files(path.join(dir, 'late.db'));
    });

    it("applies WAL, transactions and vec_index through lazy initialization", () => {
        var enc = path.join(dir, 'features.db');
        var conn = db.open('sqlite:' + enc);
        conn.setKey('secret');

        // prepare() must trigger the deferred connection PRAGMAs too.
        assert.equal(conn.prepare('PRAGMA journal_mode;').get().journal_mode, 'wal');

        conn.execute('BEGIN IMMEDIATE');
        conn.execute('CREATE TABLE note (body TEXT)');
        conn.execute('INSERT INTO note (body) VALUES (?)', 'committed');
        conn.execute('ROLLBACK');

        conn.execute('CREATE TABLE note (body TEXT)');
        conn.trans(() => {
            conn.execute('INSERT INTO note (body) VALUES (?)', 'committed');
        });
        assert.equal(conn.execute('SELECT body FROM note')[0].body, 'committed');

        conn.execute('CREATE VIRTUAL TABLE vindex USING vec_index(embedding(3), doc_id key)');
        conn.execute('INSERT INTO vindex (rowid, embedding, doc_id) VALUES (?, ?, ?)',
            1, '[1,0,0]', 'doc-a');
        conn.execute('INSERT INTO vindex (rowid, embedding, doc_id) VALUES (?, ?, ?)',
            2, '[0,1,0]', 'doc-a');
        var q = conn.execute('SELECT vec_normalize("[1,0,0]") AS v')[0].v;
        var hits = conn.execute(
            'SELECT rowid FROM vindex WHERE vec_search(embedding, ?) AND doc_id = ? ORDER BY distance LIMIT 1',
            q, 'doc-a');
        assert.equal(hits[0].rowid, 1);
        conn.close();

        conn = db.openSQLite(enc);
        conn.setKey('secret');
        assert.equal(conn.execute('SELECT COUNT(*) AS n FROM note')[0].n, 1);
        conn.close();
        remove_db_files(enc);
    });
});
