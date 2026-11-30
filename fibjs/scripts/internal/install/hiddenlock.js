'use strict';

/**
 * hiddenlock - the note npm keeps inside `node_modules` (`node_modules/.package-lock.json`):
 * what is installed there and where each copy came from. It is written after the
 * tree is final, because it is a claim about the disk, and the next install reads
 * it back (see `util.read_hidden_sources`).
 */

const fs = require('fs');
const path = require('path');

const lockfile = require('internal/helpers/lockfile');

const { ctx } = require('internal/install/context');

/**
 * @description write the note npm writes, so that the next install — and npm itself —
 *              can tell where the copies on disk came from. It is written once the
 *              tree is final, because it is a claim about the disk
 * @param packages the path table of what is installed, in the `tree_entry` shape
 */
function write_hidden_lock(root, packages) {
    // a project with nothing to install gets no `node_modules` from npm, and a note
    // inside a directory nothing asked to exist would be the directory's only
    // content (see an empty project's first install)
    if (!Object.keys(packages).length && !fs.exists(path.join(root, 'node_modules')))
        return;

    const indent = lockfile.detect_indent(
        fs.exists(path.join(root, 'package.json')) ? fs.readTextFile(path.join(root, 'package.json')) : ''
    );

    lockfile.write_hidden_lock(root, ctx.rootsnap.pkgjson.name, ctx.rootsnap.pkgjson.version, packages, indent);
}

/**
 * @description the entries the note inside node_modules carries, from the path table a
 *              frozen install planned.
 *
 *              This is *not* the same shape as the lockfile's path table: `hidden_lock`
 *              reads `dev_optional` / `bundle_list` / `local_path` (the snapshot's
 *              names), not npm's `devOptional`. Handing it the lockfile's table
 *              silently produced a note that described no flags — which is how the next
 *              install came to treat a platform binary as a package every machine
 *              needs.
 */
function hidden_tree_entries(lock, work) {
    const entries = {};

    Object.keys(work.packages).forEach(p => {
        const entry = work.packages[p];

        if (p === '' || entry.in_bundle)
            return;

        entries[p] = {
            name: entry.name,
            version: entry.version,
            resolved: entry.resolved,
            integrity: entry.integrity,
            link: entry.link,
            dev: entry.dev,
            optional: entry.optional,
            dev_optional: entry.dev_optional,
            bundle_dependencies: entry.bundle_dependencies,
            dependencies: entry.dependencies,
            optionalDependencies: entry.optionalDependencies,
            peerDependencies: entry.peerDependencies,
            peerDependenciesMeta: entry.peerDependenciesMeta,
            funding: entry.funding,
            engines: entry.engines,
            os: entry.os,
            cpu: entry.cpu,
            libc: entry.libc,
            license: entry.license,
            has_install_script: entry.has_install_script,
            bin: entry.bin,
            local_path: entry.link ? path.resolve(process.cwd(), entry.resolved || '') : undefined,
        };
    });

    return entries;
}

/**
 * @description the entries of a path table that are actually on the disk. The table
 *              describes what an install asked for; `omit`, the platform and an
 *              install of a single package can keep entries out of it, and a hidden
 *              lockfile that claims a package nobody installed is worse than no note
 *              at all. The entry shape is the caller's, the directory says whether it
 *              is there
 */
function entries_on_disk(root, entries) {
    const present = {};

    Object.keys(entries).forEach(p => {
        if (fs.exists(path.join(root, p, 'package.json')))
            present[p] = entries[p];
    });

    return present;
}
exports.write_hidden_lock = write_hidden_lock;
exports.hidden_tree_entries = hidden_tree_entries;
exports.entries_on_disk = entries_on_disk;
