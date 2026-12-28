'use strict';

/**
 * download - getting bytes onto the disk: the wave that unpacks packages, the
 * tarball fetch (streamed, hashed, verified), the git archive path, and the
 * prebuilt addon download the installer falls back to when a package has no
 * install script to build its own.
 *
 * `mv_paths` is the work queue the plan phase fills and this module drains.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const zip = require('zip');
const child_process = require('child_process');
const coroutine = require('coroutine');

const untar = require('internal/helpers/untar');
const helpers_pkg = require('internal/helpers/package');
const helpers_string = require('internal/helpers/string');
const lockfile = require('internal/helpers/lockfile');
const install_cache = require('internal/helpers/install-cache');
const versioning = require('internal/helpers/versioning');

const CST = require('internal/constant');

const { ctx, install_log, progress_begin, progress_now_prefix,
    progress_mark_done, fail_download, throw_download_failures } =
    require('internal/install/context');
const install_util = require('internal/install/util');
const registry = require('internal/install/registry');
const target = require('internal/install/target');
const workspaces = require('internal/install/workspaces');

const mv_paths = {};
function generate_mv_paths(level_info, parent_p) {
    if (level_info.new_module) {
        for (let k in level_info.node_modules) {
            const lmod = level_info.node_modules[k];
            const bp = path.join(parent_p, 'node_modules');

            if (lmod.new_module && !lmod.reuse_disk && !lmod.workspace_package && !lmod.local_package &&
                !lmod.platform_mismatch && !install_util.omitted_by(lmod)) { // don't generate download paths for workspace/local packages, nor for a package this platform cannot run, nor for one `omit` leaves out
                const mv = k + '@' + lmod.version;

                let ps = mv_paths[mv];
                if (ps === undefined) {
                    switch (lmod.pkg_install_typeinfo.type) {
                        case 'registry':
                            ps = {
                                name: lmod.name,
                                version: lmod.version,
                                pkg_install_typeinfo: lmod.pkg_install_typeinfo,
                                bin: lmod.bin,
                                binary: lmod.binary,
                                dist: lmod.dist,
                                base_path: [bp]
                            };
                            break
                        case 'git':
                            ps = {
                                name: lmod.name,
                                version: lmod.version,
                                pkg_install_typeinfo: lmod.pkg_install_typeinfo,
                                bin: lmod.bin,
                                binary: lmod.binary,
                                dist: null,
                                base_path: [bp]
                            };
                            break
                        case 'local':
                            // local packages don't need download; skip
                            break
                    }

                    if (ps)
                        mv_paths[mv] = ps;
                } else
                    ps.base_path.push(bp);
            }

            generate_mv_paths(lmod, path.join(bp, lmod.name));
        }
    }
}

/**
 * @description a path of the other kind — a directory where a member is a file, a
 *              file where a member's directory is — is what an install that did not
 *              finish leaves behind, and what npm's tar clears as well. An install
 *              over such a tree has to put it right instead of stopping half way
 */
function clear_kind_conflict(p) {
    try {
        if (fs.lstat(p).isDirectory())
            install_util.rmdir_recursive(p);
        else
            fs.unlink(p);

        return true;
    } catch (e) {
        return false;
    }
}

/**
 * @description `mkdir -p`, clearing a *file* that is in the way (or the deepest
 *              path that is not a directory at all)
 */
function mkdir_or_clear(dirname) {
    for (let attempt = 0; attempt < 8; attempt++) {
        try {
            fs.mkdir(dirname, { recursive: true });
            return;
        } catch (e) {
            let blocker = null;
            let cur = dirname;

            while (cur && cur !== path.dirname(cur)) {
                try {
                    if (!fs.lstat(cur).isDirectory())
                        blocker = cur;
                } catch (e2) {
                    // it does not exist (yet): not the blocker
                }

                cur = path.dirname(cur);
            }

            if (!blocker || !clear_kind_conflict(blocker))
                throw e;
        }
    }
}

/**
 * @description write one member of a tarball where it belongs
 */
