'use strict';

/**
 * lockwrite - writing the lockfile back: the three-tree comparison (ideal,
 * virtual, actual), the entries the tree decided on, their sources, the flags
 * npm records, and the peer report that goes with them.
 */

const fs = require('fs');
const path = require('path');
const coroutine = require('coroutine');
const semver = require('semver');

const lockfile = require('internal/helpers/lockfile');
const tree = require('internal/helpers/tree');

const { ctx, install_log } = require('internal/install/context');
const download = require('internal/install/download');
const frozen = require('internal/install/frozen');
const install_util = require('internal/install/util');
const resolve = require('internal/install/resolve');
const target = require('internal/install/target');
const workspaces = require('internal/install/workspaces');

const CST = require('internal/constant');

// ---------------------- WRITING THE LOCKFILE :start ------------------------- //

/**
 * @description one installed node as a lockfile entry
 */
function tree_entry(node, p) {
    const has = obj => obj && Object.keys(obj).length > 0;
    const local = node.local_package || node.workspace_package;

    // the spec a package declares, not the version that was chosen for it: npm's
    // `dependencies` field is the manifest, and a lockfile that recorded exact
    // versions there would pin everything a reader of it does afterwards
    const declared = (field, fallback) => {
        const src = (node.declared && node.declared[field]) || fallback;

        return has(src) ? src : undefined;
    };

    // a package this run fetched knows its source from the registry response. One it
    // found on disk does not — the directory carries a version and nothing else —
    // and an entry with a version but no source is one a frozen install refuses and
    // nobody can verify. npm answers the question from two places this reads as well:
    // the hidden lockfile it keeps inside node_modules, and the `_resolved` /
    // `_integrity` fields npm 6 left in installed manifests
    let resolved = local ? undefined : (node.dist && node.dist.tarball);
    let integrity = local ? undefined : (node.dist && node.dist.integrity);

    if (!local && !node.in_bundle && (!resolved || !integrity)) {
        const hint = install_util.hidden_source(node, p, node.version);

        if (hint) {
            resolved = resolved || hint.resolved;
            integrity = integrity || hint.integrity;
        }

        const manifest = node.manifest;

        if (manifest) {
            if (!resolved && typeof manifest._resolved === 'string')
                resolved = manifest._resolved;
            if (!integrity && typeof manifest._integrity === 'string')
                integrity = manifest._integrity;
        }
    }

    return {
        // npm writes `name` only where the directory and the package disagree, which is
        // how an alias is recorded (`node_modules/string-width-cjs` holding
        // `string-width`); `lock_entry()` decides whether to write the field
        name: node.real_name || node.name || lockfile.name_from_path(p),
        version: node.version,
        // a copy that came inside a parent's tarball has no source of its own
        in_bundle: node.in_bundle === true,
        bundle_dependencies: node.bundle_list,
        resolved: resolved,
        integrity: integrity,
        link: local ? true : undefined,
        local_path: local ? (node.local_path || node.workspace_path) : undefined,
        // the manifest of the directory a link points at: its entry in the lockfile
        // is that manifest projected, the way npm writes it (a member's dependencies
        // are read from there by every consumer of the file)
        manifest: local ? node.manifest : undefined,
        dev: node.dev_only === true,
        optional: node.optional_only === true,
        // npm writes the overlap of the two trees as `dev` plus `optional`, and the
        // flag on its own only where neither of those is set
        dev_optional: node.dev_optional === true && !node.dev_only && !node.optional_only,
        // a package reached only by a peer edge — `react`, pulled in by
        // `react-dom`'s peerDependency — is marked `peer` in npm's file. The flag
        // existed on the node the whole time and was never projected
        peer: node.peer_only === true,
        dependencies: declared('dep_vs', node.dep_vs),
        optionalDependencies: declared('opt_dep_vs', node.opt_dep_vs),
        peerDependencies: declared('peer_dep_vs', node.peer_dep_vs),
        bin: node.bin,
        os: node.os,
        cpu: node.cpu,
        libc: node.libc,
        // what npm projects from the manifest of the package itself: a fresh entry
        // without them makes npm rewrite the file
        license: node.license,
        engines: node.engines,
        funding: node.funding,
        has_install_script: node.has_install_script,
    };
}


/**
 * @description the tree the project should have, built from the manifest, the
 *              workspace members as they are *now*, and the lockfile — the one place
 *              that answers "what belongs on the disk". Everything below compares this
 *              against what is there, instead of each mechanism deciding for itself
 *              (see plans/installer-three-tree-refactor.md)
 * @param lock the lockfile, or null
 * @param opts { members } — the member list, when the caller already has it
 */
function ideal_tree(lock, opts) {
    const o = opts || {};

    const members = o.members || workspaces.find_workspace_packages(process.cwd(), ctx.rootsnap.pkgjson.workspaces);

    // the entries the lockfile describes, in the shape the tree speaks
    const packages = lock ? lockfile.to_path_map(lock) : {};

    // the manifests a member's own directory has: its dependencies are what an
    // install of that project reads, and the lockfile is not the authority on them
    Object.keys(packages).forEach(p => { packages[p] = packages[p]; });

    return tree.build_ideal({
        root_manifest: ctx.rootsnap.pkgjson,
        root: process.cwd(),
        members: members.map(m => ({
            name: m.name,
            path: m.path,
            relative_path: m.relative_path,
            package_json: m.package_json,
        })),
        packages: packages,
        // the directory a `file:` spec names has a manifest of its own, and its
        // dependencies are what an install of it reads: without this the link the tree
        // builds would be a node with no edges, and the resolver would fetch a registry
        // package of that name instead
        local_manifest: dir => {
            try {
                return JSON.parse(fs.readTextFile(path.join(dir, 'package.json')));
            } catch (e) {
                return null;
            }
        },
    });
}

