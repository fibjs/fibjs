/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/DbConnection.d.ts" />
/**
 * @description SQLite is the DbConnection implementation for SQLite databases: one file (or an
 *  in-memory database) with no server process
 *
 *  Obtained from:
 *  - `db.openSQLite(connString)` — accepts `sqlite:path`, `sqlite://path` and a bare file
 *    path;
 *  - `db.open('sqlite:path')` — the same connection through the generic entry.
 *
 *  Concepts:
 *
 *  - **File or memory**: the path is opened READWRITE|CREATE, so a missing file is created.
 *    `:memory:` opens a private in-memory database and an empty string opens a temporary
 *    on-disk database; both discard their data when the connection closes. `fileName`
 *    reports the path exactly as it was given.
 *  - **PRAGMAs**: every connection enables WAL journaling, `synchronous=normal` and
 *    `temp_store=memory`; when the file system cannot provide WAL it silently falls back to
 *    the rollback journal, and an in-memory database reports `memory` as its journal mode.
 *    The busy handler waits up to `timeout` milliseconds (default 5000) for a locked
 *    database before reporting a busy error.
 *  - **Type affinity**: SQLite stores a type per value, not per column. BLOB and binary
 *    columns come back as Buffer, DATETIME/TIMESTAMP/DATE/TIME columns are parsed into
 *    Date, NULL as null and other values as number or string. INTEGER values are read
 *    through a double, so values beyond 2^53 lose precision.
 *  - **Transactions**: begin uses `BEGIN IMMEDIATE` so a read-then-write transaction takes
 *    the WAL write lock up front instead of failing on a lock upgrade; the savepoint forms
 *    of begin/commit/rollback behave as described in DbConnection.
 *  - **Built-in extensions**: FTS5 full-text search and the `vec_index` virtual table
 *    (v2.0.0) for exact vector search; the vector extension is described below.
 *
 *  The `vec_index` extension:
 *
 *  `vec_index` stores float32 vectors partitioned by an optional text key (usually a
 *  document id) and answers exact top-k queries by inner product.
 *
 *  Table declaration:
 *  ```sql
 *  CREATE VIRTUAL TABLE vindex USING vec_index(
 *      embedding(128),   -- vector column, dimension 1..4096
 *      doc_id key,       -- optional partition key (text)
 *      ordinal order     -- optional tie-break key (integer)
 *  );
 *  ```
 *  - At least one vector column is required; at most one `key` and one `order` column are
 *    allowed. A table without `key` has one implicit partition.
 *  - Column names are matched case-insensitively; dimensions must be between 1 and 4096.
 *  - The hidden `distance` column is the top-k distance in search mode and NULL in scans.
 *    The declared columns are readable; vector columns return a float32 BLOB.
 *  - `rowid` is the application-provided integer id and must be unique.
 *
 *  Writing:
 *  - `INSERT` requires all vector columns and the key (when declared); vectors may be JSON
 *    arrays or float32 BLOBs and are normalized before they are stored.
 *  - `UPDATE` treats a NULL vector column as "unchanged"; changing the key moves the row
 *    to the new partition.
 *  - `DELETE` removes by rowid. Removing the last row of a partition removes it.
 *    `INSERT OR REPLACE` and `OR IGNORE` follow SQLite's conflict handling.
 *  - Changes made inside a transaction are visible to later statements of that
 *    transaction; `ROLLBACK` discards them and `COMMIT` makes them durable.
 *
 *  Querying:
 *  ```sql
 *  SELECT rowid, distance FROM vindex
 *   WHERE vec_search(embedding, ?) AND doc_id IN (?, ?)
 *   ORDER BY distance
 *   LIMIT 20;
 *  ```
 *  - `vec_search(column, query)` is a constraint used in `WHERE`, not a scalar function.
 *    `query` is a float32 BLOB or a JSON array. A JSON array may carry a `:k` suffix
 *    (`'[1,2,3]:50'`) to set the candidate count; `LIMIT` takes precedence when both are
 *    present, and the default is 100.
 *  - A BLOB query is used as-is: normalize it with `vec_normalize()` first so distances
 *    match `vec_distance_ip()`. JSON queries are normalized automatically.
 *  - Using `vec_search` outside a usable `WHERE` constraint (including the select list)
 *    raises an error instead of returning NULL.
 *  - Only `key = ?` and `key IN (...)` are supported on the key column. Other key
 *    constraints (`LIKE`, `<`, `IS NULL`, ...), constraints on the `order` column,
 *    `OFFSET`, and `rowid` filters combined with `vec_search` are rejected instead of
 *    silently returning wrong rows.
 *  - Results are ordered by `(distance, order, rowid)` when the declared `order` column is
 *    present.
 *  - `rowid = ?` alone is a point lookup; `key = ?`/`IN` without `vec_search` scans only
 *    those partitions. Plain scans return `distance = NULL`.
 *
 *  Functions:
 *  - `vec_search(column, query)` — the vector constraint used in `WHERE`.
 *  - `vec_distance(a, b)` — normalizes both arguments, then returns `1 - dot(a, b)`.
 *  - `vec_distance_ip(a, b)` — skips normalization and is the reference for comparing
 *    index results.
 *  - `vec_normalize(v)` — returns the normalized float32 BLOB.
 *  - `vec_version()` — returns `v2.0.0`.
 *  - `vec_stats(table)` — returns a JSON object with the row, partition and segment
 *    counts, the on-disk `bytes`, and cache counters (`cache_bytes`, `cache_limit`,
 *    `cache_hits`, `cache_misses`, `cache_evictions`, `cache_loads`).
 *  - `vec_cache_limit(table[, bytes])` — reads or sets the memory budget used by the
 *    index and returns the effective value. Without an explicit value the budget is
 *    the whole index, limited by a process-wide bound of half of physical memory
 *    (`FIBJS_VEC_RAM_LIMIT` overrides it): the row ids and order keys that stay
 *    resident are charged first, then what is left is shared between the open
 *    indexes in proportion to their size, so several tables cannot each claim half
 *    of memory. An explicit value may also be set before the table is first
 *    queried; values above the platform limit are clamped.
 *
 *  Compatibility:
 *  - An index created by the old paged format must be dropped and recreated; the error
 *    `vec_index storage format changed; drop and rebuild` reports this.
 *
 *  Example 1 — file database round trip:
 *  ```JavaScript
 *  const db = require('db');
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
 *  const conn = db.openSQLite(path.join(dir, 'notes.db'));
 *  console.log(conn.fileName.endsWith('notes.db')); // true
 *
 *  conn.execute('CREATE TABLE note (id INTEGER PRIMARY KEY, body TEXT)');
 *  conn.execute('INSERT INTO note (body) VALUES (?)', 'hello');
 *  console.log(conn.execute('SELECT COUNT(*) AS n FROM note')[0].n); // 1
 *
 *  conn.close();
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 *  Example 2 — partitioned vector search:
 *  ```JavaScript
 *  const db = require('db');
 *  const conn = db.openSQLite(':memory:');
 *
 *  conn.execute('CREATE VIRTUAL TABLE vindex USING vec_index(embedding(3), doc_id key, ordinal order)');
 *  conn.trans(() => {
 *      conn.execute('INSERT INTO vindex (rowid, embedding, doc_id, ordinal) VALUES (?, ?, ?, ?)',
 *          1, '[1,0,0]', 'doc-a', 0);
 *      conn.execute('INSERT INTO vindex (rowid, embedding, doc_id, ordinal) VALUES (?, ?, ?, ?)',
 *          2, '[0,1,0]', 'doc-a', 1);
 *      conn.execute('INSERT INTO vindex (rowid, embedding, doc_id, ordinal) VALUES (?, ?, ?, ?)',
 *          3, '[1,1,0]', 'doc-b', 0);
 *  });
 *
 *  const q = conn.execute('SELECT vec_normalize("[1,0,0]") AS v')[0].v;
 *  const hits = conn.execute(
 *      'SELECT rowid, distance FROM vindex WHERE vec_search(embedding, ?) AND doc_id = ? '
 *      + 'ORDER BY distance LIMIT 2', q, 'doc-a');
 *  console.log(hits.map(row => row.rowid)); // [1, 2]
 *
 *  const stats = JSON.parse(conn.execute("SELECT vec_stats('vindex') AS s")[0].s);
 *  console.log(stats.rows, stats.partitions, stats.cache_limit > 0); // 3 2 true
 *
 *  conn.close();
 *  ```
 *
 *  Example 3 — update, delete and the cache budget:
 *  ```JavaScript
 *  const db = require('db');
 *  const conn = db.openSQLite(':memory:');
 *
 *  conn.execute('CREATE VIRTUAL TABLE vindex USING vec_index(embedding(3))');
 *  conn.execute('INSERT INTO vindex (rowid, embedding) VALUES (?, ?)', 1, '[1,0,0]');
 *  conn.execute('INSERT INTO vindex (rowid, embedding) VALUES (?, ?)', 2, '[0,1,0]');
 *
 *  // NULL leaves an existing vector unchanged.
 *  conn.execute('UPDATE vindex SET embedding = NULL WHERE rowid = ?', 1);
 *  conn.execute('DELETE FROM vindex WHERE rowid = ?', 2);
 *
 *  const before = conn.execute("SELECT vec_cache_limit('vindex') AS v")[0].v;
 *  conn.execute("SELECT vec_cache_limit('vindex', ?) AS v", 1024 * 1024);
 *  console.log(before > 1024 * 1024); // true: the default budget is at least 64MB
 *
 *  conn.close();
 *  ```
 *
 */