function write_member(tpath, data, mode) {
    try {
        fs.writeFile(tpath, data);
    } catch (e) {
        if (!clear_kind_conflict(tpath))
            throw e;

        fs.writeFile(tpath, data);
    }

    fs.chmod(tpath, parseInt(mode, 8));
}

function find_tar_home(untar_files) {
    var archive_root_name;
    var first_file_name;
    var found = false;

    untar_files.forEach(file => {
        if (file.typeflag == "0" || file.typeflag == "1") {
            if (!archive_root_name)
                first_file_name = archive_root_name = file.filename;
            else {
                found = true;
                archive_root_name = helpers_string.find_least_common_str(archive_root_name, file.filename);
            }
        }
    });

    if (!found)
        archive_root_name = path.dirname(first_file_name);

    return helpers_string.ensure_unsuffx(archive_root_name);
}

/**
 * @description fetch and unpack the prebuilt addon a package asks for (its own
 *              `binary` field). npm has no such field, so a lockfile never describes
 *              it: this is fetched without an integrity to check against, which is
 *              the limitation recorded in the plan (§7 R10)
 */
function download_binary_task(mvm) {
    install_log(progress_now_prefix() + '[install addon]',
        package_label(mvm), mvm.binary.hosted_tarball);

    var binary_tgz;
    for (let _dl = 0; _dl < 3; _dl++) {
        try {
            var binary_r = registry.http_get(mvm.binary.hosted_tarball, {
                headers: auth_headers_for(mvm.binary.hosted_tarball)
            });
            if (binary_r.statusCode !== 200) {
                console.error('[download] error:', mvm.name, mvm.binary.hosted_tarball, `-> HTTP ${binary_r.statusCode}`);
                fail_download(`${package_label(mvm)} (prebuilt binary)`,
                    mvm.binary.hosted_tarball, `HTTP ${binary_r.statusCode}`);
                return;
            }
            binary_tgz = binary_r.bytes();
            binary_r = null;
            break;
        } catch (e) {
            console.warn(`[download] retry ${_dl + 1}: ${mvm.binary.hosted_tarball}`);
        }
    }
    if (!binary_tgz) {
        console.error('[download] failed:', mvm.name, 'prebuilt binary', mvm.binary.hosted_tarball);
        fail_download(`${package_label(mvm)} (prebuilt binary)`,
            mvm.binary.hosted_tarball, 'the download kept failing');
        return;
    }

    var tgz = binary_tgz;

    let t;
    if (tgz[0] === 0x1f && tgz[1] === 0x8b)
        t = zlib.gunzip(tgz);
    else
        t = tgz;
    tgz = null;

    const untar_files = untar(t.buffer);
    t = null;

    const archive_root_name = find_tar_home(untar_files);

    mvm.base_path.forEach(bp => {
        untar_files.forEach(file => {
            if (file.typeflag == "1") {
                const read_files = untar_files.filter(f => f.filename == file.linkname);
                file.typeflag = "0";
                file.linkname = "";
                file.fileData = read_files[0].fileData;
                file.size = read_files[0].size;
            }

            if (file.typeflag == "0") {
                var bpath = path.join(bp, task_dir(mvm), mvm.binary.module_path, file.filename.slice(archive_root_name.length));
                mkdir_or_clear(path.dirname(bpath));
                write_member(bpath, file.fileData, file.mode);
            }
        });
    });

    install_log(progress_now_prefix() + 'extract addon: ' + package_label(mvm));
}

/**
 * @description the prebuilt addon of a package the lockfile describes: a lockfile has
 *              no field for it (npm does not model it), so the package's own
 *              package.json is asked once it is unpacked — the frozen install does the
 *              same for what it puts in place
 * @returns true when an addon was fetched
 */
