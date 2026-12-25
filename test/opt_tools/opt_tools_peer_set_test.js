'use strict';

// ---------- transitive peer placement ----------
//
// A peer edge declared deep in the tree asks for a version the root holds at
// another major (vite@8 at the project, unplugin-vue-markdown@29 asking for
// vite@^7). Refusing the whole tree over that is what used to turn an ordinary
// install into an ERESOLVE; the fix places the matching copy beside the holder
// that declares the peer, and pins the pair so hoisting cannot split them.
//
// These cases run the real installer against a local registry. They are the
// smallest shapes that exercise placement, conflict climbing, and workspace
// members without needing the markdown-viewer project.

var { describe, it, before, after, afterEach } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var child_process = require('child_process');

var tmp = require('../_helpers/tmp');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

function spawn_tar(args, opts) {
    opts = Object.assign({}, opts);
    opts.env = Object.assign({}, process.env, { COPYFILE_DISABLE: '1' }, opts.env || {});
    return child_process.spawnSync('tar', args, opts);
}

function outputOf(res) {
    var out = '';

    if (res) {
        if (res.stdout) out += String(res.stdout);
        if (res.stderr) out += String(res.stderr);
    }

    return out;
}

function listDir(dir) {
    if (!fs.existsSync(dir)) return '(missing)';

    try {
        var names = fs.readdirSync(dir);
        if (!names.length) return '(empty)';

        return names.map(function (n) {
            var p = path.join(dir, n);
            var kind;

            try {
                kind = fs.lstatSync(p).isSymbolicLink() ? 'link' : (fs.lstatSync(p).isDirectory() ? 'dir' : 'file');
            } catch (e) {
                kind = 'unreadable';
            }

            return n + ' [' + kind + ']';
        }).join(', ');
    } catch (e) {
        return '(unreadable: ' + e.message + ')';
    }
}