/**
 * @description the tree the resolved snapshot describes — the one an install that
 *              *resolves* has just arrived at. It differs from `ideal_tree()` in where
 *              the nodes come from: that one reads the manifest and the lockfile, this
 *              one reads the tree the resolver built (which is the same information,
 *              after every version has been chosen and every edge placed).
 *
 *              Both answers have to agree, because both paths prune with them: a
 *              dependency that was removed cannot be reachable in one tree and not in
 *              the other
 */
function ideal_tree_of(rootsnap, root) {
    // One projection, in `tree.js`: the snapshot's nested maps are the same tree the
    // path map describes, and there is no reason for two functions to say so. The
    // hand-written version here was how a member's link target came to be typed as a
    // `link` in one of them and as a directory in the other — and a resolver that
    // skips a link's edges then skipped every member's dependencies.
    return { tree: tree.snapshot_to_tree(rootsnap, { root: root || process.cwd() }), dropped: [] };
}

/**
 * @description what the disk holds, in the tree's shape
 */
function actual_tree() {
    return tree.load_actual(process.cwd(), { hidden_sources: install_util.read_hidden_sources() });
}

/**
 * @description does the project's own manifest name the package at that path? The name
 *              is what follows the last `node_modules/`, and a declaration is any of the
 *              four kinds — the question here is only whether the project asks for it.
 */
function declared_by_the_root(rootsnap, p) {
    const marker = p.lastIndexOf('node_modules/');

    if (marker < 0)
        return false;

    const name = p.slice(marker + 'node_modules/'.length);

    const pkg = rootsnap.pkgjson || {};

    return ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
        .some(field => pkg[field] && pkg[field][name] !== undefined);
}

/**
 * @description the tree a *prune* compares the disk against, after an install that
 *              resolved.
 *
 *              It is not the resolved snapshot, and the difference is the whole point:
 *              the snapshot started as a description of what is installed, so anything
 *              left in `node_modules` by an older run is in it, and the diff has nothing
 *              to report. The inputs — package.json, the members as they are now, and
 *              the lockfile — are what say what belongs there; the resolved tree says
 *              what was chosen. A path neither of them describes is a path nothing
 *              installs.
 *
 *              Both sides are unioned rather than one picked: the resolved tree holds
 *              the versions this run installed (which the lockfile just written may not
 *              have yet, because the write happens after), and the input tree holds the
 *              paths the snapshot dropped.
 * @param rootsnap the tree the resolver built
 * @returns Map<path, node>
 */
function prune_ideal(rootsnap, root) {
    const resolved = ideal_tree_of(rootsnap, root || process.cwd()).tree;

    // The lockfile as the resolve found it, not as the write back left it: this runs
    // after `build_lockfile` on some paths, and reading the file again there meant
    // judging the disk against a description an earlier answer had just filtered — the
    // tree pruned what nothing reached, and then reported that nothing reached it.
    const members = workspaces.find_workspace_packages(process.cwd(), rootsnap.pkgjson.workspaces) || [];

    const from_inputs = tree.build_ideal({
        root_manifest: rootsnap.pkgjson,
        root: root || process.cwd(),
        members: members.map(m => ({
            name: m.name,
            path: m.path,
            relative_path: m.relative_path,
            package_json: m.package_json,
        })),
        packages: ctx.lock_packages || {},
        local_manifest: dir => {
            try {
                return JSON.parse(fs.readTextFile(path.join(dir, 'package.json')));
            } catch (e) {
                return null;
            }
        },
    }).tree;

    // The *inputs* decide which paths belong; the resolved tree only supplies the node
    // for a path they already name. Merging the two wholesale was the mistake: the
    // resolved tree started as a description of what is installed, so anything an older
    // run left in `node_modules` was in it, and the union kept exactly the entries the
    // prune exists to remove.
    const unioned = new Map();

    from_inputs.forEach((node, p) => {
        unioned.set(p, resolved.has(p) ? resolved.get(p) : node);
    });

    // the copies a tarball ships, held back until it is known the package that carries
    // them stays: see below
    const bundled = [];

    // What this run *resolved* is also wanted, even where the inputs could not say so:
    // on a first install there is no lockfile, and a dependency the manifest names has
    // nothing in `from_inputs` to match against.
    //
    // Only what this run resolved, though — not everything the snapshot holds. The
    // snapshot started as a description of the disk, so a package an older run left
    // behind is in it, and taking the union of the two kept exactly the entries this
    // function exists to drop. `new_module` is what says "this run put it there".
    resolved.forEach((node, p) => {
        if (unioned.has(p))
            return;

        // a link is never extraneous: it installs a directory of the project, and the
        // directory is the project's own file — there is nothing for an operator to
        // "remove" and nothing a later install would not put back
        if (node.type === tree.LINK || node.from_workspace === true || node.from_local === true) {
            unioned.set(p, node);
            return;
        }

        // A copy a parent's tarball ships is not something this run *resolved*: the
        // resolver stepped over it on purpose (the parent's `bundleDependencies` is
        // the parent's business), no manifest of the project names it, and nothing
        // gave it `new_module`. It is on the disk because unpacking the parent put
        // it there, and that is the whole of its provenance.
        //
        // npm makes exactly this exception when it diffs the disk against the ideal
        // tree — `bundled meta-deps are copied over to the ideal tree when we visit
        // it` (`arborist/lib/diff.js`) — and without it the prune deleted the copies
        // out of the tarball's own `node_modules` while the parent stayed. The
        // lockfile it then wrote declared a parent whose dependencies the file did
        // not contain (`npm@2` contributes 71 of them), so the project's own next
        // `--ci` refused a file its own `--install` had just written.
        if (node.type === tree.BUNDLE) {
            bundled.push({ path: p, node: node });
            return;
        }

        // A node on the disk the manifest names is wanted even when the inputs could not
        // describe *which* version: with no lockfile there is nothing to pin, and the
        // directory is the only record of what the project resolved to. Dropping it
        // would make an install delete a dependency package.json asks for.
        if (declared_by_the_root(rootsnap, p) || node.from_lock === true || node.new_module === true)
            unioned.set(p, node);
    });

    // An entry the *old* lockfile describes under a package this run replaced is that
    // package's old dependency list: a new version that dropped a dependency leaves the
    // path reachable in `from_inputs`, and the union would keep a directory the file
    // written from the resolved tree no longer names. What a replaced package has now
    // is the resolved tree's answer, so the paths under it that are not there any more
    // are not nodes of this tree.
    const replaced = new Set();

    resolved.forEach((node, p) => {
        if (node.new_module !== true)
            return;

        const before = from_inputs.get(p);

        if (before && before.version !== node.version)
            replaced.add(p);
    });

    if (replaced.size) {
        unioned.forEach((node, p) => {
            // what this run put there is the answer, whatever the old file said
            if (resolved.has(p))
                return;

            for (let holder = tree.parent_location(p); holder !== null; holder = tree.parent_location(holder)) {
                if (replaced.has(holder)) {
                    unioned.delete(p);
                    break;
                }
            }
        });
    }

    // A bundled copy is wanted exactly when the package that carries it is: on its own
    // it is debris like anything else. A copy can be inside another copy (a tarball
    // ships its own `node_modules`, which ships its own), so the decision is repeated
    // until nothing new qualifies rather than sorted and assumed
    if (bundled.length) {
        let added = true;

        while (added) {
            added = false;

            bundled.forEach(b => {
                if (unioned.has(b.path))
                    return;

                const holder = tree.parent_location(b.path);

                if (holder === null || !unioned.has(holder))
                    return;

                unioned.set(b.path, b.node);
                added = true;
            });
        }
    }

    // a copy this run dropped as debris is still described by the lockfile it is
    // about to replace, and the inputs are what decides which paths belong: naming
    // it here is what takes it off the disk in this run instead of the next one
    if (ctx.stale_copies) {
        ctx.stale_copies.forEach(p => {
            unioned.delete(path.relative(process.cwd(), p).replace(/\\/g, '/'));
        });
    }

    return { tree: unioned, dropped: [] };
}

