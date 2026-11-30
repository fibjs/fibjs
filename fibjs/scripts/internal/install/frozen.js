'use strict';

/**
 * frozen - `--frozen-lockfile` / `--ci`: install exactly what the lockfile
 * says. The plan is worked out against the disk (what is there, what is
 * missing, what the file's own links already provide), the download wave runs
 * it, and the scripts of the entries run in the same order as a normal install.
 */

const fs = require('fs');
const path = require('path');
const util = require('util');

const semver = require('semver');

const lockfile = require('internal/helpers/lockfile');

const { ctx, install_log } = require('internal/install/context');
const download = require('internal/install/download');
const lifecycle = require('internal/install/lifecycle');
const install_util = require('internal/install/util');
const resolve = require('internal/install/resolve');
const target = require('internal/install/target');
const workspaces = require('internal/install/workspaces');

// ---------------------- FROZEN INSTALL :start ------------------------- //



/**
 * @description empty `node_modules` the way `npm ci` does: every entry goes. It
 *              happens only after the lockfile has been accepted, so a failed check
 *              never touches what is on disk
 */
function clear_node_modules(root) {
    const nm = path.join(root, 'node_modules');

    if (!fs.exists(nm))
        return;

    install_log('clear node_modules');
    fs.readdir(nm).forEach(name => install_util.remove_path(path.join(nm, name)));
}

/**
 * @description the offline sync check with the project's workspaces filled in
 */
function check_project_sync(rootsnap, lock) {
    return lockfile.check_sync(rootsnap.pkgjson, lock, {
        semver: semver,
        workspaces: workspaces.find_workspace_packages(process.cwd(), rootsnap.pkgjson.workspaces).map(p => ({
            name: p.name,
            path: p.relative_path,
            pkgjson: p.package_json,
        })),
    });
}

/**
 * @description the sync check errors in npm's words. npm resolves the spec online
 *              to print a version in `Missing:`; this prints the spec instead (see
 *              the plan §4.5 for why it deliberately does not go online)
 */
function describe_sync_error(e) {
    if (e.kind === 'Missing')
        return `Missing: ${e.name}@${e.spec} from lock file` +
            (e.via && e.via !== 'package.json' ? ` (required by ${e.via})` : '');

    // npm's sentence is exactly this; the reason is only interesting when it is not the
    // version that is off (a link that points elsewhere, an alias that is not one)
    const why = e.why && e.why.indexOf('does not satisfy') < 0 ? ` (${e.why})` : '';

    // a copy that is not where the root keeps it: the shadowing one under a
    // package or a member, which is the whole reason the answer is not what the
    // name suggests
    const at = e.at && e.at !== 'node_modules/' + e.name ? ` (at ${e.at})` : '';

    return `Invalid: lock file's ${e.name}@${e.locked} does not satisfy ${e.name}@${e.spec}${at}${why}`;
}

/**
 * @description report the errors of a sync check. A lockfile that fell behind produces
 *              hundreds of them (the audit saw 217), so the shape of the problem comes
 *              first; the details are there for the first few entries, and `--verbose`
 *              prints them all
 */
function print_sync_errors(lock, sync) {
    const counts = {};

    sync.errors.forEach(e => {
        const kind = e.optional ? `${e.kind} (optional)` : e.kind;
        counts[kind] = (counts[kind] || 0) + 1;
    });

    const summary = Object.keys(counts).map(k => `${k} ${counts[k]}`).join(', ');
    const shown = ctx.verbose ? sync.errors : sync.errors.slice(0, 20);

    console.error(`[install] ${lock.filename} is not in sync with package.json:`);
    console.error(`  ${sync.errors.length} error${sync.errors.length === 1 ? '' : 's'} (${summary})`);
    shown.forEach(e => console.error(`  ${describe_sync_error(e)}`));

    if (shown.length < sync.errors.length)
        console.error(`  … and ${sync.errors.length - shown.length} more (--verbose lists them all)`);

    console.error('  run `fibjs --install` to update the lockfile, then try again');
}

