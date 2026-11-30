'use strict';

/**
 * workspaces - workspace discovery and the links that make the members
 * resolvable from the root: the globs `workspaces` accepts, the name rules npm
 * enforces on a member, and link-or-copy for a `file:` dependency.
 */

const fs = require('fs');
const path = require('path');

const util = require('util');

const { ctx, install_log } = require('internal/install/context');
const install_util = require('internal/install/util');

// ---------------------- WORKSPACES UTILS :start ------------------------- //
/**
 * @description the name of a directory the package inside it did not name, the way
 *              npm works it out (`@npmcli/name-from-folder`): the directory's own
 *              name, prefixed with the scope directory it sits in — `packages/beta`
 *              is `beta`, `packages/@s/beta` is `@s/beta`
 */
function name_from_folder(dir) {
    const base = path.basename(dir);
    const parent = path.basename(path.dirname(dir));

    return parent.charAt(0) === '@' ? `${parent}/${base}` : base;
}

/**
 * @description the workspace patterns split into the ones that select and the ones
 *              that exclude, the way npm does it (`appendNegatedPatterns` in
 *              `@npmcli/map-workspaces`): a leading `!` negates, `!!` negates the
 *              negation (so it selects), and a selecting pattern that *matches* an
 *              exclusion cancels it — `['packages/**', '!packages/b/**',
 *              'packages/b/a']` excludes nothing, because the third pattern overrides
 *              the second for the path it names. Position matters, so the list is read
 *              in order
 * @returns { patterns, negated } — both without their `!` markers
 */
function split_workspace_patterns(workspaces_config) {
    const patterns = [];
    const negated = [];

    workspaces_config.forEach(raw => {
        let pattern = String(raw);
        const excl = pattern.match(/^!+/);

        if (excl) {
            pattern = pattern.slice(excl[0].length);

            // an odd number of `!` excludes, an even one does not
            if (excl[0].length % 2 === 1) {
                negated.push(strip_dot_slash(pattern));
                return;
            }
        }

        pattern = strip_dot_slash(pattern);

        // a selecting pattern cancels the exclusions it matches: the last pattern that
        // names a path wins, and that is what makes the list order meaningful
        for (let i = negated.length - 1; i >= 0; i--) {
            if (glob_match(pattern, negated[i]))
                negated.splice(i, 1);
        }

        patterns.push(pattern);
    });

    return { patterns: patterns, negated: negated };
}

/**
 * @description a workspace pattern the way npm normalises it: no leading `./`
 */
function strip_dot_slash(pattern) {
    return pattern.replace(/^\.?\/+/, '');
}

/**
 * @description does a path match a workspace pattern, with the subset of glob the
 *              `workspaces` field actually uses: `*` (one segment), `**` (any number
 *              of them) and `?` (one character). npm matches with `minimatch`; this is
 *              the part of it a workspace list can express
 * @param pathname `/`-separated, relative to the project
 */
function glob_match(pathname, pattern) {
    const re = glob_to_regex(pattern);

    return re ? re.test(pathname) : false;
}

/**
 * @description compile a workspace pattern to a regular expression
 */
function glob_to_regex(pattern) {
    const p = strip_dot_slash(String(pattern)).replace(/\\/g, '/').replace(/\/+$/, '');

    if (!p)
        return null;

    let out = '';
    let i = 0;

    while (i < p.length) {
        const ch = p.charAt(i);

        if (ch === '*') {
            if (p.charAt(i + 1) === '*') {
                // `**` spans separators; `**/` also matches zero segments
                if (p.charAt(i + 2) === '/') {
                    out += '(?:.*/)?';
                    i += 3;
                } else {
                    out += '.*';
                    i += 2;
                }
                continue;
            }

            out += '[^/]*';
            i++;
            continue;
        }

        if (ch === '?') {
            out += '[^/]';
            i++;
            continue;
        }

        out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
        i++;
    }

    try {
        return new RegExp('^' + out + '$');
    } catch (e) {
        return null;
    }
}

