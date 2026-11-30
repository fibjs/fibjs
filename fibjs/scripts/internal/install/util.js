'use strict';

/**
 * util - the installer's shared helpers: reading what a `node_modules` tree
 * holds, the registry lookups the resolver leans on, the download failure list,
 * and the little bits of path and bin-link work both sides use.
 */

const fs = require('fs');
const path = require('path');
const url = require('url');
const util = require('util');
const http = require('http');
const coroutine = require('coroutine');
const semver = require('semver');

const lockfile = require('internal/helpers/lockfile');
const tree = require('internal/helpers/tree');
const win32_cli = require('internal/helpers/win32_cli');

const { ctx, install_log } = require('internal/install/context');

// ---------------------- UTILS :start ------------------------- //
/**
 * @description read modules from `node_modules` to generate existed modules snapshot
 * @sample 
    {
        name: "module",
        version: "1.0.0",
        dep_vs: { "module-a": "1.0.0" },
        peer_dep_vs: { "peer-module-a": "1.0.0" },
        devDeps: { "dev-module-a": "1.0.0" },
        node_modules: {},
        parent: null,
        // dist info from registry
        dist: {},
        new_module: true,
    }
 */
function read_module(p, parent) {
    const modules = {};

    if (fs.exists(path.join(p, 'node_modules'))) {
        const nm = path.join(p, 'node_modules');

        // a directory under `node_modules` is either a package or a scope that
        // holds packages (`node_modules/@scope/pkg`). The scope directory has no
        // package.json of its own, so it is expanded one level and the package is
        // registered under its full name — the key the resolver, the hoisting and
        // the installer all use. Skipping it made every scoped package (and the
        // whole subtree below it) invisible, which is how a write back lost them:
        // the walk never repaired what it could not see
        function read_entries(container, prefix) {
            fs.readdir(container).forEach(n => {
                if (prefix === '' && n.charAt(0) === '@') {
                    const scope = path.join(container, n);

                    try {
                        if (!fs.stat(scope).isDirectory())
                            return;
                    } catch (e) {
                        return;
                    }

                    read_entries(scope, n + '/');
                    return;
                }

                const name = prefix + n;
                const dir = path.join(container, n);
                const f = path.join(dir, 'package.json');

                // a directory in node_modules that is a *link* is not an installed copy:
                // it is a local package or a workspace member, and its own directory is
                // where its manifest lives. Reading it as an ordinary installed package
                // wrote an entry with a version and no source, which the next frozen
                // install turned into a registry url derived from the name — a workspace
                // member that is not published answered 404
                let linked_to = null;

                try {
                    if (fs.lstat(dir).isSymbolicLink())
                        linked_to = fs.realpath(dir);
                } catch (e) {
                    // unreadable or already gone: read it like anything else, and let
                    // the checks that follow report it
                }

                if (!fs.exists(f))
                    return;

                const minfo = JSON.parse(fs.readTextFile(f));

                const dep_vs = util.clone(minfo.dependencies || {});
                const dev_dep_vs = util.clone(minfo.devDependencies || {});
                const opt_dep_vs = util.clone(minfo.optionalDependencies || {});

                modules[name] = {
                    // the name it is installed under — its directory, which is what the
                    // tree, the hoisting and the lockfile key on — and the name the
                    // package calls itself, which differs for an npm alias
                    name: name,
                    real_name: minfo.name && minfo.name !== name ? minfo.name : undefined,
                    version: minfo.version,
                    // where it sits, in lockfile terms: the resolver looks a dependency
                    // up along that path, the way npm does
                    lock_path: lock_path_of(dir),
                    dep_vs: dep_vs,
                    dev_dep_vs: dev_dep_vs,
                    opt_dep_vs: opt_dep_vs,
                    peer_dep_vs: read_peer_dep_vs(minfo),
                    bundle_deps: bundled_names(minfo),
                    bundle_list: bundled_list(minfo),
                    manifest: minfo,
                    // what the entry a write back produces needs and the directory is
                    // the only place it can come from: the platform it is for, and the
                    // commands it installs. A node this run fetched has them from the
                    // registry, and dropping them here made a kept entry lose `os`/`cpu`
                    // (a lockfile that then installs another platform's package) and its
                    // `bin` links
                    os: minfo.os,
                    cpu: minfo.cpu,
                    libc: minfo.libc,
                    bin: minfo.bin,
                    // npm records this for every package whose manifest has a
                    // `preinstall`/`install`/`postinstall`, and a reader of the
                    // lockfile uses it to know what it will have to run. The field
                    // exists on the entry the whole time; it was never filled here,
                    // so a package with an install script was written without one
                    has_install_script: tree.has_install_script(minfo),
                    license: minfo.license && typeof minfo.license === 'object'
                        ? minfo.license.type : minfo.license,
                    engines: minfo.engines,
                    funding: minfo.funding,
                    parent: parent
                };

                // a link is a link, whatever it points at: the tree records it as one
                // (`link: true` plus the target), and the frozen install follows it
                // instead of fetching a tarball
                if (linked_to) {
                    modules[name].local_package = true;
                    modules[name].local_path = linked_to;
                }

                // a copy the parent ships lives where the parent's tarball put it: it
                // is read here, and never resolved or fetched — and a copy inside a copy
                // came the same way (npm marks the whole subtree of a tarball)
                if (parent && (parent.in_bundle ||
                    (parent.parent && parent.bundle_deps && parent.bundle_deps[name])))
                    modules[name].in_bundle = true;

                modules[name].node_modules = read_module(dir, modules[name]);
            });
        }

        read_entries(nm, '');
    }

    return modules;
}