/**
 * @description the packages a lockfile's own link entries provide, by the name the
 *              package goes by. An ordinary entry for one of those names is not a
 *              second copy of it: it is the debris of an installer that described a
 *              linked directory as a registry package. Installing one asked a
 *              registry for a tarball nobody published (`@scope/member`, 404), and
 *              the file came to describe two different things at one name
 * @returns { [name]: { path, version } } — the link entry that provides it
 */
function linked_names(packages) {
    const names = {};

    Object.keys(packages).forEach(p => {
        const entry = packages[p];

        if (!entry.link)
            return;

        const installed_as = lockfile.name_from_path(p) || entry.name;

        names[installed_as] = { path: p, target: entry.resolved, version: entry.version };

        // a member's entry names the package when the directory does not: the link
        // sits at `node_modules/@scope/member` while the package it points at says
        // `@scope/member`, and the directory is called `member`
        const target = packages[entry.resolved];

        if (target) {
            if (target.version !== undefined)
                names[installed_as].version = target.version;
            if (target.name)
                names[target.name] = names[installed_as];
        }
    });

    return names;
}

/**
 * @description is that entry the debris described above? It is an ordinary entry
 *              that carries no source of its own, the package it claims to be is one
 *              the workspace installs as a link, and it is not the directory that link
 *              points at (that entry describes the package itself, and npm writes it)
 */
function superseded_by_link(p, entry, links) {
    // the directory a link points at is a target, not an installation of its own
    if (entry.target_only)
        return false;

    if (entry.link || entry.in_bundle || entry.resolved || entry.integrity)
        return false;

    // the name it goes by: its own where npm wrote one (an alias, or a member the
    // directory does not name), the leaf of its path otherwise
    const claimed = [lockfile.name_from_path(p), entry.name];
    const link = claimed.map(name => (name && links[name]) || null).filter(Boolean)[0];

    return !!link && link.path !== p && link.target !== p;
}

/**
 * @description is that path already what the lockfile asks for? A lock-first
 *              install keeps what is on disk and fills the gaps the way npm's reify
 *              does — emptying node_modules is what `npm ci` is for
 */
function lock_entry_satisfied(root, p, entry) {
    const dest = path.join(root, p);

    if (!fs.exists(dest))
        return false;

    if (entry.link) {
        try {
            if (!fs.lstat(dest).isSymbolicLink())
                return false;

            return path.resolve(fs.realpath(dest)) === path.resolve(root, entry.resolved || '');
        } catch (e) {
            return false;
        }
    }

    const pj = path.join(dest, 'package.json');
    if (!fs.exists(pj))
        return false;

    try {
        return JSON.parse(fs.readTextFile(pj)).version === entry.version;
    } catch (e) {
        return false;
    }
}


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

/**
 * @description work out what a lockfile asks for, without touching the disk. The
 *              `packages` path table *is* the final node_modules layout, so nothing is
 *              resolved, hoisted or moved and the tree has npm's shape by construction
 *
 *              This is separate from `apply_lock_plan()` on purpose: a frozen install
 *              validates the whole plan — a missing source, an entry the lockfile
 *              cannot vouch for — *before* it empties node_modules. Clearing first and
 *              discovering the problem while downloading is what left a project with
 *              neither its old tree nor the new one
 * @param opts { registry, strict_integrity, incremental }
 * @returns { plan, installed, packages, graph, git_entries, refused }
 *          `refused` is what cannot be installed and why (empty when all is well)
 */
