'use strict';

/**
 * lifecycle - the scripts a package runs while it is installed: the npm
 * compatible environment they get, what a failure means (fatal, optional, or
 * downgraded), the rollback of an optional package whose script failed, and the
 * order the tree runs them in.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const util = require('util');
const child_process = require('child_process');

const lockfile = require('internal/helpers/lockfile');
const install_cache = require('internal/helpers/install-cache');

const { ctx, install_log, progress_prefix } = require('internal/install/context');
const install_util = require('internal/install/util');
const target = require('internal/install/target');

// ---------------------- LIFECYCLE SCRIPTS :start ------------------------- //

/**
 * @description flatten an object to npm_package_* env vars (e.g., {scripts:{install:"x"}} → npm_package_scripts_install)
 */
function flatten_package_env(prefix, obj) {
    var env = {};
    for (var k in obj) {
        var val = obj[k];
        var key = prefix + '_' + k.replace(/[^a-zA-Z0-9_]/g, '_');
        if (typeof val === 'object' && val !== null && !Array.isArray(val))
            env = util.extend(env, flatten_package_env(key, val));
        else
            env[key] = String(val);
    }
    return env;
}

/**
 * @description the cache directory npm itself would use, named for the scripts
 *              that read `npm_config_cache`. The installer's own package cache
 *              resolves its root separately (see `install_cache`)
 */
function npm_cache_dir() {
    if (ctx.npmrc && ctx.npmrc.cache)
        return ctx.npmrc.cache;

    if (process.env.npm_config_cache)
        return process.env.npm_config_cache;

    return path.join(os.homedir(), '.npm');
}

/**
 * @description one line about the package cache, under `--verbose` only
 */
function report_cache_stats() {
    if (!ctx.verbose)
        return;

    const s = install_cache.stats();

    if (!s.hits && !s.misses)
        return;

    install_log('[cache] ' + s.hits + (s.hits === 1 ? ' hit' : ' hits') +
        ', ' + s.misses + (s.misses === 1 ? ' miss' : ' misses'));
}

/**
 * @description set up npm-compatible environment variables for a lifecycle script
 */
function setup_script_env(pkgjson, pkg_path, event) {
    var env = util.extend({}, process.env);

    // npm_package_* variables
    var pkg_env = flatten_package_env('npm_package', pkgjson);
    util.extend(env, pkg_env);

    // npm_lifecycle_* variables
    env.npm_lifecycle_event = event;
    env.npm_lifecycle_script = pkgjson.scripts && pkgjson.scripts[event] || '';

    // npm_config_registry
    if (!env.npm_config_registry)
        env.npm_config_registry = 'https://registry.npmjs.org/';

    // npm puts `node_modules/.bin` and the directory of the runtime that runs the
    // scripts in front of PATH, so that a script can call the very runtime which
    // installs it (`fibjs` in a script works without a global installation).
    // `env` is a plain copy of process.env here, and Windows spells the variable
    // `Path`: update the spelling which is actually present, a second `PATH` next
    // to it would leave the child with an unpredictable search path.
    var path_key = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH';
    var path_sep = process.platform === 'win32' ? ';' : ':';
    var bin_path = path.join(pkg_path, 'node_modules', '.bin');
    var exec_path = path.dirname(process.execPath);

    env[path_key] = bin_path + path_sep + exec_path + path_sep + (env[path_key] || '');

    // a cross-target install: the platform-sensitive toolchains a script may run
    // have to agree with what the installer itself would fetch. npm exports its
    // own names (`--os`/`--cpu`/`--libc`), node-pre-gyp reads `target_*`,
    // prebuild-install reads the plain `platform`/`arch`/`libc` — all of them
    // are the same target here
    if (ctx.script_target) {
        const target = ctx.script_target;

        env.npm_config_os = target.os;
        env.npm_config_cpu = target.cpu;
        if (target.libc) env.npm_config_libc = target.libc;

        env.npm_config_target_platform = target.platform;
        env.npm_config_target_arch = target.cpu;
        if (target.libc) env.npm_config_target_libc = target.libc;

        env.npm_config_platform = target.platform;
        env.npm_config_arch = target.cpu;
    }

    // npm's own variables: a postinstall that looks for the project it belongs to
    // (`npm_package_json`, `npm_config_local_prefix`), the runtime that runs it,
    // or the cache it should use cannot tell from the runner's environment alone.
    //
    // `INIT_CWD` is the one npm answers that the installer cannot: the script
    // runner sets it to the child's own working directory
    // (`sandbox/SandBox_run.cpp`), which is the package root here, and overwrites
    // whatever env this passes. The value is set anyway so that a runner which
    // starts honoring an existing value needs no second change here
    env.INIT_CWD = ctx.invoke_cwd || process.cwd();
    env.npm_package_json = path.join(pkg_path, 'package.json');
    env.npm_node_execpath = process.execPath;
    env.npm_config_local_prefix = process.cwd();
    env.npm_config_user_agent = 'fibjs/' + (process.versions.fibjs || process.version) +
        ' node/' + process.version + ' ' + process.platform + ' ' + process.arch;

    // the installer is embedded in the runtime: there is no entry script to name,
    // and a script that asks npm for one gets nothing rather than a made-up path
    if (typeof process.argv[1] === 'string' && fs.exists(process.argv[1]))
        env.npm_execpath = path.resolve(process.argv[1]);

    env.npm_config_cache = npm_cache_dir();

    // the proxy settings a script may need; the ones the environment already
    // carries are kept, the `.npmrc` values fill in the rest
    if (ctx.npmrc) {
        if (!env.npm_config_proxy && ctx.npmrc.proxy)
            env.npm_config_proxy = ctx.npmrc.proxy;
        if (!env.npm_config_https_proxy && ctx.npmrc.https_proxy)
            env.npm_config_https_proxy = ctx.npmrc.https_proxy;
        if (!env.npm_config_noproxy && ctx.npmrc.noproxy)
            env.npm_config_noproxy = ctx.npmrc.noproxy;
    }

    return env;
}

