var { describe, it, after } = require('node:test');
var assert = require('assert');
var fs = require('fs');
var os = require('os');
var path = require('path');

// Async methods that report "nothing there" with CALL_RETURN_UNDEFINED leave
// their generated out-parameter untouched. Both the promise and callback
// landing must turn that into a real undefined, not into a default value.
describe('async undefined result', () => {
    var base = path.join(os.tmpdir(), 'fibjs-undefined-' + process.pid + '-' + Date.now());
    var callbackDir = base + '-callback';
    var promiseDir = base + '-promise';

    after(() => {
        for (var dir of [callbackDir, promiseDir]) {
            try {
                fs.rmdir(dir);
            } catch (e) {
            }
        }
    });

    it('passes undefined as the callback value', () => {
        return new Promise((resolve, reject) => {
            fs.mkdir(callbackDir, function (err, value) {
                try {
                    assert.strictEqual(err, null);
                    assert.strictEqual(value, undefined);
                    assert.strictEqual(arguments.length, 2);
                    resolve();
                } catch (e) {
                    reject(e);
                }
            });
        });
    });

    it('resolves the promise with undefined', async () => {
        assert.strictEqual(await fs.mkdir(promiseDir), undefined);
    });
});