function plan_lock_install(lock, opts) {
    const o = opts || {};

    // the table is shared with the resolve pass, and this plan only owns the tasks it
    // is about to write: without this, `download_module` — which walks the whole
    // table — unpacked every package the resolve pass had just unpacked a second
    // time. `converge_with_lockfile` said "N already in place" and then fetched all
    // N again, because the resolve pass's tasks were still sitting there
    Object.keys(download.mv_paths).forEach(k => delete download.mv_paths[k]);
    const packages = lockfile.to_path_map(lock);
    const root = process.cwd();
    const git_entries = [];
    const installed = [];
    const refused = [];
    const plan = { registry: 0, link: 0, git: 0, skipped: 0, kept: 0, bundled: 0 };

    // what the lockfile's own edges say about the kind of edge that reaches an entry.
    // A lockfile written before the flags were recorded leaves them out, and then a
    // platform specific binary looks like a package every machine needs: it is
    // downloaded and installed on a machine that cannot run it. A member's manifest
    // is part of the graph too — a lockfile of that vintage does not describe a
    // member's dependencies at all
    const graph = lockfile.graph_flags(packages, lock.raw && lock.raw.packages && lock.raw.packages[''], {
        workspaces: workspaces.find_workspace_packages(process.cwd(), ctx.rootsnap.pkgjson.workspaces)
            .map(w => ({ path: w.relative_path, pkgjson: w.package_json })),
    });

    // what the file's own links provide: an ordinary entry for the same name is the
    // debris of an older installer, not a package to fetch
    const links = linked_names(packages);

    Object.keys(packages).forEach(p => {
        const entry = packages[p];

        // a link target is not installed on its own
        if (entry.target_only)
            return;

        // a workspace member is a link, and an ordinary entry for the same name is
        // not a second installation of it (see `superseded_by_link`)
        if (superseded_by_link(p, entry, links)) {
            plan.superseded = (plan.superseded || 0) + 1;

            if (ctx.verbose)
                install_log('skip (the lockfile links that name):', p);

            return;
        }

        // a copy the parent's tarball carries arrives with it: npm does not install
        // one of those on its own, and a lockfile records them with no source
        if (entry.in_bundle) {
            plan.bundled++;
            return;
        }

        // the entry's own flags are what npm wrote; a lockfile that does not carry
        // them says nothing, and the graph is the answer then
        const optional = entry.optional === true || graph.optional[p] === true;
        const dev = entry.dev === true || graph.dev[p] === true;
        // an entry nothing but a peer edge reaches, which npm records as
        // `peer: true` — the one `--omit=peer` leaves off the disk
        const peer = entry.peer === true || graph.peer[p] === true;

        // `omit` is about the disk, not about the lockfile: the entry stays described
        if ((dev && o.omit && o.omit.dev) || (optional && o.omit && o.omit.optional) ||
            (peer && o.omit && o.omit.peer)) {
            plan.skipped++;
            install_log('skip (omit):', p);
            return;
        }

        // npm records every platform in the lockfile, only the matching entries land
        if (optional && !resolve.check_platform_match(entry)) {
            plan.skipped++;
            install_log('skip (platform):', p);
            return;
        }

        // lock-first install: keep what is already there and correct
        if (o.incremental && lock_entry_satisfied(root, p, entry)) {
            plan.kept++;
            return;
        }

        const dest = path.join(root, p);

        // npm writes an alias as an entry whose `name` is the package and whose path
        // is the name it is installed under (`node_modules/string-width-cjs` holding
        // `string-width`): the path decides where it goes, the name only says what
        // it is
        const leaf = lockfile.name_from_path(p) || entry.name;

        if (entry.link) {
            const target = path.resolve(root, entry.resolved || '');
            let bin = entry.bin;

            if (!bin) {
                // a lockfile link entry carries no `bin`; the package it points at does
                try {
                    bin = JSON.parse(fs.readTextFile(path.join(target, 'package.json'))).bin;
                } catch (e) {
                    bin = undefined;
                }
            }

            download.mv_paths['link:' + p] = {
                name: entry.name,
                dir_name: leaf,
                pkg_install_typeinfo: { type: 'local', local_path: target },
                bin: bin,
                dist: null,
                base_path: [install_util.package_base_dir(dest, leaf)],
            };
            plan.link++;
            installed.push(p);
            return;
        }

        if (download.is_git_entry(entry)) {
            git_entries.push({ entry: entry, dest: dest });
            plan.git++;
            installed.push(p);
            return;
        }

        // a registry entry without a version cannot be turned into a url at all. Every
        // other check happens on the tarball, which is one round trip away; this one is
        // visible in the file, so it is caught before anything is touched
        if (!entry.version || !/^\d/.test(String(entry.version))) {
            refused.push({
                path: p,
                name: entry.name,
                version: entry.version,
                why: 'the lockfile entry has no version to install',
            });
            return;
        }

        const tarball = entry.resolved
            ? lockfile.apply_registry_replace(entry.resolved, o.registry, o.registry_policy)
            : download.default_tarball_url(o.registry, entry);

        // the frozen install refuses an entry it cannot verify, and it has to say so
        // before node_modules is emptied rather than half way through the downloads
        if (o.strict_integrity && !entry.integrity) {
            refused.push({
                path: p,
                name: entry.name,
                version: entry.version,
                url: tarball,
                unsigned: true,
                why: 'the lockfile carries no integrity for it',
            });
            return;
        }

        // one task per path, not per name@version: two entries can share a name and
        // a version and still land in different directories
        const mv = 'lock:' + p;
        const task = download.mv_paths[mv] || (download.mv_paths[mv] = {
            name: entry.name,
            dir_name: leaf,
            pkg_install_typeinfo: { type: 'registry' },
            bin: entry.bin,
            binary: undefined,
            // an entry the lockfile cannot vouch for is refused unless the caller
            // asked for `--no-strict-integrity`
            frozen: o.strict_integrity !== false,
            dist: {
                tarball: tarball,
                integrity: entry.integrity,
                shasum: null,
                headers: download.auth_headers_for(tarball),
            },
            base_path: [],
        });

        task.base_path.push(install_util.package_base_dir(dest, leaf));
        plan.registry++;
        installed.push(p);
    });

    return {
        plan: plan, installed: installed, packages: packages, graph: graph,
        git_entries: git_entries, refused: refused,
    };
}

