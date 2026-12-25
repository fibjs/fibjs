'use strict';

/**
 * resolve - working out what the tree should contain: the registry and git
 * lookups, the root snapshot read from the disk, the walk that follows the
 * dependencies, hoisting, and the shadow check against what the lockfile and
 * the disk already have.
 */

const fs = require('fs');
const path = require('path');
const util = require('util');
const semver = require('semver');
const coroutine = require('coroutine');

const helpers_pkg = require('internal/helpers/package');
const helpers_string = require('internal/helpers/string');
const lockfile = require('internal/helpers/lockfile');
const shadow = require('internal/helpers/shadow');
const tree = require('internal/helpers/tree');
const versioning = require('internal/helpers/versioning');

const { ctx, install_log } = require('internal/install/context');
const install_util = require('internal/install/util');
const registry = require('internal/install/registry');
const target = require('internal/install/target');
const workspaces = require('internal/install/workspaces');
const download = require('internal/install/download');

const CST = require('internal/constant');

const pkg_registrytype_module_infos = {};
const pkg_githubtype_module_infos = {};
const peer_place_locks = new WeakMap();
let active_walk_state = null;

/**
 * @description the `resolved` npm records for a git dependency:
 *              `git+<origin><repository path>.git#<reference>`
 */
function git_resolved_of(typeinfo) {
    const origin = typeinfo.git_origin || CST.DEFAULT_GIT_ORIGIN;
    const repo = String(typeinfo.git_path || '').replace(/^\/+/, '');
    const ref = typeinfo.git_reference ? '#' + typeinfo.git_reference : '';

    return 'git+' + helpers_string.ensure_suffx(origin) +
        (repo.endsWith('.git') ? repo : repo + '.git') + ref;
}

/**
 * @description fetch the snapshot of a dependency, from the registry/git or from disk
 * @param base_dir - directory a relative local path is resolved against, see walkthrough_deps
 * @param extra_specs - further peer ranges the chosen registry version must also satisfy
 */
function fetch_leveled_module_info(m, v, parent, base_dir, extra_specs) {
    const pkg_install_typeinfo = helpers_pkg.parse_pkg_installname(m, v, base_dir);

    switch (pkg_install_typeinfo.type) {
        case 'registry':
            let info = pkg_registrytype_module_infos[m];
            if (info === undefined) {
                const registry_url = `${target.registry_for_package(m)}${encodeURIComponent(pkg_install_typeinfo.registry_pkg_path)}`
                if (ctx.verbose)
                    install_log('fetch metadata:', m, "=>", registry_url);
                else
                    install_log('resolve:', m + (v && v !== '*' ? '@' + v : ''));

                const res = registry.http_get(registry_url, {
                    quit_if_error: false,
                    headers: download.auth_headers_for(registry_url),
                });

                if (!res)
                    throw registry.registry_lookup_error(m, v, parent, registry_url, 'no response, network unreachable or proxy rejected the request');

                const raw = res.text();

                if (res.statusCode !== 200)
                    throw registry.registry_lookup_error(m, v, parent, registry_url, `HTTP ${res.statusCode} ${registry.response_snippet(raw)}`);

                try {
                    info = JSON.parse(raw);
                } catch (e) {
                    throw registry.registry_lookup_error(m, v, parent, registry_url, `response is not valid JSON (${registry.response_snippet(raw)})`);
                }

                if (info.error)
                    throw registry.registry_lookup_error(m, v, parent, registry_url, info.error);

                if (!info.versions)
                    throw registry.registry_lookup_error(m, v, parent, registry_url, `response has no "versions" field (${registry.response_snippet(raw)})`);

                pkg_registrytype_module_infos[m] = info;
            }

            /* registry: match version :start */
            const all_vers = Object.keys(info.versions);
            let filtered_vers = [];

            switch (pkg_install_typeinfo.registry_semver) {
                case 'latest':
                case '*':
                    filtered_vers = all_vers.sort(semver.rcompare);
                    break
                default:
                    all_vers.forEach(ver => semver.satisfies(ver, pkg_install_typeinfo.registry_semver) ? filtered_vers.push(ver) : undefined)

                    filtered_vers.sort(semver.rcompare);
                    break
            }

            if (extra_specs && extra_specs.length)
                filtered_vers = filtered_vers.filter(ver => extra_specs.every(peer_spec => {
                    try {
                        return semver.satisfies(ver, peer_spec);
                    } catch (e) {
                        // a non-semver peer edge (a link or an alias) is checked by
                        // node_satisfies once the node exists
                        return true;
                    }
                }));

            const matched_ver = filtered_vers[0];

            if (!matched_ver)
                throw new Error(
                    `[install] no published version of '${info.name || m}' satisfies '${pkg_install_typeinfo.registry_semver}'\n` +
                    `  required by : ${registry.describe_require_chain(parent)} > ${m}@${pkg_install_typeinfo.registry_semver}\n` +
                    `  available   : ${registry.summarize_versions(all_vers)}`
                )
            /* registry: match version :end */

            const minfo = info.versions[matched_ver];

            const dep_vs = util.clone(minfo.dependencies || {});
            const dev_dep_vs = util.clone(minfo.devDependencies || {});
            const opt_dep_vs = util.clone(minfo.optionalDependencies || {});
            const peer_dep_vs = install_util.read_peer_dep_vs(minfo);
            const bundle_deps = install_util.bundled_names(minfo);
            const bundle_list = install_util.bundled_list(minfo);

            var binary;
            if (minfo.binary && target.installer_supplies_binary(minfo)) {
                var opt;
                try {
                    opt = versioning.evaluate(minfo, target.prebuilt_target_opts({ module_root: '/' }), 3);

                    binary = {
                        module: opt.module,
                        module_path: minfo.binary.module_path,
                        hosted_tarball: opt.hosted_tarball
                    }
                } catch (e) {
                    // a `binary` block that does not describe a node-pre-gyp package is
                    // the package's problem: npm ignores the field as well, and the
                    // install goes on without the prebuilt addon (the package's own
                    // install script is what builds it)
                    if (ctx.verbose)
                        install_log('[install]', `${m}@${minfo.version}`, 'has an unusable binary field:',
                            String(e.message).split('\n')[0]);
                }
            }

            return {
                // the name it is installed under (the key the dependency was declared
                // with) and, for an `npm:` alias, the package that name points at
                name: m,
                real_name: minfo.name && minfo.name !== m ? minfo.name : undefined,
                version: minfo.version,
                bin: minfo.bin,
                binary: binary,
                dep_vs: dep_vs,
                dev_dep_vs: dev_dep_vs,
                opt_dep_vs: opt_dep_vs,
                peer_dep_vs: peer_dep_vs,
                bundle_deps: bundle_deps,
                bundle_list: bundle_list,
                // what npm projects from the manifest of the package itself
                license: minfo.license && typeof minfo.license === 'object'
                    ? minfo.license.type : minfo.license,
                engines: minfo.engines,
                funding: minfo.funding,
                os: minfo.os,
                cpu: minfo.cpu,
                libc: minfo.libc,
                // what npm projects from the manifest of the package itself: the
                // field a reader of the lockfile uses to know an install has a script
                // to run
                has_install_script: tree.has_install_script(minfo),
                node_modules: {},
                parent: parent,
                dist: minfo.dist,
                pkg_install_typeinfo: pkg_install_typeinfo,
                new_module: true
            }
        case 'git':
            const git_origin = pkg_install_typeinfo.git_origin = pkg_install_typeinfo.git_origin ||
                (ctx.rootsnap && ctx.rootsnap.git_origin) || CST.DEFAULT_GIT_ORIGIN;
            let pkgjson_info = pkg_githubtype_module_infos[m];

            if (pkgjson_info === undefined) {
                const git_pkgjson_uri = helpers_pkg.get_git_raw_url('/package.json', pkg_install_typeinfo, { git_origin });
                const git_r = registry.http_get(git_pkgjson_uri, { quit_if_error: false })

                if (!git_r || git_r.statusCode !== 200) {
                    const reason = git_r
                        ? `HTTP ${git_r.statusCode}`
                        : 'no response, network unreachable or proxy rejected the request';

                    throw new Error(`Could not install from "${ctx.new_pkgname || git_pkgjson_uri}" as it does not contain a package.json file (${reason}).`)
                }

                try {
                    if (ctx.verbose)
                        install_log('fetch package.json:', m, "=>", git_pkgjson_uri);
                    else
                        install_log('resolve:', m);
                    pkg_githubtype_module_infos[m] = pkgjson_info = registry.json_parse_response(git_r);
                } catch (error) {
                    throw new Error(`[package/${m}] cannot parse package.json from ${git_pkgjson_uri}: ${error.message}`);
                }

            }

            var binary;
            if (pkgjson_info.binary && target.installer_supplies_binary(pkgjson_info))
                // `module_root: '.'` keeps `module_path` relative: the installer joins
                // it onto the package directory, and an absolute one (which is what
                // node-pre-gyp would resolve against the current directory) would end
                // up nested inside the package instead
                binary = versioning.evaluate(pkgjson_info, target.prebuilt_target_opts({ root: '/', module_root: '.' }), 3);

            return {
                name: pkgjson_info.name,
                version: pkgjson_info.version,
                bin: pkgjson_info.bin,
                binary: binary,
                dep_vs: util.extend({}, pkgjson_info.dependencies),
                dev_dep_vs: util.extend({}, pkgjson_info.devDependencies),
                opt_dep_vs: util.extend({}, pkgjson_info.optionalDependencies),
                peer_dep_vs: install_util.read_peer_dep_vs(pkgjson_info),
                // a git dependency's source *is* the repository: npm records
                // `git+<origin><path>.git#<ref>`. Leaving it unset made the entry look
                // like a registry package with no source, and the fill step then asked
                // the registry for a tarball of the same name and version
                dist: {
                    tarball: git_resolved_of(pkg_install_typeinfo),
                    integrity: null,
                    shasum: null,
                },
                node_modules: {},
                parent: parent,
                pkg_install_typeinfo,
                new_module: true
            }
        case 'local':
            const local_pkg_path = path.join(pkg_install_typeinfo.local_path, 'package.json');
            if (!fs.exists(local_pkg_path))
                throw new Error(`[local] package.json not found at ${pkg_install_typeinfo.local_path}`);

            const local_pkg_info = JSON.parse(fs.readTextFile(local_pkg_path));

            return {
                name: local_pkg_info.name || m,
                version: local_pkg_info.version || '0.0.0',
                bin: local_pkg_info.bin,
                binary: undefined,
                dep_vs: util.extend({}, local_pkg_info.dependencies),
                dev_dep_vs: util.extend({}, local_pkg_info.devDependencies),
                opt_dep_vs: util.extend({}, local_pkg_info.optionalDependencies),
                peer_dep_vs: install_util.read_peer_dep_vs(local_pkg_info),
                // the directory's manifest: the lockfile entry of a link target is
                // that manifest projected, the way npm writes it
                manifest: local_pkg_info,
                node_modules: {},
                parent: parent,
                dist: null,
                local_package: true,
                local_path: pkg_install_typeinfo.local_path,
                pkg_install_typeinfo,
                new_module: true
            };
        default:
            throw new Error(`unsupported package type '${pkg_install_typeinfo.type}' !`)
    }
}