/**
 * @description bring the disk in line with the tree the project should have. This is
 *              npm's `reify` reduced to the part this installer does not get from
 *              `frozen.install_from_lock`: the removals.
 *
 *              A path the tree does not describe is a path nothing installs — that is
 *              the whole of `prune`, and it is also what takes care of a workspace
 *              member that was deleted or renamed, because the tree was built from the
 *              member set as it is now. Nothing has to compare the member set against
 *              what is left on the disk (which is what made a renamed member get its
 *              new link pruned away: the comparison ran before the rename was known).
 * @returns { removed: [path] }
 */
function remove_what_the_tree_lacks(ideal) {
    const actual = actual_tree();
    const removed = [];

    // the removals the diff asks for, deepest last: a directory before its contents
    const actions = tree.diff(actual, ideal.tree, { omit: ctx.omit })
        .filter(a => a.action === tree.REMOVE);

    for (let i = 0; i < actions.length; i++) {
        const a = actions[i];

        // a link target is a project directory, never something this removes
        if (a.actual && a.actual.target_only)
            continue;

        const abs = path.join(process.cwd(), a.path);

        // `fs.exists` follows a link, so it answers false for one whose target is
        // gone — which is precisely the link that has to go. The removal therefore
        // asks the directory entry, not the path it resolves to
        if (!exists_at(abs))
            continue;

        install_util.remove_path(abs);
        removed.push(a.path);
    }

    if (removed.length)
        install_log(`[install] prune: ${removed.length} ` +
            `entr${removed.length === 1 ? 'y' : 'ies'} nothing in the project reaches ` +
            `(${removed.slice(0, 3).join(', ')}${removed.length > 3 ? ', …' : ''})`);

    return { removed: removed };
}

/**
 * @description is there a directory entry at that path? `fs.exists` follows a link
 *              and answers false for one whose target is gone, which is the case a
 *              removal has to see — so this asks `lstat`, which does not follow
 */
function exists_at(p) {
    if (fs.exists(p))
        return true;

    return is_dangling_link(p);
}

/**
 * @description is that path a directory entry at all, whether or not it resolves?
 *              A link whose target is gone is one, and it is exactly the case a
 *              prune has to be able to see
 */
function is_dangling_link(p) {
    try {
        return fs.lstat(p).isSymbolicLink();
    } catch (e) {
        return false;
    }
}


/**
 * @description bring the disk and the lockfile in line with the tree the project
 *              should have, which is what npm's `install` does (`ci` does not: it
 *              installs what the file says, extra entries and all).
 *
 *              Both sides are now answered by **one** tree:
 *
 *                - the disk loses every path the tree does not describe
 *                - the file loses every entry the tree does not describe, and keeps
 *                  what `omit` left off the disk (omit is about the disk, never about
 *                  the graph)
 *
 *              A workspace member that was deleted or renamed is simply not in the
 *              member set the tree was built from, so its link is a `REMOVE` — and the
 *              link of the member that took its place is in the tree, so it is never a
 *              removal. That is why this no longer needs a rule of its own.
 * @param packages the lockfile path table, as read
 * @param lock the lockfile, for its entries and its file name
 * @returns { file, removed }
 */
