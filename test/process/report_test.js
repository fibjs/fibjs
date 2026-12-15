// process.report and the extended process.versions fields.
var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var process = require('process');
var fs = require('fs');
var os = require('os');
var path = require('path');

describe('process.report', () => {
    var saved;
    var report = process.report;

    before(() => {
        saved = {
            directory: report.directory,
            filename: report.filename,
            compact: report.compact,
            signal: report.signal,
            reportOnFatalError: report.reportOnFatalError,
            reportOnSignal: report.reportOnSignal,
            reportOnUncaughtException: report.reportOnUncaughtException,
            excludeNetwork: report.excludeNetwork,
            excludeEnv: report.excludeEnv
        };
    });

    after(() => {
        Object.keys(saved).forEach((key) => {
            report[key] = saved[key];
        });
    });

    it('exposes configuration flags with Node defaults and setters', () => {
        var fresh = process.report;
        assert.strictEqual(fresh.compact, false);
        assert.strictEqual(fresh.signal, 'SIGUSR2');
        assert.strictEqual(fresh.reportOnFatalError, false);
        assert.strictEqual(fresh.reportOnSignal, false);
        assert.strictEqual(fresh.reportOnUncaughtException, false);
        assert.strictEqual(fresh.excludeNetwork, false);
        assert.strictEqual(fresh.excludeEnv, false);

        fresh.directory = '/tmp';
        fresh.filename = 'diag.json';
        fresh.compact = true;
        fresh.signal = 'SIGUSR1';
        fresh.reportOnFatalError = true;
        fresh.reportOnSignal = true;
        fresh.reportOnUncaughtException = true;
        fresh.excludeNetwork = true;
        fresh.excludeEnv = true;

        assert.strictEqual(fresh.directory, '/tmp');
        assert.strictEqual(fresh.filename, 'diag.json');
        assert.strictEqual(fresh.compact, true);
        assert.strictEqual(fresh.signal, 'SIGUSR1');
        assert.strictEqual(fresh.reportOnFatalError, true);
        assert.strictEqual(fresh.reportOnSignal, true);
        assert.strictEqual(fresh.reportOnUncaughtException, true);
        assert.strictEqual(fresh.excludeNetwork, true);
        assert.strictEqual(fresh.excludeEnv, true);
    });

    it('builds a report object with the standard sections', () => {
        report.excludeEnv = false;
        var err = new Error('boom');
        err.code = 'E_TEST';
        var data = report.getReport(err);

        ['header', 'javascriptStack', 'javascriptHeap', 'nativeStack',
            'resourceUsage', 'libuv', 'workers', 'environmentVariables',
            'sharedObjects'].forEach((key) => {
                assert.ok(key in data, 'missing report section ' + key);
            });

        assert.strictEqual(data.header.reportVersion, 5);
        assert.strictEqual(data.header.event, 'JavaScript API');
        assert.strictEqual(data.header.processId, process.pid);
        assert.strictEqual(typeof data.header.cwd, 'string');
        assert.strictEqual(typeof data.header.nodejsVersion, 'string');
        assert.strictEqual(data.header.componentVersions.fibjs, process.versions.fibjs);
        assert.strictEqual(typeof data.header.componentVersions.v8, 'string');
        assert.strictEqual(typeof data.javascriptHeap.usedMemory, 'number');
        assert.strictEqual(data.javascriptStack.message, 'boom');
        assert.strictEqual(data.javascriptStack.errorProperties.code, 'E_TEST');
        assert.ok(Array.isArray(data.javascriptStack.stack));
        assert.ok(Array.isArray(data.nativeStack));
        assert.ok(Array.isArray(data.libuv));
        assert.ok(Array.isArray(data.workers));
        assert.ok(Array.isArray(data.sharedObjects));
    });

    it('honors excludeEnv and writes JSON files', () => {
        var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-report-test-'));

        try {
            report.excludeEnv = true;
            var data = report.getReport();
            assert.deepEqual(data.environmentVariables, {});

            report.directory = dir;
            report.filename = 'diag.json';
            report.compact = true;
            report.excludeEnv = false;

            var written = report.writeReport();
            assert.strictEqual(written, path.join(dir, 'diag.json'));
            assert.ok(fs.existsSync(written));

            var compactText = fs.readFileSync(written, 'utf8');
            assert.strictEqual(compactText.indexOf('\n'), -1);
            var parsed = JSON.parse(compactText);
            assert.strictEqual(parsed.header.reportVersion, 5);
            assert.ok(parsed.environmentVariables);

            report.compact = false;
            report.filename = '';
            var prettyPath = report.writeReport('pretty.json');
            var prettyText = fs.readFileSync(prettyPath, 'utf8');
            assert.ok(prettyText.indexOf('\n') >= 0);
            assert.strictEqual(JSON.parse(prettyText).header.reportVersion, 5);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('process.versions extensions', () => {
    it('exposes the real vender versions', () => {
        var versions = process.versions;

        ['v8', 'uv', 'openssl', 'zlib', 'icu', 'sqlite', 'unicode',
            'expat', 'msgpack', 'pcre2', 'ev'].forEach((name) => {
                assert.strictEqual(typeof versions[name], 'string', name + ' should be a version string');
                assert.ok(versions[name].length > 0, name + ' should not be empty');
            });

        ['electron', 'bun', 'deno', 'chrome', 'nw', 'ares', 'llhttp',
            'undici', 'nghttp2', 'zstd', 'brotli'].forEach((name) => {
                assert.ok(versions[name] === undefined || typeof versions[name] === 'string',
                    name + ' should be a string when present');
            });
    });
});