function get_root_snapshot() {
    const pwd = process.cwd();
    let root_is_new = true;

    let pkgjson = {};
    const pkgjson_path = path.join(pwd, 'package.json');

    if (fs.exists(pkgjson_path)) {
        // A file that exists and does not parse is not an empty project: it is a
        // project the installer cannot describe. Reading both cases as "no
        // package.json" made a comment in the manifest, a trailing comma or a BOM
        // install *nothing* and exit 0 — a lockfile saying `0 packages`, which looks
        // like a legitimate empty install and passes `--ci`. npm answers
        // `EJSONPARSE` and exits nonzero, and a member's broken manifest is already
        // treated the same way here
        let raw;

        try {
            raw = fs.readTextFile(pkgjson_path);
        } catch (e) {
            console.error(`[install] ${pkgjson_path} cannot be read:`);
            console.error(`    ${String(e && e.message || e).split('\n')[0]}`);
            console.error('  fix the file and run `fibjs --install` again');
            process.exit(1);
        }

        try {
            pkgjson = JSON.parse(raw);
            root_is_new = false;
        } catch (e) {
            console.error(`[install] ${pkgjson_path} is not valid JSON:`);
            console.error(`    ${install_util.describe_json_error(raw, e)}`);
            console.error('  a project manifest the installer cannot read is a project it cannot install');
            console.error('  fix the file and run `fibjs --install` again');
            process.exit(1);
        }

        // `null`, a string, a number and an array all parse, and none of them is a
        // manifest. Reading one as a project produced an internal TypeError from deep
        // inside the installer — the same class of input that "not valid JSON" already
        // gets a proper message for, and the answer has to come from the same place
        if (pkgjson === null || typeof pkgjson !== 'object' || Array.isArray(pkgjson)) {
            console.error(`[install] ${pkgjson_path} is not a JSON object:`);
            console.error(`    the file contains ${install_util.describe_json_value(pkgjson)}`);
            console.error('  package.json is an object: `{ "name": "…", "version": "…" }`');
            console.error('  fix the file and run `fibjs --install` again');
            process.exit(1);
        }
    }
    pkgjson.name = pkgjson.name || (path.basename(pwd, path.extname(pwd))).toLowerCase();
    pkgjson.version = pkgjson.version || '1.0.0';

    // the four fields are read as maps below, and each of them can be valid JSON and
    // still not be one
    install_util.assert_dep_fields(pkgjson, pkgjson_path);

    const dep_vs = util.extend({}, pkgjson.dependencies);
    const dev_dep_vs = util.extend({}, pkgjson.devDependencies);
    const opt_dep_vs = util.extend({}, pkgjson.optionalDependencies);
    const peer_dep_vs = install_util.read_peer_dep_vs(pkgjson);

    const root_registry = registry.normalize_registry_origin(pkgjson.registry || 'https://registry.npmjs.org/');

    const m = {
        name: pkgjson.name,
        version: pkgjson.version,
        dep_vs: dep_vs,
        dev_dep_vs: dev_dep_vs,
        opt_dep_vs: opt_dep_vs,
        peer_dep_vs: peer_dep_vs,
        new_module: true,
        registry: root_registry,
        root_is_new: root_is_new,
        pkgjson: pkgjson,
        workspaces: pkgjson.workspaces
    };

    // What is installed is the *starting point*, not the answer: every pass below
    // walks this, so a dependency deleted by hand or an interrupted install becomes
    // part of what the next install believes. Reading the directories is still what
    // says whether a package is there at all (a tarball's bytes, a member's directory),
    // so the two are combined: the disk says what exists, and the inputs say what
    // should — and where they disagree the disk's node is kept, because removing
    // something an install found would be a decision nothing asked for.
    m.node_modules = install_util.read_module(pwd, m);

    // The nodes only the *inputs* describe are added: a lockfile entry the project
    // declares, which is not on the disk because nothing put it there yet. Without
    // them the walk starts from what happens to be installed, so a package.json that
    // gained a dependency and a node_modules that did not is a tree the resolver has
    // no reason to complete.
    //
    // A node the disk has and the inputs do not is *kept* — removing something an
    // install found is a decision nothing asked for, and the prune is what makes that
    // one, against the ideal tree, on evidence.
    merge_what_the_inputs_describe(m);

    // handle workspaces
    if (m.workspaces) {
        const workspace_packages = workspaces.find_workspace_packages(pwd, m.workspaces);

        if (workspace_packages.length > 0) {
            // the members are part of the snapshot. The links that make them
            // resolvable are created by workspaces.link_workspace_packages(), once the lockfile
            // has been accepted: creating them here wrote to node_modules before the
            // frozen check had a chance to refuse it
            workspaces.add_workspace_packages_to_snapshot(m, workspace_packages);
        }
    }

    shadow_check_snapshot(m);

    return m;
}


/**
 * @description check if a package's os/cpu/libc constraints match the target.
 *              This is npm's `checkPlatform` (`npm-install-checks`), including the
 *              part that matters for a lockfile: an entry that names a libc cannot
 *              be satisfied by a target whose libc is not knowable
 */
function check_platform_match(pkg_info) {
    const env = target.target_env();

    const os = target.check_list(env.os, pkg_info.os || []);
    const cpu = target.check_list(env.cpu, pkg_info.cpu || []);
    const libc = env.libc;

    let libc_ok = target.check_list(libc, pkg_info.libc || []);

    // npm: "if the package asks for a libc and this machine has none, it is not a
    // match" — `checkList(undefined, ['glibc'])` would otherwise answer false for the
    // positive list and true for a list of negations, which is not what npm says
    if (pkg_info.libc && pkg_info.libc.length && !libc)
        libc_ok = false;

    return os && cpu && libc_ok;
}

const name_maps_installation2pkg = {}

/**
 * @description the node the lockfile already describes for a dependency, so that
 *              resolving keeps the version it pins instead of taking the newest the
 *              range allows. npm starts from the tree its lockfile records and only
 *              resolves what the change touches; without this, a project whose
 *              node_modules is not there (a fresh clone, a CI checkout) upgrades the
 *              whole tree the moment package.json gains one dependency. `--update`
 *              is how the newest the ranges allow is asked for instead
 */
function locked_module_info(name, spec, level_info) {
    if (!ctx.lock_packages)
        return undefined;

    // the node the lockfile records for this dependency. `nested` keeps the plan's
    // deterministic approximation (§4.2): resolving happens before hoisting, so a
    // node has no final path yet; the sync check — which does know the paths — asks
    // for the exact geometry instead
    const entry = lockfile.lookup_entry(ctx.lock_packages, name, spec, semver,
        level_info && level_info.lock_path, { nested: true });

    // only a registry entry can be used as it stands: a link is read from the
    // directory it points at, and a git entry is fetched by the resolve path (with
    // the sha the lockfile pins)
    if (!entry || entry.link || entry.target_only || download.is_git_entry(entry))
        return undefined;

    if (!entry.version || !entry.resolved)
        return undefined;

    if (!lockfile.spec_satisfied(spec, entry, semver).ok)
        return undefined;

    if (ctx.verbose)
        install_log('lockfile:', name, '@', entry.version);

    const tarball = lockfile.apply_registry_replace(entry.resolved, ctx.registry);

    return {
        // the name it is installed under — for an npm alias that is the alias — and
        // the package it really is
        name: name,
        real_name: entry.name && entry.name !== name ? entry.name : undefined,
        lock_path: entry.path,
        version: entry.version,
        bin: entry.bin,
        dep_vs: util.clone(entry.dependencies || {}),
        // a lockfile records no devDependencies below the root: they are never
        // installed for a transitive package, and the walk only asks the root
        dev_dep_vs: {},
        opt_dep_vs: util.clone(entry.optionalDependencies || {}),
        peer_dep_vs: util.clone(entry.peerDependencies || {}),
        os: entry.os,
        cpu: entry.cpu,
        libc: entry.libc,
        bundle_deps: install_util.bundled_names(entry.raw_entry || entry),
        bundle_list: install_util.bundled_list(entry.raw_entry || entry),
        node_modules: {},
        parent: level_info,
        dist: {
            tarball: tarball,
            integrity: entry.integrity,
            shasum: null,
            headers: download.auth_headers_for(tarball),
        },
        pkg_install_typeinfo: { type: 'registry' },
        from_lock: true,
        new_module: true,
    };
}

/**
 * @description walk throught to generate dep_vs/dev_dep_vs information recursively
 * @param base_dir - directory of `level_info`, relative local dependencies are
 *                   resolved against it (`file:../x` refers to the package itself,
 *                   not to the directory the installation was started from)
 */