/**
 * @description a package directory as a lockfile path (`node_modules/a`,
 *              `packages/member/node_modules/b`). The resolver walks a dependency up
 *              that path, exactly like npm walks the directories of the package that
 *              declares it
 */
function lock_path_of(dir) {
    return path.relative(process.cwd(), dir).replace(/\\/g, '/');
}

/**
 * @description the names a package ships inside its own tarball, which is npm's
 *              `bundleDependencies` (also spelled `bundledDependencies`): `true`
 *              means every declared dependency, the array form names them. npm
 *              installs the copies the tarball carries instead of resolving those
 *              names, and a lockfile records them with `inBundle`
 */
function bundled_names(manifest) {
    const raw = manifest.bundleDependencies !== undefined ? manifest.bundleDependencies
        : manifest.bundledDependencies;

    if (raw === true)
        return util.extend({}, manifest.dependencies, manifest.optionalDependencies);

    const names = {};

    (Array.isArray(raw) ? raw : Object.keys(raw || {})).forEach(n => { names[n] = true; });

    return Object.keys(names).length ? names : undefined;
}

/**
 * @description the same list as it goes into a lockfile: npm writes what the
 *              manifest declared (`true`, or the names), and a file that says
 *              something else makes npm rewrite the entry
 */
function bundled_list(manifest) {
    const raw = manifest.bundleDependencies !== undefined ? manifest.bundleDependencies
        : manifest.bundledDependencies;

    if (raw === true)
        return true;

    const names = Array.isArray(raw) ? raw : Object.keys(raw || {});

    return names.length ? names : undefined;
}

/**
 * @description the peer dependencies that have to be installed along with a package.
 *              npm (>= 7) installs them like regular dependencies, except the ones
 *              marked optional in `peerDependenciesMeta`
 */
