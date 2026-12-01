var { describe, it } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var path = require('path');

var tmp = require('../_helpers/tmp');

describe('test temp workspace', () => {
    it('keeps the run root under the project temp/test tree', () => {
        var base = tmp.base();
        var root = tmp.root();

        assert.ok(path.isAbsolute(root), 'root must be absolute: ' + root);
        assert.strictEqual(path.dirname(root), base);
        assert.ok(path.basename(root).indexOf('r-') === 0,
            'run directory must start with r-: ' + path.basename(root));
        assert.ok(base.indexOf(path.join('temp', 'test')) >= 0,
            'base must live under temp/test: ' + base);
    });

    it('creates directories and files inside the run root', () => {
        var dir = tmp.dir('unit-');
        var file = tmp.file('unit-', 'hello');

        assert.ok(dir.indexOf(tmp.root()) === 0);
        assert.ok(file.indexOf(tmp.root()) === 0);
        assert.strictEqual(fs.readFileSync(file, 'utf8'), 'hello');

        assert.ok(tmp.remove(dir), 'directory removal failed');
        assert.strictEqual(fs.existsSync(dir), false);
    });

    it('removes a directory containing a symlink without following it', () => {
        var outside = tmp.dir('outside-');
        var inside = tmp.dir('inside-');
        var keep = path.join(outside, 'keep.txt');
        var link = path.join(inside, 'link');

        fs.writeFileSync(keep, 'keep');

        try {
            fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : undefined);
        } catch (err) {
            // A Windows account without symlink privileges cannot run this
            // case; the suite already covers the link itself elsewhere.
            if (process.platform === 'win32')
                return;
            throw err;
        }

        assert.ok(tmp.remove(inside), 'directory with a link was not removed');
        assert.strictEqual(fs.existsSync(inside), false);
        assert.strictEqual(fs.readFileSync(keep, 'utf8'), 'keep',
            'removal followed the link and deleted its target');
    });
});