function walkthrough_deps(level_info, need_dev_deps = false, base_dir = process.cwd()) {
    // every level is walked, not only the nodes this run created: a package that is
    // already on disk still declares dependencies, and one of them may be missing (an
    // interrupted install, a hand pruned tree, a lockfile written from an incomplete
    // one). Walking the new nodes alone left such a hole alone and then wrote a
    // lockfile that contradicted itself, while `npm install` repairs the tree

    // the walk keeps the physical directory of each level and the levels already
    // visited so a peer copy placed beside its holder can be walked exactly once
    const owns_state = !active_walk_state;
    if (owns_state)
        active_walk_state = { dirs: new WeakMap(), visited: new WeakSet() };

    const walk_state = active_walk_state;

    if (!walk_state || walk_state.visited.has(level_info))
        return;

    walk_state.visited.add(level_info);
    walk_state.dirs.set(level_info, base_dir);

    // the specs this level declares, before they are replaced below by the versions
    // that were chosen for them. The tree keeps the latter — it is what `--save`
    // writes into package.json — while a lockfile records the former
    level_info.declared = {
        dep_vs: util.clone(level_info.dep_vs || {}),
        dev_dep_vs: util.clone(level_info.dev_dep_vs || {}),
        opt_dep_vs: util.clone(level_info.opt_dep_vs || {}),
        peer_dep_vs: util.clone(level_info.peer_dep_vs || {}),
    };

    // `coroutine.parallel` swallows the exceptions raised inside its fibers and only
    // reports '[20020] Internal error', so failures are collected here and rethrown
    // once the whole dependency level has been walked through.
    const dep_failures = [];

    ;[
        ['dep_vs', 'dependencies'],
        ['opt_dep_vs', 'optionalDependencies'],
        // npm (>= 7) installs the peer dependencies of every package it installs,
        // the ones marked optional via `peerDependenciesMeta` excepted
        ['peer_dep_vs', 'peerDependencies']
    ].concat(
        need_dev_deps ? [['dev_dep_vs', 'devDependencies']] : []
    ).forEach(([dep_type, dep_field]) => {
        const deps_of_type = level_info[dep_type] || {};

        coroutine.parallel(
            Object.keys(deps_of_type),
            dname => {
                try {
                    resolve_dep(dname);
                } catch (e) {
                    // An optional dependency that cannot be resolved is not a failure:
                    // that is what optional means, and it is npm's answer too (`npm
                    // install` with an optionalDependency that does not exist skips it
                    // and exits 0). Collecting it with the rest made one missing
                    // optional package abort the whole install, which is the opposite
                    // of the reason it is optional
                    if (dep_type === 'opt_dep_vs') {
                        ctx.optional_skips = (ctx.optional_skips || 0) + 1;

                        if (ctx.verbose)
                            install_log('skip optional (unresolvable):', dname, '-',
                                String(e && e.message || e).split('\n')[0]);

                        delete level_info.node_modules[dname];
                        return;
                    }

                    dep_failures.push({
                        name: dname,
                        spec: deps_of_type[dname],
                        dep_field: dep_field,
                        error: e
                    });
                }
            },
            CST.DEFAULT_FIBERS
        );

        function resolve_dep(dname) {
            const _deps = level_info[dep_type];

            // what the package ships inside its own tarball is not resolved: npm keeps
            // the copy the tarball carries, and a lockfile describes it with
            // `inBundle`. The root project is the exception — its own bundled list is
            // about what it publishes, and npm still installs those dependencies
            if (level_info.parent && level_info.bundle_deps && level_info.bundle_deps[dname])
                return;

            let v = _deps[dname];
            let child_level_info = level_info.node_modules[dname];

            // the copy at this placement before `--update` decides about it: a refresh
            // that resolves back to the same version keeps this copy (see
            // `same_unpacked_copy`), and the node is then a disk copy as far as the
            // rest of the run is concerned
            const on_disk = child_level_info;

            // For workspace packages, skip external fetch but still process their dependencies
            if (child_level_info && child_level_info.workspace_package) {
                // Ensure version matches for workspace packages
                if (child_level_info) _deps[dname] = child_level_info.version;
                return;
            }

            if (child_level_info === undefined) {
                // a workspace member or a local package is not a registry package, so
                // neither a refresh nor a fetch may be aimed at it: `--update` used to
                // refresh the whole level, which sent a sibling workspace package to the
                // registry and failed with a 404. A `workspace:` spec only a member can
                // answer, and a `file:` one is checked against the directory it names —
                // another copy of the same name elsewhere is a different package
                const provided = registry.find_provided_node(dname, level_info);

                if (provided && (provided.workspace_package || provided.local_package) &&
                    (String(v).indexOf('workspace:') === 0 || registry.node_satisfies(provided, v))) {
                    _deps[dname] = provided.version;
                    return;
                }
            }

            // `--update`: ask the registry again for the edge the flag names,
            // instead of keeping the version that is already there. Only that edge
            // is refreshed. The level itself used to be marked refreshed, which made
            // every *sibling* of the named package resolve again the moment the first
            // fiber set the flag: `--update one` fetched the whole level and re-ran
            // the install scripts of packages that did not change. npm refreshes the
            // named node alone; what it needs is re-resolved only where the copy on
            // disk no longer satisfies the range, which is the ordinary walk below
            //
            // A copy an *earlier level of this run* resolved is not "what is
            // already there": it is the newest the range allowed, and reusing it
            // is what keeps a dependency that points back at its own provider
            // finite (`mlly` requires `pkg-types`, whose edge asks for `mlly`
            // again). Refreshing those too nested another copy at every level and
            // the walk went down until the stack was gone, so `--update` could not
            // install a real project at all. A copy that was on disk *before* this
            // run is still refreshed: that is what the flag is for
            const refresh = should_update(dname);

            let reuse_fresh = false;

            if (refresh) {
                const fresh = registry.find_provided_node(dname, level_info.parent);

                // `from_lock` is a node the lockfile described, not one this run
                // resolved: it is exactly what `--update` has to ask about again
                reuse_fresh = fresh !== undefined && fresh.new_module === true &&
                    fresh.from_lock !== true && registry.node_satisfies(fresh, v);
            }

            if (refresh) {
                child_level_info = undefined;
            } else if (child_level_info === undefined && !registry.find_version(dname, v, level_info)) {
                // nothing on disk to start from: the lockfile is the tree npm
                // would have started from, and the version it pins is kept
                // while it satisfies the spec. A copy an ancestor already holds is
                // not materialized again — that is the same placement rule
                // `find_version` applies below before a fetch, and asking the
                // lockfile for one produced an endless level per dependency of a
                // package that depends back on its own provider (browserslist asks
                // for update-browserslist-db, whose peer edge asks for browserslist
                // again): every level got its own node and the walk never ended
                const locked = locked_module_info(dname, v, level_info);

                if (locked)
                    child_level_info = level_info.node_modules[dname] = locked;
            }

            // node resolves the *nearest* copy of a name, not the nearest copy that
            // satisfies the spec, so a nested copy that misses the range shadows a
            // good one further out. The walk used to ask `find_version` "is it
            // provided anywhere above me" and keep the stale child: after a member
            // widened its spec, `b/node_modules/dep@1.0.0` stayed in front of the
            // root's 1.2.0, `npm ls --all` called the tree invalid and `--ci` called
            // the lockfile in sync. An ancestor that already provides the version is
            // the copy to keep, and this one is what has to go
            if (child_level_info !== undefined && !refresh && !registry.node_satisfies(child_level_info, v)) {
                const provided = registry.find_provided_node(dname, level_info.parent);

                if (provided && registry.node_satisfies(provided, v)) {
                    const stale = child_level_info;

                    delete level_info.node_modules[dname];
                    child_level_info = provided;
                    _deps[dname] = provided.version;

                    // the copy is out of the tree this run builds, and the
                    // lockfile it replaces still describes it: without this the
                    // prune would keep it, because the inputs — the file being
                    // replaced — are what decides which paths belong, and the
                    // member would go on resolving the shadow until a second
                    // install read the new file
                    if (!stale.local_package && !stale.workspace_package) {
                        ctx.stale_copies = ctx.stale_copies || new Set();
                        ctx.stale_copies.add(path.join(base_dir, 'node_modules', dname));
                    }
                }
            }

            if (child_level_info === undefined || !registry.node_satisfies(child_level_info, v)) {
                // a peer dependency is a placement requirement, not a second install:
                // when the tree already holds the package at another version npm keeps
                // that copy and warns, and nesting another one here is what put two
                // instances of a module with a singleton in it on disk (a real project's
                // drawing converter went from 7/7 to 1/7 on exactly that)
                if (dep_type === 'peer_dep_vs') {
                    const provided = registry.find_provided_node(dname, level_info);

                    if (provided) {
                        // the copy the tree answered with is kept for everything
                        // else; this level falls through to a fetch of its own when
                        // the answer is a conflict it can nest out of
                        let keep_provided = true;
                        // the nearest copy in the tree is what the requirement resolves
                        // to. One that meets it is npm's ordinary placement — a hoisted
                        // peer — and saying "not satisfied" about it is what printed two
                        // hundred and sixty warnings over a healthy install
                        if (!registry.node_satisfies(provided, v)) {
                            // a transitive peer may be met by a copy beside the
                            // dependent's holder instead of refusing the whole tree:
                            // the root's copy stays where it is and the holder gets
                            // the version its peer asks for. Tried also when the
                            // ranges overlap: a root copy of the same major that
                            // happens to be older does not satisfy an exact peer
                            // (devframe@1.2.6 vs 1.6.0), and leaving it unmet writes
                            // a lockfile the frozen check refuses
                            const placed = try_place_peer_copy(level_info, dname, v,
                                base_dir, walk_state);

                            if (placed) {
                                _deps[dname] = placed.version;
                                return;
                            }

                            // The tree already holds a copy that does not meet the peer
                            // range. Two very different situations look like this:
                            //
                            //   - the peer's range overlaps what the tree can hold, so a
                            //     version exists that satisfies both. npm picks it and
                            //     keeps one copy; this walk arrived at the copy first, and
                            //     the range it declares is the root's. Nesting another
                            //     copy is what broke a module-level singleton downstream,
                            //     so the tree's answer stands — `semver.intersects` is the
                            //     test that separates this from a real conflict
                            //   - nothing satisfies both: `react-dom@18` wants
                            //     `react@^18` and the project pinned `react@17`. npm
                            //     refuses (`ERESOLVE`); warning and continuing wrote a
                            //     lockfile `npm ci` then rejected
                            // the range the *project* asks for, walked outwards: a
                            // nested level's parent is not the root, and the range that
                            // has to hold the peer is whichever ancestor declared the name
                            let declared = null;

                            for (let up = level_info.parent || level_info; up; up = up.parent) {
                                // the *declared* range, not the version this walk
                                // replaced it with — `dep_vs` is rewritten as each level
                                // resolves, and the original is what a peer has to
                                // intersect
                                const spec = (up.declared && up.declared.dep_vs && up.declared.dep_vs[dname]) ||
                                    (up.dep_vs && up.dep_vs[dname]);

                                if (typeof spec === 'string') {
                                    declared = spec;
                                    break;
                                }
                            }

                            let reconcilable = true;

                            try {
                                reconcilable = !declared || typeof declared !== 'string' ||
                                    semver.intersects(declared, v);
                            } catch (e) {
                                reconcilable = true;
                            }

                            if (!reconcilable) {
                                if (registry.under_workspace_member(level_info)) {
                                    // a workspace member is an install root of its own: npm
                                    // lets the project's copy and the member's coexist, and
                                    // nesting the version the member asks for under its
                                    // dependent is how it does that. Refusing here failed a
                                    // project npm installed without complaint, and the two
                                    // copies are on different paths — which is exactly the
                                    // case the singleton warning above is not about
                                    if (ctx.verbose)
                                        console.warn(`[install] peer ${dname}@${v} of ` +
                                            `${registry.describe_require_chain(level_info)} is satisfied by neither the ` +
                                            `project's ${provided.version} nor its declaration - nesting a copy`);

                                    keep_provided = false;
                                } else if (is_top_peer_edge(level_info)) {
                                    ctx.peer_conflicts = ctx.peer_conflicts || [];
                                    ctx.peer_conflicts.push({
                                        name: dname,
                                        wanted: v,
                                        found: provided.version,
                                        from: registry.describe_require_chain(level_info),
                                    });
                                } else {
                                    // no place carries the range and this is not an edge
                                    // the project itself owns: keep the copy the tree
                                    // answered with rather than refusing an install npm
                                    // completes with a nested copy
                                    if (ctx.verbose)
                                        console.warn(`[install] peer ${dname}@${v} of ` +
                                            `${registry.describe_require_chain(level_info)} cannot be placed beside its ` +
                                            `dependent - keeping ${provided.version}`);
                                }
                            } else if (ctx.verbose) {
                                console.warn(`[install] peer ${dname}@${v} is not satisfied by the installed ` +
                                    `${provided.version} (${registry.describe_require_chain(level_info)}) - keeping it`);
                            }
                        }

                        if (keep_provided) {
                            pin_dependent_to_peer_copy(level_info, dname, v, provided);
                            _deps[dname] = provided.version;
                            return;
                        }

                        // the tree keeps its copy for everything else; this level
                        // needs its own, and the fetch below is what places it
                        child_level_info = undefined;
                    }
                }

                // `find_version` answers "an ancestor already provides this",
                // which is not the answer a refresh is looking for — unless that
                // copy is one this run resolved (`reuse_fresh`), which is the
                // newest the range allowed and must not be asked for again
                if ((refresh && !reuse_fresh) || !registry.find_version(dname, v, level_info)) {
                    child_level_info = level_info.node_modules[dname] = fetch_leveled_module_info(dname, v, level_info, base_dir);

                    // the registry answered with the version that is already unpacked
                    // here: the bytes do not change, so the copy stays and no install
                    // script runs again (npm's diff calls such a node unchanged). The
                    // freshly resolved node is still the one kept, because it carries
                    // the source and digest the lockfile writes
                    //
                    // A spec rewritten around the version already on the disk lands
                    // here as well: npm's diff asks what the node *is* — version,
                    // source, digest — not what the manifest asked for, and fetching
                    // the same bytes again changes nothing a person could see
                    if (!reuse_fresh && same_unpacked_copy(on_disk, child_level_info)) {
                        child_level_info.reuse_disk = true;

                        // whatever the previous install nested under this copy is
                        // still on the disk, and the walk has to see it: an empty
                        // `node_modules` would resolve every one of those again and
                        // download a second copy of something this package already has
                        child_level_info.node_modules = on_disk.node_modules || {};

                        Object.keys(child_level_info.node_modules).forEach(k => {
                            child_level_info.node_modules[k].parent = child_level_info;
                        });
                    } else if (on_disk) {
                        // the version moved, but what the previous copy unpacked
                        // inside itself did not: a dependency the new manifest still
                        // declares stays where it is, so the walk keeps it instead of
                        // resolving it again and downloading the same bytes
                        adopt_nested_copies(on_disk, child_level_info);
                    }

                    // `--update` asked the registry for the edge, and it answered
                    // with the version an *ancestor* already provides and serves to
                    // this level (a hoisted copy, usually). Nothing has to be placed
                    // here, and the bytes and scripts of the serving copy are not
                    // touched a second time: `--update` without a package used to
                    // download every hoisted dependency again even when its version
                    // did not move
                    if (refresh && !reuse_fresh) {
                        const serving = registry.find_provided_node(dname, level_info.parent);

                        // `from_lock` describes a node the file remembers, not one
                        // the disk has; a link or a member is not a registry copy to
                        // place here either
                        if (serving && serving.version === child_level_info.version &&
                            !serving.workspace_package && !serving.local_package &&
                            ((serving.new_module === true && serving.from_lock !== true) ||
                                same_unpacked_copy(serving, child_level_info))) {
                            delete level_info.node_modules[dname];
                            child_level_info = undefined;
                        }
                    }
                }

                // check platform compatibility; skip optional deps that don't match
                if (child_level_info && !check_platform_match(child_level_info)) {
                    if (dep_type === 'opt_dep_vs') {
                        ctx.platform_skips = (ctx.platform_skips || 0) + 1;

                        // two hundred lines of this is how an install came to look like
                        // it was full of errors: the shape is the same for every package,
                        // and the count is what says something
                        if (ctx.verbose)
                            install_log('skip incompatible:', dname, '@', child_level_info.version, '(os/cpu mismatch)');

                        // npm keeps such a package in the tree — and in the
                        // lockfile — and only skips it while installing: a
                        // lockfile without it cannot be used on the platform
                        // it was written for
                        child_level_info.platform_mismatch = true;
                        child_level_info.node_modules = {};
                        return;
                    }
                    ctx.platform_warns = (ctx.platform_warns || 0) + 1;

                    if (ctx.verbose)
                        console.warn('platform mismatch for', dname, '- may not work');
                }

                /**
                 * @todo deal with special installation name, such as 'fibjs/fib-graphql'
                 */
                // a package whose own name differs from the one it was asked for: a
                // registry package asked for under another name is an npm alias, and it
                // keeps that name — it is its directory, and what a lockfile records —
                // while a git/local spec that resolves to another name keeps the
                // historical rename, because that name is what `--save` writes into
                // package.json
                if (child_level_info &&
                    (child_level_info.pkg_install_typeinfo || {}).type !== 'registry' &&
                    child_level_info.name !== dname) {
                    const pkg_name = child_level_info.name;
                    const installnation_name = dname;
                    child_level_info = level_info.node_modules[pkg_name] = level_info.node_modules[dname]

                    if (child_level_info.parent) {
                        if (child_level_info.parent.dep_vs[installnation_name]) {
                            child_level_info.parent.dep_vs[pkg_name] = installnation_name
                            delete child_level_info.parent.dep_vs[installnation_name]
                            name_maps_installation2pkg[installnation_name] = pkg_name
                        }
                        if (child_level_info.parent.dev_dep_vs[installnation_name]) {
                            child_level_info.parent.dev_dep_vs[installnation_name] = installnation_name
                            delete child_level_info.parent.dev_dep_vs[installnation_name]
                            name_maps_installation2pkg[installnation_name] = pkg_name
                        }
                    }

                    delete level_info.node_modules[installnation_name]

                    // the node now sits under the name it resolved to, and the
                    // lockfile has to agree with it: the declared spec follows
                    // the rename, falling back to what the tree records
                    if (level_info.declared && level_info.declared[dep_type])
                        delete level_info.declared[dep_type][installnation_name]

                    dname = pkg_name
                }
            }

            if (child_level_info) _deps[dname] = child_level_info.version;
        }
    });

    if (dep_failures.length > 0)
        throw new Error(registry.format_dep_failures(level_info, dep_failures));

    // a peer copy placed beside this level while a child was walked is already in
    // `node_modules`: read the keys again after every child instead of taking one
    // snapshot, or that copy is left unwalked with its dependencies unresolved
    const walked = new Set();

    for (;;) {
        const keys = Object.keys(level_info.node_modules || {});
        let k = null;

        for (let i = 0; i < keys.length; i++) {
            if (!walked.has(keys[i])) {
                k = keys[i];
                break;
            }
        }

        if (k === null)
            break;

        walked.add(k);

        const child = level_info.node_modules[k];

        if (!child)
            continue;

        // a package that lives outside node_modules has its own directory: a local
        // package says so, and so does a workspace member — whose `file:../x` spec
        // is relative to `packages/member`, not to the `node_modules/member` the
        // link sits at. Resolving it against the link looked for `node_modules/x`,
        // which is how a member's own local dependency came to "not be found" on a
        // fresh tree (the link only exists once the members have been materialized)
        const child_dir = child.local_path || child.workspace_path ||
            path.join(base_dir, 'node_modules', k);

        walk_state.dirs.set(child, child_dir);

        walkthrough_deps(
            child,
            // a workspace member is installed like a root of its own: npm installs the
            // devDependencies of every member of the project, while a dependency's own
            // devDependencies are never installed
            child.workspace_package === true,
            child_dir
        );
    }

    if (owns_state)
        active_walk_state = null;
}