function download_manifest_binary(mvm) {
    if (!mvm.base_path.length)
        return false;

    let pkgjson;
    try {
        pkgjson = JSON.parse(fs.readTextFile(path.join(mvm.base_path[0], task_dir(mvm), 'package.json')));
    } catch (e) {
        return false;
    }

    if (!pkgjson.binary || !target.installer_supplies_binary(pkgjson))
        return false;

    let binary;
    try {
        // relative `module_path`, see the note in the local package branch
        binary = versioning.evaluate(pkgjson, target.prebuilt_target_opts({ root: '/', module_root: '.' }), 3);
    } catch (e) {
        // a `binary` block that does not describe a node-pre-gyp package is the
        // package's problem: the install goes on without the prebuilt addon
        console.warn(`[install] ${mvm.name}: ignoring an unusable binary field` +
            ` (${String(e.message).split('\n')[0]})`);
        return false;
    }

    if (!binary || !binary.hosted_tarball)
        return false;

    mvm.binary = binary;
    download_binary_task(mvm);

    // the download wave may already have supplied this package; the frozen and
    // lock-first passes must not fetch the same addon a second time
    mvm.binary_done = true;

    return true;
}

/**
 * @description fetch one tarball into a scratch file, retrying a transport failure.
 *              A non-200 answer is *not* a transport failure: the registry said no,
 *              and asking it three times gets the same answer. It is recorded and the
 *              package left out, so that the run ends with a code and a list instead
 *              of stopping in the middle of a wave
 * @returns {null|{ path, digest }} — null when the tarball could not be fetched
 */
function fetch_registry_tarball(mvm) {
    const url = mvm.dist.tarball;
    const key = install_cache.key_for(mvm.dist.integrity);

    if (key && install_cache.readable()) {
        const hit = install_cache.lookup(key);

        if (hit) {
            // the entry is the bytes the lockfile names, checked again before it
            // is handed to the unpacker: a truncated or rewritten file is dropped
            const read = digest_file(hit, key.algorithm);

            if (read.digest === key.hex) {
                const copy = temp_path(mvm);

                install_cache.note_hit();
                if (ctx.verbose)
                    install_log(progress_now_prefix() + '[cache] hit: ' +
                        package_label(mvm));

                // `untar_scratch` removes the scratch file it is handed: give it
                // a copy, never the cache entry itself
                fs.copyFile(hit, copy);

                return {
                    path: copy,
                    digest: {
                        digest: key.hex,
                        gzip: !!read.head && read.head[0] === 0x1f && read.head[1] === 0x8b,
                    },
                };
            }

            install_cache.drop(hit);
            install_cache.note_miss();
            console.warn('[cache] corrupt entry dropped:', hit);
        } else if (!install_cache.offline()) {
            install_cache.note_miss();
        }
    }

    if (install_cache.offline()) {
        fail_download(package_label(mvm), url,
            key ? 'is not in the cache' : 'is not in the cache (the entry carries no integrity)');

        return null;
    }

    log_package_action(mvm, 'download');

    for (let attempt = 0; attempt < 3; attempt++) {
        let tgz_path = null;

        try {
            const r = registry.http_get(url, { headers: mvm.dist.headers || auth_headers_for(url) });

            if (r.statusCode !== 200) {
                console.error('[download] error:', mvm.name, url, `-> HTTP ${r.statusCode}`);
                fail_download(package_label(mvm), url,
                    `HTTP ${r.statusCode}`);
                return null;
            }

            // straight to the disk, hashed on the way: a big tarball is never read
            // into memory (see download_to_file)
            tgz_path = temp_path(mvm);

            return { path: tgz_path, digest: download_to_file(r, tgz_path, mvm.dist) };
        } catch (e) {
            remove_temp(tgz_path);

            console.warn(`[download] retry ${attempt + 1}: ${url}`);
        }
    }

    console.error('[download] failed:', mvm.name, 'tarball', url);
    fail_download(package_label(mvm), url, 'the download kept failing');
    return null;
}

/**
 * @description fetch a git archive: a transient gateway/rate-limit answer is retried
 *              by `http_get` before it is reported here, while a final non-200 (a
 *              404 for a ref that does not exist) ends the attempt
 * @returns {null|object} — the opened zip, null when it could not be fetched
 */