function prune_lock_and_disk(packages, lock) {
    if (!lock || !lock.raw || !lock.raw.packages)
        return { file: 0, removed: [] };

    const ideal = ideal_tree(lock);

    // the disk: every path the tree does not describe is a path nothing installs
    const removed = remove_what_the_tree_lacks(ideal).removed;

    // the file: the same tree, in one write. An entry the tree does not describe
    // leaves, one it describes and the file lacks is written, and the root follows
    // package.json — `omit` is not applied, because an entry it leaves off the disk is
    // still part of the graph a lockfile describes.
    //
    // Writing each of those as it was discovered is how a single `--install` came to
    // write the same file four times, and how two of those writes came to disagree
    // about what the file said
    const file_changes = sync_lock_to_tree(ideal, lock);

    return { file: file_changes, removed: removed };
}


/**
 * @description bring the lockfile in line with the ideal tree, in one write: the
 *              entries the tree does not describe leave, the ones it describes and the
 *              file lacks are written, and the root entry follows package.json.
 *
 *              This is the *file* half of the same judgement the disk half makes — the
 *              ideal tree is what should be there, and the file is a projection of it.
 *              `omit` is deliberately not applied: an entry it leaves off the disk is
 *              still described, because a lockfile covers the whole graph (npm does the
 *              same, and `--ci` on another platform needs those entries).
 * @returns the number of entries that changed
 */
function sync_lock_to_tree(ideal, lock) {
    if (!lock || !lock.raw || !lock.raw.packages)
        return 0;

    let changed = 0;

    // 1. what the tree does not describe, and what it describes differently: an
    //    ordinary entry at a path the tree installs a *link* at is debris from an
    //    older installer — it describes a registry package the project does not have.
    //    Keeping it is how a member that became a link still had a tarball entry
    //    beside it, and how `--ci` came to fetch something nobody published
    Object.keys(lock.raw.packages).forEach(p => {
        if (p === '')
            return;

        const node = ideal.tree.get(p);
        const entry = lock.raw.packages[p];

        if (!node) {
            delete lock.raw.packages[p];
            changed++;
            return;
        }

        // a path the tree makes a link must not keep a registry entry
        if (node.type === tree.LINK && entry.link !== true) {
            delete lock.raw.packages[p];
            changed++;
            return;
        }

        // and the other way round: a link entry where the tree installs a package
        if (node.type !== tree.LINK && entry.link === true) {
            delete lock.raw.packages[p];
            changed++;
        }
    });

    // 2. the entries of the directories the project's links install. This is not the
    //    same question as "what the file lacks": a member's entry *is* its current
    //    manifest projected, so a version, a name, a `license` or a dependency list
    //    that changed in `packages/lib/package.json` belongs in the file. Rewriting
    //    only the missing ones left every member entry at whatever the first install
    //    wrote — and `--ci` then reported a lockfile in sync with a package.json that
    //    said something else
    const project_manifest_keys = p => {
        const node = ideal.tree.get(p);

        if (!node || !node.target_only)
            return null;

        // the directory's own package.json is the answer, and it is read fresh: the
        // projection the tree carries was taken when the tree was built, and this
        // runs after whatever changed package.json did
        let manifest = node.manifest;

        try {
            const file = path.join(process.cwd(), p, 'package.json');

            if (fs.exists(file))
                manifest = JSON.parse(fs.readTextFile(file));
        } catch (e) {
            // an unreadable member is reported by the workspace scan, not here
        }

        return lockfile.project_manifest(manifest, p);
    };

    ideal.tree.forEach((node, p) => {
        if (p === '')
            return;

        // the directory a link points at: its entry is the manifest projected, so a
        // renamed member is described by the name it has now
        if (node.target_only) {

            const fresh = project_manifest_keys(p);
            const present = lock.raw.packages[p];


            // the flags belong to the target node, and npm copies them there
            if (node.flags) {
                if (node.flags.dev)
                    fresh.dev = true;
                if (node.flags.optional)
                    fresh.optional = true;
                if (node.flags.devOptional && !node.flags.dev && !node.flags.optional)
                    fresh.devOptional = true;
            }

            if (!present || lockfile.stringify_lock(present, 2) !== lockfile.stringify_lock(fresh, 2)) {
                lock.raw.packages[p] = lockfile.entry_order(fresh);
                changed++;
            }

            return;
        }

        if (lock.raw.packages[p])
            return;

        if (node.type === tree.LINK) {
            lock.raw.packages[p] = lockfile.entry_order({
                resolved: node.resolved,
                link: true,
            });

            changed++;
        }
    });

    // 3. the root entry, which mirrors package.json
    const want_root = lockfile.root_entry(ctx.rootsnap.pkgjson, lock.root);

    if (lockfile.stringify_lock(lock.raw.packages[''], 2) !== lockfile.stringify_lock(want_root, 2)) {
        lock.raw.packages[''] = want_root;
        changed++;
    }

    if (!changed)
        return 0;

    const indent = lockfile.detect_indent(fs.readTextFile(path.join(process.cwd(), 'package.json')));

    lockfile.write_lockfile(path.join(process.cwd(), lock.filename), lock.raw, indent);
    install_log(`update: ${lock.filename} (${changed} ` +
        `entr${changed === 1 ? 'y' : 'ies'} aligned with the tree)`);

    return changed;
}