/**
 * @description whether a level is an install root of its own (the project, a
 *              workspace member or a linked package), which is where a peer copy
 *              is allowed to sit in the level's own node_modules
 */
function is_top_level_node(level_info) {
    if (!level_info)
        return false;

    if (level_info === ctx.rootsnap || !level_info.parent)
        return true;

    return level_info.workspace_package === true || level_info.local_package === true;
}

/**
 * @description where the copy for a peer edge declared by `level_info` begins
 *              looking for a slot: beside the dependent (its parent's
 *              node_modules), or inside an install root of its own
 */
function peer_holder_start(level_info) {
    if (!level_info || level_info === ctx.rootsnap || !level_info.parent)
        return ctx.rootsnap || level_info;

    if (level_info.workspace_package === true || level_info.local_package === true)
        return level_info;

    return level_info.parent;
}

/**
 * @description whether the peer edge belongs to the project or a workspace
 *              member itself, where an unsatisfiable peer stays ERESOLVE
 */
function is_top_peer_edge(level_info) {
    return is_top_level_node(level_info) ||
        is_top_level_node(level_info && level_info.parent);
}

/**
 * @description a serialized lock for one (holder, peer name) slot, so two
 *              sibling fibers cannot both place a copy there
 */
function peer_placement_lock(holder, name) {
    let by_name = peer_place_locks.get(holder);

    if (!by_name) {
        by_name = new Map();
        peer_place_locks.set(holder, by_name);
    }

    let lock = by_name.get(name);

    if (!lock) {
        lock = new coroutine.Lock();
        by_name.set(name, lock);
    }

    return lock;
}

/**
 * @description whether any node in this subtree carries a peer-pin marker:
 *              hoisting or promoting it would move one half of a peer pair away
 *              from the other
 */
function contains_peer_pinned(node) {
    const children = node && node.node_modules;

    if (!children)
        return false;

    const keys = Object.keys(children);

    for (let i = 0; i < keys.length; i++) {
        const child = children[keys[i]];

        if (child && (child.peer_pinned || contains_peer_pinned(child)))
            return true;
    }

    return false;
}

/**
 * @description the declared specs a level has for a name, from the original
 *              ranges rather than the versions the walk chose for them
 */
function declared_specs_for(level_info, name) {
    const specs = [];
    const fields = ['dep_vs', 'dev_dep_vs', 'opt_dep_vs', 'peer_dep_vs'];
    const declared = level_info && level_info.declared;

    fields.forEach(field => {
        // devDependencies of an ordinary dependency are not installed, so a
        // range there does not constrain a copy placed above it; the project's
        // own and a workspace member's are installed
        if (field === 'dev_dep_vs' && level_info.parent &&
            level_info.workspace_package !== true)
            return;

        const map = declared ? declared[field] : level_info[field];
        const spec = map && map[name];

        if (typeof spec === 'string' && specs.indexOf(spec) < 0)
            specs.push(spec);
    });

    return specs;
}

/**
 * @description every declared range that would resolve to a copy placed at
 *              `holder/node_modules/<name>` right now. A level that already has
 *              its own nested copy shadows the new one, so its subtree is skipped
 */