/**
 * @description the entries a frozen install cannot put in place, in npm's words. npm
 *              has no such check (it trusts whatever the lockfile says and fails on the
 *              download); this answers it from the file, so the answer arrives before
 *              anything on the disk changes
 */
function report_refused_entries(refused) {
    if (!refused.length)
        return 0;

    console.error(`[install] ${refused.length} lockfile entr${refused.length === 1 ? 'y' : 'ies'} ` +
        `cannot be installed as it stands:`);
    (ctx.verbose ? refused : refused.slice(0, 20)).forEach(e => {
        console.error(`  ${e.name}${e.version ? '@' + e.version : ''} (${e.path})`);
        console.error(`    ${e.why}`);
        if (e.url)
            console.error(`    ${e.url}`);
    });

    if (!ctx.verbose && refused.length > 20)
        console.error(`  … and ${refused.length - 20} more (--verbose lists them all)`);

    // the way out depends on what is wrong: a digest nobody wrote needs a flag, a
    // field nobody wrote needs a lockfile
    if (refused.every(e => e.unsigned))
        console.error('  pass --no-strict-integrity to install an entry no digest can be checked against');
    else
        console.error('  `fibjs --install` resolves the entries an older lockfile left without a version');

    console.error('  node_modules was left as it was');

    return refused.length;
}

/**
 * @description put the plan on the disk
 */
function apply_lock_plan(work, lock) {
    const plan = work.plan;

    install_log(`[install] lockfile: ${plan.registry} registry, ${plan.link} link, ${plan.git} git` +
        (plan.skipped ? `, ${plan.skipped} skipped for this platform` : '') +
        (plan.bundled ? `, ${plan.bundled} shipped inside a parent` : '') +
        (plan.kept ? `, ${plan.kept} already in place` : ''));

    download.download_module();
    install_git_entries(work.git_entries);
    install_lock_binaries(lock, process.cwd(), work.installed);

    return work;
}

/**
 * @description install exactly what the lockfile describes (plan, then apply)
 * @param opts { registry, strict_integrity, incremental }
 */
function install_from_lock(lock, opts) {
    return apply_lock_plan(plan_lock_install(lock, opts), lock);
}