declare class Class_SQLite extends Class_DbConnection {
    /**
     * @description The file name of the current database
     *
     *      Returns the path exactly as it was passed to db.openSQLite or db.open, so a relative
     *      path stays relative; `:memory:` is returned for an in-memory database and an empty
     *      string for a temporary one. The call fails with error number 20009 when the
     *      connection is closed.
     *
     */
    readonly fileName: string;

    /**
     * @description Queries and sets the database timeout in milliseconds
     *
     *      The busy timeout: how long SQLite waits for a locked database (a concurrent writer
     *      or an exclusive lock) before reporting a busy error. Default 5000; 0 disables the
     *      wait and makes a locked database fail immediately. The value is applied to the
     *      current connection and is also used by backup. Reading or assigning it on a closed
     *      connection fails with error number 20009.
     *
     *      Example — read and change the busy timeout:
     *      ```JavaScript
     *      const db = require('db');
     *      const conn = db.openSQLite(':memory:');
     *      console.log(conn.timeout); // 5000
     *      conn.timeout = 1000;
     *      console.log(conn.timeout); // 1000
     *      conn.close();
     *      ```
     *
     */
    timeout: number;

    /**
     * @description Backs up the current database to a new file
     *
     *      Copies the whole database into fileName with the SQLite online backup API,
     *      restarting on locks until the copy completes; the source connection stays open and
     *      usable while the backup runs. The destination accepts the same forms as
     *      openSQLite (`sqlite:path`, `sqlite://path` or a bare path), is created when missing
     *      and overwritten when it exists; its parent directory must already exist, otherwise
     *      the call fails with ERR_INVALID_STATE. Lock waits are bounded by timeout.
     *
     *      Example — back up a database and open the copy:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const conn = db.openSQLite(path.join(dir, 'main.db'));
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'kept');
     *      conn.backup(path.join(dir, 'backup.db'));
     *
     *      const copy = db.openSQLite(path.join(dir, 'backup.db'));
     *      console.log(copy.execute('SELECT COUNT(*) AS n FROM note')[0].n); // 1
     *      copy.close();
     *      conn.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param fileName the database file name to back up to
     */
    backup(fileName: string): void;