function peer_subtree_specs(holder, name) {
    const specs = [];

    function visit(level_info) {
        if (!level_info)
            return;

        const children = level_info.node_modules || {};

        if (children[name])
            return;

        declared_specs_for(level_info, name).forEach(spec => {
            if (specs.indexOf(spec) < 0)
                specs.push(spec);
        });

        Object.keys(children).forEach(k => {
            if (k !== name)
                visit(children[k]);
        });
    }

    visit(holder);

    return specs;
}

function has_peer_edge(level_info, name) {
    if (!level_info)
        return false;

    if (level_info.peer_dep_vs && level_info.peer_dep_vs[name] !== undefined)
        return true;

    return !!(level_info.declared && level_info.declared.peer_dep_vs &&
        level_info.declared.peer_dep_vs[name] !== undefined);
}

function pin_peer_path(level_info, holder) {
    for (let cur = level_info; cur && cur !== holder; cur = cur.parent)
        cur.peer_pinned = true;
}

/**
 * @description a later dependent whose peer edge is answered by a peer copy this
 *              run placed is pinned to that copy as well: hoisting it away would
 *              leave it resolving the copy above the holder instead
 */
function pin_dependent_to_peer_copy(level_info, dname, spec, provided) {
    if (!provided || !registry.node_satisfies(provided, spec))
        return;

    // a copy the dependent lives inside travels with it when it hoists
    for (let up = level_info; up; up = up.parent)
        if (up === provided)
            return;

    for (let cur = level_info; cur; cur = cur.parent) {
        if (cur.node_modules && cur.node_modules[dname] === provided) {
            // a copy above the project stays visible after any hoist below it
            if (cur === ctx.rootsnap || !cur.parent)
                return;

            if (cur !== level_info) {
                // neither end of the pair may hoist away from the copy between
                // them; a node inside a linked package already stays put
                pin_peer_path(level_info, cur);
                level_info.peer_pinned = true;
            } else if (provided.peer_pinned) {
                level_info.peer_pinned = true;
            }

            return;
        }
    }
}

/**
 * @description place a copy satisfying a transitive peer range beside its
 *              holder instead of refusing the tree. Returns the copy (or an
 *              existing satisfying copy), or null when no slot is safe.
 */
function try_place_peer_copy(level_info, dname, spec, base_dir, state) {
    const own = level_info.node_modules && level_info.node_modules[dname];

    if (own) {
        if (registry.node_satisfies(own, spec)) {
            level_info.peer_pinned = true;
            own.peer_pinned = true;
            return own;
        }

        // the copy inside the dependent itself shadows every sibling slot
        return null;
    }

    let holder = peer_holder_start(level_info);

    while (holder) {
        const holder_modules = holder.node_modules || {};
        const existing = holder_modules[dname];

        if (existing) {
            if (!registry.node_satisfies(existing, spec))
                return null;

            pin_peer_path(level_info, holder);
            level_info.peer_pinned = true;
            existing.peer_pinned = true;
            return existing;
        }

        // a package declaring the same peer would make a copy inside it PEER LOCAL
        if (!is_top_level_node(holder) && has_peer_edge(holder, dname)) {
            holder = holder.parent;
            continue;
        }

        const specs = peer_subtree_specs(holder, dname);

        if (specs.indexOf(spec) < 0)
            specs.push(spec);

        const extra_specs = specs.filter(s => s !== spec);
        let incoming;

        try {
            incoming = fetch_leveled_module_info(dname, spec, level_info, base_dir,
                extra_specs.length ? extra_specs : undefined);
        } catch (e) {
            // a set of peer ranges with no common published version is a fallback,
            // not a network failure: the caller keeps the provided copy or reports
            // ERESOLVE for a top-level edge
            if (extra_specs.length &&
                /no published version of/.test(String(e && e.message || ''))) {
                if (ctx.verbose)
                    console.warn(`[install] peer ${dname}@${spec} of ` +
                        `${registry.describe_require_chain(level_info)} has no version satisfying ` +
                        `${extra_specs.join(', ')} - not nesting a copy`);
                return null;
            }

            throw e;
        }

        if (!specs.every(s => registry.node_satisfies(incoming, s)))
            return null;

        const lock = peer_placement_lock(holder, dname);

        lock.acquire();

        try {
            const raced = holder.node_modules && holder.node_modules[dname];

            if (raced) {
                if (!registry.node_satisfies(raced, spec))
                    return null;

                pin_peer_path(level_info, holder);
                level_info.peer_pinned = true;
                raced.peer_pinned = true;
                return raced;
            }

            // a sibling fiber may have added a constraint to this subtree while the
            // metadata was in flight
            const final_specs = peer_subtree_specs(holder, dname);

            if (!final_specs.every(s => registry.node_satisfies(incoming, s)))
                return null;

            if (!holder.node_modules)
                holder.node_modules = {};

            incoming.parent = holder;
            holder.node_modules[dname] = incoming;

            pin_peer_path(level_info, holder);
            level_info.peer_pinned = true;
            incoming.peer_pinned = true;

            const holder_dir = state.dirs.get(holder);

            state.dirs.set(incoming,
                path.join(holder_dir || base_dir, 'node_modules', dname));

            if (state.placed)
                state.placed.push(incoming);

            return incoming;
        } finally {
            lock.release();
        }
    }

    return null;
}

/**
 * @description the level holding the copy that serves a name from somewhere a level
 *              can see it, walking outwards. `find_provided_node` answers the same
 *              question for the resolver, which asks it *before* deciding to
 *              materialize anything; a promotion needs the level itself, because that
 *              is where the newer copy has to be written
 * @returns the level, or null
 */
function provided_copy_level(level_info, name) {
    for (let cur = level_info; cur; cur = cur.parent) {
        if (cur.node_modules && cur.node_modules[name])
            return cur;
    }

    return null;
}

/**
 * @description the range a level declares for a name, from whichever field declared
 *              it. The `declared` map is the one to read: `dep_vs` is rewritten to
 *              whichever version this walk chose, so a range measured against it
 *              would always agree with itself
 */
function find_declared_spec(level_info, name) {
    const fields = ['dep_vs', 'dev_dep_vs', 'opt_dep_vs', 'peer_dep_vs'];

    for (let i = 0; i < fields.length; i++) {
        const field = fields[i];
        const declared = level_info.declared && level_info.declared[field];
        const spec = (declared && declared[name]) || (level_info[field] && level_info[field][name]);

        if (typeof spec === 'string')
            return spec;
    }

    return undefined;
}

/**
 * @description would replacing the copy at `holder` with `incoming` leave every
 *              dependent that resolves to it satisfied? npm's `canReplace`, asked of
 *              the maps the walk built: every level whose nearest copy of that name
 *              *is* the one being replaced has to accept the new version — the level
 *              that asked for it included, whose own range is checked like any other.
 *
 *              Only declared ranges are asked, never chosen versions: the question is
 *              what the manifests say the project may have, and the walk has already
 *              turned every declaration into a version
 */
function promotion_is_safe(levels, name, holder, incoming) {
    for (let i = 0; i < levels.length; i++) {
        const level_info = levels[i];

        if (provided_copy_level(level_info, name) !== holder)
            continue;

        const spec = find_declared_spec(level_info, name);

        if (spec !== undefined && !registry.node_satisfies(incoming, spec))
            return false;
    }

    return true;
}

/**
 * @description a copy a dependent nested because the project's own copy was older,
 *              moved up into that copy's place when every dependent still accepts it.
 *
 *              npm never leaves the two behind: its `PlaceDep` looks for the highest
 *              slot whose *neighbours* all survive the swap, so a workspace member
 *              moving from `x@3.0.0` to `x@3.0.1` upgrades the shared copy while the
 *              project's own range allows it. This walk resolved first and nested the
 *              newer copy beside the member instead, which is two versions of one
 *              package on one machine — the thing a hoisted tree exists to avoid, and
 *              what a member's dependency bump used to leave in the lockfile.
 *
 *              A pinned copy is not fair game: `promotion_is_safe` refuses the swap as
 *              soon as any declared range stops accepting the newer version, which is
 *              exactly when npm nests one too.
 *
 *              Everything happens after the walk, so no edge is resolved twice and
 *              nothing races. The node moves with its own `node_modules`, and the
 *              copies it carries are hoisted by `move_up` afterwards like any other
 * @returns how many copies moved
 */
function promote_nested_copies(rootsnap) {
    const levels = [];

    // where each level sits, so a decision about one shared place can be remembered
    // for the next dependent that would promote into it
    const path_of = new Map();

    (function collect(level_info, p) {
        levels.push(level_info);
        path_of.set(level_info, p);

        Object.keys(level_info.node_modules || {}).forEach(name => {
            collect(level_info.node_modules[name], (p ? p + '/' : '') + 'node_modules/' + name);
        });
    })(rootsnap, '');

    // the answer per shared place is the same for every dependent asking about the
    // same version, and asking it means walking every level: a project with thousands
    // of packages would repeat that walk once per nested copy
    const decided = new Map();

    function promotes_into(holder, name, copy) {
        const key = path_of.get(holder) + '\u0000' + name + '\u0000' + copy.version;

        if (!decided.has(key))
            decided.set(key, promotion_is_safe(levels, name, holder, copy));

        return decided.get(key);
    }

    let promoted = 0;

    // deepest first: a member's own copy is settled before the level above it is
    // measured, so a promotion cannot be undone by the pass that follows it
    for (let i = levels.length - 1; i >= 0; i--) {
        const level_info = levels[i];

        Object.keys(level_info.node_modules || {}).forEach(name => {
            const copy = level_info.node_modules[name];

            // a link is a directory of the project, and a bundled copy came out of its
            // parent's tarball: neither is a version this can swap
            if (!copy || copy.workspace_package || copy.local_package || copy.in_bundle)
                return;

            // one half of a pinned peer pair is not fair game for a swap
            if (copy.peer_pinned || contains_peer_pinned(copy))
                return;

            // only a copy this run resolved. A tree that is already on disk was shaped
            // by whoever wrote it, and re-shaping it here would have two installers
            // rewriting each other's answer; a bump is exactly the case where this run
            // chose the newer version itself. A refreshed copy that turned out to be
            // the version already on the disk belongs to the disk as well: it stays
            // exactly where the previous install put it
            if (copy.new_module !== true || copy.reuse_disk === true)
                return;

            // a copy for another platform was never installed: promoting it would put
            // a directory that is not there where a working copy used to be
            if (copy.platform_mismatch === true)
                return;

            // the copy the dependent would have found if it had been the one to ask
            const holder = provided_copy_level(level_info.parent, name);

            if (!holder)
                return;

            const old = holder.node_modules[name];

            // nothing to promote: the shared place already holds this node, or it holds
            // the version the dependent asked for (the walk would not have nested then)
            if (!old || old === copy || old.version === copy.version)
                return;

            if (old.workspace_package || old.local_package || old.in_bundle)
                return;

            if (old.peer_pinned || contains_peer_pinned(old))
                return;

            if (!promotes_into(holder, name, copy))
                return;

            holder.node_modules[name] = copy;
            copy.parent = holder;

            delete level_info.node_modules[name];

            if (ctx.verbose)
                install_log('promote:', name, '@', copy.version,
                    '(the shared copy moves up from', old.version + ')');
            promoted++;
        });
    }

    return promoted;
}