/**
 * @description is a failing lifecycle script allowed to stop the install? npm
 *              fails for everything that is not optional; `--no-strict-scripts`
 *              is the escape hatch, and the environment variable pins the strict
 *              behavior for a CI that cannot rely on the flag being passed
 */
function strict_scripts() {
    if (process.env.FIBJS_STRICT_SCRIPTS)
        return true;

    return ctx.strict_scripts !== false;
}

/**
 * @description a node whose script may fail without failing the install: only an
 *              optional dependency, and never the root. A tree node carries
 *              `optional_only` / `dev_optional` (the names the snapshot uses), a
 *              lockfile entry carries npm's `optional` / `devOptional`
 */
function is_optional_node(info) {
    if (!info)
        return false;

    return info.optional_only === true || info.optional === true ||
        info.dev_optional === true || info.devOptional === true;
}

/**
 * @description what a `spawnSync` result says went wrong, as the words for the
 *              message (null when it did not fail). fibjs reports a spawn
 *              failure with `status: 0` and an `error`, and a signal death with
 *              `status: 0` and a `signal`, so the status alone cannot tell a
 *              failure from a success
 */
function script_failure_of(result) {
    if (result.error)
        return 'could not run (' + result.error.message + ')';

    if (result.signal)
        return 'was terminated by ' + result.signal;

    if (result.status !== 0 && result.status !== null && result.status !== undefined)
        return 'exited with code ' + result.status;

    return null;
}

function script_failures() {
    return ctx.script_failures || (ctx.script_failures = { optional: [], downgraded: [] });
}

/**
 * @description remember a script failure that did not stop the install. The
 *              summary is printed once the lifecycle phase is over: a line per
 *              failing script while the install is still running is easy to lose
 *              in a wall of package output
 */
function script_failed(label, message, stderr, optional) {
    console.warn(message);

    if (stderr) {
        String(stderr).trim().split(/\r?\n/).slice(-20)
            .forEach(line => console.warn('  ' + line));
    }

    if (optional)
        script_failures().optional.push(label);
    else
        script_failures().downgraded.push(label);
}