    backup(fileName: string, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Backs up the current database to a new file
     *
     *      Copies the whole database into fileName with the SQLite online backup API,
     *      restarting on locks until the copy completes; the source connection stays open and
     *      usable while the backup runs. The destination accepts the same forms as
     *      openSQLite (`sqlite:path`, `sqlite://path` or a bare path), is created when missing
     *      and overwritten when it exists; its parent directory must already exist, otherwise
     *      the call fails with ERR_INVALID_STATE. Lock waits are bounded by timeout.
     *
     *      Example — back up a database and open the copy:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const conn = db.openSQLite(path.join(dir, 'main.db'));
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'kept');
     *      conn.backup(path.join(dir, 'backup.db'));
     *
     *      const copy = db.openSQLite(path.join(dir, 'backup.db'));
     *      console.log(copy.execute('SELECT COUNT(*) AS n FROM note')[0].n); // 1
     *      copy.close();
     *      conn.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param fileName the database file name to back up to
     */
    backupSync(fileName: string): void;

    /**
     * @description Backs up the current database to a new file
     *
     *      Copies the whole database into fileName with the SQLite online backup API,
     *      restarting on locks until the copy completes; the source connection stays open and
     *      usable while the backup runs. The destination accepts the same forms as
     *      openSQLite (`sqlite:path`, `sqlite://path` or a bare path), is created when missing
     *      and overwritten when it exists; its parent directory must already exist, otherwise
     *      the call fails with ERR_INVALID_STATE. Lock waits are bounded by timeout.
     *
     *      Example — back up a database and open the copy:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const conn = db.openSQLite(path.join(dir, 'main.db'));
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'kept');
     *      conn.backup(path.join(dir, 'backup.db'));
     *
     *      const copy = db.openSQLite(path.join(dir, 'backup.db'));
     *      console.log(copy.execute('SELECT COUNT(*) AS n FROM note')[0].n); // 1
     *      copy.close();
     *      conn.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param fileName the database file name to back up to
     */
    backupAsync(fileName: string): Promise<void>;

