'use strict';

const util = require('util');
const coroutine = require('coroutine');
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const zlib = require('zlib');
const zip = require('zip');
const crypto = require('crypto');
const child_process = require('child_process');
const semver = require('semver');
const untar = require('internal/helpers/untar');

const helpers_pkg = require('internal/helpers/package');
const helpers_string = require('internal/helpers/string');
const lockfile = require('internal/helpers/lockfile');
const install_cache = require('internal/helpers/install-cache');
const shadow = require('internal/helpers/shadow');
const tree = require('internal/helpers/tree');
const versioning = require('internal/helpers/versioning');

const { ctx, install_log } = require('internal/install/context');
const cli = require('internal/install/cli');
const download = require('internal/install/download');
const lifecycle = require('internal/install/lifecycle');
const resolve = require('internal/install/resolve');
const target = require('internal/install/target');
const install_util = require('internal/install/util');
const workspaces = require('internal/install/workspaces');

const CST = require('internal/constant');

const DEPENDENCIES = 'dependencies';
const DEVDEPENDENCIES = 'devDependencies';
const OPTDEPENDENCIES = 'optionalDependencies';
const DEP_KEY_TUPLE = [DEPENDENCIES, DEVDEPENDENCIES];
const SEP = path.sep;

http.setGlobalProxyFromEnv();






function download_module() {
    // a package's tarball carries copies of the dependencies it bundles
    // (`bundleDependencies`), so unpacking it after those were put in place left
    // the bundled version on disk where the plan had another one: one pass per
    // depth, a package before anything that goes inside it (npm reifies in
    // dependency order for the same reason)
    const waves = [];
    let deepest = -1;

    Object.keys(download.mv_paths).forEach(mkey => {
        const d = mv_depth(download.mv_paths[mkey]);

        (waves[d] = waves[d] || []).push(mkey);

        if (d > deepest)
            deepest = d;
    });

    const download_wave = keys => coroutine.parallel(
        keys,
        mkey => {
            const mvm = download.mv_paths[mkey];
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
                    var tgz = download.fetch_registry_tarball(mvm);

                    if (!tgz)
                        return;

                    // the lockfile is what a frozen install trusts: an entry it cannot
                    // verify is refused (the resolve path only warns, npm does not
                    // verify at all there)
                    if (!download.verify_digest(tgz.digest.digest, mvm, mvm.frozen === true)) {
                        download.remove_temp(tgz.path);
                        console.error('[download] failed:', mvm.name, 'tarball', mvm.dist.tarball);
                        install_util.fail_download(`${mvm.name}${mvm.version ? '@' + mvm.version : ''}`,
                            mvm.dist.tarball, 'the tarball does not match the lockfile');
                        return;
                    }

                    // the bytes are the ones the lockfile verified: keep them for
                    // the next install of the same integrity
                    install_cache.store(mvm.dist.integrity, tgz.path);

                    const untar_files = download.untar_scratch(mvm, tgz);

                    // most package from registry is archived with root directory `package`
                    archive_root_name = download.find_tar_home(untar_files);

                    mvm.base_path.forEach(bp => download.clear_replaced_package(path.join(bp, download.task_dir(mvm))));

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
                                const tpath = path.join(bp, download.task_dir(mvm), file.filename.slice(archive_root_name.length));

                                // an extraction that fails has to say what it was unpacking:
                                // the path alone does not tell which tarball wrote there
                                try {
                                    download.mkdir_or_clear(path.dirname(tpath));
                                    download.write_member(tpath, file.fileData, file.mode);
                                } catch (e) {
                                    console.error(`[install] ${mvm.name}${mvm.version ? '@' + mvm.version : ''}: ` +
                                        `cannot unpack ${JSON.stringify(file.filename)} ` +
                                        `(root ${JSON.stringify(archive_root_name)}) to ${tpath}`);
                                    throw e;
                                }
                            }
                        });
                    });

                    install_log('extract:', mvm.dist.tarball);
                    break
                case 'git':
                    const git_archive_url = helpers_pkg.get_git_archive_url(mvm.pkg_install_typeinfo);
                    const git_zip_file = download.fetch_git_archive(mvm, git_archive_url);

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
                        download.clear_replaced_package(path.join(bp, download.task_dir(mvm)));

                        namelist.forEach((member) => {
                            const relpath = member.slice(archive_root_name.length);
                            if (!relpath) return;

                            const tpath = path.join(bp, download.task_dir(mvm), relpath);

                            // skip directory
                            if (tpath.endsWith(SEP)) return;
                            ensure_dir(path.dirname(tpath));

                            git_i_tuples.push([
                                member, tpath
                            ]);
                        })
                    });

                    git_i_tuples.forEach(([member, tpath]) => {
                        git_zip_file.extract(member, tpath);
                    });

                    install_log('extract:', git_archive_url);
                    break
                case 'local':
                    const localSrcPath = mvm.pkg_install_typeinfo.local_path;
                    mvm.base_path.forEach(bp => {
                        const destPath = path.join(bp, download.task_dir(mvm));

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
                        workspaces.link_or_copy_dir(localSrcPath, destPath);
                    });
                    break
            }

            if (mvm.binary)
                download.download_binary_task(mvm);
            else if (mvm.pkg_install_typeinfo.type === 'registry')
                // the manifest decides: its own script is the source when it runs,
                // and the installer fetches only what the script will not
                download.download_manifest_binary(mvm);

            if (mvm.bin)
                install_util.link_bins(download.task_dir(mvm), mvm.bin, mvm.base_path);
        },
        CST.DEFAULT_FIBERS
    );

    for (let d = 0; d <= deepest; d++) {
        if (waves[d])
            download_wave(waves[d]);
    }

    // every wave has run: what could not be fetched is named now, and the run ends
    // with a failure instead of leaving the tree half built and claiming success
    install_util.throw_download_failures('download');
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