function move_up(level_info, parent) {
    // only what this run produced is hoisted; a package that was already on disk stays
    // where npm put it, and the tree is not reshaped around it. A node a repair or a
    // resolve just created, on the other hand, has to bubble up as far as its version
    // allows — that is what keeps one instance of a package instead of a copy per
    // dependent
    //
    // One pass is not enough: a package is hoisted into the parent that holds it *now*,
    // and the level below is walked straight afterwards — before the package it was
    // moved under has itself reached its final place. `is-even` reaches the root at
    // depth 2, and its own children were still measured against `is-even`'s old level,
    // so `is-buffer` and `kind-of` stayed nested under it while npm puts them at the
    // root. Running until a pass moves nothing is the same rule applied to a tree that
    // is still settling; each pass lifts at least one node or lifts none, and the tree
    // is finite, so it ends
    let moved = 0;

    do {
        moved = move_up_once(level_info, parent);
    } while (moved > 0);
}

/**
 * @description one hoisting pass; returns how many nodes it lifted
 */
function move_up_once(level_info, parent) {
    let moved = 0;

    // A link (a workspace member or a `file:` package) is a project of its own: its
    // dependencies are installed in the directory it points at, and npm records them at
    // `<target>/node_modules/x`. What must not happen is one of them being lifted *out*
    // of the link into the project's own `node_modules` — the root would then hold a
    // version the link's package needs, and the link's directory would be empty.
    // Hoisting *within* the link is the operation every other level gets
    // A node inside a link must not leave it: the link installs a directory of the
    // project, its dependencies belong in that directory, and lifting one to the
    // project's own `node_modules` both puts a version the project did not ask for at
    // the root and leaves the link's directory empty. `parent` is the place the node
    // would move *to*, so it is the parent that has to be checked
    // A node inside a link must not leave it — the link installs a directory of the
    // project and its dependencies belong there. The check is on the *place* the node
    // would go, so it is made when a level is about to hand something to `parent`; a
    // level that is itself a link hands its contents to the link and stops there
    const parent_is_link = parent !== undefined &&
        (parent.local_package === true || parent.workspace_package === true);

    if (parent !== undefined && !parent_is_link)
        for (let k in level_info.node_modules) {
            const m = level_info.node_modules[k];
            if (m.new_module && !m.reuse_disk && !m.workspace_package &&
                !m.peer_pinned && !contains_peer_pinned(m)) { // don't move workspace packages, nor a copy `--update` found unchanged where it already was
                const m1 = parent.node_modules[k];
                const parent_spec = find_declared_spec(parent, k);
                // moving a copy into a parent whose own declared range does not
                // accept it shadows the copy the parent needs; the later repair
                // cannot replace an occupied slot, so the move is not made at all
                const parent_accepts = parent_spec === undefined ||
                    registry.node_satisfies(m, parent_spec);

                if (parent_accepts && (m1 === undefined || m1.version === m.version)) {
                    parent.node_modules[k] = m;
                    delete level_info.node_modules[k];

                    // where a node sits is what its dependencies are resolved against:
                    // a parent pointer left pointing at the level it came from makes the
                    // tree claim a copy is visible when it is not
                    m.parent = parent;

                    parent.module_list.push(k);
                    moved++;
                }
            }
        }

    level_info.module_list = Object.keys(level_info.node_modules);
    for (let i = 0; i < level_info.module_list.length; i++)
        moved += move_up_once(level_info.node_modules[level_info.module_list[i]], level_info);

    return moved;
}

/**
 * @description an installed copy somewhere in the tree that could serve that spec. The
 *              copy to nest under a node is a copy of it, so it has to be something the
 *              installer put there (registry or git) and something this platform can
 *              run — a link is visible from everywhere and needs no copy
 */
function find_installable_node(name, spec) {
    let found;

    (function scan(node) {
        const keys = Object.keys(node.node_modules || {});

        for (let i = 0; i < keys.length && !found; i++) {
            const child = node.node_modules[keys[i]];
            const type = (child.pkg_install_typeinfo || {}).type;

            if (keys[i] === name && (type === 'registry' || type === 'git') &&
                registry.node_satisfies(child, spec))
                found = child;
            else
                scan(child);
        }
    })(ctx.rootsnap);

    return found;
}

/**
 * @description a copy of an installed package under another node: the same version
 *              from the same source, with its dependencies to be checked from its new
 *              place in turn
 */
function copy_node_under(donor, parent) {
    const declared = donor.declared;

    return {
        name: donor.name,
        real_name: donor.real_name,
        version: donor.version,
        dep_vs: util.clone(donor.dep_vs || {}),
        // devDependencies are never installed for a dependency
        dev_dep_vs: {},
        opt_dep_vs: util.clone(donor.opt_dep_vs || {}),
        peer_dep_vs: util.clone(donor.peer_dep_vs || {}),
        declared: declared ? {
            dep_vs: util.clone(declared.dep_vs || {}),
            dev_dep_vs: util.clone(declared.dev_dep_vs || {}),
            opt_dep_vs: util.clone(declared.opt_dep_vs || {}),
            peer_dep_vs: util.clone(declared.peer_dep_vs || {}),
        } : undefined,
        bin: donor.bin,
        binary: donor.binary,
        os: donor.os,
        cpu: donor.cpu,
        libc: donor.libc,
        dist: donor.dist,
        pkg_install_typeinfo: donor.pkg_install_typeinfo,
        node_modules: {},
        peer_pinned: donor.peer_pinned === true,
        platform_mismatch: donor.platform_mismatch === true,
        parent: parent,
        new_module: true,
    };
}

/**
 * @description hoisting moves a package away from the copies it was resolved against.
 *              A node inside a workspace member can be resolved against a copy that
 *              sits beside it (the member's own `node_modules`), and hoisting then
 *              takes it up to the root, where that copy is invisible: `npm ls` calls
 *              the result `invalid` while the lockfile — written from the tree — looks
 *              fine, and a second install does not repair it. Every declared edge is
 *              checked from where its node ended up, and a copy of the provider is
 *              nested under it when nothing above can serve it, which is the shape
 *              npm's ideal tree arrives at as well
 */
function ensure_declared_deps_visible(rootsnap) {
    // The question is this tree's, not the nested maps': "does the copy a declared
    // edge can see satisfy it" is a lookup along a path chain, and `serving_path`
    // answers it against the one shape every other pass reads. Asking it of the maps
    // meant each pass carried its own way of walking a chain — the removed one looked
    // only for a copy of the right *name* and accepted a wrong version, because a
    // name lookup is what the hoisting needed, not what an edge needs.
    //
    // The copies are inserted as they are decided, and the projection is taken again
    // after each round: a copy nested for a parent declares dependencies of its own,
    // and those may need a copy too. One pass over a fixed tree left them alone —
    // which is the difference between this and the recursion it replaces.
    //
    // Rounds are bounded: each one nests at least one copy at a path that was empty,
    // so the tree grows and the loop cannot repeat a decision it already made.
    const placed = new Set();
    let total = 0;

    for (let round = 0; round < 64; round++) {
        const projected = tree.snapshot_to_tree(rootsnap, { root: process.cwd() });

        const nestings = tree.nest_unserved(projected, {
            donor_of: (name, spec) => find_installable_node(name, spec),
            seen: at => placed.has(at),
        });

        if (!nestings.length)
            break;

        // The shape the rest of the installer reads is the nested maps, so the decision
        // is put back into it there — one projection in, one out, and the decision made
        // once in the middle
        let inserted = 0;

        nestings.forEach(n => {
            const holder = find_snapshot_level(rootsnap, n.from);

            if (!holder || !holder.node_modules)
                return;

            if (holder.node_modules[n.name])
                return;

            holder.node_modules[n.name] = copy_node_under(n.donor, holder);
            placed.add(n.at);

            if (ctx.verbose)
                install_log('nest:', n.name, '@', n.donor.version, '(the copy it was resolved against is out of reach)');
            inserted++;
        });

        total += inserted;

        // nothing new could be inserted, so another round would decide the same
        if (!inserted)
            break;
    }

    return total;
}

/**
 * @description hoisting and the visibility repair can leave a peer edge
 *              unresolved: a package hoisted to the project no longer sees the
 *              sibling copy that answered its peer, and the repair pass nests a
 *              dependency copy whose own peers were never walked. Place the
 *              satisfying copy beside the holder for any such edge and walk
 *              what was placed, so the tree and its lockfile agree.
 */
function repair_peers_after_hoist(rootsnap) {
    const state = { dirs: new WeakMap(), visited: new WeakSet(), placed: [] };
    const prev_active = active_walk_state;

    active_walk_state = state;

    try {
        (function collect(level_info, dir) {
            state.dirs.set(level_info, dir);

            const children = level_info.node_modules || {};

            Object.keys(children).forEach(k => {
                const child = children[k];

                collect(child, child.local_path || child.workspace_path ||
                    path.join(dir, 'node_modules', k));
            });
        })(rootsnap, process.cwd());

        for (let round = 0; round < 64; round++) {
            while (state.placed.length) {
                const copy = state.placed.shift();

                if (state.visited.has(copy))
                    continue;

                const dir = state.dirs.get(copy) ||
                    path.join(process.cwd(), 'node_modules');

                walkthrough_deps(copy, false, dir);
            }

            const levels = [];

            (function walk(level_info) {
                levels.push(level_info);

                const children = level_info.node_modules || {};

                Object.keys(children).forEach(k => walk(children[k]));
            })(rootsnap);

            for (let i = 0; i < levels.length; i++) {
                const level_info = levels[i];
                const declared = (level_info.declared && level_info.declared.peer_dep_vs) ||
                    level_info.peer_dep_vs || {};

                Object.keys(declared).forEach(dname => {
                    const spec = declared[dname];

                    if (typeof spec !== 'string')
                        return;

                    const provided = registry.find_provided_node(dname, level_info);

                    if (provided && registry.node_satisfies(provided, spec)) {
                        pin_dependent_to_peer_copy(level_info, dname, spec, provided);
                        return;
                    }

                    if (!provided)
                        return;

                    const copy = try_place_peer_copy(level_info, dname, spec,
                        process.cwd(), state);

                    if (copy)
                        pin_dependent_to_peer_copy(level_info, dname, spec, copy);
                });
            }

            if (!state.placed.length)
                break;
        }
    } finally {
        active_walk_state = prev_active || null;
    }
}