    /**
     * @description Sets the encryption key for the current database
     *
     *      Must be called on an open connection before the first statement; once a
     *      statement has run, the connection rejects the call with ERR_INVALID_STATE
     *      (and the key cannot be changed with this method afterwards). A non-empty
     *      passphrase is required, and calling setKey twice is rejected as well.
     *
     *      The key is handed to SQLite3MC and is never included in the connection
     *      string or in the value of fileName. Connections that never call setKey
     *      keep using plaintext SQLite exactly as before. Setting a key does not
     *      convert an existing plaintext database in place: opening one with a key
     *      fails when the first statement reads it; create a new encrypted database
     *      or use a future rekey/export path for existing data. A wrong key is
     *      likewise reported when the first statement reads the database.
     *
     *      Example — create and reopen an encrypted database:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const file = path.join(dir, 'secret.db');
     *      const conn = db.openSQLite(file);
     *      conn.setKey('secret');
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'hello');
     *      conn.close();
     *
     *      const reopened = db.openSQLite(file);
     *      reopened.setKey('secret');
     *      console.log(reopened.execute('SELECT body FROM note')[0].body); // hello
     *      reopened.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param key the non-empty encryption passphrase
     */
    setKey(key: string): void;

    setKey(key: string, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Sets the encryption key for the current database
     *
     *      Must be called on an open connection before the first statement; once a
     *      statement has run, the connection rejects the call with ERR_INVALID_STATE
     *      (and the key cannot be changed with this method afterwards). A non-empty
     *      passphrase is required, and calling setKey twice is rejected as well.
     *
     *      The key is handed to SQLite3MC and is never included in the connection
     *      string or in the value of fileName. Connections that never call setKey
     *      keep using plaintext SQLite exactly as before. Setting a key does not
     *      convert an existing plaintext database in place: opening one with a key
     *      fails when the first statement reads it; create a new encrypted database
     *      or use a future rekey/export path for existing data. A wrong key is
     *      likewise reported when the first statement reads the database.
     *
     *      Example — create and reopen an encrypted database:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const file = path.join(dir, 'secret.db');
     *      const conn = db.openSQLite(file);
     *      conn.setKey('secret');
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'hello');
     *      conn.close();
     *
     *      const reopened = db.openSQLite(file);
     *      reopened.setKey('secret');
     *      console.log(reopened.execute('SELECT body FROM note')[0].body); // hello
     *      reopened.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param key the non-empty encryption passphrase
     */
    setKeySync(key: string): void;

    /**
     * @description Sets the encryption key for the current database
     *
     *      Must be called on an open connection before the first statement; once a
     *      statement has run, the connection rejects the call with ERR_INVALID_STATE
     *      (and the key cannot be changed with this method afterwards). A non-empty
     *      passphrase is required, and calling setKey twice is rejected as well.
     *
     *      The key is handed to SQLite3MC and is never included in the connection
     *      string or in the value of fileName. Connections that never call setKey
     *      keep using plaintext SQLite exactly as before. Setting a key does not
     *      convert an existing plaintext database in place: opening one with a key
     *      fails when the first statement reads it; create a new encrypted database
     *      or use a future rekey/export path for existing data. A wrong key is
     *      likewise reported when the first statement reads the database.
     *
     *      Example — create and reopen an encrypted database:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const file = path.join(dir, 'secret.db');
     *      const conn = db.openSQLite(file);
     *      conn.setKey('secret');
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'hello');
     *      conn.close();
     *
     *      const reopened = db.openSQLite(file);
     *      reopened.setKey('secret');
     *      console.log(reopened.execute('SELECT body FROM note')[0].body); // hello
     *      reopened.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param key the non-empty encryption passphrase
     */
    setKeyAsync(key: string): Promise<void>;

}