/**
 * @description the failures the install survived, by kind. Called after each
 *              lifecycle phase (the walk itself is recursive, so the count
 *              cannot be printed from inside it)
 */
function report_script_failures() {
    rollback_optional_failures();

    const failures = ctx.script_failures;

    if (!failures)
        return;

    if (failures.optional.length)
        console.warn('[install] ' + failures.optional.length + ' optional package(s) had a failed lifecycle script: ' +
            failures.optional.join(', '));

    if (failures.downgraded.length)
        console.warn('[install] ' + failures.downgraded.length + ' package script failure(s) downgraded by --no-strict-scripts: ' +
            failures.downgraded.join(', '));

    ctx.script_failures = null;
}

/**
 * @description remember an optional package that has to leave the tree. The
 *              removal happens once the lifecycle phase is over: the hidden
 *              lockfile was written before the scripts, and an entry that no
 *              longer describes the disk has to be taken out of it in the same
 *              pass
 */
function queue_optional_rollback(pkg_path, pkgjson, pkg_info) {
    if (!ctx.optional_rollbacks)
        ctx.optional_rollbacks = [];

    ctx.optional_rollbacks.push({
        dir: pkg_path,
        name: (pkgjson && pkgjson.name) || (pkg_info && pkg_info.name) || path.basename(pkg_path),
        bin: (pkgjson && pkgjson.bin) || (pkg_info && pkg_info.bin),
    });
}

/**
 * @description take the links one package owns out of `node_modules/.bin`. A
 *              link is only removed when it points into that package: two
 *              packages may ship a bin of the same name, and the one that is
 *              still installed keeps its link
 */
function remove_bin_links(pkg_path, name, bin) {
    if (!bin)
        return;

    const base = install_util.package_base_dir(pkg_path, name);
    const names = typeof bin === 'string' ? [path.basename(bin)] : Object.keys(bin);
    let real = pkg_path;

    try {
        real = fs.realpath(pkg_path);
    } catch (e) {
        // a package that is gone already needs no link handling either
    }

    names.forEach(b => {
        [b, b + '.cmd', b + '.ps1'].forEach(file => {
            const link = path.join(base, '.bin', file);

            try {
                if (!fs.exists(link))
                    return;

                const st = fs.lstat(link);

                if (st.isSymbolicLink()) {
                    const target = fs.realpath(link);

                    if (target === real || target.indexOf(real + path.sep) === 0)
                        fs.unlink(link);
                } else {
                    // the shim the installer writes on Windows names the package
                    // it runs: one that names another package is left alone
                    const text = fs.readTextFile(link);

                    if (text.indexOf(path.basename(pkg_path)) > -1)
                        fs.unlink(link);
                }
            } catch (e) {
                // a link that is already gone, or one this user cannot remove
            }
        });
    });
}

/**
 * @description an optional dependency that could not be built is not left
 *              behind half installed: npm rolls the node back out of the tree,
 *              and so does this. The lockfile itself is not touched (see D2)
 */
function rollback_optional_failures() {
    const pending = ctx.optional_rollbacks;

    if (!pending || !pending.length)
        return;

    ctx.optional_rollbacks = null;

    const removed = [];

    pending.forEach(item => {
        remove_bin_links(item.dir, item.name, item.bin);

        try {
            // a link is unlinked, never walked: its target is the source of a
            // `file:` dependency and not the installer's to delete
            if (fs.lstat(item.dir).isSymbolicLink())
                fs.unlink(item.dir);
            else
                install_util.rmdir_recursive(item.dir);

            removed.push(path.relative(process.cwd(), item.dir).replace(/\\/g, '/'));
        } catch (e) {
            console.warn('[lifecycle] could not remove ' + item.dir + ' (' + e.message + ')');
        }
    });

    if (removed.length)
        lockfile.drop_hidden_lock_entries(process.cwd(), removed);
}

/**
 * @description run lifecycle scripts for a single module
 * @param skip events not to run (the root's `preinstall` has already run before the
 *             install started, see `run_root_preinstall()`)
 * @param progress_pct install progress percentage for the line prefix
 */