function read_peer_dep_vs(pkgjson) {
    const peer_dep_vs = util.clone(pkgjson.peerDependencies || {});
    const peer_meta = pkgjson.peerDependenciesMeta || {};

    for (let k in peer_dep_vs) {
        // an optional peer stays uninstalled, npm does the same
        if (peer_meta[k] && peer_meta[k].optional) {
            delete peer_dep_vs[k];
            continue;
        }

        // a workspace spec is provided by the workspace itself (the members are
        // materialized at the root), and a registry lookup cannot resolve it:
        // `parse_pkg_installname` only knows registry/git/local specs
        if (typeof peer_dep_vs[k] === 'string' && peer_dep_vs[k].indexOf('workspace:') === 0)
            delete peer_dep_vs[k];
    }

    return peer_dep_vs;
}

/**
 * @description stop the install on a failure that no retry can fix. `coroutine.parallel`
 *              runs the downloads in fibers, and a fiber's exception is swallowed by
 *              the scheduler (`[20020] Internal error`, with nothing said about the
 *              package), while `process.exit()` inside one ends the *process* right
 *              there: the rest of the wave never ran, the run reported success, and the
 *              tree stayed half built. The failures are collected instead and the
 *              install stops once the wave is done — with an exit code, and with the
 *              name of everything that failed
 */
function download_failures() {
    return ctx.download_failures || (ctx.download_failures = []);
}

/**
 * @description record a package that cannot be installed and stop asking for it
 */
function fail_download(what, url, reason) {
    download_failures().push({ what: what, url: url, reason: reason });
}

/**
 * @description end the run when a download phase left failures behind: the code is
 *              non-zero (a failed install must never look like a successful one) and
 *              every package that did not make it is named. The report has already
 *              been printed, so this exits rather than throwing: a stack trace of the
 *              installer's own frames is noise next to the list of packages
 */
function throw_download_failures(stage) {
    const failures = download_failures();

    if (!failures.length)
        return;

    console.error(`[install] ${failures.length} package${failures.length === 1 ? '' : 's'} could not be installed:`);
    (ctx.verbose ? failures : failures.slice(0, 20)).forEach(f => {
        console.error(`  ${f.what}`);
        if (f.url)
            console.error(`    ${f.url}`);
        if (f.reason)
            console.error(`    ${f.reason}`);
    });

    if (!ctx.verbose && failures.length > 20)
        console.error(`  … and ${failures.length - 20} more (--verbose lists them all)`);

    console.error(`  ${stage}: the tree is incomplete — fix the source above and run \`fibjs --install\` again`);
    process.exit(1);
}

function http_get(u, { quit_if_error = true, headers = null } = {}) {
    let cnt = 0;

    while (cnt++ < 10)
        try {
            const opts = headers ? { headers: headers } : undefined;

            // `.npmrc` may ask for a private CA or for no verification at all, and
            // those are client options in fibjs: `http.getSync(url, opts)` takes
            // request options, so a client has to be built for them
            const res = ctx.client ? ctx.client.getSync(u, opts) : http.getSync(u, opts);
            if (!res.body)
                throw new Error(`[http_get] get nothing from url ${u}`);

            return res
        } catch (e) {
            console.log(e);
            console.warn(`[http_get] retry ${cnt}: ${u}`);
            coroutine.sleep(100 * cnt);
        }

    console.error("download error.", u);
    if (quit_if_error)
        process.exit(-1);
}

function json_parse_response(http_response) {
    return JSON.parse(http_response.text())
}

/**
 * @description does a node satisfy a spec? A plain range compares versions; an npm
 *              alias (`npm:string-width@^4.2.0`) compares the package the node really
 *              is (`real_name`) and then the range. `semver.satisfies` on the alias
 *              spec itself is always false, which made every alias edge resolve again
 *              and throw the version the lockfile pinned away
 */