function dump_snap() {
    function dump_mod(base, k, m, end) {
        const has_ms = !util.isEmpty(m.node_modules);
        install_log(base + (end ? '└' : '├') + '─' + (has_ms ? '┬' : '─'), k + '@' + m.version);
        if (has_ms)
            dump_mods(base + (end ? ' ' : '│') + ' ', m.node_modules);
    }

    function dump_mods(base, ms) {
        const ks = Object.keys(ms).sort();
        ks.forEach((k, i) => {
            dump_mod(base, k, ms[k], i == ks.length - 1);
        });
    }

    dump_mods('', rootsnap.node_modules);
}

/**
 * @description the spec to record in package.json for a package that was installed
 *              from a local path: npm writes `file:<path>`, and that is what its
 *              lockfiles carry too
 */
function file_spec(spec) {
    if (typeof spec !== 'string' || spec === '' || spec.indexOf('file:') === 0)
        return spec;

    if (/^(\.{1,2}[\\/]|[\\/]|~[\\/]|[a-zA-Z]:[\\/])/.test(spec))
        return 'file:' + spec;

    return spec;
}

function update_pkgjson(rootsnap) {
    if (!need_add_newpkg_to_pkgjson) return;

    const pkgjson = rootsnap.pkgjson;

    const [real_pkgname, special_source_installation_name] = [
        resolve.name_maps_installation2pkg[ctx.new_pkgname] ? resolve.name_maps_installation2pkg[ctx.new_pkgname] : ctx.new_pkgname,
        ctx.new_pkgname
    ];

    if (!real_pkgname) return;

    if (need_add_newpkg_to_pkgjson === DEVDEPENDENCIES) {
        if (!rootsnap.dev_dep_vs || !rootsnap.dev_dep_vs[real_pkgname])
            throw new Error(`[update_pkgjson] no version specified for devDependency ${real_pkgname}`)

        ctx.dep_against_k = DEP_KEY_TUPLE[0];
        ctx.depk = DEP_KEY_TUPLE[1];
    } else {
        if (!rootsnap.dep_vs || !rootsnap.dep_vs[real_pkgname])
            throw new Error(`[update_pkgjson] no version specified for dependency ${real_pkgname}`)

        ctx.depk = DEP_KEY_TUPLE[0];
        ctx.dep_against_k = DEP_KEY_TUPLE[1];
    }

    try {
        delete pkgjson[ctx.dep_against_k][real_pkgname];
    } catch (error) { };

    if (!pkgjson[ctx.depk]) pkgjson[ctx.depk] = {};

    if (!pkgjson[ctx.depk][real_pkgname] || pkgjson[ctx.depk][real_pkgname] !== `^${rootsnap.node_modules[real_pkgname].version}`) {
        if (special_source_installation_name !== real_pkgname) {
            pkgjson[ctx.depk][real_pkgname] = file_spec(special_source_installation_name);
        } else {
            pkgjson[ctx.depk][real_pkgname] = `^${rootsnap.node_modules[real_pkgname].version}`;
        }
    }

    fs.writeFile('package.json', JSON.stringify(pkgjson, null, "  "));
}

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

    lockfile.write_hidden_lock(root, rootsnap.pkgjson.name, rootsnap.pkgjson.version, packages, indent);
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
        workspaces: workspaces.find_workspace_packages(process.cwd(), rootsnap.pkgjson.workspaces)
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

    download_module();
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