function run_module_scripts(pkg_path, pkg_info, is_root, skip, progress_pct) {
    var pkgjson;
    try {
        pkgjson = JSON.parse(fs.readTextFile(path.join(pkg_path, 'package.json')));
    } catch (e) {
        console.warn('[lifecycle] ' + path.join(pkg_path, 'package.json') +
            ' is unreadable (' + e.message + '); its scripts were skipped');
        return;
    }

    var scripts = pkgjson.scripts || {};

    // build lifecycle event list. npm runs `preinstall` for every dependency it
    // installs, and a link (a workspace member or a `file:` package) is built like
    // a project of its own: `prepare` runs for it as well, before install and
    // postinstall (arborist/rebuild.js queues preinstall/install/postinstall for
    // dependency nodes and preinstall/prepare/install/postinstall for link nodes)
    var is_link = pkg_info && (pkg_info.workspace_package === true ||
        pkg_info.local_package === true || pkg_info.link === true);

    var events;
    if (is_root)
        events = ['preinstall', 'install', 'postinstall', 'prepublish', 'preprepare', 'prepare', 'postprepare'];
    else if (is_link)
        events = ['preinstall', 'prepare', 'install', 'postinstall'];
    else
        events = ['preinstall', 'install', 'postinstall'];

    if (skip)
        events = events.filter(e => skip.indexOf(e) < 0);

    for (var i = 0; i < events.length; i++) {
        var event = events[i];
        var script = scripts[event];
        if (!script) continue;

        const label = (pkgjson.name || '') + '@' + (pkgjson.version || '');

        install_log((progress_prefix(progress_pct) || '  ') + event + ' ' + label);

        var env = setup_script_env(pkgjson, pkg_path, event);

        var result;

        try {
            result = child_process.spawnSync(process.execPath, [event], {
                cwd: pkg_path,
                env: env,
                stdio: 'pipe'
            });
        } catch (e) {
            result = { error: e, stdout: null, stderr: null, status: null };
        }

        const failure = script_failure_of(result);
        const stdout_text = result.stdout ? String(result.stdout).trim() : '';
        const stderr_text = result.stderr ? String(result.stderr).trim() : '';

        // keep the default output quiet for successful dependency scripts; the
        // failure paths below report stderr, and --verbose shows everything
        if (stdout_text && (is_root || ctx.verbose || failure))
            install_log('  stdout:', stdout_text);
        if (stderr_text && (is_root || ctx.verbose))
            install_log('  stderr:', stderr_text);

        if (failure) {
            const message = '[lifecycle] ' + label + ': ' + event + ' ' + failure;
            const optional = !is_root && is_optional_node(pkg_info);

            // npm answers in one of two ways: an optional dependency that cannot
            // be built is left out of the tree and the install goes on; anything
            // else stops the install. `--no-strict-scripts` downgrades the second
            // case to the first, without the removal
            if (optional) {
                script_failed(label, message, result.stderr, true);
                queue_optional_rollback(pkg_path, pkgjson, pkg_info);
                break;
            }

            if (!strict_scripts()) {
                script_failed(label, message, result.stderr, false);
            } else {
                console.error(message);

                if (result.stderr) {
                    String(result.stderr).trim().split(/\r?\n/).slice(-20)
                        .forEach(line => console.error('  ' + line));
                }

                if (ctx.script_target && ctx.script_target.cross) {
                    console.error('[lifecycle] this is a cross-target install (' + ctx.script_target.machine +
                        ' -> ' + ctx.script_target.target + '); a script');
                    console.error('[lifecycle] that compiles for the host cannot work here. Use --ignore-scripts if its');
                    console.error('[lifecycle] output is not needed, or run the install on the target platform.');
                }

                // optional packages an earlier script already failed on leave the
                // tree too: a failed install reports one reason, not two
                rollback_optional_failures();

                console.error('[install] the install stopped at a failed lifecycle script; nothing after it was run');
                process.exit(1);
            }
        }
    }

    // binding.gyp default check
    if (!scripts.install && !scripts.preinstall) {
        if (fs.exists(path.join(pkg_path, 'binding.gyp'))) {
            install_log('  [warn] ' + (pkgjson.name || '') + ': binding.gyp found but no install script; node-gyp rebuild not yet supported');
        }
    }
}

