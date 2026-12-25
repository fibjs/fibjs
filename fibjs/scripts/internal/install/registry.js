'use strict';

/**
 * registry - talking to a registry about a package: the metadata request, the
 * version and engine arithmetic the resolver leans on, and the words a failed
 * lookup is reported in.
 */

const fs = require('fs');
const path = require('path');
const url = require('url');
const http = require('http');
const semver = require('semver');
const coroutine = require('coroutine');

const { ctx } = require('internal/install/context');

function header_value(headers, name) {
    if (!headers)
        return undefined;

    if (headers[name] !== undefined)
        return headers[name];

    const lower = name.toLowerCase();

    for (let k in headers)
        if (k.toLowerCase() === lower)
            return headers[k];

    return undefined;
}

/**
 * @description an HTTP answer that says "not now" rather than "no": a gateway
 *              timeout from a forge or CDN, a 429 from a shared egress IP, or the
 *              403 GitHub sends for a spent quota / secondary rate limit. Treating
 *              these as final is how a single 504 from github.com failed an install
 *              of a git package while every request before and after it succeeded
 */
function is_transient_status(statusCode, headers) {
    if (statusCode === 408 || statusCode === 425 || statusCode === 429 ||
        (statusCode >= 500 && statusCode <= 599))
        return true;

    if (statusCode === 403) {
        if (header_value(headers, 'retry-after') !== undefined)
            return true;

        if (String(header_value(headers, 'x-ratelimit-remaining')) === '0')
            return true;
    }

    return false;
}

function retry_delay_ms(headers, cnt) {
    // exponential backoff, capped so a host that keeps answering 5xx does not hold
    // the install for minutes; a `Retry-After` the server asked for wins, capped too
    // so several 60s hints still make progress inside the attempt budget
    const backoff = Math.min(5000, 200 * Math.pow(2, cnt - 1));
    const asked = parseInt(header_value(headers, 'retry-after'), 10);

    return isNaN(asked) || asked <= 0 ? backoff : Math.max(backoff, Math.min(asked, 15) * 1000);
}

function http_get(u, { quit_if_error = true, headers = null, retry_status = true, attempts = 10 } = {}) {
    let cnt = 0;
    let last = null;
    let last_error = null;

    while (cnt++ < attempts) {
        let res;

        try {
            const opts = headers ? { headers: headers } : undefined;

            // `.npmrc` may ask for a private CA or for no verification at all, and
            // those are client options in fibjs: `http.getSync(url, opts)` takes
            // request options, so a client has to be built for them
            res = ctx.client ? ctx.client.getSync(u, opts) : http.getSync(u, opts);
            if (!res.body)
                throw new Error(`[http_get] get nothing from url ${u}`);
        } catch (e) {
            last_error = e;
            console.warn(`[http_get] retry ${cnt}: ${u}`);
            if (cnt < attempts)
                coroutine.sleep(retry_delay_ms(null, cnt));
            continue;
        }

        if (!retry_status || !is_transient_status(res.statusCode, res.headers))
            return res;

        last = res;

        if (cnt < attempts) {
            console.warn(`[http_get] HTTP ${res.statusCode}, retry ${cnt}: ${u}`);
            coroutine.sleep(retry_delay_ms(res.headers, cnt));
        }
    }

    if (last)
        return last;

    console.error("download error.", u);
    if (last_error) {
        console.error('  reason:', last_error.message || String(last_error));
        if (last_error.code)
            console.error('  code:', last_error.code);
    }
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
    const workspaces = ctx.rootsnap && ctx.rootsnap.workspaces;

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
exports.http_get = http_get;
exports.is_transient_status = is_transient_status;
exports.json_parse_response = json_parse_response;
exports.node_satisfies = node_satisfies;
exports.find_version = find_version;
exports.find_provided_node = find_provided_node;
exports.under_workspace_member = under_workspace_member;
exports.normalize_registry_origin = normalize_registry_origin;
exports.describe_require_chain = describe_require_chain;
exports.summarize_versions = summarize_versions;
exports.response_snippet = response_snippet;
exports.registry_lookup_error = registry_lookup_error;
exports.format_dep_failures = format_dep_failures;