/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/DbConnection.d.ts" />
/**
 * The promise variant of the SQLite class: async methods return a Promise as their primary form, and no callback overload is bound (the promise prototype rejects a callback with 20001).
 */
declare class Class_SQLitePromise extends Class_DbConnectionPromise {
    /**
     * @description The file name of the current database
     *
     *      Returns the path exactly as it was passed to db.openSQLite or db.open, so a relative
     *      path stays relative; `:memory:` is returned for an in-memory database and an empty
     *      string for a temporary one. The call fails with error number 20009 when the
     *      connection is closed.
     *
     */
    readonly fileName: string;

    /**
     * @description Queries and sets the database timeout in milliseconds
     *
     *      The busy timeout: how long SQLite waits for a locked database (a concurrent writer
     *      or an exclusive lock) before reporting a busy error. Default 5000; 0 disables the
     *      wait and makes a locked database fail immediately. The value is applied to the
     *      current connection and is also used by backup. Reading or assigning it on a closed
     *      connection fails with error number 20009.
     *
     *      Example — read and change the busy timeout:
     *      ```JavaScript
     *      const db = require('db');
     *      const conn = db.openSQLite(':memory:');
     *      console.log(conn.timeout); // 5000
     *      conn.timeout = 1000;
     *      console.log(conn.timeout); // 1000
     *      conn.close();
     *      ```
     *
     */
    timeout: number;

    /**
     * @description Backs up the current database to a new file
     *
     *      Copies the whole database into fileName with the SQLite online backup API,
     *      restarting on locks until the copy completes; the source connection stays open and
     *      usable while the backup runs. The destination accepts the same forms as
     *      openSQLite (`sqlite:path`, `sqlite://path` or a bare path), is created when missing
     *      and overwritten when it exists; its parent directory must already exist, otherwise
     *      the call fails with ERR_INVALID_STATE. Lock waits are bounded by timeout.
     *
     *      Example — back up a database and open the copy:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const conn = db.openSQLite(path.join(dir, 'main.db'));
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'kept');
     *      conn.backup(path.join(dir, 'backup.db'));
     *
     *      const copy = db.openSQLite(path.join(dir, 'backup.db'));
     *      console.log(copy.execute('SELECT COUNT(*) AS n FROM note')[0].n); // 1
     *      copy.close();
     *      conn.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param fileName the database file name to back up to
     */
    backup(fileName: string): Promise<void>;

    /**
     * @description Backs up the current database to a new file
     *
     *      Copies the whole database into fileName with the SQLite online backup API,
     *      restarting on locks until the copy completes; the source connection stays open and
     *      usable while the backup runs. The destination accepts the same forms as
     *      openSQLite (`sqlite:path`, `sqlite://path` or a bare path), is created when missing
     *      and overwritten when it exists; its parent directory must already exist, otherwise
     *      the call fails with ERR_INVALID_STATE. Lock waits are bounded by timeout.
     *
     *      Example — back up a database and open the copy:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const conn = db.openSQLite(path.join(dir, 'main.db'));
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'kept');
     *      conn.backup(path.join(dir, 'backup.db'));
     *
     *      const copy = db.openSQLite(path.join(dir, 'backup.db'));
     *      console.log(copy.execute('SELECT COUNT(*) AS n FROM note')[0].n); // 1
     *      copy.close();
     *      conn.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param fileName the database file name to back up to
     */
    backupSync(fileName: string): void;

    /**
     * @description Backs up the current database to a new file
     *
     *      Copies the whole database into fileName with the SQLite online backup API,
     *      restarting on locks until the copy completes; the source connection stays open and
     *      usable while the backup runs. The destination accepts the same forms as
     *      openSQLite (`sqlite:path`, `sqlite://path` or a bare path), is created when missing
     *      and overwritten when it exists; its parent directory must already exist, otherwise
     *      the call fails with ERR_INVALID_STATE. Lock waits are bounded by timeout.
     *
     *      Example — back up a database and open the copy:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const conn = db.openSQLite(path.join(dir, 'main.db'));
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'kept');
     *      conn.backup(path.join(dir, 'backup.db'));
     *
     *      const copy = db.openSQLite(path.join(dir, 'backup.db'));
     *      console.log(copy.execute('SELECT COUNT(*) AS n FROM note')[0].n); // 1
     *      copy.close();
     *      conn.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param fileName the database file name to back up to
     */
    backupAsync(fileName: string): Promise<void>;