// ---------------------- FROZEN INSTALL :end ------------------------- //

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

    const members = o.members || workspaces.find_workspace_packages(process.cwd(), rootsnap.pkgjson.workspaces);

    // the entries the lockfile describes, in the shape the tree speaks
    const packages = lock ? lockfile.to_path_map(lock) : {};

    // the manifests a member's own directory has: its dependencies are what an
    // install of that project reads, and the lockfile is not the authority on them
    Object.keys(packages).forEach(p => { packages[p] = packages[p]; });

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
 *              `install_from_lock`: the removals.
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
    const want_root = lockfile.root_entry(rootsnap.pkgjson, lock.root);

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
 *              supersedes left out — the same rule `plan_lock_install` applies, so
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
 *              same package (see `superseded_by_link`). npm does not: it reads such a
 *              file as "this package is here *and* is a link", and the frozen install
 *              fails asking a registry for a member nobody published. The entry is a
 *              description of a tree that never existed, so the file is put right
 * @returns the number of entries dropped
 */
function drop_superseded_entries(lock) {
    if (!lock || !lock.raw || !lock.raw.packages)
        return 0;

    const packages = lockfile.to_path_map(lock);
    const links = linked_names(packages);
    const dropped = [];

    Object.keys(lock.raw.packages).forEach(p => {
        const raw = lock.raw.packages[p];

        if (!raw || p === '')
            return;

        const entry = packages[p];

        if (!entry || !superseded_by_link(p, entry, links))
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
    const links = linked_names(paths);

    Object.keys(paths).forEach(p => {
        if (superseded_by_link(p, paths[p], links))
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

    const result = install_from_lock(fresh, {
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

// ---------------------- WRITING THE LOCKFILE :end ------------------------- //


/**
 * dependencies, devDependencies
 */
ctx.depk = ctx.dep_against_k = ''

const args = cli.parse_argv(process.argv.slice(2));

// help wins over everything else, and does nothing but print
if (args.flags.help) {
    console.log(cli.usage_text());
    process.exit(0);
}

if (args.unknown)
    cli.arg_error(`[install] unknown option: ${args.unknown}`);

if (args.missing_value)
    cli.arg_error(`[install] option ${args.missing_value} needs a value`);

if (args.pending)
    cli.arg_error(`[install] option ${args.pending.name} is not implemented yet (planned for ${args.pending.stage})`);

args.ignored.forEach(n => console.warn(`[install] ${n} has no equivalent in fibjs, ignored`));

let need_add_newpkg_to_pkgjson = false
let pkgjson_path_specified = false;
ctx.ignore_scripts = args.flags.ignore_scripts === true;

// whether a failing lifecycle script of a non-optional package stops the install
// (npm's answer). `--no-strict-scripts` is the escape hatch, and
// `FIBJS_STRICT_SCRIPTS` pins the strict behavior regardless of the flag
ctx.strict_scripts = args.flags.no_strict_scripts !== true;

// how much of a sync failure to print (see print_sync_errors)
ctx.verbose = args.flags.verbose === true;

// the directory the install was started in. `--target` changes the process cwd,
// and the npm variables a script sees (`INIT_CWD`) have to keep pointing at where
// the operator actually ran it
ctx.invoke_cwd = process.cwd();

// npm's two answers to a peer conflict
ctx.force = args.flags.force === true;
ctx.legacy_peer_deps = args.flags.legacy_peer_deps === true;

// npm's --os/--cpu/--libc: prepare optional native packages for another
// platform. An empty value is "not given" (npm accepts null for these)
function target_value(v) {
    if (v === undefined || v === null)
        return undefined;
    v = String(v).trim();
    return v.length ? v : undefined;
}

ctx.target_os = target_value(args.flags.os);
ctx.target_cpu = target_value(args.flags.cpu);
ctx.target_libc = target_value(args.flags.libc);

// the package cache: where it lives and how it may be used. `--cache-clean`
// needs nothing else, so it is answered before the project is looked at
ctx.cache_dir = target_value(args.flags.cache);
ctx.cache_disabled = args.flags.no_cache === true;
ctx.cache_offline = args.flags.offline === true;
ctx.cache_prefer_online = args.flags.prefer_online === true;

// the platform a lifecycle script has to build for, when the install is preparing
// a tree for another one. Decided once here and exported from
// `lifecycle.setup_script_env()`; `cross` is what the failure hint keys on
ctx.script_target = (ctx.target_os || ctx.target_cpu || ctx.target_libc) ? (function () {
    const env = target.target_env();
    const local_libc = target.current_libc(process.platform);
    const platform = env.os === 'linux' && env.libc === 'musl' ? 'alpine' : env.os;

    return {
        os: env.os,
        cpu: env.cpu,
        libc: env.libc,
        platform: platform,
        cross: env.os !== process.platform || env.cpu !== process.arch ||
            (env.libc !== undefined && local_libc !== undefined && env.libc !== local_libc),
        machine: process.platform + '/' + process.arch + (local_libc ? '/' + local_libc : ''),
        target: platform + '/' + env.cpu + (env.libc ? '/' + env.libc : ''),
    };
})() : null;

// the precedence has always been --save > --save-dev > --target
if (args.flags.save) {
    need_add_newpkg_to_pkgjson = true;
} else if (args.flags.save_dev) {
    need_add_newpkg_to_pkgjson = DEVDEPENDENCIES;
} else if (args.flags.target !== undefined) {
    const installTarget = args.flags.target;
    if (!installTarget) throw new Error('[install] no path specified');
    if (!path.isAbsolute(installTarget)) {
        process.chdir(path.join(process.cwd(), installTarget));
    } else {
        process.chdir(installTarget);
    }
    pkgjson_path_specified = true;
} else {
    ctx.depk = DEPENDENCIES;
}

// `--cache-clean` needs nothing but the cache directory: emptying it has to work
// from anywhere, including a directory that is not a project. It runs after
// `--target` has been applied, so the `.npmrc` it reads is the right one
if (args.flags.cache_clean) {
    const npmrc = lockfile.read_npmrc(process.cwd());

    install_cache.configure({
        dir: ctx.cache_dir,
        npm_cache: npmrc.cache || process.env.npm_config_cache || null,
    });

    install_cache.clean();
    console.log('[cache] ' + install_cache.root() + ' cleaned');
    process.exit(0);
}

// an install in a directory with no package.json used to invent a project, install
// nothing and report success — a `cd` to the wrong place in a script looked like it
// worked. npm refuses (`ENOENT`). Everything this installer can do is described by
// the manifest: what to install, which workspace members exist, what the lockfile has
// to agree with. Installing a *package* is the exception, because that is the one
// command whose purpose is to create the project
if (!fs.exists(path.join(process.cwd(), 'package.json')) &&
    !args.positionals[0] && args.flags.target === undefined) {
    console.error(`[install] no package.json in ${process.cwd()}`);
    console.error('  run it in a project, or name a package to install: `fibjs --install <pkg>`');
    process.exit(1);
}

// the root snapshot is the project as it is on the disk; `ctx.rootsnap` is how a
// module reads it without the entry script having to pass it down
const rootsnap = ctx.rootsnap = resolve.get_root_snapshot();

// a workspace member whose package.json could not be read is a hole in what the
// project describes: the install stops here, before anything is resolved or written,
// rather than continuing against a tree that is missing a member
workspaces.throw_workspace_failures();

// where the copies on disk came from, before anything is installed or removed: an
// install that describes a tree it found can only know the version from the
// directory, and this is the note npm leaves for exactly that question
install_util.read_hidden_sources();

if (!pkgjson_path_specified) {
    // when specified new_pkgname, install it only
    ctx.new_pkgname = args.positionals[0];
}

// the registry and the credentials to fetch from: `.npmrc` first (npm's own way of
// configuring both), then the `registry` field of package.json, then the default
ctx.npmrc = lockfile.read_npmrc(process.cwd());
ctx.registry = ctx.npmrc.registry ? install_util.normalize_registry_origin(ctx.npmrc.registry) : rootsnap.registry;
ctx.tls = download.tls_options(ctx.npmrc);
ctx.client = ctx.tls ? new http.Client(ctx.tls) : null;

// the package cache: the key is the lockfile integrity, so an entry is exactly
// the bytes npm would have fetched. `--dry-run` may read but never writes
install_cache.configure({
    dir: ctx.cache_dir,
    npm_cache: ctx.npmrc.cache || process.env.npm_config_cache || null,
    enabled: !ctx.cache_disabled,
    offline: ctx.cache_offline,
    prefer_online: ctx.cache_prefer_online,
    readonly: args.flags.dry_run === true,
});

// what to install and what to leave out (npm's `omit` / `include`, NODE_ENV). The
// frozen and lock-first paths filter by it too, so it is decided before them
ctx.omit = cli.resolve_omit(args.flags, process.env);
ctx.install_dev = !ctx.omit.dev;

// `--update` refreshes what the ranges allow (npm's `update`): the whole project, or
// the package that was named (and what that one needs). The named package is not an
// install of its own: the tree stays whole and the lockfile is written
ctx.update = args.flags.update
    ? { all: !ctx.new_pkgname, name: ctx.new_pkgname, matched: false }
    : null;

if (ctx.update)
    ctx.new_pkgname = null;

if (args.flags.frozen && ctx.update)
    cli.arg_error('[install] --update and --ci contradict each other: --ci installs what the lockfile says');

// the lockfile, unless the caller asked to ignore it
const lock = args.flags.no_package_lock ? null : lockfile.read_lockfile(process.cwd());

if (lock && !lockfile.supported_version(lock.lockfileVersion)) {
    console.error(`[install] ${lock.filename}: lockfileVersion ${lock.lockfileVersion} is not supported`);
    process.exit(1);
}

// frozen install: the lockfile decides everything, nothing is resolved
if (args.flags.frozen) {
    if (ctx.new_pkgname)
        cli.arg_error('[install] --ci installs what the lockfile says: it takes no package argument');

    // npm refuses to install where there is no package.json, and emptying
    // node_modules of a directory that is not a project would be rude
    if (!fs.exists(path.join(process.cwd(), 'package.json'))) {
        console.error(`[install] --ci needs a package.json in ${process.cwd()}`);
        process.exit(1);
    }

    // npm forces `packageLock: true` for its `ci`; saying so is more useful than
    // ignoring the flag
    if (args.flags.no_package_lock)
        cli.arg_error('[install] --no-package-lock cannot be combined with --ci');

    if (!lock) {
        console.error('[install] --ci needs a package-lock.json or npm-shrinkwrap.json');
        console.error('  run `fibjs --install` once to create one');
        process.exit(1);
    }

    const sync = check_project_sync(rootsnap, lock);

    sync.warnings.forEach(w => console.warn(`[install] ${describe_sync_error(w)}`));

    if (!sync.ok) {
        print_sync_errors(lock, sync);
        process.exit(1);
    }

    install_log(`[install] ${lock.filename} is in sync (lockfileVersion ${lock.lockfileVersion})`);

    // npm ci refuses a lockfile whose peers cannot be met — before it touches the
    // disk, and `--legacy-peer-deps` is how npm is told to install it anyway
    report_unmet_peers(lock, !args.flags.no_strict_peer);

    // what the lockfile asks for is worked out *before* node_modules is emptied: an
    // entry that cannot be installed — no version, no digest to check the tarball
    // against — is a property of the file, not of the network, and finding it half
    // way through the downloads is how a frozen install left a project with neither
    // its old tree nor a new one. It is also what `--dry-run` has to answer: a check
    // that reports a clean file while the install of that same file refuses it is a
    // check nobody can trust
    const work = plan_lock_install(lock, {
        registry: ctx.registry,
        strict_integrity: !args.flags.no_strict_integrity,
        omit: ctx.omit,
    });

    if (work.refused.length) {
        report_refused_entries(work.refused);
        process.exit(1);
    }

    // `npm ci` installs what the file says, extra entries and all — an entry the
    // manifest no longer declares still lands, and `npm install` is the command that
    // prunes it. The tree is still built here so that the two paths answer the same
    // questions, but a surplus entry is not a reason to refuse the file
    const frozen_ideal = ideal_tree(lock);

    if (ctx.verbose && frozen_ideal.dropped.length)
        install_log(`[install] ${frozen_ideal.dropped.length} ` +
            `entr${frozen_ideal.dropped.length === 1 ? 'y' : 'ies'} ${lock.filename} describes ` +
            'but package.json does not declare: installing them anyway, like `npm ci`');

    if (args.flags.dry_run) {
        install_log('[install] --dry-run: nothing was written');
        process.exit(0);
    }

    // the root's preinstall runs before the tree is touched, and a failure stops here
    if (target.scripts_will_run())
        lifecycle.run_root_preinstall();

    // the check passed, so this is where node_modules may be emptied (npm ci does
    // the same, and a failed check never touches the disk)
    clear_node_modules(process.cwd());

    // the members are links at the root, recreated after the directory was emptied
    workspaces.link_workspace_packages(rootsnap);

    apply_lock_plan(work, lock);

    // the note npm keeps for the tree it installed. `npm ci` writes it too, and
    // without it the next install has no source for anything it finds on disk
    write_hidden_lock(process.cwd(), entries_on_disk(process.cwd(), hidden_tree_entries(lock, work)));

    if (target.scripts_will_run()) {
        install_log('\nrun lifecycle scripts...');
        run_lock_lifecycle_scripts(lock, process.cwd());
        lifecycle.report_script_failures();
    }

    install_log('\n[install] frozen install complete');
    lifecycle.report_cache_stats();
    process.exit(0);
}

// lock-first: a lockfile that already covers package.json is installed as it is.
// The shape stays npm's, nothing is resolved and nothing is rewritten — unless
// `--update` was asked for, which is the opposite of that
if (lock && !ctx.new_pkgname && !args.flags.update) {
    const sync = check_project_sync(rootsnap, lock);

    sync.warnings.forEach(w => console.warn(`[install] ${describe_sync_error(w)}`));

    if (sync.ok) {
        install_log(`[install] ${lock.filename} covers package.json (lockfileVersion ${lock.lockfileVersion})`);

        // the tree this installs is the one the lockfile describes, so the answer is
        // the same as the frozen install's: say it rather than install it in silence
        report_unmet_peers(lock, false);

        // the lock-first path decides nothing about *what* to install — the file is the
        // plan — and it is exactly where a divergence between the two tree models would
        // go unnoticed, because nothing here compares them
        resolve.shadow_check(rootsnap);

        if (args.flags.lockfile_only || args.flags.dry_run) {
            // the file is already the plan; the entries it leaves without a source are
            // still a hole, and this is the last chance to say so — or to fill them
            if (!args.flags.dry_run) {
                drop_superseded_entries(lock);
                fill_lock_sources(lock);
                persist_lock(lock);
            }

            install_log('[install] the lockfile is already what package.json asks for, nothing to write');
            process.exit(0);
        }

        // preinstall before anything is installed, like npm
        if (target.scripts_will_run())
            lifecycle.run_root_preinstall();

        // npm's reify order: what is not wanted leaves the disk *before* what is
        // wanted is put there. Taking a stale link away first is also what keeps a
        // member that was deleted or renamed from colliding with the path its
        // replacement is about to take (a link whose target is gone is not visible to
        // `fs.exists`, which is how a `mkdir` came to fail with EEXIST)
        const pruned = prune_lock_and_disk(lockfile.to_path_map(lock), lock);

        // the members are links at the root; the lockfile describes them too, this
        // only saves the install from creating what is already there
        workspaces.link_workspace_packages(rootsnap);

        const result = install_from_lock(lock, {
            registry: ctx.registry,
            strict_integrity: false,
            incremental: true,
            omit: ctx.omit,
        });

        if (target.scripts_will_run()) {
            install_log('\nrun lifecycle scripts...');
            run_lock_lifecycle_scripts(lock, process.cwd(), result.installed);
            lifecycle.report_script_failures();
        }

        sync_lock_flags(lock, result.packages, result.graph);
        drop_superseded_entries(lock);
        fill_lock_sources(lock);
        persist_lock(lock);

        // the note npm keeps inside node_modules: what was installed and where each
        // copy came from. npm rewrites it after every install; removing it left a later
        // `--update` unable to tell a republished tarball from the one it already had
        // (see `same_unpacked_copy`), and next to a file npm writes it looked like the
        // tree had been tampered with
        write_hidden_lock(process.cwd(), entries_on_disk(process.cwd(), hidden_tree_entries(lock, result)));
        lifecycle.report_cache_stats();
        process.exit(0);
    }

    install_log(`[install] ${lock.filename} does not cover package.json: resolving, then updating it`);
}

// process_new_pkgname
(() => {
    const new_pkginstall_typeinfo = helpers_pkg.parse_pkg_installname(ctx.new_pkgname || '');
    const dep_type = need_add_newpkg_to_pkgjson === DEVDEPENDENCIES ? 'dev_dep_vs' : 'dep_vs';

    switch (new_pkginstall_typeinfo.type) {
        case 'git':
            if (new_pkginstall_typeinfo.from_http)
                ctx.new_pkgname = `${new_pkginstall_typeinfo.git_path}#${new_pkginstall_typeinfo.git_reference}`;

            if (ctx.new_pkgname && rootsnap[dep_type][ctx.new_pkgname] === undefined)
                rootsnap[dep_type][ctx.new_pkgname] = '*';
            break
        case 'local':
            const localPkgPath = path.join(new_pkginstall_typeinfo.local_path, 'package.json');
            if (!fs.exists(localPkgPath))
                throw new Error(`[local] package.json not found at ${new_pkginstall_typeinfo.local_path}`);

            const localPkg = JSON.parse(fs.readTextFile(localPkgPath));
            const pkgName = localPkg.name || path.basename(new_pkginstall_typeinfo.local_path);

            rootsnap.node_modules[pkgName] = {
                version: localPkg.version || '0.0.0',
                dep_vs: util.extend({}, localPkg.dependencies),
                dev_dep_vs: util.extend({}, localPkg.devDependencies),
                opt_dep_vs: util.extend({}, localPkg.optionalDependencies),
                peer_dep_vs: install_util.read_peer_dep_vs(localPkg),
                bin: localPkg.bin,
                parent: rootsnap,
                local_package: true,
                local_path: new_pkginstall_typeinfo.local_path,
                pkg_install_typeinfo: new_pkginstall_typeinfo,
                new_module: true,
                node_modules: install_util.read_module(new_pkginstall_typeinfo.local_path, rootsnap.node_modules[pkgName])
            };

            // create symlink for local package
            workspaces.create_local_symlinks(process.cwd(), [{
                name: pkgName,
                srcPath: new_pkginstall_typeinfo.local_path
            }]);

            // mark as symlinked to prevent duplicate creation
            rootsnap.node_modules[pkgName]._symlinked = true;

            // use the package name as the dep key (not the CLI path), and remember
            // the pair: `update_pkgjson` needs the name to find the version, and the
            // path is what gets recorded as the spec
            if (ctx.new_pkgname) {
                resolve.name_maps_installation2pkg[ctx.new_pkgname] = pkgName;
                rootsnap[dep_type][pkgName] = '*';
            }
            break
        case 'registry':
            if (new_pkginstall_typeinfo.registry_semver) {
                rootsnap[dep_type][new_pkginstall_typeinfo.package_name] = new_pkginstall_typeinfo.registry_semver

                ctx.new_pkgname = new_pkginstall_typeinfo.registry_pkg_path
            }

            if (ctx.new_pkgname && rootsnap[dep_type][ctx.new_pkgname] === undefined) rootsnap[dep_type][ctx.new_pkgname] = '*';
            break
    }

    if (ctx.new_pkgname) {
        // a local package is registered under its own name, not under the path the
        // caller typed: the name map is what tells the two apart
        const narrowed = resolve.name_maps_installation2pkg[ctx.new_pkgname] || ctx.new_pkgname;

        // `--update <pkg>` refreshes that package inside the whole project (npm's
        // `update` reifies everything), so the tree is not narrowed for it
        if (!ctx.update)
            rootsnap[dep_type] = { [narrowed]: rootsnap[dep_type][narrowed] };
    }
})();

// the tree the lockfile describes is where resolving starts from: a version it pins
// is kept while it satisfies the spec, so that gaining a dependency does not upgrade
// everything else (npm does the same; only `--update` asks for the newest the ranges
// allow). With no node_modules to read, the lockfile is the only record of what the
// project resolved to
ctx.lock_packages = lock ? lockfile.to_path_map(lock) : null;

// The dev subtree is always resolved — a lockfile describes the whole graph (N14)
// and one without the dev entries cannot be used by `npm ci` — while whether those
// packages land on disk is `ctx.omit`'s business.
//
resolve.walkthrough_deps(rootsnap, true);

// A tree whose peer edges nothing satisfies is one npm refuses, and it refuses before
// writing anything
resolve.assert_peers_satisfied(ctx.peer_conflicts);

// Before anything is hoisted: a copy a dependent nested only because the shared one
// was older goes into that place when every dependent still accepts it. npm arrives at
// this shape by placement rather than by moving anything, so doing it here — on the
// maps the walk produced, before `move_up` reshapes them — is the same decision taken
// at the last moment it can still be taken (see `promote_nested_copies`)
resolve.promote_nested_copies(rootsnap);

resolve.move_up(rootsnap);

// the counts, not the lines: a big project skips a hundred of these, and one line
// each is what made a healthy install look like a wall of errors
if (ctx.platform_skips)
    install_log(`[install] ${ctx.platform_skips} packages are for another platform: skipped`);

if (ctx.platform_warns)
    console.warn(`[install] ${ctx.platform_warns} required packages are for another platform and may not work`);

// hoisting can take a package away from the copy it was resolved against: the edge is
// checked from where it ended up, and a copy is nested when nothing above can serve it
resolve.ensure_declared_deps_visible(rootsnap);

resolve.mark_reachability(rootsnap);

resolve.shadow_check(rootsnap);

// a name that was never asked for is a silent no-op otherwise
if (ctx.update && !ctx.update.all && !ctx.update.matched)
    console.warn(`[install] --update: '${ctx.update.name}' is not a dependency of this project, nothing was refreshed`);

if (args.flags.lockfile_only) {
    write_back_lockfile(lock, rootsnap);
    install_log('[install] --lockfile-only: the lockfile is written, nothing is installed');

    const written = lockfile.read_lockfile(process.cwd());

    if (written)
        report_unmet_peers(written, false);

    process.exit(0);
}

if (args.flags.dry_run) {
    const built = build_lockfile(lock, rootsnap);

    install_log(built
        ? `[install] --dry-run: would write ${path.basename(built.file)}` +
        ` (${Object.keys(built.lock.packages).length - 1} packages)`
        : '[install] --dry-run: nothing to write');
    process.exit(0);
}

// preinstall before anything is installed, like npm
if (target.scripts_will_run())
    lifecycle.run_root_preinstall();

// the workspace members are links at the root, and they have to exist before the
// tree is written (the snapshot carries them; this is what makes them resolvable)
workspaces.link_workspace_packages(rootsnap);

download.generate_mv_paths(rootsnap, process.cwd());
download_module();

// the copies the packages ship inside themselves are on disk now: the tree learns
// about them before it is written out (npm describes them with `inBundle`), and the
// marking is done again so that an entry the parent reaches through an optional edge
// is not written as one every machine needs
read_bundled_copies(rootsnap, process.cwd());
resolve.mark_reachability(rootsnap);

// what the project declares no longer reaches has to leave the disk, or the tree only
// grows and a removed dependency keeps resolving. This is the same judgement the
// lock-first path applies — one tree, one diff — so a dependency removed from
// package.json cannot come back from a lockfile entry in one path and not the other.
//
// Not for an install of a single package: that one resolves — and installs — only the
// package it was asked for, so the tree it builds is not the whole project and pruning
// against it would take away everything else
if (!ctx.new_pkgname)
    remove_what_the_tree_lacks(prune_ideal(rootsnap));

// create symlinks for local packages found during dependency walking
(function create_local_package_symlinks(level_info, base_path) {
    for (let k in level_info.node_modules) {
        const mod = level_info.node_modules[k];

        // a dependency `omit` leaves out is not installed, and a link is an install
        // like any other
        if (install_util.omitted_by(mod))
            continue;

        if (mod.new_module && mod.local_package && !mod._symlinked) {
            workspaces.create_local_symlinks(base_path, [{
                name: k,
                srcPath: mod.local_path || mod.pkg_install_typeinfo.local_path
            }]);
            mod._symlinked = true;
        }
        create_local_package_symlinks(mod, path.join(base_path, 'node_modules', k));
    }
})(rootsnap, process.cwd());

// the lockfile this install describes. npm writes it while it reifies (before the
// scripts), and never with `--no-save`. An install of a single package is the other
// exception: it resolves — and therefore installs — only that package, so the tree
// it builds is not the whole project and a lockfile written from it would be missing
// everything else (npm re-resolves the whole project here instead)
if (!args.flags.no_package_lock && !ctx.new_pkgname) {
    write_back_lockfile(lock, rootsnap);

    // what one run leaves has to be what the lockfile it just wrote describes: a
    // path whose copy on disk is not that version is put in place now, instead of
    // being left to the next install (or to `--ci`) to repair
    converge_with_lockfile(process.cwd());

    const written = lockfile.read_lockfile(process.cwd());

    if (written)
        report_unmet_peers(written, false);
} else if (ctx.new_pkgname && !args.flags.no_package_lock) {
    console.warn('[install] the lockfile was left alone: run `fibjs --install` to bring it back in sync');
}

// the note npm keeps inside node_modules: what is installed there and where each copy
// came from. npm writes it after an install whether or not a lockfile was asked for,
// and the next install (and `--update`'s `same_unpacked_copy`) reads it to tell where
// a copy it finds came from. It is written last, because it is a claim about the disk
write_hidden_lock(process.cwd(), entries_on_disk(process.cwd(), tree_to_path_map(rootsnap, process.cwd())));

// run lifecycle scripts (unless --ignore-scripts)
if (target.scripts_will_run()) {
    install_log('\nrun lifecycle scripts...');
    lifecycle.run_lifecycle_scripts(rootsnap, process.cwd(), true);
    lifecycle.report_script_failures();
}

dump_snap();
update_pkgjson(rootsnap);
lifecycle.report_cache_stats();