function fetch_git_archive(mvm, url) {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const r = registry.http_get(url);

            if (r.statusCode !== 200) {
                console.error('[download] error:', mvm.name, url, `-> HTTP ${r.statusCode}`);
                fail_download(package_label(mvm), url,
                    `HTTP ${r.statusCode}`);
                return null;
            }

            return zip.open(r.bytes());
        } catch (e) {
            console.warn(`[download] retry ${attempt + 1}: ${url}`);
        }
    }

    console.error('[download] failed:', mvm.name, 'git archive', url);
    fail_download(package_label(mvm), url, 'the download kept failing');
    return null;
}

/**
 * @description unpack a fetched tarball, whose compressed payload is on the disk: only
 *              the tar has to be in memory
 */
function untar_scratch(mvm, tgz) {
    let tar_path = null;

    try {
        if (tgz.digest.gzip) {
            // the compressed payload goes through a scratch file as well
            tar_path = tgz.path + '.tar';
            const gz_in = fs.openFile(tgz.path, 'r');
            const tar_out = fs.openFile(tar_path, 'w');

            try {
                zlib.gunzipTo(gz_in, tar_out);
            } finally {
                gz_in.close();
                tar_out.close();
            }

            remove_temp(tgz.path);

            const t = fs.readFile(tar_path);

            remove_temp(tar_path);
            tar_path = null;

            return untar(t.buffer);
        }

        const t = fs.readFile(tgz.path);

        remove_temp(tgz.path);
        tgz.path = null;

        return untar(t.buffer);
    } finally {
        remove_temp(tgz.path);
        remove_temp(tar_path);
    }
}

/**
 * @description clear the directory a package is about to be unpacked into when an
 *              older copy is already there. npm removes a node before it extracts the
 *              version that replaces it; extracting over the directory only writes the
 *              files the new tarball has, so an entry point the new version removed
 *              stayed inside a package that no longer contained it. The nested
 *              `node_modules` is kept: the copies this run carries are installed
 *              there, and no tarball describes them
 */
function clear_replaced_package(dest) {
    if (!fs.exists(dest))
        return;

    try {
        // `lstat` does not follow a link, and a link is not a directory here
        if (!fs.lstat(dest).isDirectory())
            return;
    } catch (e) {
        return;
    }

    fs.readdir(dest).forEach(name => {
        if (name === 'node_modules')
            return;

        install_util.remove_path(path.join(dest, name));
    });
}


/**
 * @description where a temporary git checkout goes: the OS temp directory, not
 *              node_modules (that is being rebuilt while this runs)
 */
function git_checkout_dir() {
    return process.env.TMPDIR || process.env.TEMP || process.env.TMP || '/tmp';
}

/**
 * @description run git, loudly
 */
function git_run(args) {
    const res = child_process.spawnSync('git', args, { stdio: 'pipe' });

    if (res.error)
        throw new Error(`git ${args[0]} could not run: ${res.error.message}`);
    if (res.status !== 0)
        throw new Error(`git ${args.join(' ')} failed (${res.status}): ${String(res.stderr || '').trim()}`);

    return res;
}

/**
 * @description a lock entry that comes from a git repository
 */
function is_git_entry(entry) {
    const resolved = entry.resolved || '';

    // `git+<transport>` is what npm records; the bare `git://` form, an `ssh://`
    // remote and a plain scp-style `git@host:path` are what an older lockfile or a
    // hand-written one carries
    return resolved.indexOf('git+') === 0 || resolved.indexOf('git://') === 0 ||
        resolved.indexOf('git@') === 0 || resolved.indexOf('ssh://') === 0;
}

/**
 * @description the tarball url of a registry entry that carries no `resolved` (a
 *              lock written with `omit-lockfile-registry-resolved` looks like that):
 *              npm derives it from the registry and the package name
 */
function default_tarball_url(registry, entry) {
    const base = String(registry || 'https://registry.npmjs.org/').replace(/\/+$/, '');
    const slash = entry.name.indexOf('/');
    const short = entry.name.charAt(0) === '@' && slash > 0 ? entry.name.slice(slash + 1) : entry.name;

    return `${base}/${entry.name}/-/${short}-${entry.version}.tgz`;
}

