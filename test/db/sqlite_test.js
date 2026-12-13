// SQLite connection and universal SQL tests.
var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var {
    db, os, fs, path, coroutine, assert, vmid, sql_server, remove_db_files, _test
} = require('./_helpers');

var tmp = require('../_helpers/tmp');

describe("sqlite", () => {
    describe("sqlite", () => {
        var dbFile = tmp.path('db-sqlite-' + vmid + '.db');
        var conn_str = 'sqlite:' + dbFile;
        after(() => {
            remove_db_files(dbFile);
        });
        _test('sqlite', conn_str);

        it("typed array params bind as blob", () => {
            var conn = db.open(conn_str);
            conn.execute('DROP TABLE IF EXISTS test_params');
            conn.execute('CREATE TABLE test_params (id INTEGER PRIMARY KEY, v BLOB)');
            var stmt = conn.prepare('insert into test_params(v) values(?)');

            // Plain v8 typed arrays used to reach the fiber as Variant::VT_JSValue
            // (a v8::Local handle) and crash while binding.
            stmt.run(new Uint8Array([1, 2, 3, 255]));

            var ab = new ArrayBuffer(3);
            new Uint8Array(ab).set([7, 8, 9]);
            stmt.run(ab);

            var dvbuf = new ArrayBuffer(3);
            new Uint8Array(dvbuf).set([4, 5, 6]);
            stmt.run(new DataView(dvbuf));

            // Other JS objects fall back to their string form instead of crashing.
            stmt.run({ toString() { return 'obj-param'; } });

            var rows = conn.execute('select v, typeof(v) as ty from test_params order by id');
            assert.equal(rows[0].ty, 'blob');
            assert.equal(rows[0].v.toString('hex'), '010203ff');
            assert.equal(rows[1].v.toString('hex'), '070809');
            assert.equal(rows[2].v.toString('hex'), '040506');
            assert.equal(rows[3].v, 'obj-param');

            // get / all / conn.iterate take the same conversion path.
            var row = conn.prepare('select v from test_params where v = ?')
                .get(new Uint8Array([1, 2, 3, 255]));
            assert.equal(row.v.toString('hex'), '010203ff');

            var it = conn.iterate('select v from test_params where v = ?', new Uint8Array([7, 8, 9]));
            var nr = it.next();
            assert.equal(nr.done, false);
            assert.equal(nr.value.v.toString('hex'), '070809');
            it.return();

            conn.execute('DROP TABLE test_params');
            conn.close();
        });

        it("check synchronous mode", () => {
            var conn = db.open(conn_str);
            var synchronous = conn.execute("PRAGMA synchronous;")[0].synchronous;
            conn.close();

            assert.equal(synchronous, 1);
        });

        it("check journal mode", () => {
            var conn = db.open(conn_str);
            var journal_mode = conn.execute("PRAGMA journal_mode;")[0].journal_mode;
            conn.close();
            assert.equal(journal_mode, "wal");
        });

        it("fulltext search fts5", () => {
            var conn = db.open(conn_str);

            conn.execute('CREATE VIRTUAL TABLE email USING fts5(sender, title, body)');
            conn.execute("insert into email(sender, title, body) values('tom cat', 'some titles', 'this is body')");
            conn.execute("insert into email(sender, title, body) values('响马', '这里是标题yes', 'this这里是身体')");

            // 基础 MATCH 查询
            var rs = conn.execute("SELECT * FROM email WHERE email MATCH 'body'");
            assert.equal(rs.length, 1);
            assert.equal(rs[0].sender, "tom cat");

            // 字段限定查询
            var rs2 = conn.execute("SELECT * FROM email WHERE email MATCH 'sender:tom'");
            assert.equal(rs2.length, 1);
            assert.equal(rs2[0].sender, "tom cat");

            // 短语查询(用引号包裹成 phrase)
            var rs3 = conn.execute('SELECT * FROM email WHERE email MATCH \'"tom cat"\'');
            assert.equal(rs3.length, 1);
            assert.equal(rs3[0].sender, "tom cat");

            // 前缀查询
            var rs4 = conn.execute("SELECT * FROM email WHERE email MATCH 'ti*'");
            assert.equal(rs4.length, 1);
            assert.equal(rs4[0].title, "some titles");

            // 布尔查询
            var rs5 = conn.execute("SELECT * FROM email WHERE email MATCH 'tom OR 响马'");
            assert.equal(rs5.length, 2);

            // 排序: bm25
            var rs6 = conn.execute("SELECT sender, bm25(email) AS rank FROM email WHERE email MATCH 'body OR 响马' ORDER BY rank");
            assert.equal(rs6.length, 2);

            // 高亮与摘要
            var rs7 = conn.execute("SELECT highlight(email, 1, '[', ']') AS h FROM email WHERE email MATCH 'titles'");
            assert.equal(rs7.length, 1);
            assert.equal(rs7[0].h, "some [titles]");

            // snippet
            var rs8 = conn.execute("SELECT snippet(email, 2, '[', ']', '...', 5) AS s FROM email WHERE email MATCH 'body'");
            assert.equal(rs8.length, 1);
            assert.ok(rs8[0].s.indexOf('[body]') >= 0 || rs8[0].s.indexOf('body') >= 0);

            // rowid 查询
            conn.execute("DELETE FROM email WHERE rowid = 1");
            conn.execute("insert into email(sender, title, body, rowid) values('alice', 'hello', 'world', 100)");
            var rs9 = conn.execute('SELECT sender FROM email WHERE rowid = 100');
            assert.equal(rs9.length, 1);
            assert.equal(rs9[0].sender, "alice");

            // 删除后查询
            var rs10 = conn.execute('SELECT * FROM email');
            assert.equal(rs10.length, 2);

            // 修改
            conn.execute("UPDATE email SET sender='bob' WHERE rowid=100");
            var rs11 = conn.execute('SELECT sender FROM email WHERE rowid=100');
            assert.equal(rs11[0].sender, "bob");

            conn.close();
        });

        it("fts5 tokenize unicode61", () => {
            var conn = db.open(conn_str);

            // unicode61 默认 tokenizer
            conn.execute("CREATE VIRTUAL TABLE ft_u61 USING fts5(content, tokenize = 'unicode61')");
            conn.execute("insert into ft_u61(content) values('Hello World FIBJS')");
            conn.execute("insert into ft_u61(content) values('另一个世界')");

            // 大小写不敏感
            var rs = conn.execute("SELECT * FROM ft_u61 WHERE ft_u61 MATCH 'hello'");
            assert.equal(rs.length, 1);
            assert.equal(rs[0].content, "Hello World FIBJS");

            var rs2 = conn.execute("SELECT * FROM ft_u61 WHERE ft_u61 MATCH 'FIBJS'");
            assert.equal(rs2.length, 1);

            conn.close();
        });

        it("fts5 tokenize porter", () => {
            var conn = db.open(conn_str);

            // porter tokenizer(基于 unicode61 的词干提取)
            conn.execute("CREATE VIRTUAL TABLE ft_porter USING fts5(content, tokenize = 'porter')");
            conn.execute("insert into ft_porter(content) values('running runners ran')");
            conn.execute("insert into ft_porter(content) values('quickly runs the race')");

            // 词干提取: run 可以匹配 running/runners/runs
            var rs = conn.execute("SELECT * FROM ft_porter WHERE ft_porter MATCH 'run'");
            assert.equal(rs.length, 2);

            conn.close();
        });

        it("fts5 tokenize ascii", () => {
            var conn = db.open(conn_str);

            // ascii tokenizer
            conn.execute("CREATE VIRTUAL TABLE ft_ascii USING fts5(content, tokenize = 'ascii')");
            conn.execute("insert into ft_ascii(content) values('hello world')");
            conn.execute("insert into ft_ascii(content) values('case insensitive search')");

            var rs = conn.execute("SELECT * FROM ft_ascii WHERE ft_ascii MATCH 'HELLO'");
            assert.equal(rs.length, 1);
            assert.equal(rs[0].content, "hello world");

            conn.close();
        });

        it("fts5 multi-table join", () => {
            var conn = db.open(conn_str);

            conn.execute('CREATE VIRTUAL TABLE docs USING fts5(title, body)');
            conn.execute('CREATE TABLE docs_meta(id INTEGER PRIMARY KEY, author TEXT)');

            conn.execute("insert into docs(title, body, rowid) values('fts5 guide', 'introduction to full text search', 1)");
            conn.execute("insert into docs(title, body, rowid) values('advanced sql', 'complex queries and joins', 2)");
            conn.execute("insert into docs_meta(id, author) values(1, 'alice')");
            conn.execute("insert into docs_meta(id, author) values(2, 'bob')");

            // join fts5 表与普通表(MATCH 左操作数必须用表名而非别名)
            var rs = conn.execute(
                "SELECT docs.title, m.author FROM docs JOIN docs_meta AS m ON docs.rowid = m.id WHERE docs MATCH 'search' ORDER BY m.author"
            );
            assert.equal(rs.length, 1);
            assert.equal(rs[0].title, "fts5 guide");
            assert.equal(rs[0].author, "alice");

            conn.close();
        });

        it("fts5 rank function", () => {
            var conn = db.open(conn_str);

            conn.execute('CREATE VIRTUAL TABLE ft_rank USING fts5(content)');
            conn.execute("insert into ft_rank(content) values('the quick brown fox')");
            conn.execute("insert into ft_rank(content) values('the lazy dog')");
            conn.execute("insert into ft_rank(content) values('the fox and the hound')");

            // 按 bm25 排序
            var rs = conn.execute(
                "SELECT content, bm25(ft_rank) AS rank FROM ft_rank WHERE ft_rank MATCH 'fox' ORDER BY rank"
            );
            assert.equal(rs.length, 2);

            // rank 列(默认排序权重)
            var rs2 = conn.execute(
                "SELECT content, rank FROM ft_rank WHERE ft_rank MATCH 'the' ORDER BY rank"
            );
            assert.equal(rs2.length, 3);

            conn.close();
        });

        it("fts5 special syntax", () => {
            var conn = db.open(conn_str);

            conn.execute('CREATE VIRTUAL TABLE ft_syn USING fts5(content)');
            conn.execute("insert into ft_syn(content) values('apple banana cherry')");

            // NEAR 查询(语法:NEAR(phrase1 phrase2 [, N]))
            var rs = conn.execute("SELECT * FROM ft_syn WHERE ft_syn MATCH 'NEAR(apple banana)'");
            assert.equal(rs.length, 1);

            // NEAR 带距离参数
            var rs2 = conn.execute("SELECT * FROM ft_syn WHERE ft_syn MATCH 'NEAR(apple banana, 5)'");
            assert.equal(rs2.length, 1);

            // 列过滤器(应用于整个表)
            conn.execute("insert into ft_syn(content) values('banana apple grape')");

            // 按相关度排序
            var rs3 = conn.execute("SELECT content, bm25(ft_syn) AS r FROM ft_syn WHERE ft_syn MATCH 'apple' ORDER BY r");
            assert.equal(rs3.length, 2);

            // 事务支持
            conn.execute('BEGIN TRANSACTION');
            conn.execute("insert into ft_syn(content) values('in transaction')");
            conn.execute('COMMIT');

            var rs4 = conn.execute("SELECT * FROM ft_syn WHERE ft_syn MATCH 'transaction'");
            assert.equal(rs4.length, 1);

            conn.close();
        });

        it("fts5 contentless table", () => {
            var conn = db.open(conn_str);

            // contentless 表:不存储原文,节省空间
            conn.execute("CREATE VIRTUAL TABLE ft_c USING fts5(content, content='')");
            conn.execute("insert into ft_c(rowid, content) values(1, 'hello world')");
            conn.execute("insert into ft_c(rowid, content) values(2, 'fibjs sqlite fts5')");

            // 可正常 MATCH 查询并返回 rowid
            var rs = conn.execute("SELECT rowid FROM ft_c WHERE ft_c MATCH 'hello'");
            assert.equal(rs.length, 1);
            assert.equal(rs[0].rowid, 1);

            // contentless 表无原文,SELECT content 返回 NULL
            var rs2 = conn.execute("SELECT content FROM ft_c WHERE ft_c MATCH 'hello'");
            assert.equal(rs2.length, 1);
            assert.isNull(rs2[0].content);

            conn.close();
        });

        it("fts5 external content table", () => {
            var conn = db.open(conn_str);

            conn.execute('CREATE TABLE articles(id INTEGER PRIMARY KEY, title TEXT, body TEXT)');
            conn.execute("insert into articles(id, title, body) values(1, 'fts5 guide', 'introduction to fts5')");
            conn.execute("insert into articles(id, title, body) values(2, 'advanced sql', 'joins and subqueries')");

            // external content 表:索引指向外部表
            conn.execute("CREATE VIRTUAL TABLE ft_articles USING fts5(title, body, content='articles', content_rowid='id')");
            conn.execute("insert into ft_articles(rowid, title, body) select id, title, body from articles");

            // 通过 fts5 查询,取得外部表内容
            var rs = conn.execute("SELECT ft_articles.rowid, title, body FROM ft_articles WHERE ft_articles MATCH 'fts5'");
            assert.equal(rs.length, 1);
            assert.equal(rs[0].title, "fts5 guide");
            assert.equal(rs[0].body, "introduction to fts5");

            conn.close();
        });

        it("backup", () => {
            var conn = db.open(conn_str);
            conn.backup(conn_str + ".backup");

            var conn1 = db.open(conn_str + ".backup");
            var rs1 = conn1.execute("select * from test");
            var rs = conn.execute("select * from test");

            assert.equal(rs[0].t1, rs1[0].t1);

            conn.close();
            conn1.close();
        });
    });

    // ---------------------------------------------------------------
    // Credential encoding probe.
    //
    // The URL is the only layer that escapes credentials: the caller
    // percent-encodes them once and the exact bytes must reach the
    // server.  `%XX` and `+` are the two sequences that expose a second
    // decoder in the driver path: psqlODBC decodes `Pwd` as form data
    // (`+` -> space, `%XX` -> byte), so a password containing them gets
    // authenticated with the wrong value.  Other ODBC drivers and the
    // native MySQL client take the value literally.
    //
    // The password intentionally has no `;`: a `;` makes the current
    // writer brace-quote the value, which already suppresses the
    // psqlODBC decode and would hide the defect.
    //
    // Contract pinned per backend:
    //   single percent-encoding  -> authenticates
    //   double percent-encoding  -> does not authenticate
    // ---------------------------------------------------------------
    var CRED_PASS = 'p0p%2B+a@b';
    var CRED_USER = 'fibjs_enc+u';
    // DM rejects some characters in user names; the password still carries
    // the sequences that matter.
    var CRED_USER_DM = 'fibjs_enc_u';
    // KODBC hashes the user name in upper case when it authenticates with
    // md5, so a lower-case probe user never authenticates on that path.
    var CRED_USER_KB = 'FIBJS_ENC_KB';

    function credUrl(conn_str, user, secret) {
        var u = new URL(conn_str);
        var host = u.hostname + (u.port ? ':' + u.port : '');

        return u.protocol + '//' + encodeURIComponent(user) + ':'
            + encodeURIComponent(secret) + '@' + host + u.pathname + u.search;
    }

    function credCreateUser(type, admin, dbname, user) {
        switch (type) {
            case 'psql':
            case 'psql_kb':
                try { admin.execute(`DROP USER IF EXISTS "${user}"`); } catch (e) { }
                admin.execute(`CREATE USER "${user}" PASSWORD '${CRED_PASS}'`);
                return () => {
                    try { admin.execute(`DROP USER IF EXISTS "${user}"`); } catch (e) { }
                };

            case 'mysql':
            case 'mysql57':
                try { admin.execute(`DROP USER IF EXISTS '${user}'@'%'`); } catch (e) { }
                admin.execute(`CREATE USER '${user}'@'%' IDENTIFIED BY '${CRED_PASS}'`);
                // the database is selected by the handshake, so the user
                // needs at least one privilege on it
                admin.execute(`GRANT SELECT ON \`${dbname}\`.* TO '${user}'@'%'`);
                return () => {
                    try { admin.execute(`DROP USER IF EXISTS '${user}'@'%'`); } catch (e) { }
                };

            case 'mssql':
                try { admin.execute(`DROP USER IF EXISTS [${user}]`); } catch (e) { }
                try { admin.execute(`DROP LOGIN [${user}]`); } catch (e) { }
                admin.execute(`CREATE LOGIN [${user}] WITH PASSWORD = N'${CRED_PASS}', CHECK_POLICY = OFF`);
                admin.execute(`CREATE USER [${user}] FOR LOGIN [${user}]`);
                return () => {
                    try { admin.execute(`DROP USER [${user}]`); } catch (e) { }
                    try { admin.execute(`DROP LOGIN [${user}]`); } catch (e) { }
                };

            case 'dm':
                try { admin.execute(`DROP USER "${user}"`); } catch (e) { }
                admin.execute(`CREATE USER "${user}" IDENTIFIED BY "${CRED_PASS}"`);
                try { admin.execute(`GRANT CREATE SESSION TO "${user}"`); } catch (e) { }
                return () => {
                    try { admin.execute(`DROP USER "${user}"`); } catch (e) { }
                };

            case 'kingbase':
                try { admin.execute(`DROP USER IF EXISTS "${user}"`); } catch (e) { }
                admin.execute(`CREATE USER "${user}" PASSWORD '${CRED_PASS}'`);
                return () => {
                    try { admin.execute(`DROP USER IF EXISTS "${user}"`); } catch (e) { }
                };

            default:
                throw new Error(`credential encoding probe: unsupported backend '${type}'`);
        }
    }

    function _test_credential_encoding(type, conn_str) {
        var user = type == 'dm' ? CRED_USER_DM
            : type == 'kingbase' ? CRED_USER_KB : CRED_USER;
        var admin = null;
        var drop = null;

        before(() => {
            admin = db.open(conn_str);
            var dbname = new URL(conn_str).pathname.replace(/^\//, '') || DBNAME;
            drop = credCreateUser(type, admin, dbname, user);

            // The probe can only observe the password when the server checks
            // it.  Homebrew PostgreSQL ships pg_hba.conf with `trust`, where
            // both the correct and the mangled value authenticate and the
            // suite would report a false pass (db-test.sh switches the macOS
            // runner to scram-sha-256).
            var passwordChecked = false;
            try {
                db.open(credUrl(conn_str, user, CRED_PASS + '-wrong')).close();
            } catch (e) {
                passwordChecked = true;
            }

            if (!passwordChecked)
                throw new Error(type + ': the server accepted a wrong password '
                    + '(pg_hba trust?); the credential encoding probe cannot observe the password');
        });

        after(() => {
            if (drop) {
                try { drop(); } catch (e) { }
            }
            if (admin)
                admin.close();
        });

        it("credentials keep their bytes through the URL (single encoding)", () => {
            var conn = db.open(credUrl(conn_str, user, CRED_PASS));

            try {
                var rs = conn.execute('select 1 as v');
                assert.equal(Number(rs[0].v), 1,
                    type + ': the password did not reach the server unchanged '
                    + '(a layer between the URL and the server decodes credentials a second time)');
            } finally {
                conn.close();
            }
        });

        it("double encoding does not authenticate", () => {
            // A second encoding is not part of the contract: if it still
            // authenticates, some layer decodes the value twice.  The user
            // name stays single-encoded so only the password is under test.
            var url = credUrl(conn_str, user, encodeURIComponent(CRED_PASS));

            assert.throws(() => {
                db.open(url);
            }, (err) => {
                assert.ok(err instanceof Error);
                return true;
            });
        });

        if (type == 'psql' || type == 'psql_kb' || type == 'kingbase') {
            // psqlODBC keeps the braces in Uid / Database / Servername and its
            // connection-string grammar has no other escape for ';', so the
            // runtime rejects the value instead of authenticating with a
            // different name.
            it("rejects a ';' in a user name or database name", () => {
                assert.throws(() => {
                    db.open(credUrl(conn_str, 'fibjs;enc', CRED_PASS));
                }, (err) => {
                    assert.equal(err.code, 'ERR_INVALID_ARG_VALUE');
                    assert.ok(err.message.indexOf('user name') > -1);
                    return true;
                });

                var u = new URL(credUrl(conn_str, user, CRED_PASS));
                u.pathname = '/fibjs;db';

                assert.throws(() => {
                    db.open(u.toString());
                }, (err) => {
                    assert.equal(err.code, 'ERR_INVALID_ARG_VALUE');
                    assert.ok(err.message.indexOf('database name') > -1);
                    return true;
                });
            });

            it("decodes the database name once", () => {
                var u = new URL(credUrl(conn_str, user, CRED_PASS));
                u.pathname = '/fibjs probe db';

                assert.throws(() => {
                    db.open(u.toString());
                }, (err) => {
                    // The server reports the decoded name; the encoded form
                    // must not survive the URL layer.
                    assert.ok(err.message.indexOf('fibjs probe db') > -1,
                        type + ': the database name was not decoded: ' + err.message);
                    assert.equal(err.message.indexOf('fibjs%20probe%20db'), -1);
                    return true;
                });
            });
        }
    }

    // if (global.full_test)
    // `let`, not `var`: describe blocks run after this loop, so a var binding
    // would leave every suite running the last configured server.
    for (let type in sql_server)
        describe(sql_server[type].desc, () => {
            _test(type, sql_server[type].conn_str);
        });

    for (let type in sql_server)
        describe(sql_server[type].desc + ' (credential encoding)', () => {
            _test_credential_encoding(type, sql_server[type].conn_str);
        });

});