/**
 * @description is that a name a tree can hold, judged the way npm judges a member's
 *              manifest? This is `@npmcli/package-json`'s `normalize.js`, which is
 *              what npm actually runs over a workspace member — not
 *              `validate-npm-package-name`, which is stricter and would refuse names
 *              npm accepts (`-dash` falls back to a tag spec there and passes). The
 *              rule is:
 *
 *                - it does not start with `.`
 *                - it is either a scoped name (`@scope/pkg`, two halves, each
 *                  url-friendly) or a plain one (url-friendly, and none of `/@\s+%:`)
 *                - it is not `node_modules` / `favicon.ico`
 *
 *              Case, length and the characters `~'!()*` are not checked, because npm
 *              does not check them here either.
 *
 *              There is a second gate, and it is the one that catches `_name`: npm
 *              turns a member into an edge with `npa.resolve(name, 'file:…')`, and
 *              `npa` runs `validate-npm-package-name` on the name it was handed. A
 *              leading `_` fails there and nowhere else (`-dash` does not, because it
 *              is read as a tag spec instead), so the two rules are applied together
 * @returns null when the name is usable, the reason otherwise
 */
function package_name_error(name) {
    if (typeof name !== 'string' || !name)
        return 'the "name" field is empty';

    if (name.charAt(0) === '.')
        return 'the name cannot start with a period';

    // `npa`'s gate
    if (name.charAt(0) === '_')
        return 'the name cannot start with an underscore';

    if (!is_valid_scoped_name(name) && !is_correctly_encoded_name(name))
        return 'the name has to be URL-friendly: no spaces, and only one "/" after "@scope"';

    const lower = name.toLowerCase();

    if (lower === 'node_modules' || lower === 'favicon.ico')
        return `${lower} is not a valid package name`;

    return null;
}

/**
 * @description `@scope/pkg`, exactly two halves, both url-friendly
 */
function is_valid_scoped_name(name) {
    if (name.charAt(0) !== '@')
        return false;

    const rest = name.slice(1).split('/');

    if (rest.length !== 2)
        return false;

    return !!rest[0] && !!rest[1] &&
        rest[0] === encodeURIComponent(rest[0]) &&
        rest[1] === encodeURIComponent(rest[1]);
}

/**
 * @description a plain name that survives a url unchanged, with none of `/@\s+%:`
 */
function is_correctly_encoded_name(name) {
    return !/[/@\s+%:]/.test(name) && name === encodeURIComponent(name);
}

/**
 * @description refuse a workspace member whose name cannot be installed. A link at
 *              such a name is a directory nothing can require (`node_modules/@t10/has
 *              space`), and nothing said so: the link was created, the lockfile
 *              described it, and `--ci` was just as happy. npm refuses the project
 *              and names the member
 */
function assert_installable_workspace_names(workspace_packages) {
    const bad = [];

    workspace_packages.forEach(w => {
        const why = package_name_error(w.name);

        if (why)
            bad.push({ name: w.name, path: w.path, why: why });
    });

    if (!bad.length)
        return;

    bad.forEach(b => {
        console.error(`Invalid name: ${JSON.stringify(b.name)} (${b.path}): ${b.why}`);
    });

    console.error('  a workspace member is installed as a link under node_modules, and the');
    console.error('  name has to be one a require() can spell: fix its "name" field');
    process.exit(1);
}

/**
 * @description find all workspace packages based on workspaces config. A member that
 *              declares no name is named after its directory, which is what npm does
 *              (`getPackageName`): skipping it made the two halves of the installer
 *              disagree — the resolver never knew the package existed, while the tree
 *              on disk held it as a directory called `beta`, and a dependency on that
 *              name then went to the registry
 */