/**
 * @description a scratch directory one install streams through. Tarballs are kept
 *              on the disk while they are fetched so that a big package never has
 *              to fit in memory (see `download_to_file`); the directory goes away
 *              with the process, however the process ends
 */
let temp_dir_path = null;
let temp_seq = 0;

function temp_dir() {
    if (temp_dir_path)
        return temp_dir_path;

    const dir = path.join(os.tmpdir(), 'fibjs-install-' + process.pid);

    // the path must not be visible before the directory exists: `mkdir` suspends
    // the fiber, and the downloads run in parallel fibers. One that read the path
    // while it was still being created opened its scratch file in a directory
    // that was not there yet.
    fs.mkdir(dir, { recursive: true });

    // several fibers arrive here together: the first to finish creating the
    // directory publishes it, which keeps the cleanup hook single
    if (!temp_dir_path) {
        temp_dir_path = dir;

        process.on('exit', function () {
            // quiet: a fiber that is still streaming has a scratch file open, and the
            // directory it leaves behind is in the OS temp directory
            install_util.rmdir_recursive(dir, true);
        });
    }

    return temp_dir_path;
}

function temp_path(task) {
    return path.join(temp_dir(), (++temp_seq) + '-' +
        String(task.name).replace(/[^\w.-]+/g, '_') + '.tgz');
}

function remove_temp(file_path) {
    if (!file_path)
        return;

    try {
        fs.unlink(file_path);
    } catch (e) {
        // a scratch file that is already gone is not an error
    }
}

// the size of one streaming step: big enough to keep the syscall count low, small
// enough that the copy never holds a large package
const DOWNLOAD_CHUNK = 1 << 20;

/**
 * @description stream a response body into `file_path`, hashing it on the way.
 *              Nothing holds the compressed payload whole: only the digest, the
 *              file on the disk and one chunk grow with the download
 * @returns {{ digest: null|string, gzip: boolean }} the hex digest of the algorithm
 *          the entry has to be checked with (the strongest one it carries, null
 *          when there is none) and whether the payload is a gzip stream
 */
function download_to_file(r, file_path, dist) {
    dist = dist || {};

    const plan = lockfile.integrity_plan(dist.integrity);
    const algorithm = plan ? plan.algorithm : (dist.shasum ? 'sha1' : null);

    // `copyTo` runs the response to its end. A `read()` loop stops at the first moment
    // the body has nothing buffered — which is how a partial download came to be hashed
    // and reported as an integrity mismatch, with a retry passing because the bytes the
    // registry serves were never the problem
    const out = fs.openFile(file_path, 'w');
    let copied;

    try {
        copied = r.body.copyTo(out);
    } finally {
        try {
            out.close();
        } catch (e) {
            // a stream that is already closed is fine here
        }
    }

    // a body that stopped early is a failed download, not a short one: retry it
    const announced = parseInt(r.headers && r.headers['content-length'], 10);

    if (!isNaN(announced) && copied !== announced)
        throw new Error(`the body stopped early: ${copied} of ${announced} bytes`);

    // the digest is computed from what landed on the disk, which is also what gets
    // unpacked below
    const read = digest_file(file_path, algorithm);

    return {
        digest: read.digest,
        gzip: !!read.head && read.head.length === 2 && read.head[0] === 0x1f && read.head[1] === 0x8b
    };
}

/**
 * @description the digest of a scratch file, and its first two bytes, read in chunks:
 *              the compressed payload is never held whole, and the check covers exactly
 *              what the unpacker is about to read
 */
function digest_file(file_path, algorithm) {
    const hash = algorithm ? crypto.createHash(algorithm) : null;
    const fd = fs.open(file_path, 'r');
    const buf = Buffer.alloc(DOWNLOAD_CHUNK);
    let head = null;

    try {
        for (;;) {
            const n = fs.read(fd, buf, 0, buf.length);

            if (!n)
                break;

            const chunk = n === buf.length ? buf : buf.slice(0, n);

            // the two bytes are *copied*: `slice` hands back a view into the buffer,
            // which the next read overwrites — reading them later said "not a gzip"
            // about a perfectly good tarball, and the unpacker was fed the compressed
            // bytes
            if (!head && n >= 2) {
                head = Buffer.alloc(2);
                chunk.copy(head, 0, 0, 2);
            }

            if (hash)
                hash.update(chunk);
        }
    } finally {
        fs.close(fd);
    }

    return { digest: hash ? hash.digest('hex') : null, head: head };
}

