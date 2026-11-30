'use strict';

const util = require('util');
const fs = require('fs');
const path = require('path');
const http = require('http');

const helpers_pkg = require('internal/helpers/package');
const lockfile = require('internal/helpers/lockfile');
const install_cache = require('internal/helpers/install-cache');

const { ctx, install_log } = require('internal/install/context');
const cli = require('internal/install/cli');
const download = require('internal/install/download');
const frozen = require('internal/install/frozen');
const lifecycle = require('internal/install/lifecycle');
const lockwrite = require('internal/install/lockwrite');
const registry = require('internal/install/registry');
const resolve = require('internal/install/resolve');
const target = require('internal/install/target');
const install_util = require('internal/install/util');
const workspaces = require('internal/install/workspaces');

const DEPENDENCIES = 'dependencies';
const DEVDEPENDENCIES = 'devDependencies';
const OPTDEPENDENCIES = 'optionalDependencies';
const DEP_KEY_TUPLE = [DEPENDENCIES, DEVDEPENDENCIES];

http.setGlobalProxyFromEnv();

/**
 * @description print the snapshot as a tree (the shape the install ended with)
 */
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

// how much of a sync failure to print (see frozen.print_sync_errors)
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
ctx.registry = ctx.npmrc.registry ? registry.normalize_registry_origin(ctx.npmrc.registry) : rootsnap.registry;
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

    const sync = frozen.check_project_sync(rootsnap, lock);

    sync.warnings.forEach(w => console.warn(`[install] ${frozen.describe_sync_error(w)}`));

    if (!sync.ok) {
        frozen.print_sync_errors(lock, sync);
        process.exit(1);
    }

    install_log(`[install] ${lock.filename} is in sync (lockfileVersion ${lock.lockfileVersion})`);

    // npm ci refuses a lockfile whose peers cannot be met — before it touches the
    // disk, and `--legacy-peer-deps` is how npm is told to install it anyway
    lockwrite.report_unmet_peers(lock, !args.flags.no_strict_peer);

    // what the lockfile asks for is worked out *before* node_modules is emptied: an
    // entry that cannot be installed — no version, no digest to check the tarball
    // against — is a property of the file, not of the network, and finding it half
    // way through the downloads is how a frozen install left a project with neither
    // its old tree nor a new one. It is also what `--dry-run` has to answer: a check
    // that reports a clean file while the install of that same file refuses it is a
    // check nobody can trust
    const work = frozen.plan_lock_install(lock, {
        registry: ctx.registry,
        strict_integrity: !args.flags.no_strict_integrity,
        omit: ctx.omit,
    });

    if (work.refused.length) {
        frozen.report_refused_entries(work.refused);
        process.exit(1);
    }

    // `npm ci` installs what the file says, extra entries and all — an entry the
    // manifest no longer declares still lands, and `npm install` is the command that
    // prunes it. The tree is still built here so that the two paths answer the same
    // questions, but a surplus entry is not a reason to refuse the file
    const frozen_ideal = lockwrite.ideal_tree(lock);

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
    frozen.clear_node_modules(process.cwd());

    // the members are links at the root, recreated after the directory was emptied
    workspaces.link_workspace_packages(rootsnap);

    frozen.apply_lock_plan(work, lock);

    // the note npm keeps for the tree it installed. `npm ci` writes it too, and
    // without it the next install has no source for anything it finds on disk
    frozen.write_hidden_lock(process.cwd(), frozen.entries_on_disk(process.cwd(), frozen.hidden_tree_entries(lock, work)));

    if (target.scripts_will_run()) {
        install_log('\nrun lifecycle scripts...');
        frozen.run_lock_lifecycle_scripts(lock, process.cwd());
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
    const sync = frozen.check_project_sync(rootsnap, lock);

    sync.warnings.forEach(w => console.warn(`[install] ${frozen.describe_sync_error(w)}`));

    if (sync.ok) {
        install_log(`[install] ${lock.filename} covers package.json (lockfileVersion ${lock.lockfileVersion})`);

        // the tree this installs is the one the lockfile describes, so the answer is
        // the same as the frozen install's: say it rather than install it in silence
        lockwrite.report_unmet_peers(lock, false);

        // the lock-first path decides nothing about *what* to install — the file is the
        // plan — and it is exactly where a divergence between the two tree models would
        // go unnoticed, because nothing here compares them
        resolve.shadow_check(rootsnap);

        if (args.flags.lockfile_only || args.flags.dry_run) {
            // the file is already the plan; the entries it leaves without a source are
            // still a hole, and this is the last chance to say so — or to fill them
            if (!args.flags.dry_run) {
                lockwrite.drop_superseded_entries(lock);
                lockwrite.fill_lock_sources(lock);
                lockwrite.persist_lock(lock);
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
        const pruned = lockwrite.prune_lock_and_disk(lockfile.to_path_map(lock), lock);

        // the members are links at the root; the lockfile describes them too, this
        // only saves the install from creating what is already there
        workspaces.link_workspace_packages(rootsnap);

        const result = frozen.install_from_lock(lock, {
            registry: ctx.registry,
            strict_integrity: false,
            incremental: true,
            omit: ctx.omit,
        });

        if (target.scripts_will_run()) {
            install_log('\nrun lifecycle scripts...');
            frozen.run_lock_lifecycle_scripts(lock, process.cwd(), result.installed);
            lifecycle.report_script_failures();
        }

        lockwrite.sync_lock_flags(lock, result.packages, result.graph);
        lockwrite.drop_superseded_entries(lock);
        lockwrite.fill_lock_sources(lock);
        lockwrite.persist_lock(lock);

        // the note npm keeps inside node_modules: what was installed and where each
        // copy came from. npm rewrites it after every install; removing it left a later
        // `--update` unable to tell a republished tarball from the one it already had
        // (see `same_unpacked_copy`), and next to a file npm writes it looked like the
        // tree had been tampered with
        frozen.write_hidden_lock(process.cwd(), frozen.entries_on_disk(process.cwd(), frozen.hidden_tree_entries(lock, result)));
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
    lockwrite.write_back_lockfile(lock, rootsnap);
    install_log('[install] --lockfile-only: the lockfile is written, nothing is installed');

    const written = lockfile.read_lockfile(process.cwd());

    if (written)
        lockwrite.report_unmet_peers(written, false);

    process.exit(0);
}

if (args.flags.dry_run) {
    const built = lockwrite.build_lockfile(lock, rootsnap);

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
download.download_module();

// the copies the packages ship inside themselves are on disk now: the tree learns
// about them before it is written out (npm describes them with `inBundle`), and the
// marking is done again so that an entry the parent reaches through an optional edge
// is not written as one every machine needs
frozen.read_bundled_copies(rootsnap, process.cwd());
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
    lockwrite.remove_what_the_tree_lacks(lockwrite.prune_ideal(rootsnap));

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
    lockwrite.write_back_lockfile(lock, rootsnap);

    // what one run leaves has to be what the lockfile it just wrote describes: a
    // path whose copy on disk is not that version is put in place now, instead of
    // being left to the next install (or to `--ci`) to repair
    lockwrite.converge_with_lockfile(process.cwd());

    const written = lockfile.read_lockfile(process.cwd());

    if (written)
        lockwrite.report_unmet_peers(written, false);
} else if (ctx.new_pkgname && !args.flags.no_package_lock) {
    console.warn('[install] the lockfile was left alone: run `fibjs --install` to bring it back in sync');
}

// the note npm keeps inside node_modules: what is installed there and where each copy
// came from. npm writes it after an install whether or not a lockfile was asked for,
// and the next install (and `--update`'s `same_unpacked_copy`) reads it to tell where
// a copy it finds came from. It is written last, because it is a claim about the disk
frozen.write_hidden_lock(process.cwd(), frozen.entries_on_disk(process.cwd(), lockwrite.tree_to_path_map(rootsnap, process.cwd())));

// run lifecycle scripts (unless --ignore-scripts)
if (target.scripts_will_run()) {
    install_log('\nrun lifecycle scripts...');
    lifecycle.run_lifecycle_scripts(rootsnap, process.cwd(), true);
    lifecycle.report_script_failures();
}

dump_snap();
update_pkgjson(rootsnap);
lifecycle.report_cache_stats();