/**
 * @description refuse a tree whose peer edges nothing satisfies, the way npm does.
 *
 *              A peer edge is a requirement the *consumer* has to meet, so an unmet one
 *              is not a placement detail: `react-dom@18` needs `react@^18`, and a tree
 *              holding `react@17` installs and then fails at run time. npm answers
 *              `ERESOLVE` and refuses; this installer warned and continued, which is
 *              how it came to write a lockfile that `npm ci` then rejected.
 *
 *              `--force` and `--legacy-peer-deps` are npm's two escape hatches: install
 *              anyway, knowing the peer edges are not met.
 */
function assert_peers_satisfied(conflicts) {
    if (!conflicts || !conflicts.length)
        return [];

    const seen = {};

    const unique = conflicts.filter(c => {
        const key = c.name + '@' + c.wanted + '<' + c.found + c.from;

        if (seen[key])
            return false;

        seen[key] = true;
        return true;
    });

    if (ctx.legacy_peer_deps || ctx.force) {
        install_log(`[install] ${unique.length} peer ` +
            `dependenc${unique.length === 1 ? 'y is' : 'ies are'} not satisfied: ` +
            'installing anyway');

        return unique;
    }

    const lines = unique.slice(0, 8).map(c =>
        `  peer ${c.name}@"${c.wanted}" from ${c.from}\n` +
        `  found ${c.name}@${c.found}`);

    const more = unique.length > 8 ? `\n  … and ${unique.length - 8} more` : '';

    const err = new Error(
        '[install] ERESOLVE unable to resolve dependency tree\n\n' +
        lines.join('\n\n') + more + '\n\n' +
        '  Fix the upstream dependency conflict, or retry this command with ' +
        '--force or --legacy-peer-deps\n' +
        '  to accept an incorrect (and potentially broken) dependency resolution.');

    err.code = 'ERESOLVE';

    throw err;
}

/**
 * @description which kind of edge reaches each node, written onto the snapshot.
 *
 *              The answer is `tree.calc_flags` — npm's own loop. The rule reads as "a
 *              node only a dev edge reaches is dev", and a reachability walk written
 *              from that prose agrees on `dev` and disagrees on the overlap and on
 *              `optional`, because npm's propagation is not reachability: an optional
 *              edge marks everything below it optional, whatever kind of edge the level
 *              below uses.
 *
 *              That difference is not academic. `sharp` has an optional dependency on
 *              `@img/sharp-wasm32`, which has an ordinary one on `@emnapi/runtime`; npm
 *              records the runtime as `optional`, so `--omit=optional` leaves it off the
 *              disk with the rest of the wasm build. The reachability walk said nothing
 *              reached it through an optional edge — it looked the name up from the root
 *              and found it — and the runtime was installed on machines that had asked
 *              for no optional packages at all.
 *
 *              The flags are matched to the snapshot by *identity*: `snapshot_to_tree`
 *              keeps the node it projected from, so the answer finds its way back to the
 *              same object whatever the two shapes call the location. That is what makes
 *              this a substitution rather than a translation — a path-keyed one had to
 *              decide which shape owned a member's `file:` dependency, and got it wrong.
 */
function mark_reachability(rootsnap) {
    const projected = tree.snapshot_to_tree(rootsnap, { root: process.cwd() });

    // The answer is written onto the tree, and the snapshot reads it back through the
    // node each path came from — so the flags `omit`, the diff and the serializer see
    // are one computation, not three that agree by luck. Both halves of that live in
    // `tree.js` now: the walk (`calc_flags`), and the roots it starts at, which is a
    // fact about the projection rather than about the installer.
    tree.mark_flags(projected, tree.member_roots(projected));

    projected.forEach((node, p) => {
        if (p === '' || node.target_only || !node.source)
            return;

        const info = node.source;
        const flags = node.flags || {};

        info.dev_only = flags.dev === true;
        info.optional_only = flags.optional === true;
        info.dev_optional = flags.devOptional === true;
        info.peer_only = flags.peer === true;
    });
}

/**
 * @description run the new resolver beside the old one and say where they disagree,
 *              without changing anything either of them decided.
 *
 *              The rewrite cannot be switched in one step: the snapshot's nested maps
 *              are what thirty-odd call sites read, so replacing the shape under them
 *              at once turns the first divergence into a broken tree rather than a
 *              diff. So the new pass runs in addition and the two are compared, and the
 *              wiring happens one class of difference at a time — each step checked
 *              against a tree that was already correct.
 *
 *              Off unless `FIBJS_INSTALL_SHADOW=1`, and it never writes: the compare
 *              works on copies, and a failure here is a log line, not an error.
 */
function shadow_check(rootsnap) {
    if (!shadow.active())
        return null;

    try {
        // what the old passes arrived at, after every one of them has run
        const before = tree.snapshot_to_tree(rootsnap, { root: process.cwd() });

        // what the new pass arrives at, from the *same inputs the old one started
        // from*: the manifest, the members as they are now, and the lockfile. Nothing
        // is read off the disk, which is the whole difference the rewrite is about —
        // a tree seeded from what happens to be installed cannot say what *should* be
        const after = build_ideal_offline(rootsnap);

        const result = tree.resolve(after, {
            fetch: (name, spec) => shadow_probe(rootsnap, name, spec),
            is_root: p => p === '',
            on_error: () => { },
            // comparing is not installing: an edge the new pass cannot place is the
            // finding, not a reason to abandon the comparison
            strict: false,
        });

        const comparison = shadow.compare(before, after);
        const report = shadow.report(comparison);
        if (ctx.verbose)
            comparison.differences.slice(0, 12).forEach(d =>
                install_log('[shadow]  ', d.kind, d.path, d.name || '', d.before && d.before.version ? d.before.version + '->' + (d.after ? d.after.version : '') : ''));

        // a clean comparison is quiet unless someone asked to see it, because it is
        // the answer every install is supposed to give
        const quiet = !comparison.counts[shadow.NEW_ADDED] &&
            !comparison.counts[shadow.OLD_ADDED] &&
            !comparison.counts[shadow.VERSION] &&
            !comparison.counts[shadow.DEPTH];

        if (ctx.verbose || !quiet)
            install_log(report);

        return report;
    } catch (e) {
        // a diagnostic must never be the reason an install fails
        if (ctx.verbose)
            install_log(`[shadow] comparison unavailable: ${e.message}`);

        return null;
    }
}

/**
 * @description the tree the *inputs* describe — package.json, the members, and the
 *              lockfile — with nothing read from the disk.
 *
 *              This is the tree the rewrite wants the install to be seeded from. The
 *              old pass starts from `read_module`, which is a description of what is
 *              installed; a dependency deleted by hand, or an interrupted install,
 *              then becomes part of what the next install believes.
 */
function build_ideal_offline(rootsnap) {
    const members = workspaces.find_workspace_packages(process.cwd(), rootsnap.pkgjson.workspaces) || [];

    // the lockfile is the other record of where every dependency resolved. It is
    // assigned later on the lock-first path, so it is read here when it is not set yet
    // — a comparison whose two sides do not have the same inputs reports a difference
    // in inputs as a difference in decisions
    const packages = ctx.lock_packages !== null && ctx.lock_packages !== undefined
        ? ctx.lock_packages
        : (lockfile.read_lockfile(process.cwd())
            ? lockfile.to_path_map(lockfile.read_lockfile(process.cwd()))
            : {});

    return tree.build_ideal({
        root_manifest: rootsnap.pkgjson,
        root: process.cwd(),
        members: members.map(m => ({
            name: m.name,
            path: m.path,
            relative_path: m.relative_path,
            package_json: m.package_json,
        })),
        packages: packages,
        local_manifest: dir => {
            try {
                return JSON.parse(fs.readTextFile(path.join(dir, 'package.json')));
            } catch (e) {
                return null;
            }
        },
    }).tree;
}



/**
 * @description add the nodes the manifest and the lockfile describe and the disk does
 *              not have.
 *
 *              This is the smallest step that makes an install start from its inputs
 *              instead of from what it finds: the walk still begins at `read_module`,
 *              but a dependency the project declares and nothing installed is now in
 *              the tree, so the resolver has something to complete rather than a tree
 *              it has no reason to grow.
 *
 *              Nothing is removed here. A package on the disk that the inputs do not
 *              describe may be one a previous install put there, or one a person copied
 *              in; deciding it is unwanted is the prune's job, and the prune decides it
 *              against the ideal tree with the diff as its evidence.
 */
function merge_what_the_inputs_describe(rootsnap) {
    // the lockfile is the only record of what the project resolved to when nothing is
    // installed, and it is what the merge reads — a first install has neither
    const lock = lockfile.read_lockfile(process.cwd());

    if (!lock)
        return 0;

    let added = 0;

    const packages = lockfile.to_path_map(lock);

    Object.keys(packages).forEach(p => {
        // the root entry describes package.json, which the snapshot already is
        if (p === '')
            return;

        const entry = packages[p];

        // a directory a link points at, and a copy a tarball ships, are not nodes of
        // their own: nothing is installed at either path
        if (entry.link || entry.target_only || entry.in_bundle)
            return;

        // and a member's own tree is read from its directory, which the workspace step
        // below does — adding it from the lockfile would describe it twice
        if (!entry.path || entry.path.indexOf('node_modules/') !== 0)
            return;

        // the name is what follows the last `node_modules/`, and the holder is what
        // comes before it — a path that itself contains `node_modules/` (a nested copy)
        // is found by the last marker, and a scoped name (`@s/a`) has a `/` of its own
        // that must not be read as a level
        const marker = p.lastIndexOf('node_modules/');
        const name = p.slice(marker + 'node_modules/'.length);
        const holder = p.slice(0, marker).replace(/\/+$/, '');

        const target = find_snapshot_level(rootsnap, holder);

        if (!target)
            return;

        if (target.node_modules[name])
            return;

        if (!entry.version)
            return;

        // a node with no source of its own cannot be installed later, and inventing one
        // here would put a tarball url in the tree that nothing verified
        if (!entry.resolved && !download.is_git_entry(entry))
            return;

        target.node_modules[name] = snapshot_node_from_lock(entry, name, target);

        added++;
    });

    return added;
}

/**
 * @description the snapshot level a lockfile path names, or null when that level is not
 *              in the snapshot (a nested location the disk does not have either)
 */
function find_snapshot_level(rootsnap, holder) {
    if (holder === '' || holder === 'node_modules')
        return rootsnap;

    // the holder is a lockfile path — `node_modules/a`, or
    // `node_modules/a/node_modules/b` — so every `node_modules/` separates a level from
    // the name it holds
    if (holder.indexOf('node_modules/') !== 0)
        return null;

    const names = holder.slice('node_modules/'.length).split('/node_modules/');

    let cur = rootsnap;

    for (let i = 0; i < names.length; i++) {
        // a scoped name is one level whose own path has a `/` in it, so the split above
        // only fires between levels — `@s/a` stays whole
        const name = names[i];

        if (!cur.node_modules || !cur.node_modules[name])
            return null;

        cur = cur.node_modules[name];
    }

    return cur;
}