function find_workspace_packages(root_path, workspaces_config) {
    if (!workspaces_config)
        return [];

    // npm reads the field two ways: an array of patterns, or an object with a
    // `packages` array (`@npmcli/map-workspaces`). Anything else is refused with
    // `EWORKSPACESCONFIG` — and treating it as "no workspaces" is the worst of the
    // answers, because a project that meant to declare members installs none of them
    // and says nothing. A single member written as a string (`"workspaces":
    // "packages/*"`) is the mistake people actually make
    const declaration = Array.isArray(workspaces_config.packages)
        ? workspaces_config.packages
        : workspaces_config;

    if (!Array.isArray(declaration)) {
        console.error('[install] EWORKSPACESCONFIG: workspaces config expects an Array');
        console.error(`    package.json declares \`"workspaces": ${JSON.stringify(workspaces_config)}\``);
        console.error('    write it as an array of patterns, e.g. `"workspaces": ["packages/*"]`');
        process.exit(1);
    }

    // The container being an array is not the whole check: each element has to be a
    // p attern string. `String(123)` produced the pattern `"123"`, which matches no
    // directory, so `"workspaces": [123]` installed no members and said nothing —
    // the same failure as the string form, one level in
    const not_string = declaration.find(p => typeof p !== 'string');

    if (not_string !== undefined) {
        console.error('[install] EWORKSPACESCONFIG: workspaces config expects an Array of strings');
        console.error(`    package.json declares \`"workspaces": ${JSON.stringify(workspaces_config)}\``);
        console.error(`    element ${declaration.indexOf(not_string)} is ` +
            `${install_util.describe_json_value(not_string)}, not a pattern`);
        process.exit(1);
    }

    const workspace_packages = [];
    const split = split_workspace_patterns(declaration);

    // a bare `!pattern` list selects nothing, and npm says so by installing nothing
    if (!split.patterns.length)
        return workspace_packages;

    split.patterns.forEach(pattern => {
        const glob_pattern = path.join(root_path, pattern, 'package.json');

        try {
            const matched_files = fs.glob(glob_pattern);

            matched_files.forEach(pkg_json_path => {
                try {
                    const pkg_dir = path.dirname(pkg_json_path);
                    const relative = path.relative(root_path, pkg_dir).replace(/\\/g, '/');

                    // an exclusion is about the directory, which is why it is decided
                    // here and not by leaving the pattern out of the glob: `!x` and
                    // `x` name the same path, only the sense differs
                    if (split.negated.some(n => glob_match(relative, n)))
                        return;

                    const pkg_info = JSON.parse(fs.readTextFile(pkg_json_path));

                    // `42`, `"hello"`, `null` and `[]` all parse, and none of them is
                    // a manifest. Reading one as "a member with no name" invented the
                    // name from the directory and linked that — `require('bad')` then
                    // failed with MODULE_NOT_FOUND, and the bad entry went into the
                    // lockfile. The root manifest already refuses this; a member is the
                    // same question and gets the same answer
                    if (pkg_info === null || typeof pkg_info !== 'object' || Array.isArray(pkg_info)) {
                        const err = new Error(`the file contains ${install_util.describe_json_value(pkg_info)}, ` +
                            'not a package manifest');

                        err.code = 'EJSONPARSE';
                        throw err;
                    }

                    // its dependency fields are read the same way the root's are, and
                    // they have to be maps for the same reason. A throw here is
                    // collected with the unreadable members, so one run names them all
                    ctx.collect_manifest_errors = true;

                    try {
                        install_util.assert_dep_fields(pkg_info, pkg_json_path);
                    } finally {
                        ctx.collect_manifest_errors = false;
                    }

                    // a directory two patterns both name is one member, not two: npm
                    // keys members by path, so `packages/*` and `packages/core` naming
                    // the same directory is not a duplicate
                    if (workspace_packages.some(w => w.path === pkg_dir))
                        return;

                    workspace_packages.push({
                        name: pkg_info.name || name_from_folder(pkg_dir),
                        // npm writes `undefined` for a member without a version — the
                        // entry then carries no version at all, and a reader has to tell
                        // that apart from a member at 1.0.0
                        version: pkg_info.version,
                        path: pkg_dir,
                        // `relative_path` is a *lockfile* path, not a platform path: it
                        // is used as a key into the lockfile's path table (`packages/
                        // member`) and compared against link targets written the same
                        // way, so it always uses `/`. On Windows `path.relative` answers
                        // `packages\member`, which matched no lockfile entry at all --
                        // `graph_flags` then never saw the member's devDependencies and
                        // `--omit=dev` kept them on the disk. `path` (absolute, native)
                        // is what the filesystem calls use.
                        relative_path: path.relative(root_path, pkg_dir).replace(/\\/g, '/'),
                        package_json: pkg_info
                    });
                } catch (e) {
                    report_workspace_error(pkg_json_path, e);
                }
            });
        } catch (e) {
            console.warn(`[workspaces] Failed to glob pattern ${pattern}:`, e.message);
        }
    });

    // two members with one name is a project that cannot be installed the way it is
    // written: the link at `node_modules/<name>` can only point at one of them, and
    // whichever directory happened to be read last won. Nothing said so — the loser's
    // copy simply vanished, and a lockfile that describes a single entry made the
    // next `--ci` just as happy. npm refuses the whole project (`EDUPLICATEWORKSPACE`)
    // and names both paths, which is the only answer that does not depend on the order
    // the directories come back in
    assert_unique_workspace_names(workspace_packages);
    assert_installable_workspace_names(workspace_packages);

    return workspace_packages;
}

