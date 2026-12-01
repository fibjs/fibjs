'use strict';

// The content-addressed cache of the packages the installer downloads. The key is
// the `integrity` the lockfile records, so an entry is exactly the bytes npm would
// have fetched: it is checked again when it is read, and an entry that fails is
// dropped instead of used.

const fs = require('fs');
const path = require('path');
const os = require('os');
const lockfile = require('internal/helpers/lockfile');

let config = {
    dir: null,          // --cache
    npm_cache: null,    // the directory npm itself calls its cache, when configured
    enabled: true,
    offline: false,
    prefer_online: false,
    readonly: false,
};

let hits = 0;
let misses = 0;

function configure(opts) {
    opts = opts || {};

    config.dir = opts.dir || null;
    config.npm_cache = opts.npm_cache || null;
    config.enabled = opts.enabled !== false;
    config.offline = opts.offline === true;
    config.prefer_online = opts.prefer_online === true;
    config.readonly = opts.readonly === true;
}

/**
 * @description the platform's own cache directory, used when neither --cache nor
 *              npm's cache directory says where packages belong. `~/Library/Caches/
 *              fibjs` already holds the WebKit cache of the runtime, so the
 *              packages live in `install/` below it
 */
function platform_default() {
    if (process.platform === 'darwin')
        return path.join(os.homedir(), 'Library', 'Caches', 'fibjs', 'install');

    if (process.platform === 'win32')
        return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
            'fibjs', 'cache', 'install');

    return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'),
        'fibjs', 'install');
}

function root() {
    // `--cache` wins, then the environment's own way of naming it, then npm's
    // cache directory (a machine npm already configured the cache for should not
    // grow a second one), then the platform directory
    if (config.dir)
        return config.dir;

    if (process.env.FIBJS_CACHE_DIR)
        return process.env.FIBJS_CACHE_DIR;

    if (config.npm_cache)
        return path.join(config.npm_cache, 'fibjs-install');

    return platform_default();
}

function ensure_dir(dir) {
    fs.mkdir(dir, { recursive: true, mode: 0o700 });
}

/**
 * @description the algorithm and hex digest a tarball is cached under, or null
 *              when the entry carries nothing to key it with (an install with
 *              `--no-strict-integrity` has no trustworthy identity to reuse)
 */
function key_for(integrity) {
    const plan = lockfile.integrity_plan(integrity);

    if (!plan || !plan.entries.length)
        return null;

    const entry = plan.entries[0];
    const hex = entry.is_hex ? entry.digest.toLowerCase() :
        Buffer.from(entry.digest, 'base64').toString('hex');

    if (!hex)
        return null;

    return { algorithm: plan.algorithm, hex: hex };
}

function path_for(key) {
    // The hex spelling of a sha512 digest is 128 characters, and with a deep
    // `--cache` directory that puts the entry past the 260-character limit the
    // Windows filesystem API accepts. Base64url carries the same digest in 86
    // characters (the two trailing padding characters are dropped) and no
    // character a filename cannot hold.
    //
    // The name is still derived from the digest alone, so the same tarball
    // lands on the same entry on every machine.
    const name = Buffer.from(key.hex, 'hex').toString('base64')
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    return path.join(root(), 'content-v1', key.algorithm, name.slice(0, 2), name.slice(2));
}

function lookup(key) {
    const file = path_for(key);

    try {
        return fs.exists(file) ? file : null;
    } catch (e) {
        return null;
    }
}

/**
 * @description put a downloaded tarball in the cache. The copy is written under a
 *              temporary name in the content directory and renamed into place: a
 *              reader never sees half a file, and two fibers writing the same key
 *              end with the same bytes. The scratch file lives at the top of
 *              `content-v1` rather than beside the entry so that a very long
 *              cache directory does not push it past the Windows path limit
 */
function store(integrity, src) {
    if (!config.enabled || config.readonly || !src)
        return null;

    const key = key_for(integrity);

    if (!key)
        return null;

    const dest = path_for(key);
    const content = path.join(root(), 'content-v1');
    const tmp = path.join(content, '.tmp-' + process.pid + '-' +
        Math.random().toString(36).slice(2));

    try {
        ensure_dir(path.dirname(dest));
        fs.copyFile(src, tmp);
        fs.rename(tmp, dest);

        return dest;
    } catch (e) {
        try { fs.unlink(tmp); } catch (e2) { /* an unlink that fails leaves a scratch file */ }

        return null;
    }
}

function drop(file) {
    try {
        fs.unlink(file);
    } catch (e) {
        // an entry that is already gone is not a failure
    }
}

function remove_tree(p) {
    try {
        const st = fs.lstat(p);

        if (st.isDirectory()) {
            fs.readdir(p).forEach(n => remove_tree(path.join(p, n)));
            fs.rmdir(p);
        } else {
            fs.unlink(p);
        }
    } catch (e) {
        // a missing entry, or one this user cannot remove: cleaning is best effort
    }
}

/**
 * @description empty the cache. Only `content-v1` goes: the directory above it is
 *              the platform's (`~/Library/Caches/fibjs` holds the runtime's WebKit
 *              cache on macOS) and is not the installer's to delete
 */
function clean() {
    remove_tree(path.join(root(), 'content-v1'));
}

function readable() {
    return config.enabled && !config.prefer_online;
}

function offline() {
    return config.offline === true;
}

function note_hit() {
    hits++;
}

function note_miss() {
    misses++;
}

function stats() {
    return { hits: hits, misses: misses };
}

exports.configure = configure;
exports.root = root;
exports.key_for = key_for;
exports.lookup = lookup;
exports.store = store;
exports.drop = drop;
exports.clean = clean;
exports.readable = readable;
exports.offline = offline;
exports.note_hit = note_hit;
exports.note_miss = note_miss;
exports.stats = stats;