describe('install / transitive peer conflicts (peer set placement)', { skip: !isFibjs }, function () {
    var http = require('http');
    var crypto = require('crypto');

    var server = null;
    var port = 0;
    var fixtureDir = '';
    var registry = {};   // name -> version -> { tarball, integrity, manifest }
    var targets = [];
    var caches = [];

    before(function () {
        fixtureDir = tmp.dir('peer_set_');

        function pack(name, version, extra) {
            var dir = path.join(fixtureDir, name + '-' + version);
            var pkgDir = path.join(dir, 'package');

            var manifest = Object.assign({ name: name, version: version }, extra || {});

            fs.mkdirSync(pkgDir, { recursive: true });
            fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify(manifest));
            fs.writeFileSync(path.join(pkgDir, 'index.js'), 'module.exports = ' + JSON.stringify(version) + ';\n');

            var file = name + '-' + version + '.tgz';
            var res = spawn_tar(['czf', file, 'package'], { cwd: dir, stdio: 'pipe' });

            assert.equal(res.status, 0, 'building the fixture needs tar: ' + String(res.stderr || ''));

            var buf = fs.readFileSync(path.join(dir, file));

            return {
                tarball: buf,
                manifest: manifest,
                integrity: 'sha512-' + crypto.createHash('sha512').update(buf).digest('base64'),
                shasum: crypto.createHash('sha1').update(buf).digest('hex'),
            };
        }

        function add(name, version, extra) {
            if (!registry[name]) registry[name] = {};
            registry[name][version] = pack(name, version, extra);
        }

        function tarball_url(name, version) {
            return 'http://127.0.0.1:' + port + '/' + name + '/-/' + name + '-' + version + '.tgz';
        }

        // P1/P4: host -> plugin (peer shared@^7), while the root holds shared@8
        add('host', '1.0.0', { dependencies: { plugin: '1.0.0' } });
        add('plugin', '1.0.0', { peerDependencies: { shared: '^7.0.0' } });
        add('shared', '7.0.0');
        add('shared', '8.0.0');

        // P2: two peer chains at different depths, needing vite@^7 and vite@^5
        add('a', '1.0.0', { dependencies: { b: '1.0.0' } });
        add('b', '1.0.0', { peerDependencies: { vite: '^7.0.0' } });
        add('c', '1.0.0', { dependencies: { d: '1.0.0' } });
        add('d', '1.0.0', { dependencies: { e: '1.0.0' } });
        add('e', '1.0.0', { peerDependencies: { vite: '^5.0.0' } });
        add('vite', '5.4.0');
        add('vite', '7.0.0');
        add('vite', '8.0.0');

        // P3: a direct dependency of the root declares a peer the root cannot answer
        add('peer-host', '1.0.0', { peerDependencies: { core: '^2.0.0' } });
        add('core', '1.0.0');
        add('core', '2.0.0');

        // P5: a workspace member's direct dependency declares a peer the project
        // holds at another major
        add('cad-viewer', '1.0.0', { peerDependencies: { shape: '^2.0.0' } });
        add('shape', '2.1.0');
        add('shape', '3.0.0');

        // P6: two dependents under one holder ask for intersecting peer ranges of
        // the same name; the lower common version is the one that serves both
        add('m', '1.0.0', { dependencies: { x: '1.0.0', y: '1.0.0' } });
        add('x', '1.0.0', { peerDependencies: { shared: '^5.0.0 || ^6.0.0' } });
        add('y', '1.0.0', { peerDependencies: { shared: '^5.0.0' } });
        add('shared', '5.2.0');
        add('shared', '6.0.0');

        function handler(r) {
            var tb = /^\/([^/]+)\/-\/([^/]+)\.tgz$/.exec(r.address);

            if (tb) {
                var name = tb[1];
                var version = tb[2].slice(name.length + 1);

                if (registry[name] && registry[name][version]) {
                    r.response.write(registry[name][version].tarball);
                    return;
                }
            } else {
                var wanted = r.address.slice(1);

                if (registry[wanted]) {
                    var versions = {};

                    Object.keys(registry[wanted]).forEach(function (v) {
                        var entry = registry[wanted][v];

                        versions[v] = Object.assign({}, entry.manifest, {
                            dist: {
                                tarball: tarball_url(wanted, v),
                                integrity: entry.integrity,
                                shasum: entry.shasum,
                            },
                        });
                    });

                    r.response.write(JSON.stringify({
                        name: wanted,
                        'dist-tags': { latest: Object.keys(registry[wanted]).sort().pop() },
                        versions: versions,
                    }));
                    return;
                }
            }

            r.response.statusCode = 404;
            r.response.write('not found');
        }

        for (var attempt = 0; attempt < 20 && !server; attempt++) {
            var candidate = 52000 + Math.floor(Math.random() * 4000);
            var candidateServer = http.createServer(handler);

            try {
                candidateServer.listen(candidate);
                port = candidate;
                server = candidateServer;
            } catch (e) {
                try { candidateServer.stop(); } catch (e2) { /* ignore */ }
            }
        }

        assert.ok(server, 'no free port for the local registry');
    });

    after(function () {
        if (server) server.stop();
        try { tmp.remove(fixtureDir); } catch (e) { /* ignore */ }
    });

    afterEach(function () {
        targets.forEach(function (d) {
            try { tmp.remove(d); } catch (e) { /* ignore */ }
        });
        caches.forEach(function (d) {
            try { tmp.remove(d); } catch (e) { /* ignore */ }
        });
        targets = [];
        caches = [];
    });

    function makeProject() {
        var dir = tmp.dir('peer_set_proj_');
        targets.push(dir);
        return dir;
    }

    function writeProject(dir, pkgjson) {
        fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkgjson, null, 2));
        fs.writeFileSync(path.join(dir, '.npmrc'), 'registry=http://127.0.0.1:' + port + '/\n');
    }

    function writeMember(dir, name, pkgjson) {
        var memberDir = path.join(dir, 'packages', name);
        fs.mkdirSync(memberDir, { recursive: true });
        fs.writeFileSync(path.join(memberDir, 'package.json'), JSON.stringify(pkgjson, null, 2));
    }

    function runInstaller(dir, args) {
        var cache = tmp.dir('peer_set_cache_');
        caches.push(cache);

        var env = Object.assign({}, process.env, {
            HTTP_PROXY: '', HTTPS_PROXY: '', http_proxy: '', https_proxy: '', NO_PROXY: '*',
            FIBJS_CACHE_DIR: cache
        });

        return child_process.spawnSync(process.execPath, args, {
            cwd: dir,
            stdio: 'pipe',
            env: env
        });
    }

    function diag(dir, res) {
        var out = outputOf(res);
        var exit = res ? res.status : 'not captured';
        if (res && res.error) exit += ' (spawn error: ' + res.error.message + ')';

        return '\n  install target : ' + dir +
            '\n  exit code      : ' + exit +
            '\n  node_modules   : ' + listDir(path.join(dir, 'node_modules')) +
            '\n  install output :\n' + (out.trim() || '(nothing)').replace(/^/gm, '    ');
    }

    function versionOnDisk(dir, rel) {
        var p = path.join(dir, rel, 'package.json');

        if (!fs.existsSync(p))
            return null;

        return JSON.parse(fs.readFileSync(p, 'utf8')).version;
    }

    function lockOf(dir) {
        return JSON.parse(fs.readFileSync(path.join(dir, 'package-lock.json'), 'utf8'));
    }

    function entriesEndingWith(dir, suffix) {
        var lock = lockOf(dir);

        return Object.keys(lock.packages).filter(function (p) { return p.slice(-suffix.length) === suffix; });
    }

    function onlyPackagePath(dir, name) {
        var candidates = entriesEndingWith(dir, '/node_modules/' + name);

        assert.equal(candidates.length, 1, 'one ' + name + ' in the lockfile: ' +
            JSON.stringify(Object.keys(lockOf(dir).packages)));

        return candidates[0];
    }

    function siblingPath(pkgPath, name) {
        var idx = pkgPath.lastIndexOf('/node_modules/');

        if (idx === -1)
            return 'node_modules/' + name;

        return pkgPath.slice(0, idx) + '/node_modules/' + name;
    }

    it('P1 places a transitive peer beside its holder instead of ERESOLVE', function () {
        var dir = makeProject();

        writeProject(dir, {
            name: 'peer-p1', version: '1.0.0',
            dependencies: { host: '1.0.0', shared: '8.0.0' },
        });

        var res = runInstaller(dir, ['--install']);
        var out = outputOf(res);

        assert.equal(res.status, 0, diag(dir, res));
        assert.ok(out.indexOf('ERESOLVE') < 0, 'the tree is not refused:\n' + out);
        assert.equal(versionOnDisk(dir, 'node_modules/shared'), '8.0.0',
            'the root keeps shared@8: ' + listDir(path.join(dir, 'node_modules')));
        assert.equal(versionOnDisk(dir, 'node_modules/host/node_modules/plugin'), '1.0.0',
            'plugin stays under its holder: ' + listDir(path.join(dir, 'node_modules/host/node_modules')));
        assert.equal(versionOnDisk(dir, 'node_modules/host/node_modules/shared'), '7.0.0',
            'the peer copy sits beside it: ' + listDir(path.join(dir, 'node_modules/host/node_modules')));

        var ci = runInstaller(dir, ['--install', '--ci', '--dry-run']);

        assert.equal(ci.status, 0, 'the lockfile meets its own peer edge: ' +
            diag(dir, ci));
    });

    it('P2 resolves different peer ranges at different depths', function () {
        var dir = makeProject();

        writeProject(dir, {
            name: 'peer-p2', version: '1.0.0',
            dependencies: { vite: '8.0.0', a: '1.0.0', c: '1.0.0' },
        });

        var res = runInstaller(dir, ['--install']);
        var out = outputOf(res);

        assert.equal(res.status, 0, diag(dir, res));
        assert.ok(out.indexOf('ERESOLVE') < 0, 'the tree is not refused:\n' + out);

        var lock = lockOf(dir);

        assert.equal(versionOnDisk(dir, 'node_modules/vite'), '8.0.0',
            'the root keeps vite@8: ' + listDir(path.join(dir, 'node_modules')));

        var bPath = onlyPackagePath(dir, 'b');
        var ePath = onlyPackagePath(dir, 'e');

        assert.equal(bPath, 'node_modules/a/node_modules/b', 'b stays beside its holder a: ' + bPath);
        assert.equal(lock.packages[bPath].version, '1.0.0');

        var aVite = siblingPath(bPath, 'vite');

        assert.equal(lock.packages[aVite] && lock.packages[aVite].version, '7.0.0',
            'a holds vite@7 beside b: ' + JSON.stringify(Object.keys(lock.packages)));
        assert.equal(lock.packages[bPath + '/node_modules/vite'], undefined,
            'b does not nest its own vite (PEER LOCAL)');

        assert.ok(ePath.indexOf('/node_modules/d/node_modules/e') > -1,
            'e stays beside its holder d: ' + ePath);
        var holder = ePath.slice(0, ePath.length - '/node_modules/e'.length);
        var eVite = holder + '/node_modules/vite';

        assert.ok(/(^|\/)node_modules\/d$/.test(holder), 'the holder is d: ' + holder);
        assert.equal(lock.packages[eVite] && lock.packages[eVite].version, '5.4.0',
            'd holds vite@5 beside e: ' + JSON.stringify(Object.keys(lock.packages)));
        assert.equal(lock.packages[ePath + '/node_modules/vite'], undefined,
            'e does not nest its own vite (PEER LOCAL)');

        var ci = runInstaller(dir, ['--install', '--ci', '--dry-run']);

        assert.equal(ci.status, 0, 'the lockfile meets its own peer edges: ' +
            diag(dir, ci));
    });

    it('P3 keeps a root direct peer conflict fatal unless relaxed', function () {
        var dir = makeProject();

        writeProject(dir, {
            name: 'peer-p3', version: '1.0.0',
            dependencies: { 'peer-host': '1.0.0', core: '1.0.0' },
        });

        var strict = runInstaller(dir, ['--install']);
        var out = outputOf(strict);

        assert.notEqual(strict.status, 0, 'the direct peer conflict is refused: ' +
            diag(dir, strict));
        assert.ok(out.indexOf('ERESOLVE') > -1, 'ERESOLVE is reported:\n' + out);
        assert.ok(out.indexOf('core') > -1 && out.indexOf('^2.0.0') > -1,
            'the peer and its range are named:\n' + out);

        var forceDir = makeProject();

        writeProject(forceDir, {
            name: 'peer-p3', version: '1.0.0',
            dependencies: { 'peer-host': '1.0.0', core: '1.0.0' },
        });

        var forced = runInstaller(forceDir, ['--install', '--force']);

        assert.equal(forced.status, 0, '--force installs anyway: ' +
            diag(forceDir, forced));

        var legacyDir = makeProject();

        writeProject(legacyDir, {
            name: 'peer-p3', version: '1.0.0',
            dependencies: { 'peer-host': '1.0.0', core: '1.0.0' },
        });

        var legacy = runInstaller(legacyDir, ['--install', '--legacy-peer-deps']);

        assert.equal(legacy.status, 0, '--legacy-peer-deps installs anyway: ' +
            diag(legacyDir, legacy));
    });

    it('P4 keeps plugin and its peer sibling nested (no PEER LOCAL, no hoist)', function () {
        var dir = makeProject();

        writeProject(dir, {
            name: 'peer-p4', version: '1.0.0',
            dependencies: { host: '1.0.0', shared: '8.0.0' },
        });

        var res = runInstaller(dir, ['--install']);

        assert.equal(res.status, 0, diag(dir, res));

        var lock = lockOf(dir);
        var packages = lock.packages;

        assert.equal(packages['node_modules/shared'] && packages['node_modules/shared'].version, '8.0.0');
        assert.equal(packages['node_modules/host/node_modules/plugin'] &&
            packages['node_modules/host/node_modules/plugin'].version, '1.0.0');
        assert.equal(packages['node_modules/host/node_modules/shared'] &&
            packages['node_modules/host/node_modules/shared'].version, '7.0.0');

        assert.equal(packages['node_modules/plugin'], undefined, 'plugin is not hoisted to the root');
        assert.equal(packages['node_modules/host/node_modules/plugin/node_modules/shared'], undefined,
            'the peer copy is a sibling of plugin, not nested inside it (PEER LOCAL)');

        assert.equal(versionOnDisk(dir, 'node_modules/host/node_modules/plugin'), '1.0.0');
        assert.equal(versionOnDisk(dir, 'node_modules/host/node_modules/shared'), '7.0.0');
        assert.equal(versionOnDisk(dir, 'node_modules/host/node_modules/plugin/node_modules/shared'), null);
        assert.equal(versionOnDisk(dir, 'node_modules/plugin'), null);
    });

    it('P5 nests a workspace member peer beside the member\'s dependent', function () {
        var dir = makeProject();

        writeProject(dir, {
            name: 'peer-p5', version: '1.0.0',
            dependencies: { shape: '3.0.0' },
            workspaces: ['packages/*'],
        });
        writeMember(dir, 'widget', {
            name: 'widget', version: '1.0.0',
            dependencies: { 'cad-viewer': '1.0.0' },
        });

        var res = runInstaller(dir, ['--install']);
        var out = outputOf(res);

        assert.equal(res.status, 0, diag(dir, res));
        assert.ok(out.indexOf('ERESOLVE') < 0, 'the workspace member is not refused:\n' + out);

        assert.equal(versionOnDisk(dir, 'node_modules/shape'), '3.0.0',
            'the project keeps shape@3: ' + listDir(path.join(dir, 'node_modules')));
        assert.equal(versionOnDisk(dir, 'packages/widget/node_modules/shape'), '2.1.0',
            'the member nests shape@2 beside cad-viewer: ' +
            listDir(path.join(dir, 'packages/widget/node_modules')));
        assert.equal(versionOnDisk(dir, 'packages/widget/node_modules/cad-viewer/node_modules/shape'), null,
            'the peer copy is not nested inside cad-viewer');

        var ci = runInstaller(dir, ['--install', '--ci', '--dry-run']);

        assert.equal(ci.status, 0, 'the lockfile meets the member\'s peer edge: ' +
            diag(dir, ci));
    });

    it('P6 picks the common peer version and pins every dependent it serves', function () {
        var dir = makeProject();

        writeProject(dir, {
            name: 'peer-p6', version: '1.0.0',
            dependencies: { shared: '8.0.0', m: '1.0.0' },
        });

        var res = runInstaller(dir, ['--install']);
        var out = outputOf(res);

        assert.equal(res.status, 0, diag(dir, res));
        assert.ok(out.indexOf('ERESOLVE') < 0, 'the tree is not refused:\n' + out);

        var lock = lockOf(dir);

        assert.equal(versionOnDisk(dir, 'node_modules/shared'), '8.0.0',
            'the root keeps shared@8: ' + listDir(path.join(dir, 'node_modules')));
        assert.equal(versionOnDisk(dir, 'node_modules/m/node_modules/shared'), '5.2.0',
            'the common range picks shared@5.2.0: ' +
            listDir(path.join(dir, 'node_modules/m/node_modules')));
        assert.equal(versionOnDisk(dir, 'node_modules/m/node_modules/x'), '1.0.0',
            'x stays beside the copy: ' + listDir(path.join(dir, 'node_modules/m/node_modules')));
        assert.equal(versionOnDisk(dir, 'node_modules/m/node_modules/y'), '1.0.0',
            'y is pinned too: ' + listDir(path.join(dir, 'node_modules/m/node_modules')));
        assert.equal(lock.packages['node_modules/x'], undefined, 'x is not hoisted out');
        assert.equal(lock.packages['node_modules/y'], undefined, 'y is not hoisted out');

        var ci = runInstaller(dir, ['--install', '--ci', '--dry-run']);

        assert.equal(ci.status, 0, 'the lockfile meets both peer edges: ' +
            diag(dir, ci));
    });
});