    /**
     * @description Sets the encryption key for the current database
     *
     *      Must be called on an open connection before the first statement; once a
     *      statement has run, the connection rejects the call with ERR_INVALID_STATE
     *      (and the key cannot be changed with this method afterwards). A non-empty
     *      passphrase is required, and calling setKey twice is rejected as well.
     *
     *      The key is handed to SQLite3MC and is never included in the connection
     *      string or in the value of fileName. Connections that never call setKey
     *      keep using plaintext SQLite exactly as before. Setting a key does not
     *      convert an existing plaintext database in place: opening one with a key
     *      fails when the first statement reads it; create a new encrypted database
     *      or use a future rekey/export path for existing data. A wrong key is
     *      likewise reported when the first statement reads the database.
     *
     *      Example — create and reopen an encrypted database:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const file = path.join(dir, 'secret.db');
     *      const conn = db.openSQLite(file);
     *      conn.setKey('secret');
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'hello');
     *      conn.close();
     *
     *      const reopened = db.openSQLite(file);
     *      reopened.setKey('secret');
     *      console.log(reopened.execute('SELECT body FROM note')[0].body); // hello
     *      reopened.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param key the non-empty encryption passphrase
     */
    setKey(key: string): Promise<void>;

    /**
     * @description Sets the encryption key for the current database
     *
     *      Must be called on an open connection before the first statement; once a
     *      statement has run, the connection rejects the call with ERR_INVALID_STATE
     *      (and the key cannot be changed with this method afterwards). A non-empty
     *      passphrase is required, and calling setKey twice is rejected as well.
     *
     *      The key is handed to SQLite3MC and is never included in the connection
     *      string or in the value of fileName. Connections that never call setKey
     *      keep using plaintext SQLite exactly as before. Setting a key does not
     *      convert an existing plaintext database in place: opening one with a key
     *      fails when the first statement reads it; create a new encrypted database
     *      or use a future rekey/export path for existing data. A wrong key is
     *      likewise reported when the first statement reads the database.
     *
     *      Example — create and reopen an encrypted database:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const file = path.join(dir, 'secret.db');
     *      const conn = db.openSQLite(file);
     *      conn.setKey('secret');
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'hello');
     *      conn.close();
     *
     *      const reopened = db.openSQLite(file);
     *      reopened.setKey('secret');
     *      console.log(reopened.execute('SELECT body FROM note')[0].body); // hello
     *      reopened.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param key the non-empty encryption passphrase
     */
    setKeySync(key: string): void;

    /**
     * @description Sets the encryption key for the current database
     *
     *      Must be called on an open connection before the first statement; once a
     *      statement has run, the connection rejects the call with ERR_INVALID_STATE
     *      (and the key cannot be changed with this method afterwards). A non-empty
     *      passphrase is required, and calling setKey twice is rejected as well.
     *
     *      The key is handed to SQLite3MC and is never included in the connection
     *      string or in the value of fileName. Connections that never call setKey
     *      keep using plaintext SQLite exactly as before. Setting a key does not
     *      convert an existing plaintext database in place: opening one with a key
     *      fails when the first statement reads it; create a new encrypted database
     *      or use a future rekey/export path for existing data. A wrong key is
     *      likewise reported when the first statement reads the database.
     *
     *      Example — create and reopen an encrypted database:
     *      ```JavaScript
     *      const db = require('db');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-sqlite-'));
     *      const file = path.join(dir, 'secret.db');
     *      const conn = db.openSQLite(file);
     *      conn.setKey('secret');
     *      conn.execute('CREATE TABLE note (body TEXT)');
     *      conn.execute('INSERT INTO note (body) VALUES (?)', 'hello');
     *      conn.close();
     *
     *      const reopened = db.openSQLite(file);
     *      reopened.setKey('secret');
     *      console.log(reopened.execute('SELECT body FROM note')[0].body); // hello
     *      reopened.close();
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *
     *      @param key the non-empty encryption passphrase
     */
    setKeyAsync(key: string): Promise<void>;

}


declare namespace Class_SQLite {
    const promises: FIBJS.GeneralObject;
}