/**
 * @description the installed tree as a path table, with the ones a link
 *              supersedes left out — the same rule `frozen.plan_lock_install` applies, so
 *              that what the write back produces is what an install of the file
 *              would put on the disk
 */
/**
 * @description the current package.json of a directory in the project, or null
 */
function read_target_manifest(root, p) {
    try {
        const file = path.join(root, p, 'package.json');

        return fs.exists(file) ? JSON.parse(fs.readTextFile(file)) : null;
    } catch (e) {
        return null;
    }
}

function tree_to_path_map(rootsnap, root) {
    // The paths come from the tree, not from the nested maps: a path *is* the answer
    // "where does this node sit", and that is what the tree models. Flattening the
    // maps re-derived every one of them from the shape, which is where a member's
    // children came to be written at `node_modules/member/node_modules/x` — a path
    // that reads as "nested under the symlink" — instead of the directory the
    // package actually lives in.
    const projected = tree.snapshot_to_tree(rootsnap, { root: root || process.cwd() });
    const paths = {};

    projected.forEach((node, p) => {
        if (p === '')
            return;

        // the directory a link points at has an entry of its own: its manifest
        // projected, which is what npm writes and what a reader of the file uses to
        // find the member's dependencies. Leaving it out sent `to_lock` to the entry
        // the *file* already had, so a member's version, name and license stayed at
        // whatever the first install wrote
        if (node.target_only) {
            const manifest = read_target_manifest(root || process.cwd(), p) || node.manifest;

            // the directory the link installs, spelled the way the file records it
            const target = lockfile.relative_target(root || process.cwd(),
                path.join(root || process.cwd(), p));

            if (manifest)
                paths[p] = tree_entry({
                    name: manifest.name || node.name,
                    version: manifest.version || node.version,
                    manifest: manifest,
                    // the directory is not a link and not a registry package: it is
                    // an installed project directory, and `local_path` is what tells
                    // the projection to describe it from its manifest. `local_package`
                    // would make it a link entry, which is the *other* path
                    local_path: target,
                    declared: {
                        dep_vs: (manifest.dependencies) || {},
                        opt_dep_vs: (manifest.optionalDependencies) || {},
                        peer_dep_vs: (manifest.peerDependencies) || {},
                        dev_dep_vs: (manifest.devDependencies) || {},
                    },
                    dev_only: node.flags && node.flags.dev === true,
                    optional_only: node.flags && node.flags.optional === true,
                    dev_optional: node.flags && node.flags.devOptional === true,
                    peer_only: node.flags && node.flags.peer === true,
                }, p);

            return;
        }

        // the entry describes the package, and the package is the snapshot node the
        // tree kept on the way in — a tree node carries position and the manifest, and
        // the rest (where the bytes are, what the directory ships inside itself) is
        // only ever on the original
        const info = node.source;

        if (!info)
            return;

        paths[p] = tree_entry(info, p);
    });

    return paths;
}

/**
 * @description the flags a lockfile written before npm recorded them leaves out: the
 *              graph says which kind of edge reaches an entry, and without the flag
 *              `npm ci` reads a platform specific binary as a package every machine
 *              needs and refuses the whole lock (`EBADPLATFORM`). What the lockfile's
 *              own edges prove is what npm would write, so write it — a flag is only
 *              ever added, never taken away: the file belongs to npm, and a lockfile
 *              that already carries what the graph says is left alone
 * @returns the number of entries that gained a flag
 */
function sync_lock_flags(lock, packages, graph) {
    if (!lock || !lock.raw || !lock.raw.packages || !packages || !graph)
        return 0;

    let fixed = 0;

    Object.keys(packages).forEach(p => {
        const raw = lock.raw.packages[p];

        if (!raw)
            return;

        // npm keeps a link entry to `{ resolved, link }`: the flags belong to the
        // directory it points at (`calc-dep-flags` copies them onto the target node)
        if (raw.link === true)
            return;

        // npm's answer for the overlap of the two trees: `devOptional` only where
        // neither `dev` nor `optional` is set
        const want = [];

        if (graph.optional[p] === true)
            want.push('optional');
        if (graph.dev[p] === true)
            want.push('dev');
        if (graph.devOptional[p] === true && graph.dev[p] !== true && graph.optional[p] !== true)
            want.push('devOptional');

        let touched = false;

        want.forEach(k => {
            if (raw[k] !== true) {
                raw[k] = true;
                touched = true;
            }
        });

        if (touched)
            fixed++;
    });

    if (!fixed)
        return 0;

    // the caller writes the file: four sequential writes on one path is how a run came
    // to produce a file that disagreed with itself, and how a reader of it saw a tree
    // no install had ever built
    install_log(`[install] ${fixed} ` +
        `entr${fixed === 1 ? 'y carries' : 'ies carry'} the edge kind the lockfile's own graph shows`);

    return fixed;
}

/**
 * @description drop the entries an older install left beside a link that provides the
 *              same package (see `frozen.superseded_by_link`). npm does not: it reads such a
 *              file as "this package is here *and* is a link", and the frozen install
 *              fails asking a registry for a member nobody published. The entry is a
 *              description of a tree that never existed, so the file is put right
 * @returns the number of entries dropped
 */