/**
 * @description the check a tarball has to pass against what the lockfile (or the
 *              registry metadata) says about it: the SRI string when there is one,
 *              the sha1 `dist.shasum` otherwise. It works on the digest the
 *              streaming download computed instead of on the bytes. `strict`
 *              refuses an entry there is nothing to verify with, which is what a
 *              frozen install wants
 */
function verify_digest(digest, task, strict) {
    const dist = task.dist || {};
    const plan = lockfile.integrity_plan(dist.integrity);

    if (plan) {
        const res = lockfile.integrity_ok(digest, plan);

        if (!res.ok) {
            console.error(`[install] integrity mismatch: ${task.name}`);
            console.error(`  source  : ${dist.tarball}`);
            console.error(`  expected: ${res.expected}`);
            console.error(`  actual  : ${res.actual}`);
            return false;
        }

        return true;
    }

    // an SRI the helper cannot read (none of the algorithms npm writes) counts as
    // nothing to compare against, which is what `verify_integrity` decided
    if (dist.integrity)
        return true;

    if (dist.shasum) {
        if (digest !== dist.shasum) {
            console.error(`[install] shasum mismatch: ${task.name} ${dist.tarball}`);
            return false;
        }

        return true;
    }

    if (strict) {
        console.error(`[install] ${task.name}: the lockfile carries no integrity for`);
        console.error(`  ${dist.tarball}`);
        console.error('  pass --no-strict-integrity to install it unverified');
        return false;
    }

    console.warn(`[install] ${task.name}: nothing to verify the tarball with, installing unverified`);
    return true;
}


/**
 * @description the directory a task installs its package *into*. A lockfile entry
 *              lives at its path, and npm's alias entries (`node_modules/x` holding
 *              the package `y`) show that the path — not the name the package calls
 *              itself — is where it goes
 */
function task_dir(mvm) {
    return mvm.dir_name || mvm.name;
}

function package_label(mvm) {
    return mvm.name + (mvm.version ? '@' + mvm.version : '');
}

function log_package_action(mvm, action) {
    install_log(progress_now_prefix() + action + ': ' + package_label(mvm));
}

function log_package_extract(mvm, source) {
    log_package_action(mvm, 'extract');

    if (ctx.verbose)
        install_log(progress_now_prefix() + '  source: ' + source);
}

/**
 * @description the header a fetch of that url needs, from the `.npmrc` entries the
 *              caller read (null when the url needs no credentials)
 */
function auth_headers_for(u) {
    if (!ctx.npmrc || !ctx.npmrc.auth)
        return null;

    return lockfile.auth_header_for_url(u, ctx.npmrc.auth);
}

/**
 * @description the TLS settings `.npmrc` asks for, as the options an http client
 *              takes. fibjs verifies through `rejectUnverified` (its
 *              `rejectUnauthorized` is the server side flag), and a private CA is
 *              handed over in `ca`
 */
function tls_options(npmrc) {
    if (!npmrc)
        return null;

    const tls = {};

    if (npmrc.strict_ssl === false)
        tls.rejectUnverified = false;

    let ca = npmrc.ca;

    if (!ca && npmrc.cafile) {
        const file = path.resolve(npmrc.cafile);

        if (fs.exists(file))
            ca = fs.readTextFile(file);
        else
            console.warn(`[install] cafile not found: ${file}`);
    }

    if (ca)
        tls.ca = ca;

    return Object.keys(tls).length ? tls : null;
}






/**
 * @param extra_tasks work items counted in the same progress denominator but
 *                    completed by another phase (the frozen install's git entries)
 */