function node_satisfies(node, spec) {
    if (!node || !node.version || typeof spec !== 'string')
        return false;

    if (spec.indexOf('npm:') === 0) {
        const target = spec.slice(4);
        const at = target.lastIndexOf('@');
        const real = at > 0 ? target.slice(0, at) : target;
        const range = at > 0 ? target.slice(at + 1) : '';

        if ((node.real_name || node.name) !== real)
            return false;

        return !range || semver.satisfies(node.version, range);
    }

    // A spec that does not name a version is answered by the *directory* it names, not
    // by any installed copy: two `file:` specs name two different directories, and
    // treating them as interchangeable let a member's `file:../../member-pkg` be
    // answered by the root's `file:root-pkg` — same name, different package
    //
    // npm's `depValid` compares the resolved path. The comparison here is on the
    // resolved directory, which is what both sides already carry
    if (spec.indexOf('file:') === 0 || spec.indexOf('link:') === 0 || spec.indexOf('portal:') === 0) {
        if (node.local_package !== true && node.workspace_package !== true)
            return false;

        const wanted = spec.replace(/^(file|link|portal):/, '');

        if (!wanted || wanted === '.')
            return true;

        const have = node.local_path || node.workspace_path;

        if (!have)
            return false;

        // the spec is relative to the package that declared it, which the caller knows
        // and this function does not — so the comparison is on the directory's tail,
        // which is enough to tell `root-pkg` from `member-pkg` and needs no base
        const want_tail = wanted.replace(/\\/g, '/').replace(/^(?:\.{1,2}\/)+/, '');

        if (!want_tail)
            return true;

        return String(have).replace(/\\/g, '/').endsWith('/' + want_tail) ||
            String(have).replace(/\\/g, '/').endsWith(want_tail);
    }

    if (spec.indexOf('workspace:') === 0)
        return node.workspace_package === true || node.local_package === true;

    // a git spec names a repository, and the node that came from one is the answer
    if (spec.indexOf('git+') === 0 || spec.indexOf('git://') === 0 ||
        /^(github|gitlab|bitbucket|gist):/.test(spec) ||
        /^[\w.~-]+\/[\w.~-]+(#.*)?$/.test(spec))
        return node.pkg_install_typeinfo ? node.pkg_install_typeinfo.type === 'git' : true;

    return semver.satisfies(node.version, spec);
}

function find_version(m, v, parent) {
    while (parent !== undefined) {
        const info = parent.node_modules[m];
        if (info !== undefined)
            return node_satisfies(info, v);

        parent = parent.parent;
    }
}

/**
 * @description the node this level or one of its ancestors already holds for a name.
 *              A workspace member or a `file:` package is materialized at the root,
 *              so a sibling that declares it finds it up there — not in its own
 *              `node_modules`, which is where the resolver used to look
 */
function find_provided_node(m, level_info) {
    while (level_info !== undefined) {
        const info = level_info.node_modules[m];
        if (info !== undefined)
            return info;

        level_info = level_info.parent;
    }

    return undefined;
}

/**
 * @description whether a level sits under a workspace member. A member is an
 *              install root of its own — npm installs it into its own directory
 *              and lets what it needs live there — so a placement question the
 *              project's tree cannot answer may still be answered inside the
 *              member (a peer edge whose range the project's copy misses)
 */
function under_workspace_member(level_info) {
    for (let cur = level_info && level_info.parent; cur; cur = cur.parent) {
        if (cur.workspace_package === true)
            return true;
    }

    return false;
}

function normalize_registry_origin(registry) {
    const urlObj = url.parse(registry)

    const protocol = urlObj.protocol || 'https:'
    // `host` keeps the port: a private registry usually lives on one
    const host = urlObj.host || 'registry.npmjs.org'

    return `${protocol}//${host}/`
}

/**
 * @description render the requiring chain (root > ... > parent) of a module for diagnostics
 */
function describe_require_chain(level_info) {
    const chain = [];
    let cur = level_info;

    while (cur) {
        chain.unshift(`${cur.name || '(unnamed)'}@${cur.version || '?'}`);
        cur = cur.parent;
    }

    return chain.join(' > ') || '(root)';
}

/**
 * @description list versions in a compact, readable form
 */
function summarize_versions(vers) {
    const sorted = vers.slice().sort(semver.rcompare);
    const shown = sorted.slice(0, 10);

    return sorted.length > shown.length
        ? `${shown.join(', ')} ... (${sorted.length} versions in total, latest ${sorted[0]})`
        : shown.join(', ');
}

/**
 * @description shorten a raw http body for error messages
 */
function response_snippet(raw) {
    const s = String(raw).replace(/\s+/g, ' ').trim();

    return s.length > 200 ? s.slice(0, 200) + ' ...' : s;
}

/**
 * @description look for local directories that seem to be meant to provide `pkg_name`,
 *              e.g. a workspace member without package.json, or one with a different name
 */
function find_local_pkg_candidates(pkg_name) {
    const found = [];
    const unscoped = pkg_name.startsWith('@') ? pkg_name.slice(pkg_name.indexOf('/') + 1) : pkg_name;
    const workspaces = rootsnap && rootsnap.workspaces;

    if (!Array.isArray(workspaces)) return found;

    workspaces.forEach(pattern => {
        const dir = path.join(process.cwd(), pattern.replace(/\*.*$/, ''));
        if (!fs.exists(dir)) return;

        fs.readdir(dir).forEach(entry => {
            const sub = path.join(dir, entry);
            const pkgjson_path = path.join(sub, 'package.json');
            const rel = path.relative(process.cwd(), sub);

            if (!fs.exists(pkgjson_path)) {
                if (entry === unscoped)
                    found.push(`${rel} (directory exists, but has no package.json)`);
                return;
            }

            try {
                const info = JSON.parse(fs.readTextFile(pkgjson_path));

                if (info.name === pkg_name || entry === unscoped)
                    found.push(`${rel} (package name: ${info.name || '(unnamed)'})`);
            } catch (e) {
                if (entry === unscoped)
                    found.push(`${rel} (invalid package.json: ${e.message})`);
            }
        });
    });

    return found;
}

/**
 * @description build an actionable error for a failed registry metadata lookup
 */
function registry_lookup_error(m, v, parent, registry_url, reason) {
    const lines = [];

    lines.push(`[install] cannot fetch metadata for '${m}@${v}'`);
    lines.push(`  required by : ${describe_require_chain(parent)} > ${m}@${v}`);
    lines.push(`  registry    : ${registry_url}`);
    lines.push(`  reason      : ${reason}`);

    const candidates = find_local_pkg_candidates(m);
    const named = candidates.filter(c => c.indexOf(`(package name: ${m})`) > 0);

    if (named.length > 0)
        // the name is right and the package is here: the lookup should not have gone to
        // a registry at all (a workspace member is installed as a link)
        lines.push(`  hint        : ${named.join(', ')} provides '${m}' — a local workspace package is linked, not fetched`);
    else if (candidates.length > 0)
        lines.push(`  hint        : ${candidates.join(', ')} — a local workspace package is only recognised when its package.json "name" is exactly '${m}'`);
    else if (m.startsWith('@'))
        lines.push(`  hint        : scoped package, make sure it is published (and not unpublished), or point at your private registry via .npmrc / package.json "registry"`);
    else
        lines.push(`  hint        : check the package name, or configure a mirror registry via .npmrc / package.json "registry"`);

    return new Error(lines.join('\n'));
}

/**
 * @description aggregate the resolution failures of a dependency level into a single error
 */
function format_dep_failures(level_info, failures) {
    const lines = [];

    lines.push(`[install] failed to resolve ${failures.length} ${failures.length === 1 ? 'dependency' : 'dependencies'} of ${level_info.name}@${level_info.version}:`);

    failures.forEach(({ name, spec, dep_field, error }) => {
        lines.push('');
        lines.push(`  - ${name}@${spec || '*'} (${dep_field})`);
        String(error && error.message || error).split('\n').forEach(line => lines.push('    ' + line));
    });

    return lines.join('\n');
}
// ---------------------- UTILS :end ------------------------- //

/**
 * @description link the binaries a package declares into the `.bin` directory of
 *              every place it was installed. npm does this for every kind of
 *              package, a local one included
 * @param bin the package's `bin` field (a string or a name → file map)
 */
function link_bins(name, bin, base_paths) {
    if (!bin)
        return;

    var bins = bin;

    if (util.isString(bins)) {
        var single = {};
        single[path.basename(bins)] = bins;
        bins = single;
    }

    for (var b in bins) {
        base_paths.forEach(p => {
            var bin_path = path.join(p, '.bin');
            var cli_link = path.join(bin_path, b);
            var cli_file = path.join(p, name, bins[b]);
            var cli_file_r = path.relative(bin_path, cli_file);

            fs.mkdir(bin_path, { recursive: true });

            try {
                if (process.platform === 'win32') {
                    const regex = /^#!\/usr\/bin\/(?:env\s+)?([^\s]+)$/gm;
                    const script = fs.readTextFile(cli_file);
                    const match = regex.exec(script);
                    const sh = match ? match[1] : 'fibjs';

                    const scripts = win32_cli(sh, cli_file_r);

                    fs.writeFile(cli_link, scripts.sh);
                    fs.writeFile(cli_link + ".cmd", scripts.cmd);
                    fs.writeFile(cli_link + ".ps1", scripts.ps1);
                } else {
                    // npm's `bin-links` makes way for a link it has to write and
                    // leaves one that already points where it should: a tree that
                    // has them must not make a reinstall throw EEXIST, and a plain
                    // file in the way (a shim an older install wrote) is replaced
                    // the way npm replaces it
                    let current = null;

                    try {
                        current = fs.readlink(cli_link);
                    } catch (e) { }

                    if (current !== cli_file_r) {
                        if (current !== null || fs.exists(cli_link))
                            fs.unlink(cli_link);

                        fs.symlink(cli_file_r, cli_link);
                    }

                    fs.chmod(cli_file, 0o755);
                }
            } catch (e) {
                console.log(e);
            }

            install_log("install cli:", cli_link);
        });
    }
}
/**
 * @description what a parsed manifest turned out to be, in the words a person would
 *              use — `null`, a string, an array and a number all parse as JSON and none
 *              of them is a manifest
 */
function describe_json_value(value) {
    if (value === null)
        return '`null`';

    if (Array.isArray(value))
        return `an array of ${value.length} item${value.length === 1 ? '' : 's'}`;

    if (typeof value === 'object')
        return 'an object';

    return `a ${typeof value} (${JSON.stringify(value)})`;
}
/**
 * @description npm's answer for a manifest that does not parse: the position, and the
 *              line it is on. V8's message already carries the offset ("at position
 *              4"); this turns it into the line and column a person can act on, and
 *              says what npm says when it says nothing useful (a BOM or a trailing
 *              comma in a file that otherwise looks fine)
 */
function describe_json_error(raw, error) {
    const message = String(error && error.message || error);

    // a byte-order mark is the one broken manifest whose message names nothing a
    // person can act on: the parser reports the first character as unreadable, and
    // the fix (save without a BOM) is not something the message suggests
    if (String(raw || '').charCodeAt(0) === 0xFEFF)
        return 'the file starts with a byte-order mark (BOM), which JSON does not ' +
            'allow — save it as UTF-8 without a BOM';

    const at = /position (\d+)/.exec(message);

    if (!at)
        return message;

    const offset = Number(at[1]);
    const before = String(raw || '').slice(0, offset);
    const line = before.split('\n').length;
    const column = offset - (before.lastIndexOf('\n') + 1) + 1;

    // the byte at the offset is what the parser could not use, and naming it is what
    // tells a trailing comma from a missing quote
    const ch = String(raw || '').charAt(offset);
    const what = ch === '' ? 'end of file'
        : ch === '}' ? "'}'"
            : ch === ',' ? "',' — a trailing comma is not JSON"
                : JSON.stringify(ch);

    return `Expected property name or '}' at position ${offset} (line ${line}, ` +
        `column ${column}), found ${what}`;
}

/**
 * @description the four dependency fields, and the shape each has to have.
 *
 *              npm reads them as maps of name → range. A list, a string, a number and
 *              `null` are all valid JSON and all describe nothing: the list and `null`
 *              were silently read as "no dependencies", so an install that meant to
 *              declare them installed nothing; the others reached
 *              `util.extend({}, 42)` and threw an internal `TypeError` with a source
 *              line. That is the same class as the manifest and `workspaces` checks —
 *              the container is valid and the content is not.
 * @returns the field and the value that is not a map, or null when every field is
 */
function first_malformed_dep_field(manifest) {
    const fields = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

    for (let i = 0; i < fields.length; i++) {
        const value = manifest[fields[i]];

        // a field that is absent, or explicitly `null`, says nothing: npm reads both
        // as "none declared", and a generated manifest often writes `null`
        if (value === undefined || value === null)
            continue;

        if (typeof value !== 'object' || Array.isArray(value))
            return { field: fields[i], value: value };

        // the values inside are ranges, and a non-string there is the same mistake one
        // level in — `{"is-number": 42}` would reach `semver.satisfies` with a number
        const names = Object.keys(value);

        for (let j = 0; j < names.length; j++) {
            const spec = value[names[j]];

            if (spec !== null && typeof spec !== 'string')
                return { field: fields[i], key: names[j], value: spec };
        }
    }

    return null;
}

/**
 * @description what is wrong with a manifest's dependency fields, in one sentence, or
 *              null when every field is a map of name to range
 */
function describe_dep_field_error(bad) {
    if (bad.key !== undefined)
        return `\`${bad.field}.${bad.key}\` is ${describe_json_value(bad.value)}, ` +
            'not a version range';

    return `\`${bad.field}\` is ${describe_json_value(bad.value)}, ` +
        'not an object of name \u2192 range';
}

/**
 * @description refuse a manifest whose dependency fields are not maps, naming the file,
 *              the field and what is there instead
 *
 *              The root manifest stops the run here. A member throws instead, so the
 *              workspace scan can collect every broken member and report them together
 *              — the same shape as an unreadable one
 */
function assert_dep_fields(manifest, manifest_path) {
    const bad = first_malformed_dep_field(manifest);

    if (!bad)
        return;

    const why = describe_dep_field_error(bad);

    if (ctx.collect_manifest_errors) {
        const err = new Error(why);

        err.code = 'EJSONPARSE';
        throw err;
    }

    console.error(`[install] ${manifest_path} has a malformed dependency field:`);
    console.error(`    ${why}`);
    console.error('  write it as `{ "some-package": "^1.0.0" }`');
    console.error('  fix the file and run `fibjs --install` again');
    process.exit(1);
}
/**
 * @description does `omit` leave this node out of the install? The lockfile still
 *              describes it: npm's omit is about the disk, not about the graph (N14).
 *              The answers are npm's (`audit-report.js`): a node in the overlap of the
 *              dev and the optional tree — a platform binary of a dev dependency, say
 *              — is left out only when both are
 */
function omitted_by(node) {
    if (node.dev_only && ctx.omit.dev)
        return true;
    if (node.optional_only && ctx.omit.optional)
        return true;
    if (node.dev_optional && ctx.omit.dev && ctx.omit.optional)
        return true;
    if (node.peer_only && ctx.omit.peer)
        return true;

    return false;
}

/**
 * @description remove a path, whatever it is
 */
function remove_path(p) {
    try {
        const st = fs.lstat(p);

        if (st.isDirectory() && !st.isSymbolicLink())
            rmdir_recursive(p);
        else
            fs.unlink(p);
    } catch (e) {
        console.warn(`[install] could not remove ${p}: ${e.message}`);
    }
}

/**
 * @description remove a directory tree. `quiet` is for the way out: another fiber may
 *              still be writing a scratch file, and a directory that outlives the
 *              process sits in the OS temp directory where nobody minds it
 */
function rmdir_recursive(dir, quiet) {
    if (!fs.exists(dir))
        return;

    fs.readdir(dir).forEach(name => {
        const p = path.join(dir, name);

        try {
            const st = fs.lstat(p);
            if (st.isDirectory() && !st.isSymbolicLink())
                rmdir_recursive(p, quiet);
            else
                fs.unlink(p);
        } catch (e) {
            if (!quiet)
                console.warn(`[install] could not remove ${p}: ${e.message}`);
        }
    });

    try {
        fs.rmdir(dir);
    } catch (e) {
        if (!quiet)
            console.warn(`[install] could not remove ${dir}: ${e.message}`);
    }
}

/**
 * @description the directory a package installs *into*: a package lands at
 *              `<base>/<name>`, and a scoped name carries its own `/`, so the base
 *              is the destination minus the name's own path segments
 *              (`node_modules/@scope/pkg` -> `node_modules`, not `node_modules/@scope`)
 */
function package_base_dir(dest, name) {
    let base = dest;
    const parts = String(name || '').split('/');

    for (let i = Math.max(parts.length, 1); i > 0; i--)
        base = path.dirname(base);

    return base;
}
/**
 * @description the hints the tree on disk cannot carry: `resolved` and `integrity`
 *              live in the manifest of nobody. npm keeps them in
 *              `node_modules/.package-lock.json`, which is exactly the question
 *              "where did the copies that are here come from?" — and without it an
 *              install that describes a tree it found on disk can only record the
 *              version, which a later `--ci` refuses and a reader cannot verify.
 *              The file is a cache and is treated like one: a version that disagrees
 *              with the directory is an old note about another tree and is ignored
 */
function read_hidden_sources() {
    if (ctx.hidden_sources)
        return ctx.hidden_sources;

    const sources = lockfile.read_hidden_lock(process.cwd());

    // the paths in there are relative to the project, like ours: a nesting keeps the
    // same two separators apart in both
    ctx.hidden_sources = sources;

    return sources;
}

/**
 * @description the source a node's copy came from, when only the hidden lockfile
 *              knows it. The version has to agree: the record describes the tree that
 *              was installed when it was written
 */
function hidden_source(node, p, version) {
    const sources = read_hidden_sources();
    const found = sources[p];

    if (!found || found.version !== version)
        return null;

    return found;
}
exports.read_module = read_module;
exports.read_hidden_sources = read_hidden_sources;
exports.hidden_source = hidden_source;
exports.omitted_by = omitted_by;
exports.remove_path = remove_path;
exports.rmdir_recursive = rmdir_recursive;
exports.package_base_dir = package_base_dir;
exports.describe_json_error = describe_json_error;
exports.assert_dep_fields = assert_dep_fields;
exports.describe_json_value = describe_json_value;
exports.lock_path_of = lock_path_of;
exports.bundled_names = bundled_names;
exports.bundled_list = bundled_list;
exports.read_peer_dep_vs = read_peer_dep_vs;
exports.download_failures = download_failures;
exports.fail_download = fail_download;
exports.throw_download_failures = throw_download_failures;
exports.http_get = http_get;
exports.json_parse_response = json_parse_response;
exports.node_satisfies = node_satisfies;
exports.find_version = find_version;
exports.find_provided_node = find_provided_node;
exports.under_workspace_member = under_workspace_member;
exports.normalize_registry_origin = normalize_registry_origin;
exports.describe_require_chain = describe_require_chain;
exports.summarize_versions = summarize_versions;
exports.response_snippet = response_snippet;
exports.find_local_pkg_candidates = find_local_pkg_candidates;
exports.registry_lookup_error = registry_lookup_error;
exports.format_dep_failures = format_dep_failures;
exports.link_bins = link_bins;