/**
 * @description a workspace member whose package.json cannot be read — or reads as
 *              something that is not a manifest (`42`, `null`, an array) — is a member
 *              the project has and the installer cannot describe: its dependencies would
 *              be resolved from nothing and its link would point at a directory the
 *              tree knows no name for. npm stops (`EJSONPARSE`); this collects the
 *              failures and refuses the install once the whole list has been read, so
 *              every broken member is named in one run rather than one run per file.
 *
 *              It used to be a `console.warn` per occurrence and the install went on:
 *              `--install` exited 0 with the member silently skipped, so `fibjs
 *              --install && npm test` carried on against a tree that was not what the
 *              project describes. The same member is read by several passes (the root
 *              snapshot, the sync check, the lockfile write back), which is also why
 *              one broken file printed its warning three times
 */
function report_workspace_error(pkg_json_path, error) {
    const failures = ctx.workspace_failures || (ctx.workspace_failures = []);

    if (failures.some(f => f.path === pkg_json_path))
        return;

    failures.push({ path: pkg_json_path, error: error });
}

/**
 * @description end the run when a workspace member's package.json could not be read
 */
function throw_workspace_failures() {
    const failures = ctx.workspace_failures;

    if (!failures || !failures.length)
        return;

    console.error(`[install] ${failures.length} workspace member${failures.length === 1 ? '' : 's'} ` +
        'cannot be used:');

    failures.forEach(f => {
        console.error(`  ${f.path}`);
        console.error(`    ${String(f.error && f.error.message || f.error).split('\n')[0]}`);
    });

    console.error('  a member the installer cannot read is a member it cannot install');
    console.error('  fix the file above and run `fibjs --install` again');
    process.exit(1);
}

/**
 * @description refuse a project with two workspace members of the same name, in npm's
 *              words (`@npmcli/map-workspaces`). A link can only point at one
 *              directory, so one of the two packages is installed and the other is
 *              dropped — silently, and only on some machines, because it is the
 *              directory order that decides which one
 */
function assert_unique_workspace_names(workspace_packages) {
    const by_name = {};

    workspace_packages.forEach(w => {
        (by_name[w.name] = by_name[w.name] || []).push(w.path);
    });

    const clashes = Object.keys(by_name).filter(name => by_name[name].length > 1);

    if (!clashes.length)
        return;

    const lines = ['must not have multiple workspaces with the same name'];

    clashes.forEach(name => {
        lines.push(`package '${name}' has conflicts in the following paths:`);
        // npm prints every path it saw, and does not sort them: the order is the
        // order they were found in
        by_name[name].forEach(p => lines.push('    ' + p));
    });

    console.error(lines.join('\n'));
    console.error('  a workspace member is installed as a link, so only one directory can');
    console.error('  answer to a name: give the members distinct "name" fields');
    process.exit(1);
}

/**
 * @description copy a directory tree; links inside the package are not followed
 */
function copy_dir(src_path, dest_path) {
    fs.mkdir(dest_path, { recursive: true });

    fs.readdir(src_path).forEach(name => {
        const src = path.join(src_path, name);
        const dest = path.join(dest_path, name);
        const stats = fs.lstat(src);

        // the source package does not own the target of a link, it is not followed
        if (stats.isSymbolicLink())
            return;

        if (stats.isDirectory())
            copy_dir(src, dest);
        else
            fs.copyFile(src, dest);
    });
}

/**
 * @description install a local package directory into node_modules, as a link to
 *              the source directory when the filesystem can host one. Some
 *              filesystems cannot: a mapped network drive, a VM shared folder or
 *              a FAT/exFAT volume on Windows refuses reparse points. There the
 *              package is copied instead, which installs a snapshot of the source
 *              directory rather than a live link to it.
 *
 *              The link is written as a *relative* path, which is what npm writes and
 *              what makes the tree portable: an absolute one survives neither a
 *              renamed project directory nor a copy of it. Moved, the absolute target
 *              is simply gone; copied, it still resolves — to the *original*
 *              directory, so every edit in the copy is invisible and nothing says so
 */