/**
 * @description one snapshot node from a lockfile entry — the shape `read_module`
 *              produces, built from what the file records instead of from a directory
 */
function snapshot_node_from_lock(entry, name, parent) {
    const tarball = entry.resolved
        ? lockfile.apply_registry_replace(entry.resolved, ctx.registry)
        : null;

    return {
        name: name,
        real_name: entry.name && entry.name !== name ? entry.name : undefined,
        version: entry.version,
        lock_path: entry.path,

        dep_vs: util.clone(entry.dependencies || {}),
        dev_dep_vs: {},
        opt_dep_vs: util.clone(entry.optionalDependencies || {}),
        peer_dep_vs: util.clone(entry.peerDependencies || {}),

        bundle_deps: install_util.bundled_names(entry.raw_entry || entry),
        bundle_list: install_util.bundled_list(entry.raw_entry || entry),

        manifest: null,

        os: entry.os,
        cpu: entry.cpu,
        libc: entry.libc,
        bin: entry.bin,
        license: entry.license,
        engines: entry.engines,
        funding: entry.funding,

        // the source is the file's, and a node this pass built has no `dist` of its own
        // until it is fetched — recording it here is what lets the resolve path keep the
        // version the lockfile pins instead of asking a registry
        dist: tarball ? {
            tarball: tarball,
            integrity: entry.integrity,
            shasum: null,
            headers: download.auth_headers_for(tarball),
        } : null,

        // what the reify needs to know about where the bytes come from: a node built
        // from the lockfile is a registry tarball or a repository, and the plan reads
        // this to decide which. Without it `generate_mv_paths` dereferences undefined
        from_lock: true,
        new_module: true,
        pkg_install_typeinfo: {
            type: download.is_git_entry(entry) ? 'git' : 'registry',
        },

        parent: parent,
        node_modules: {},
    };
}

/**
 * @description compare the snapshot the installer reads off the disk against the one
 *              its inputs describe — the manifest, the members, and the lockfile.
 *
 *              This is the last structural difference the rewrite has to close: every
 *              pass starts from `read_module`, which is a description of what happens
 *              to be installed, so a dependency deleted by hand or an interrupted
 *              install becomes part of what the next one believes. Starting from the
 *              inputs is what makes an install converge on the tree the project
 *              describes rather than on the tree it happens to find.
 *
 *              Off unless `FIBJS_INSTALL_SHADOW=1`, and it changes nothing.
 */
function shadow_check_snapshot(rootsnap) {
    if (!shadow.active())
        return null;

    try {
        const derived = tree.tree_to_snapshot(
            build_ideal_offline(rootsnap),
            { root: process.cwd() });

        const disk = shallow_names(rootsnap);
        const input = shallow_names(derived);

        const only_disk = Object.keys(disk).filter(k => input[k] === undefined);
        const only_input = Object.keys(input).filter(k => disk[k] === undefined);
        const differing = Object.keys(disk).filter(k =>
            input[k] !== undefined && disk[k] !== input[k]);

        if (!only_disk.length && !only_input.length && !differing.length) {
            if (ctx.verbose)
                install_log(`[shadow] the snapshot matches what the inputs describe (${Object.keys(disk).length} nodes)`);

            return null;
        }

        install_log(`[shadow] snapshot: ${Object.keys(disk).length} on disk, ` +
            `${Object.keys(input).length} from the inputs` +
            (only_disk.length ? `, ${only_disk.length} only on disk` : '') +
            (only_input.length ? `, ${only_input.length} only from the inputs` : '') +
            (differing.length ? `, ${differing.length} at another version` : ''));

        const sample = list => list.slice(0, 6).join(', ') + (list.length > 6 ? ', …' : '');

        if (only_disk.length && ctx.verbose)
            install_log('[shadow]   only on disk:', sample(only_disk));
        if (only_input.length && ctx.verbose)
            install_log('[shadow]   only from the inputs:', sample(only_input));
        if (differing.length && ctx.verbose)
            install_log('[shadow]   other versions:', sample(differing.map(k =>
                `${k} ${disk[k]} -> ${input[k]}`)));

        return { only_disk, only_input, differing };
    } catch (e) {
        if (ctx.verbose)
            install_log(`[shadow] snapshot comparison unavailable: ${e.message}`);

        return null;
    }
}

/**
 * @description a flat `path -> version` view of a snapshot, which is the part two
 *              snapshots can be compared on without carrying the whole graph
 */
function shallow_names(snapshot) {
    const out = {};

    (function walk(info, prefix) {
        Object.keys(info.node_modules || {}).forEach(name => {
            const child = info.node_modules[name];
            const p = prefix + 'node_modules/' + name;
            const local = child.local_package === true || child.workspace_package === true;

            out[p] = String(child.version || '');

            walk(child, local
                ? lockfile.relative_target(process.cwd(), child.local_path || child.workspace_path) + '/'
                : p + '/');
        });
    })(snapshot, '');

    return out;
}

/**
 * @description a node for a dependency the tree does not hold yet, built from what the
 *              old pass already fetched — no network, because a shadow pass that went
 *              to a registry would change how long an install takes and whether it
 *              succeeds, and it is meant to observe, not to act
 */
function shadow_probe(rootsnap, name, spec) {
    // the lockfile is the other record of what a dependency resolved to, and the old
    // pass used it too — a comparison where one side may look and the other may not
    // reports a difference in *inputs* as a difference in decisions
    const entry = ctx.lock_packages
        ? lockfile.lookup_entry(ctx.lock_packages, name, spec, semver, undefined, { nested: true })
        : null;

    if (entry && entry.version && !entry.link && !entry.target_only &&
        lockfile.spec_satisfied(spec, entry, semver).ok) {
        return {
            path: '', name: name, version: entry.version,
            real_name: entry.name && entry.name !== name ? entry.name : undefined,
            type: 'registry', target_only: false,
            resolved: entry.resolved,
            integrity: entry.integrity,
            edges: {
                dependencies: entry.dependencies || {},
                devDependencies: {},
                optionalDependencies: entry.optionalDependencies || {},
                peerDependencies: entry.peerDependencies || {},
            },
            platform: { os: entry.os, cpu: entry.cpu, libc: entry.libc },
            flags: {},
        };
    }

    const found = registry.find_provided_node(name, rootsnap);

    if (!found || !tree.satisfies_node(found, spec))
        return null;

    return {
        path: '', name: found.name, version: found.version,
        type: 'registry', target_only: false,
        edges: {
            dependencies: found.dep_vs || {},
            devDependencies: {},
            optionalDependencies: found.opt_dep_vs || {},
            peerDependencies: found.peer_dep_vs || {},
        },
        flags: {},
    };
}

/**
 * @description does `--update` want this dependency resolved again? Without a
 *              package argument every dependency is refreshed; with one, only the
 *              edge that names it — at any depth — because npm's `update <pkg>`
 *              refreshes that node, and re-resolves what it needs only where the
 *              installed copy no longer satisfies the range
 */
function should_update(name) {
    if (!ctx.update)
        return false;

    if (ctx.update.all)
        return true;

    const named = name === ctx.update.name;

    if (named)
        ctx.update.matched = true;

    return named;
}

/**
 * @description is the copy already unpacked at this path the answer the registry
 *              just gave? A resolution — `--update`'s, or a manifest spec rewritten
 *              around the version that is already installed — has to ask the
 *              registry, but when the version it resolves is the one on the disk the
 *              bytes do not change: npm's diff keeps such a node, so nothing is
 *              extracted and no install script runs a second time. The hidden
 *              lockfile is the only record of where the copy came from, and a
 *              republished tarball under the same version is a change — the source
 *              and the digest decide when it knows them
 */
function same_unpacked_copy(on_disk, fresh) {
    if (!on_disk || !fresh)
        return false;

    // only a copy an earlier run installed: a link, a member, a bundled copy or a
    // node that came out of the lockfile describes a directory this run did not put
    // there, and treating it as installed would claim a disk state that may not exist
    if (on_disk.local_package || on_disk.workspace_package || on_disk.in_bundle ||
        on_disk.new_module === true)
        return false;

    if (on_disk.version !== fresh.version)
        return false;

    if (!fresh.dist || !fresh.dist.tarball)
        return false;

    const source = install_util.hidden_source(on_disk, on_disk.lock_path, on_disk.version);

    if (!source)
        return true;

    if (source.resolved) {
        const recorded = lockfile.apply_registry_replace(source.resolved, ctx.registry);

        if (recorded !== fresh.dist.tarball)
            return false;
    }

    if (source.integrity && fresh.dist.integrity && source.integrity !== fresh.dist.integrity)
        return false;

    return true;
}

/**
 * @description keep the copies an earlier install unpacked inside a package that is
 *              being replaced. A nested copy is only visible through the level that
 *              holds it, so a fresh node that started with an empty `node_modules`
 *              made the walk resolve every dependency the new version still shares
 *              with the old one again — and download a tarball whose directory had
 *              not moved. Only the names the new manifest still declares are adopted
 *              (one the new version dropped is not a node of this tree, and the prune
 *              is what takes it away), and a copy the old tarball shipped stays the
 *              tarball's: the replacement brings its own
 */
function adopt_nested_copies(on_disk, fresh) {
    if (!on_disk || !fresh || !on_disk.node_modules)
        return;

    // a link's directory is the project's own files, not a copy this install placed;
    // a bundled copy came inside the tarball the node is replacing
    if (on_disk.local_package || on_disk.workspace_package || on_disk.in_bundle)
        return;

    Object.keys(on_disk.node_modules).forEach(name => {
        const child = on_disk.node_modules[name];

        if (child.in_bundle)
            return;

        const declared = (fresh.dep_vs && fresh.dep_vs[name] !== undefined) ||
            (fresh.opt_dep_vs && fresh.opt_dep_vs[name] !== undefined) ||
            (fresh.peer_dep_vs && fresh.peer_dep_vs[name] !== undefined);

        if (!declared)
            return;

        // a name the new tarball bundles is the tarball's to provide
        if (fresh.bundle_deps && fresh.bundle_deps[name])
            return;

        fresh.node_modules[name] = child;
        child.parent = fresh;
    });
}
exports.pkg_registrytype_module_infos = pkg_registrytype_module_infos;
exports.name_maps_installation2pkg = name_maps_installation2pkg;
exports.get_root_snapshot = get_root_snapshot;
exports.check_platform_match = check_platform_match;
exports.walkthrough_deps = walkthrough_deps;
exports.promote_nested_copies = promote_nested_copies;
exports.move_up = move_up;
exports.ensure_declared_deps_visible = ensure_declared_deps_visible;
exports.repair_peers_after_hoist = repair_peers_after_hoist;
exports.assert_peers_satisfied = assert_peers_satisfied;
exports.mark_reachability = mark_reachability;
exports.shadow_check = shadow_check;
