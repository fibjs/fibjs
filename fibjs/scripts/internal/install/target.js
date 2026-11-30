'use strict';

/**
 * target - what this install is targeted at: the os/cpu/libc optional
 * dependencies are matched against, and whether the lifecycle scripts run.
 * prebuilt_target_opts() lives here so the addon downloader and the script
 * environment cannot drift apart.
 */

const fs = require('fs');
const util = require('util');
const tree = require('internal/helpers/tree');

const { ctx } = require('internal/install/context');
const install_util = require('internal/install/util');

/**
 * @description the libc family this machine runs, the way npm answers it
 *              (`npm-install-checks/lib/current-env.js`): only Linux is asked, musl
 *              is recognised by its loader, and anything else is glibc. `undefined`
 *              means "not knowable here", which is different from glibc: an entry
 *              that requires a libc at all cannot be satisfied by a machine whose
 *              libc is unknown
 */
function current_libc(os) {
    if (os === undefined)
        os = process.platform;

    if (os !== 'linux')
        return undefined;

    // fibjs reports the musl build of its own runtime
    if (process.versions.musl)
        return 'musl';

    // `/usr/bin/ldd` is a glibc program; on musl it is a shell script that names the
    // loader it belongs to
    try {
        if (fs.exists('/usr/bin/ldd'))
            return fs.readTextFile('/usr/bin/ldd').indexOf('musl') > -1 ? 'musl' : 'glibc';
    } catch (e) {
        // unreadable: fall through to the loader files
    }

    // a musl system has a loader under `/lib/ld-musl-*.so.1` and no ld.so.cache
    try {
        if (fs.exists('/lib'))
            return fs.readdir('/lib').some(n => n.indexOf('ld-musl-') === 0) ? 'musl' : 'glibc';
    } catch (e) {
        return undefined;
    }

    return undefined;
}

/**
 * @description one `os` / `cpu` / `libc` list, decided the way npm decides it
 *              (`checkList` in `npm-install-checks`): a negated entry that matches
 *              fails the whole list, a list of nothing but negated entries passes if
 *              none of them matched, and a list with positive entries needs one of
 *              them to match. `any` is everything
 * @param value what this machine is, or undefined when it is not knowable
 */
function check_list(value, list) {
    if (typeof list === 'string')
        list = [list];

    if (list.length === 1 && list[0] === 'any')
        return true;

    let negated = 0;
    let matched = false;

    for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        const negate = String(entry).charAt(0) === '!';
        const test = negate ? String(entry).slice(1) : String(entry);

        if (negate) {
            negated++;
            if (value === test)
                return false;
        } else if (value === test) {
            matched = true;
        }
    }

    return matched || negated === list.length;
}

/**
 * @description the os/cpu/libc optional dependencies are matched against. npm's
 *              `--os`, `--cpu` and `--libc` override the machine, which is how a
 *              tree is prepared for another platform (the native optional packages
 *              of @gpuix/native, esbuild, sharp, ...). A missing --libc is "not
 *              knowable" on a host that is not Linux, exactly like npm; an explicit
 *              --libc is used for any target, also exactly like npm
 */
function target_env() {
    const os = ctx.target_os || process.platform;
    const libc = ctx.target_libc !== undefined ? ctx.target_libc : current_libc(os);

    return { os: os, cpu: ctx.target_cpu || process.arch, libc: libc };
}

/**
 * @description the os/cpu/libc a prebuilt addon is asked for, as the options
 *              `versioning.evaluate()` takes. linux+musl is `alpine` on the
 *              hosting side (node-pre-gyp's name for it), and the mapping lives
 *              here so that the downloader and the script environment cannot
 *              drift apart
 */
function prebuilt_target_opts(extra) {
    const env = target_env();

    return util.extend({
        target_platform: env.os === 'linux' && env.libc === 'musl' ? 'alpine' : env.os,
        target_libc: env.libc,
        target_arch: env.cpu,
    }, extra || {});
}

/**
 * @description whether the lifecycle scripts of this install run at all. The
 *              installer only supplies a prebuilt addon when they do not: the
 *              package's own script is the source whenever it runs (npm's
 *              behavior), which is also what keeps the two from overwriting
 *              each other's artifact
 */
function scripts_will_run() {
    return !ctx.ignore_scripts && !process.env.FIBJS_IGNORE_SCRIPTS;
}

/**
 * @description does the installer have to fetch the prebuilt addon? Only when
 *              the package's own script will not: a package without an install
 *              script, or an install that skips the scripts
 */
function installer_supplies_binary(manifest) {
    return !scripts_will_run() || !tree.has_install_script(manifest);
}
/**
 * @description the registry a package is fetched from: a scope registry when
 *              `.npmrc` has one, the configured registry otherwise
 */
function registry_for_package(name) {
    if (ctx.npmrc && name && name.charAt(0) === '@') {
        const slash = name.indexOf('/');
        const scope = slash > 0 ? name.slice(0, slash) : name;

        if (ctx.npmrc.scoped[scope])
            return install_util.normalize_registry_origin(ctx.npmrc.scoped[scope]);
    }

    return ctx.registry || ctx.rootsnap.registry;
}

exports.current_libc = current_libc;
exports.check_list = check_list;
exports.target_env = target_env;
exports.prebuilt_target_opts = prebuilt_target_opts;
exports.scripts_will_run = scripts_will_run;
exports.installer_supplies_binary = installer_supplies_binary;
exports.registry_for_package = registry_for_package;