function download_module(extra_tasks) {
    // a package's tarball carries copies of the dependencies it bundles
    // (`bundleDependencies`), so unpacking it after those were put in place left
    // the bundled version on disk where the plan had another one: one pass per
    // depth, a package before anything that goes inside it (npm reifies in
    // dependency order for the same reason)
    const waves = [];
    let deepest = -1;
    const task_keys = Object.keys(mv_paths);

    task_keys.forEach(mkey => {
        const d = mv_depth(mv_paths[mkey]);

        (waves[d] = waves[d] || []).push(mkey);

        if (d > deepest)
            deepest = d;
    });

    progress_begin(task_keys.length + (extra_tasks || 0));

    const download_wave = keys => coroutine.parallel(
        keys,
        mkey => {
            const mvm = mv_paths[mkey];
            const completion_logs = [];
            // the root the members of this tarball are sliced by. It is *per task*: a
            // wave runs many of them at once, and npm's tarballs do not all use the
            // same one (`@types/*` are packed under the package's own name, everything
            // else under `package`) — sharing it unpacked one package's members into
            // another's directory
            let archive_root_name;

            const registry_i_tuples = [];
            const git_i_tuples = [];
            const existed_dirs = {};
            function ensure_dir(dirname) {
                if (process.platform === 'win32')
                    if (existed_dirs[dirname]) return;

                existed_dirs[dirname] = true;
                fs.mkdir(dirname, { recursive: true });
            }

            switch (mvm.pkg_install_typeinfo.type) {
                case 'registry':
                    var tgz = fetch_registry_tarball(mvm);

                    if (!tgz)
                        return;

                    // the lockfile is what a frozen install trusts: an entry it cannot
                    // verify is refused (the resolve path only warns, npm does not
                    // verify at all there)
                    if (!verify_digest(tgz.digest.digest, mvm, mvm.frozen === true)) {
                        remove_temp(tgz.path);
                        console.error('[download] failed:', mvm.name, 'tarball', mvm.dist.tarball);
                        fail_download(package_label(mvm),
                            mvm.dist.tarball, 'the tarball does not match the lockfile');
                        return;
                    }

                    // the bytes are the ones the lockfile verified: keep them for
                    // the next install of the same integrity
                    install_cache.store(mvm.dist.integrity, tgz.path);

                    const untar_files = untar_scratch(mvm, tgz);

                    // most package from registry is archived with root directory `package`
                    archive_root_name = find_tar_home(untar_files);

                    mvm.base_path.forEach(bp => clear_replaced_package(path.join(bp, task_dir(mvm))));

                    untar_files.forEach(file => {
                        mvm.base_path.forEach(bp => {
                            if (file.typeflag == "1") {
                                const read_files = untar_files.filter(f => f.filename == file.linkname);
                                file.typeflag = "0";
                                file.linkname = "";
                                file.fileData = read_files[0].fileData;
                                file.size = read_files[0].size;
                            }

                            if (file.typeflag == "0") {
                                const tpath = path.join(bp, task_dir(mvm), file.filename.slice(archive_root_name.length));

                                // an extraction that fails has to say what it was unpacking:
                                // the path alone does not tell which tarball wrote there
                                try {
                                    mkdir_or_clear(path.dirname(tpath));
                                    write_member(tpath, file.fileData, file.mode);
                                } catch (e) {
                                    console.error(`[install] ${package_label(mvm)}: ` +
                                        `cannot unpack ${JSON.stringify(file.filename)} ` +
                                        `(root ${JSON.stringify(archive_root_name)}) to ${tpath}`);
                                    throw e;
                                }
                            }
                        });
                    });

                    completion_logs.push(() =>
                        log_package_extract(mvm, mvm.dist.tarball));
                    break
                case 'git':
                    const git_archive_url = helpers_pkg.get_git_archive_url(mvm.pkg_install_typeinfo);
                    log_package_action(mvm, 'download');
                    const git_zip_file = fetch_git_archive(mvm, git_archive_url);

                    if (!git_zip_file)
                        return;

                    const namelist = git_zip_file.namelist();

                    archive_root_name = `${mvm.pkg_install_typeinfo.git_basename}-${mvm.pkg_install_typeinfo.git_reference}`;
                    if (namelist[0].indexOf(archive_root_name) !== 0) {
                        archive_root_name = helpers_string.ensure_unsuffx(
                            helpers_string.find_least_common_str(namelist[0], namelist[1])
                        )
                    }

                    mvm.base_path.forEach(bp => {
                        clear_replaced_package(path.join(bp, task_dir(mvm)));

                        namelist.forEach((member) => {
                            const relpath = member.slice(archive_root_name.length);
                            if (!relpath) return;

                            const tpath = path.join(bp, task_dir(mvm), relpath);

                            // skip directory
                            if (tpath.endsWith(path.sep)) return;
                            ensure_dir(path.dirname(tpath));

                            git_i_tuples.push([
                                member, tpath
                            ]);
                        })
                    });

                    git_i_tuples.forEach(([member, tpath]) => {
                        git_zip_file.extract(member, tpath);
                    });

                    completion_logs.push(() =>
                        log_package_extract(mvm, git_archive_url));
                    break
                case 'local':
                    const localSrcPath = mvm.pkg_install_typeinfo.local_path;
                    mvm.base_path.forEach(bp => {
                        const destPath = path.join(bp, task_dir(mvm));

                        // a link that already resolves here is left alone; one an
                        // older install wrote with an absolute target is repointed (see
                        // `link_target_ok`), and a real directory is not a link at all
                        if (fs.exists(destPath)) {
                            try {
                                const st = fs.lstat(destPath);
                                if (st.isSymbolicLink() && workspaces.link_target_ok(destPath, localSrcPath))
                                    return;
                                if (!st.isSymbolicLink() && st.isDirectory())
                                    return;
                                if (st.isSymbolicLink())
                                    fs.unlink(destPath);
                            } catch (e) { }
                        }

                        fs.mkdir(path.dirname(destPath), { recursive: true });

                        const action = workspaces.link_or_copy_dir(localSrcPath, destPath);

                        completion_logs.push(() =>
                            install_log(progress_now_prefix() + action + ':',
                                localSrcPath, '→', destPath));
                    });
                    break
            }

            if (mvm.binary)
                download_binary_task(mvm);
            else if (mvm.pkg_install_typeinfo.type === 'registry')
                // the manifest decides: its own script is the source when it runs,
                // and the installer fetches only what the script will not
                download_manifest_binary(mvm);

            if (mvm.bin)
                install_util.link_bins(task_dir(mvm), mvm.bin, mvm.base_path);

            progress_mark_done();

            completion_logs.forEach(log => log());
        },
        CST.DEFAULT_FIBERS
    );

    for (let d = 0; d <= deepest; d++) {
        if (waves[d])
            download_wave(waves[d]);
    }

    // every wave has run: what could not be fetched is named now, and the run ends
    // with a failure instead of leaving the tree half built and claiming success
    throw_download_failures('download');
}

/**
 * @description how deep the copies of a task go: the number of path segments below
 *              the project. A parent's tarball may carry a copy of the dependency
 *              that goes inside it, so the parent is unpacked first
 */
function mv_depth(mvm) {
    const root = process.cwd();
    let depth = 0;

    (mvm.base_path || []).forEach(p => {
        let n = 0;

        path.relative(root, p).split(path.sep).forEach(seg => {
            if (seg.length)
                n++;
        });

        if (n > depth)
            depth = n;
    });

    return depth;
}
exports.mv_paths = mv_paths;
exports.download_module = download_module;
exports.generate_mv_paths = generate_mv_paths;
exports.download_manifest_binary = download_manifest_binary;
exports.clear_replaced_package = clear_replaced_package;
exports.git_checkout_dir = git_checkout_dir;
exports.git_run = git_run;
exports.is_git_entry = is_git_entry;
exports.default_tarball_url = default_tarball_url;
exports.auth_headers_for = auth_headers_for;
exports.tls_options = tls_options;