function link_or_copy_dir(src_path, dest_path) {
    var link_error = null;

    try {
        // A Windows junction is a reparse point whose target is stored absolute, and
        // libuv refuses a relative one outright (`UV_EINVAL` — "Not supporting
        // relative paths"). npm passes the relative form and looks portable because
        // Node's `fs.symlink` resolves it before the junction is written; libuv does
        // not, so the platform that needs the absolute path is the platform that
        // also needs the junction
        if (process.platform === 'win32')
            fs.symlink(src_path, dest_path, 'junction');
        else
            fs.symlink(path.relative(path.dirname(dest_path), src_path), dest_path);

        install_log('link:', src_path, '→', dest_path);
        return;
    } catch (e) {
        link_error = e;
    }

    console.warn(`[install] cannot link ${dest_path} to ${src_path}: ${link_error.message}\n` +
        '  hint: this filesystem cannot host a directory link - a mapped network drive, a VM\n' +
        '  shared folder or a FAT/exFAT volume on Windows refuses reparse points\n' +
        '  installing a copy instead: it is a snapshot of the source directory, not a live link');

    copy_dir(src_path, dest_path);
    install_log('copy:', src_path, '→', dest_path);
}

// packages already installed into node_modules by this run, see create_local_symlinks
const installed_paths = {};

/**
 * @description does that link already point at the package it should, *and* in the
 *              portable form? The two are different questions: an absolute target an
 *              older install wrote resolves to the same directory as long as the
 *              project has not moved, and it is still the wrong link — renaming the
 *              project breaks it, and copying the project makes it read the original
 *              directory. A link is left alone only when it is relative and resolves
 *              where it should
 */
function link_target_ok(link_path, target_path) {
    let current;

    try {
        current = fs.readlink(link_path);
    } catch (e) {
        return false;
    }

    // a Windows junction carries an absolute target and cannot carry anything else
    if (path.isAbsolute(current))
        return process.platform === 'win32' && same_path(link_path, current, target_path);

    try {
        return fs.realpath(link_path) === fs.realpath(target_path);
    } catch (e) {
        return false;
    }
}

/**
 * @description do two paths name the same place, once symlinks are resolved
 */
function same_path(link_path, current, target_path) {
    try {
        return fs.realpath(path.resolve(path.dirname(link_path), current)) === fs.realpath(target_path);
    } catch (e) {
        return false;
    }
}

/**
 * @description create symlinks for local/workspace packages
 * @param {string} root_path - root project path
 * @param {Array<{name: string, srcPath: string}>} packages - packages to symlink
 */
function create_local_symlinks(root_path, packages) {
    const node_modules_path = path.join(root_path, 'node_modules');

    // ensure node_modules directory exists
    if (!fs.exists(node_modules_path)) {
        fs.mkdir(node_modules_path, { recursive: true });
    }

    packages.forEach(pkg => {
        const link_path = path.join(node_modules_path, pkg.name);
        const target_path = pkg.srcPath;

        try {
            // a package is reachable from more than one place in the snapshot (the
            // requested one and the dependency it resolves to), it is installed once
            if (installed_paths[link_path]) {
                return;
            }

            // For scoped packages, ensure parent directory exists
            const link_dir = path.dirname(link_path);
            if (!fs.exists(link_dir)) {
                fs.mkdir(link_dir, { recursive: true });
            }

            // remove existing symlink or directory
            if (fs.exists(link_path)) {
                const stats = fs.lstat(link_path);
                if (stats.isSymbolicLink()) {
                    // a link that already points where it should is left alone: an
                    // install over a healthy tree must not churn its node_modules.
                    // It has to be checked by where it *resolves*, so that a tree an
                    // older install wrote with an absolute target (which breaks when
                    // the project is renamed, and silently reads the original
                    // directory when the project is copied) is put right here
                    if (link_target_ok(link_path, target_path)) {
                        installed_paths[link_path] = true;
                        return;
                    }

                    fs.unlink(link_path);
                } else if (stats.isDirectory()) {
                    // don't remove if it's a real directory with installed packages
                    console.warn(`[install] Skipping ${pkg.name}: directory already exists` +
                        ` (remove it to install ${target_path} again)`);
                    return;
                }
            }

            link_or_copy_dir(target_path, link_path);
            installed_paths[link_path] = true;

            // a local package's binaries are linked like any other package's: the
            // lockfile does not describe them for a link, its package.json does
            try {
                const local_pj = path.join(target_path, 'package.json');

                if (fs.exists(local_pj))
                    install_util.link_bins(pkg.name, JSON.parse(fs.readTextFile(local_pj)).bin, [node_modules_path]);
            } catch (e) {
                console.log(e);
            }
        } catch (e) {
            console.warn(`[install] Failed to install ${pkg.name}:`, e.stack || e.message);
        }
    });
}