/**
 * @description the manifest a lockfile remembers for a node that ships copies of its
 *              own (`bundleDependencies`) or came inside another's tarball. A packer
 *              rewrites the manifest of what it bundles — npm@2's copy lost two
 *              dependencies and its bundled copies lost their `optionalDependencies`,
 *              which is also why npm marks those optional and this did not — while the
 *              lockfile has the manifest that was published, the one npm reads a
 *              candidate from. The version has to agree: a node on disk at another
 *              version is the tree's own answer, and an ordinary node's manifest is the
 *              tree's answer as well (a stale dependency list in the lockfile is what
 *              made a repaired tree fail its own sync check)
 */
function declared_from_lock(node) {
    const entry = ctx.lock_packages && ctx.lock_packages[node.lock_path];

    if (!entry || entry.version !== node.version)
        return;

    // a lockfile that says the copy came inside a tarball is believed: the version
    // alone cannot tell a shipped copy from an installed one
    if (entry.in_bundle)
        node.in_bundle = true;

    node.dep_vs = util.clone(entry.dependencies || {});
    node.opt_dep_vs = util.clone(entry.optionalDependencies || {});
    node.peer_dep_vs = util.clone(entry.peerDependencies || {});
    node.bundle_deps = install_util.bundled_names(entry.raw_entry || entry);
    node.bundle_list = install_util.bundled_list(entry.raw_entry || entry) || node.bundle_list;

    // the ranges a write back records are the declared ones, which the walk took from
    // the directory: they have to follow the manifest this node now describes
    if (node.declared) {
        node.declared.dep_vs = util.clone(node.dep_vs);
        node.declared.opt_dep_vs = util.clone(node.opt_dep_vs);
        node.declared.peer_dep_vs = util.clone(node.peer_dep_vs);
    }
}

/**
 * @description what a package's tarball ships inside itself (npm's
 *              `bundleDependencies`): the copies are on disk as soon as the parent is
 *              unpacked, and the walk skipped them — nothing resolved them, nothing
 *              fetched them. They are read here, once the downloads are done, so the
 *              lockfile describes them the way npm does (`inBundle`, no source)
 */
function read_bundled_copies(level_info, dir) {
    Object.keys(level_info.node_modules || {}).forEach(name => {
        const node = level_info.node_modules[name];
        // a link points at a directory of its own; everything else sits under this one
        const node_dir = node.local_path || node.workspace_path || path.join(dir, 'node_modules', name);

        // a package that ships copies of its own, or a copy that came inside another's
        // tarball: its manifest is the packer's, and the lockfile remembers the one
        // that was published
        if (node.in_bundle || node.bundle_deps)
            declared_from_lock(node);

        if (node.bundle_deps) {
            const read = install_util.read_module(node_dir, node);

            Object.keys(read).forEach(k => {
                // only the shipped copies: the resolved ones are already in the tree
                if (node.bundle_deps[k] && !node.node_modules[k])
                    node.node_modules[k] = read[k];
            });
        }

        read_bundled_copies(node, node_dir);
    });
}

/**
 * @description the prebuilt addons of the packages a frozen install just put in
 *              place: the lockfile cannot describe them (npm has no such field), so
 *              each installed package.json is asked. A linked package is included,
 *              the way the resolve path does it for local packages
 * @param only the paths that were installed just now (everything when omitted)
 */
function install_lock_binaries(lock, root, only) {
    // a run whose scripts run takes its addons from them: nothing for the
    // installer to fetch (see `installer_supplies_binary`)
    if (target.scripts_will_run())
        return;

    const packages = lockfile.to_path_map(lock);
    const filter = only ? {} : null;
    let count = 0;

    if (only)
        only.forEach(p => filter[p] = true);

    Object.keys(packages).forEach(p => {
        const entry = packages[p];

        if (entry.target_only)
            return;

        if (filter && !filter[p])
            return;

        if (!fs.exists(path.join(root, p, 'package.json')))
            return;

        // a registry/git package is keyed by its path, a link by the same key
        // (`link:` is kept for the entries an older write back may have left)
        const task = download.mv_paths['lock:' + p] || download.mv_paths['link:' + p];
        if (!task)
            return;

        if (task.binary_done)
            return;

        if (download.download_manifest_binary(task))
            count++;
    });

    if (count)
        install_log(`[install] prebuilt addons: ${count}`);
}