/**
 * @description the root's `preinstall` runs *before* anything is installed, and a
 *              failure stops the install right there — npm does the same for both
 *              `install` and `ci` (a script that prepares the tree must not run
 *              after the tree has been built)
 */
function run_root_preinstall() {
    const pj = path.join(process.cwd(), 'package.json');

    if (!fs.exists(pj))
        return;

    let pkgjson;
    try {
        pkgjson = JSON.parse(fs.readTextFile(pj));
    } catch (e) {
        return;
    }

    if (!pkgjson.scripts || !pkgjson.scripts.preinstall)
        return;

    install_log('  preinstall ' + (pkgjson.name || '') + '@' + (pkgjson.version || ''));

    const res = child_process.spawnSync(process.execPath, ['preinstall'], {
        cwd: process.cwd(),
        env: setup_script_env(pkgjson, process.cwd(), 'preinstall'),
        stdio: 'pipe',
    });

    if (res.status !== 0) {
        const stdout_text = res.stdout ? String(res.stdout).trim() : '';
        const stderr_text = res.stderr ? String(res.stderr).trim() : '';

        console.error('[lifecycle] ' + (pkgjson.name || '') + ': preinstall exited with code ' + res.status);
        if (stdout_text)
            install_log('  stdout:', stdout_text);
        if (stderr_text)
            install_log('  stderr:', stderr_text);
        console.error('[install] nothing was installed');
        process.exit(1);
    }
}

/**
 * @description collect the modules whose lifecycle scripts have to run, in
 *              topological order (children first)
 */
function collect_lifecycle_nodes(level_info, base_path, is_root, out) {
    // process children first (deep-first)
    for (var k in level_info.node_modules) {
        var child = level_info.node_modules[k];
        var child_path = path.join(base_path, 'node_modules', k);

        // a dependency `omit` leaves out is not on disk: there is nothing to run
        // (the lockfile describes it, the install does not have it)
        if (install_util.omitted_by(child))
            continue;

        // an optional package for another platform was never unpacked either: the
        // lockfile keeps it in the tree, the disk does not have it
        if (child.platform_mismatch)
            continue;

        collect_lifecycle_nodes(child, child_path, false, out);
    }

    // process current module. A node `--update` resolved back to the version that
    // was already unpacked is not new work: its scripts have run before, and what
    // they produced (a prebuilt addon, a downloaded toolchain) is still on the disk
    if (level_info.new_module && !level_info.reuse_disk)
        out.push({ level_info: level_info, base_path: base_path, is_root: is_root });
}

/**
 * @description recursively run lifecycle scripts in topological order (children first)
 */
function run_lifecycle_scripts(level_info, base_path, is_root) {
    const nodes = [];

    collect_lifecycle_nodes(level_info, base_path, is_root, nodes);

    const total = nodes.length;
    let done = 0;

    nodes.forEach(n => {
        const progress_pct = n.is_root ? 100 : (done / total) * 100;

        run_module_scripts(n.base_path, n.level_info, n.is_root,
            n.is_root ? ['preinstall'] : null, progress_pct);

        done++;
    });
}

/**
 * @description run one lifecycle phase and report what failed in it: the phase
 *              itself and the summary. Nothing runs when the install skips the
 *              scripts (`--ignore-scripts`), and the summary is printed once,
 *              however many phases there were
 * @param run the phase (the tree's scripts, the lockfile's entries, ...)
 * @returns whether the phase ran
 */
function run_phase(run) {
    if (!target.scripts_will_run())
        return false;

    run();
    report_script_failures();

    return true;
}

// ---------------------- LIFECYCLE SCRIPTS :end ------------------------- //
exports.report_cache_stats = report_cache_stats;
exports.setup_script_env = setup_script_env;
exports.report_script_failures = report_script_failures;
exports.run_module_scripts = run_module_scripts;
exports.run_root_preinstall = run_root_preinstall;
exports.run_lifecycle_scripts = run_lifecycle_scripts;
exports.run_phase = run_phase;