/**
 * @description create symlinks for workspace packages (delegates to create_local_symlinks)
 */
function create_workspace_symlinks(root_path, workspace_packages) {
    create_local_symlinks(root_path, workspace_packages.map(pkg => ({
        name: pkg.name,
        srcPath: path.resolve(root_path, pkg.relative_path)
    })));
}

/**
 * @description materialize the workspace members at the root. It happens once the
 *              lockfile has been accepted, because it writes to node_modules: a check
 *              that fails has to leave the disk alone (`npm ci` validates before it
 *              removes anything, and the same promise is in the plan §4.5)
 */
function link_workspace_packages(rootsnap) {
    if (!rootsnap.workspaces)
        return;

    const workspace_packages = find_workspace_packages(process.cwd(), rootsnap.workspaces);

    if (workspace_packages.length > 0)
        create_workspace_symlinks(process.cwd(), workspace_packages);
}

/**
 * @description add workspace packages to module snapshot
 */
function add_workspace_packages_to_snapshot(rootsnap, workspace_packages) {
    workspace_packages.forEach(pkg => {
        // add workspace package to node_modules snapshot
        rootsnap.node_modules[pkg.name] = {
            name: pkg.name,
            version: pkg.version,
            dep_vs: util.extend({}, pkg.package_json.dependencies),
            dev_dep_vs: util.extend({}, pkg.package_json.devDependencies),
            opt_dep_vs: util.extend({}, pkg.package_json.optionalDependencies),
            peer_dep_vs: install_util.read_peer_dep_vs(pkg.package_json),
            // the manifest itself: the lockfile entry of a link target is this
            // manifest projected (`lockfile.project_manifest`), the way npm derives
            // it, so a member's dependencies reach the file instead of being left to
            // the two fields this used to write
            manifest: pkg.package_json,
            parent: rootsnap,
            workspace_package: true,
            workspace_path: pkg.path,
            new_module: true  // Mark as new module so dependencies will be processed
        };

        // read nested node_modules if any
        rootsnap.node_modules[pkg.name].node_modules = install_util.read_module(pkg.path, rootsnap.node_modules[pkg.name]);
    });
}
// ---------------------- WORKSPACES UTILS :end ------------------------- //
exports.name_from_folder = name_from_folder;
exports.split_workspace_patterns = split_workspace_patterns;
exports.strip_dot_slash = strip_dot_slash;
exports.glob_match = glob_match;
exports.glob_to_regex = glob_to_regex;
exports.package_name_error = package_name_error;
exports.is_valid_scoped_name = is_valid_scoped_name;
exports.is_correctly_encoded_name = is_correctly_encoded_name;
exports.assert_installable_workspace_names = assert_installable_workspace_names;
exports.find_workspace_packages = find_workspace_packages;
exports.report_workspace_error = report_workspace_error;
exports.throw_workspace_failures = throw_workspace_failures;
exports.assert_unique_workspace_names = assert_unique_workspace_names;
exports.copy_dir = copy_dir;
exports.link_or_copy_dir = link_or_copy_dir;
exports.link_target_ok = link_target_ok;
exports.same_path = same_path;
exports.create_local_symlinks = create_local_symlinks;
exports.create_workspace_symlinks = create_workspace_symlinks;
exports.link_workspace_packages = link_workspace_packages;
exports.add_workspace_packages_to_snapshot = add_workspace_packages_to_snapshot;