/**
 * @description fetch git entries at the commit the lockfile pins. npm clones with
 *              git too (its `revs.js` is a `git ls-remote`), and the recorded commit
 *              is the authority: a branch or a tag in there is refused by the sync
 *              check before this runs
 */
function install_git_entries(entries) {
    if (!entries.length)
        return;

    const tmp_root = path.join(download.tmp_dir(), 'fibjs-install-git');
    fs.mkdir(tmp_root, { recursive: true });

    entries.forEach(item => {
        const entry = item.entry;
        // `git+https://…` is npm's notation: git itself only knows the part after
        // the plus (pacote strips it the same way before shelling out)
        const repo = entry.resolved.split('#')[0].replace(/^git\+/, '');
        const sha = entry.resolved.split('#')[1];
        const dir = path.join(tmp_root, entry.name.replace(/[/@]/g, '_') + '-' + sha.slice(0, 8));

        try {
            if (fs.exists(dir))
                install_util.rmdir_recursive(dir);

            download.git_run(['init', '--quiet', dir]);
            download.git_run(['-C', dir, 'remote', 'add', 'origin', repo]);
            download.git_run(['-C', dir, 'fetch', '--quiet', '--depth', '1', 'origin', sha]);
            download.git_run(['-C', dir, 'checkout', '--quiet', 'FETCH_HEAD']);

            // the work tree is what gets installed: the history is of no use here,
            // and a copy (not a link) has to survive the temp directory
            install_util.rmdir_recursive(path.join(dir, '.git'));
            download.clear_replaced_package(item.dest);
            workspaces.copy_dir(dir, item.dest);
            install_log('git:', entry.name, sha.slice(0, 8));
        } catch (e) {
            console.error(`[install] failed to fetch ${entry.name} from ${repo}#${sha.slice(0, 8)}`);
            console.error(`  ${e.message}`);
            process.exit(1);
        }
    });
}

/**
 * @description the frozen install has no level tree to walk, so the scripts run per
 *              installed package: nested dependencies first, the root last (the
 *              order npm uses), and `--ignore-scripts` still wins
 * @param only the paths that were installed just now (everything when omitted)
 */
function run_lock_lifecycle_scripts(lock, root, only) {
    const packages = lockfile.to_path_map(lock);
    const filter = only ? {} : null;

    if (only)
        only.forEach(p => filter[p] = true);

    const paths = Object.keys(packages)
        .filter(p => !packages[p].target_only)
        .filter(p => !filter || filter[p])
        .sort((a, b) => b.split('/').length - a.split('/').length);

    paths.forEach(p => {
        const dir = path.join(root, p);

        if (fs.exists(path.join(dir, 'package.json')))
            lifecycle.run_module_scripts(dir, packages[p], false);
    });

    lifecycle.run_module_scripts(root, {}, true, ['preinstall']);
}

exports.clear_node_modules = clear_node_modules;
exports.check_project_sync = check_project_sync;
exports.describe_sync_error = describe_sync_error;
exports.print_sync_errors = print_sync_errors;
exports.linked_names = linked_names;
exports.superseded_by_link = superseded_by_link;
exports.lock_entry_satisfied = lock_entry_satisfied;
exports.write_hidden_lock = write_hidden_lock;
exports.hidden_tree_entries = hidden_tree_entries;
exports.entries_on_disk = entries_on_disk;
exports.plan_lock_install = plan_lock_install;
exports.report_refused_entries = report_refused_entries;
exports.apply_lock_plan = apply_lock_plan;
exports.install_from_lock = install_from_lock;
exports.declared_from_lock = declared_from_lock;
exports.read_bundled_copies = read_bundled_copies;
exports.install_lock_binaries = install_lock_binaries;
exports.install_git_entries = install_git_entries;
exports.run_lock_lifecycle_scripts = run_lock_lifecycle_scripts;
