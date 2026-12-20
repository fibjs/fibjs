// GUI objects belong to the main isolate. A worker isolate runs on its own
// OS thread and is rejected before any toolkit or GUI object is touched;
// capabilities stays a pure environment read.
var { describe, it } = require('node:test');
var assert = require('assert');
var { Worker } = require('worker_threads');

function runWorker(source, done) {
    var finished = false;

    function finish(err) {
        if (finished)
            return;
        finished = true;
        done(err);
    }

    var worker = new Worker(source, { eval: true });
    worker.once('error', finish);
    worker.once('exit', function (exitCode) {
        try {
            assert.equal(exitCode, 0);
            finish();
        } catch (err) {
            finish(err);
        }
    });
}

describe('gui isolate gate', () => {
    it('allows capabilities in a worker isolate', (ctx, done) => {
        var gui = require('gui');
        var caps = gui.capabilities;
        assert.ok(caps && typeof caps.platform === 'string');

        runWorker([
            "const assert = require('assert');",
            "const gui = require('gui');",
            "const caps = gui.capabilities;",
            "assert.ok(caps && typeof caps.platform === 'string');",
            "assert.ok(caps.window && caps.webview && caps.tray);"
        ].join('\n'), done);
    });

    it('rejects menu and window entry points in a worker isolate', (ctx, done) => {
        runWorker([
            "const assert = require('assert');",
            "const gui = require('gui');",
            "function expectUnavailable(fn) {",
            "    let err;",
            "    try { fn(); } catch (e) { err = e; }",
            "    assert.ok(err, 'expected ERR_GUI_UNAVAILABLE');",
            "    assert.equal(err.code, 'ERR_GUI_UNAVAILABLE');",
            "    assert.match(err.message, /main isolate/);",
            "}",
            "expectUnavailable(() => gui.createMenu([{ label: 'File' }]));",
            "expectUnavailable(() => gui.open({ width: 100, height: 100 }));",
            "expectUnavailable(() => gui.openFile('missing.html'));",
            "expectUnavailable(() => gui.createTray({ icon: 'missing.png' }));"
        ].join('\n'), done);
    });

    it('rejects dialog and quit entry points in a worker isolate', (ctx, done) => {
        runWorker([
            "const assert = require('assert');",
            "const gui = require('gui');",
            "function expectUnavailable(fn) {",
            "    let err;",
            "    try { fn(); } catch (e) { err = e; }",
            "    assert.ok(err, 'expected ERR_GUI_UNAVAILABLE');",
            "    assert.equal(err.code, 'ERR_GUI_UNAVAILABLE');",
            "    assert.match(err.message, /main isolate/);",
            "}",
            "expectUnavailable(() => gui.alert('x'));",
            "expectUnavailable(() => gui.confirm('x'));",
            "expectUnavailable(() => gui.input('x'));",
            "expectUnavailable(() => gui.chooseFile({}));",
            "expectUnavailable(() => gui.quit());"
        ].join('\n'), done);
    });
});