function drop_superseded_entries(lock) {
    if (!lock || !lock.raw || !lock.raw.packages)
        return 0;

    const packages = lockfile.to_path_map(lock);
    const links = frozen.linked_names(packages);
    const dropped = [];

    Object.keys(lock.raw.packages).forEach(p => {
        const raw = lock.raw.packages[p];

        if (!raw || p === '')
            return;

        const entry = packages[p];

        if (!entry || !frozen.superseded_by_link(p, entry, links))
            return;

        if (lock.raw.dependencies)
            delete lock.raw.dependencies[p.replace(/^node_modules\//, '')];

        delete lock.raw.packages[p];
        dropped.push(p);
    });

    if (!dropped.length)
        return 0;

    // the caller writes the file, for the same reason `sync_lock_flags` does not
    install_log(`[install] ${dropped.length} ` +
        `${dropped.length === 1 ? 'entry describes' : 'entries describe'} a package the workspace links: ` +
        `${dropped.slice(0, 3).join(', ')}${dropped.length > 3 ? ', …' : ''}`);

    return dropped.length;
}

/**
 * @description the source a registry entry that has none is published at: `resolved`
 *              and `integrity` from the registry metadata of exactly that version. A
 *              package found on disk carries a version and a manifest and nothing
 *              else, and an entry with a version but no source is one this
 *              installer's own `--ci` refuses (and npm cannot verify) — writing one is
 *              how a lockfile came to be refused by the tool that had just produced it
 * @returns { resolved, integrity } | null — null when the registry has no such version
 */
function registry_source(entry) {
    const name = entry.real_name || entry.name;
    const registry_url = `${target.registry_for_package(name)}${encodeURIComponent(name)}`;
    let info = resolve.pkg_registrytype_module_infos[name];

    if (info === undefined) {
        try {
            const res = install_util.http_get(registry_url, {
                quit_if_error: false,
                headers: download.auth_headers_for(registry_url),
            });

            if (!res || res.statusCode !== 200)
                return null;

            info = JSON.parse(res.text());

            if (!info || !info.versions)
                return null;

            resolve.pkg_registrytype_module_infos[name] = info;
        } catch (e) {
            return null;
        }
    }

    const meta = info.versions && info.versions[entry.version];

    if (!meta || !meta.dist)
        return null;

    const tarball = meta.dist.tarball;

    if (!tarball)
        return null;

    return {
        resolved: tarball,
        integrity: meta.dist.integrity || null,
        shasum: meta.dist.shasum || null,
    };
}

/**
 * @description give every registry entry the lockfile describes a source. An entry
 *              whose bytes nobody can name is not a lockfile entry: `--ci` refuses it,
 *              npm rewrites the file to add one, and a reader cannot verify what it
 *              installs. The write back ran on a tree that came from the disk — the
 *              versions are known, the sources are not — so this is where they are
 *              completed
 * @returns the number of entries that gained a source, and how many could not
 */
function complete_lock_sources(lock) {
    // a lockfile as read has `raw`; one the builder just produced is the object itself.
    // Both are accepted, because this runs before the write now, on the lock that is
    // about to be written
    const packages = lock && (lock.raw ? lock.raw.packages : lock.packages);

    if (!packages)
        return { filled: 0, missing: [] };

    const into = lock.raw ? lock.raw.packages : lock.packages;

    let filled = 0;
    const missing = [];

    // the entries to look up, one per package: a big project has thousands of them,
    // and a registry round trip each, one after another, is minutes of waiting
    const wanted = {};

    Object.keys(into).forEach(p => {
        const e = into[p];

        // only a package that installs into node_modules has a source: the entry of
        // the directory a link points at carries none by nature, and neither does a
        // copy a package ships inside its own tarball (npm records those with
        // `inBundle`), nor a git entry (its `resolved` is the repository). A member's
        // own nested copy (`packages/member/node_modules/x`) is an installation like
        // any other
        if (!lockfile.name_from_path(p))
            return;
        if (e.link || e.inBundle)
            return;
        // a git dependency's source *is* the repository it came from, and that is
        // what `resolved` holds. Asking the registry for a tarball of its name and
        // version answered with some published package of the same coordinates — the
        // entry then named bytes nobody installed, which is worse than no source
        if (e.resolved && download.is_git_entry({ resolved: e.resolved }))
            return;
        if (e.resolved && e.integrity)
            return;
        if (!e.version || !/^\d/.test(String(e.version)))
            return;

        const name = lockfile.name_from_path(p) || e.name;

        (wanted[name] = wanted[name] || []).push({ path: p, entry: e });
    });

    const names = Object.keys(wanted);
    const looked_up = {};

    if (names.length) {
        // `fetch_leveled_module_info` already asks a registry once per name and
        // caches the answer there; this is the same cache, filled in parallel
        coroutine.parallel(names, name => {
            looked_up[name] = registry_source({
                name: name,
                real_name: wanted[name][0].entry.name,
                version: wanted[name][0].entry.version,
            });
        }, CST.DEFAULT_FIBERS);

        // a name can appear at several versions (`node_modules/a/node_modules/b`);
        // the answer above is for the first, and the rest are asked for on their own
        Object.keys(wanted).forEach(name => {
            wanted[name].forEach(item => {
                if (item.entry.version === wanted[name][0].entry.version)
                    return;

                if (!item.entry.resolved)
                    looked_up[name + '@' + item.entry.version] = registry_source({
                        name: name,
                        real_name: item.entry.name,
                        version: item.entry.version,
                    });
            });
        });
    }

    Object.keys(wanted).forEach(name => {
        wanted[name].forEach(item => {
            const e = item.entry;
            const source = e.version === wanted[name][0].entry.version
                ? looked_up[name]
                : looked_up[name + '@' + e.version];

            if (!source) {
                // an entry that has a source already is only missing its digest: it
                // can still be installed, unverified, so it is not a hole in the file
                if (!e.resolved)
                    missing.push(item.path);
                return;
            }

            e.resolved = source.resolved || e.resolved;

            // npm's own answer when it only has `dist.shasum`: a sha1 digest, which
            // is weaker than the sha512 registries publish but is a check where there
            // was none
            if (source.integrity)
                e.integrity = source.integrity;
            else if (source.shasum)
                e.integrity = `sha1-${source.shasum}`;

            filled++;
        });
    });

    // The caller writes the file. This only fills the object it was given: writing
    // here is what made an install produce the file twice — once without the source
    // and once with it — and the second write could disagree with the first about
    // everything else in the tree
    if (filled)
        install_log(`[install] ${filled} ` +
            `entr${filled === 1 ? 'y' : 'ies'} gained the source it was installed from`);

    return { filled: filled, missing: missing };
}

/**
 * @description fill in the source of every entry the file describes but cannot
 *              verify, and persist the file when anything was filled. `--ci` refuses
 *              an entry with no source, and a directory on disk cannot say one — so
 *              the registry is asked, once per name, in parallel.
 */
function fill_lock_sources(lock) {
    if (!lock)
        lock = lockfile.read_lockfile(process.cwd());

    if (!lock || !lock.raw || !lock.raw.packages)
        return { filled: 0, missing: [] };

    // the caller owns the write: this only fills the source of what it was given
    return complete_lock_sources(lock);
}

/**
 * @description take the overlap flag off every entry that is dev or optional on
 *              its own. npm's `calc-dep-flags` ends with exactly this
 *              normalisation, so the pair is never what npm writes; a file that
 *              carries it came from an earlier install and describes a tree
 *              neither tool would build
 * @returns the number of entries the correction touched
 */
function clear_overlap_flag(raw) {
    if (!raw || !raw.packages)
        return 0;

    let fixed = 0;

    Object.keys(raw.packages).forEach(p => {
        const entry = raw.packages[p];

        if (!entry || entry.devOptional !== true)
            return;
        if (entry.dev !== true && entry.optional !== true)
            return;

        delete entry.devOptional;
        fixed++;
    });

    return fixed;
}

/**
 * @description write the lockfile the lock-first path has been editing in memory, once.
 *              The four steps before it — the tree diff, the flags the graph shows, the
 *              debris beside a link, the sources a directory cannot say — all change the
 *              same object; writing after each one produced a file four times, in four
 *              shapes, and a reader of it saw a tree no install had built
 */
function persist_lock(lock) {
    if (!lock || !lock.raw || !lock.raw.packages)
        return false;

    // npm ends `calc-dep-flags` by clearing the overlap flag wherever an entry is
    // dev or optional on its own, so the pair never appears in a file npm wrote.
    // A file that carries it was written before the flags came from the graph,
    // and leaving it makes `--omit=optional` read the entry as belonging to only
    // one of the two trees. `--lockfile-only` reaches the write without passing
    // the step that adds flags, so the correction belongs at the write itself
    clear_overlap_flag(lock.raw);

    const indent = lockfile.detect_indent(fs.readTextFile(path.join(process.cwd(), 'package.json')));

    lockfile.write_lockfile(path.join(process.cwd(), lock.filename), lock.raw, indent);
    install_log(`write: ${lock.filename} (${Object.keys(lock.raw.packages).length - 1} packages)`);

    return true;
}

/**
 * @description the lockfile the installed tree describes, with the smallest change
 *              against the one that was read
 * @returns { file, lock, kept, indent } | null when there is no package.json
 */
function build_lockfile(lock, rootsnap) {
    const root = process.cwd();
    const pkgjson_file = path.join(root, 'package.json');

    if (!fs.exists(pkgjson_file))
        return null;

    const raw = fs.readTextFile(pkgjson_file);
    const paths = tree_to_path_map(rootsnap, root);

    // an ordinary entry beside a link that provides the same name is debris from an
    // older installer: it describes a registry package where the workspace links a
    // member, and it is not on the disk. Writing it back would keep asking a registry
    // for something nobody published, so the entry goes
    const links = frozen.linked_names(paths);

    Object.keys(paths).forEach(p => {
        if (frozen.superseded_by_link(p, paths[p], links))
            delete paths[p];
    });

    // what the project no longer reaches is gone from the disk, and it has to be gone
    // from the file too: an entry left in the lockfile is one the next `--ci` installs
    // again, which is how a removed dependency kept coming back.
    //
    // The set comes from the *same* tree the prune used, so the file cannot describe a
    // path the disk was told to drop. A link's own path is in that tree (it is the
    // symlink the install creates), and the directory it points at is a node of its
    // own — so nothing here needs to special-case either.
    // The same tree the prune uses: the file and the disk have to describe one thing, so
    // an entry this writes is an entry the prune would keep, and an entry it leaves out
    // is one the prune removes. Writing from the snapshot instead kept a package nothing
    // declares in the file across installs — the entry described a disk the prune had
    // been told to clean, so the next run read it back and rebuilt it.
    //
    // `prune_ideal` keeps a node the root's own manifest names even when the inputs
    // cannot describe which version, so a first install with no lockfile still writes
    // the dependencies package.json asks for.
    const ideal = prune_ideal(rootsnap, root);

    Object.keys(paths).forEach(p => {
        if (!ideal.tree.has(p))
            delete paths[p];
    });

    const built = lockfile.to_lock(paths, rootsnap.pkgjson, {
        previous: lock,
        root: root,
        lockfileVersion: lock ? lock.lockfileVersion : 3,
        name: rootsnap.pkgjson.name,
        version: rootsnap.pkgjson.version,
    });

    return {
        // npm keeps updating the shrinkwrap it finds, and so does this
        file: path.join(root, lock ? lock.filename : 'package-lock.json'),
        lock: built.lock,
        kept: built.kept,
        indent: lockfile.detect_indent(raw),
    };
}

/**
 * @description write the lockfile the installed tree describes. npm's `--no-save`
 *              never writes the lockfile, and neither does an install of a single
 *              package that is not being recorded in package.json
 */
function write_back_lockfile(lock, rootsnap) {
    const built = build_lockfile(lock, rootsnap);

    if (!built)
        return null;

    // A registry entry without a source cannot be verified later: `--ci` refuses it,
    // and npm cannot check what it installs. The tree it was written from came from the
    // disk, where a version is all there is — so the source is asked for once, from the
    // registry of that exact version.
    //
    // This runs *before* the write, on the lock that is about to be written. Doing it
    // after used to mean an install wrote the file, went to the network, and wrote it
    // again — two writes and a round trip for a field it already knew it needed
    const completed = complete_lock_sources(built.lock);

    lockfile.write_lockfile(built.file, built.lock, built.indent);

    if (completed.missing.length)
        console.warn(`[install] ${completed.missing.length} lockfile ` +
            `entr${completed.missing.length === 1 ? 'y has' : 'ies have'} no source ` +
            `(${completed.missing.slice(0, 3).join(', ')}${completed.missing.length > 3 ? ', …' : ''}): ` +
            'the registry does not describe them, so `--ci` will refuse the file — ' +
            '`fibjs --install --update` resolves them again');

    install_log(`write: ${path.basename(built.file)}` +
        ` (${Object.keys(built.lock.packages).length - 1} packages)` +
        (built.kept.length ? `, ${built.kept.length} kept as npm wrote them` : ''));

    return built;
}

/**
 * @description the peer edges the lockfile cannot meet, in npm's words. npm refuses
 *              such a tree (`ERESOLVE`), and `npm ci` refuses the lockfile of one even
 *              when it was written with `--legacy-peer-deps`: a project npm would not
 *              install is named here instead of installed in silence. The check reads
 *              the lockfile, so it answers the same question on every path — the
 *              frozen install (fatal), and an install that resolves (a warning)
 * @returns the number of unmet edges
 */
function report_unmet_peers(lock, fatal) {
    const unmet = lockfile.check_peers(lock, { semver: semver });

    if (!unmet.length)
        return 0;

    const line = u => `peer ${u.name}@${u.spec} of ${u.path} is ` +
        (u.found === null ? 'not in the lockfile' : `the installed ${u.found}`);

    if (fatal) {
        console.error(`[install] ${unmet.length} peer dependenc${unmet.length === 1 ? 'y' : 'ies'} cannot be met:`);
        (ctx.verbose ? unmet : unmet.slice(0, 20)).forEach(u => console.error(`  ${line(u)}`));

        if (!ctx.verbose && unmet.length > 20)
            console.error(`  … and ${unmet.length - 20} more (--verbose lists them all)`);

        console.error('  npm refuses to install this tree (ERESOLVE); ' +
            'pass --no-strict-peer to install it anyway');
        process.exit(1);
    }

    unmet.slice(0, 5).forEach(u => console.warn(`[install] ${line(u)} — npm refuses this tree (ERESOLVE)`));

    if (unmet.length > 5)
        console.warn(`[install] … and ${unmet.length - 5} more unmet peer dependencies`);

    return unmet.length;
}

/**
 * @description the tree an install leaves has to be the tree the lockfile describes.
 *              A package's tarball carries copies of the dependencies it bundles
 *              (`bundleDependencies`), and one unpacked after them left the older copy
 *              on disk while the lockfile kept the version it resolved: the next
 *              install replaced it, and the frozen install does the same, but the run
 *              that wrote the lockfile left the two disagreeing. Every path is looked
 *              at, and the ones that disagree are put in place
 * @returns { checked, placed } — paths looked at, paths put in place
 */
function converge_with_lockfile(root) {
    const fresh = lockfile.read_lockfile(root);

    if (!fresh)
        return { checked: 0, placed: 0 };

    const result = frozen.install_from_lock(fresh, {
        registry: ctx.registry,
        strict_integrity: false,
        incremental: true,
        omit: ctx.omit,
    });

    const placed = Object.keys(result.installed).length;

    if (placed)
        install_log(`[install] ${placed} paths were not what ${fresh.filename} describes ` +
            '(a tarball carries the copies of the dependencies it bundles): put in place');

    return { checked: Object.keys(result.packages).length, placed: placed };
}

exports.tree_entry = tree_entry;
exports.ideal_tree = ideal_tree;
exports.ideal_tree_of = ideal_tree_of;
exports.actual_tree = actual_tree;
exports.declared_by_the_root = declared_by_the_root;
exports.prune_ideal = prune_ideal;
exports.remove_what_the_tree_lacks = remove_what_the_tree_lacks;
exports.exists_at = exists_at;
exports.is_dangling_link = is_dangling_link;
exports.prune_lock_and_disk = prune_lock_and_disk;
exports.sync_lock_to_tree = sync_lock_to_tree;
exports.read_target_manifest = read_target_manifest;
exports.tree_to_path_map = tree_to_path_map;
exports.sync_lock_flags = sync_lock_flags;
exports.drop_superseded_entries = drop_superseded_entries;
exports.registry_source = registry_source;
exports.complete_lock_sources = complete_lock_sources;
exports.fill_lock_sources = fill_lock_sources;
exports.clear_overlap_flag = clear_overlap_flag;
exports.persist_lock = persist_lock;
exports.build_lockfile = build_lockfile;
exports.write_back_lockfile = write_back_lockfile;
exports.report_unmet_peers = report_unmet_peers;
exports.converge_with_lockfile = converge_with_lockfile;
