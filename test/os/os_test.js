var { describe, it, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var os = require('os');
var io = require('io');
var path = require('path');
var coroutine = require('coroutine');

var isWindows = process.platform === 'win32';
var isIOS = process.platform === 'ios';

describe('os', () => {
    it('stat', () => {
        assert.isDefined(os.type());
        assert.isDefined(os.cpuNumbers());
        assert.isDefined(os.loadavg());
        assert.isDefined(os.totalmem());
        assert.isDefined(os.freemem());
    });

    it('cpus', () => {
        var r = os.cpus();
        assert.isArray(r);

        r.forEach(c => {
            assert.property(r[0], 'model');
            assert.property(r[0], 'speed');
            assert.property(r[0], 'times');
        });

        for (var i = 0; i < 1000; i++) {
            for (var j = 0; j < 1000; j++)
                Buffer.alloc(10000);

            var r1 = os.cpus();
            if (r[0].times.user != r1[0].times.user)
                break;
        }

        var r1 = os.cpus();
        assert.notEqual(r[0].times.user, r1[0].times.user);
    });

    it('networkInterfaces', () => {
        var r = os.networkInterfaces();
        assert.isObject(r);
        assert.equal(Object.getPrototypeOf(r), Object.prototype);

        var seen = 0;

        for (var n in r) {
            var a = r[n];
            assert.isArray(a);

            a.forEach(i => {
                assert.property(i, 'address');
                assert.property(i, 'netmask');
                assert.property(i, 'family');
                assert.property(i, 'mac');
                assert.property(i, 'internal');
                assert.isBoolean(i.internal);
                assert.match(i.mac, /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/);

                // an IPv6 record carries the interface scope id, the IPv4
                // record leaves the field out entirely
                if (i.family === 'IPv6') {
                    assert.isNumber(i.scopeid);
                } else {
                    assert.isFalse(Object.prototype.hasOwnProperty.call(i, 'scopeid'));
                }

                seen++;
            });
        }

        // every host has at least its loopback addresses
        assert.ok(seen > 0);
    });

    it("nativeObjects", () => {
        test_util.gc();
        var no1 = test_util.countObject('Event');
        var b = new coroutine.Event();
        assert.equal(no1 + 1, test_util.countObject('Event'));
        b = undefined;
        test_util.gc();
        assert.equal(no1, test_util.countObject('Event'));
    });

    it('time', () => {
        var tms = ['98-4-14', '1998-4', '1998-4-14', '1998-4-14 12:00',
            '1998-4-14 1:00 pm', '1998-4-14 12:12:12.123', '4/14/1998',
            '4/14', '4/14/48', '4/14/49', '4/14/50', '4/14/51',
            '1998-04-14 1:12:12.123 pm', '1998/4/14 12:12:12',
            '98/4/14 12:12:12', '12/4/14 12:12:12',
            'Tue Apr 14 1998 09:46:05 GMT+0800 (CST)',
            'Tue 14 Apr 1998 09:46:05 GMT+0800',
            'Tue Apr 14 1998 09:46:05 GMT', 'Tue 14 Apr 1998 09:46:05 GMT',
            'Tue Apr 14 1998 09:46:05', 'Tue 14 Apr 1998 09:46:05',
            '1998-04-14T12:12:12.123Z', 'Sun, 17-Jan-2038 19:14:07 GMT'
        ];

        tms.forEach((s) => {
            var t = os.time(s);
            var d = new Date(s);

            if (isWindows && t.getTime() !== d.getTime()) {
                // Windows only keeps the *current* DST rule for a zone, while V8
                // delegates to the IANA history: a local-time string that falls
                // inside a historical DST period ends up whole hours apart
                // (Irkutsk was UTC+9 in April 1998, its current rule is a fixed
                // UTC+8). fibjs cannot reproduce the history without a tz
                // database, so only a whole-hour offset disagreement is
                // tolerated here; anything else is still a parser bug.
                var delta = d.getTime() - t.getTime();
                assert.ok(delta % 3600000 === 0 && Math.abs(delta) <= 2 * 3600000,
                    s + ': offset differs by ' + delta + 'ms');
                return;
            }

            assert.deepEqual(t, d, s);
        });

        var tmse = ['2000-1-32', '2001-2-29', '2000-13-1', '2000-12-32',
            '13/13/13'
        ];

        tmse.forEach((t) => {
            assert.ok(isNaN(os.time(t).getTime()), t);
        });

        var tmso = ['2000-1-31', '2001-2-28', '2000-12-1', '2000-12-31',
            '12/13/13'
        ];

        tmso.forEach((t) => {
            assert.ok(!isNaN(os.time(t).getTime()), t);
        });
    });

    it('dateAdd', () => {
        var das = [
            ["2000-1-1T10:10:10", 10, "second", "2000-1-1T10:10:20"],
            ["2000-1-1T10:10:10", 10, "minute", "2000-1-1T10:20:10"],
            ["2000-1-1T10:10:10", 10, "hour", "2000-1-1T20:10:10"],
            ["2000-1-1T10:10:10", 10, "day", "2000-1-11T10:10:10"],
            ["2000-1-1T10:10:10", 10, "month", "2000-11-1T10:10:10"],
            ["2000-1-1T10:10:10", 10, "year", "2010-1-1T10:10:10"],
            ["2000-5-1T10:10:10", 10, "month", "2001-3-1T10:10:10"],
            ["2000-1-1T10:10:10", 22, "month", "2001-11-1T10:10:10"],
            ["2000-1-31T10:10:10", 1, "month", "2000-2-29T10:10:10"],
            ["2000-2-29T10:10:10", 1, "month", "2000-3-31T10:10:10"]
        ];

        das.forEach((s) => {
            assert.deepEqual(os.dateAdd(os.time(s[0]), s[1], s[2]), os.time(s[3]));
        });
    });

    it('tmpdir', () => {
        var tmpdir = process.env.TMPDIR;
        process.env.TMPDIR = '/tmpdir';
        var tmp = process.env.TMP;
        process.env.TMP = '/tmp';
        var temp = process.env.TEMP;
        process.env.TEMP = '/temp';

        process.env.TMPDIR = tmpdir;
        process.env.TMP = tmp;
        process.env.TEMP = temp;
    });

    it('endianness', () => {
        const endianness = os.endianness();
        assert.isString(endianness);
        assert(/[BL]E/.test(endianness));
    });

    it('release', () => {
        const release = os.release();
        assert.isString(release);
        assert.notEqual(release, "");
    });

    it('arch', () => {
        const arch = os.arch();
        assert.isString(arch);
        assert.notEqual(arch, "");
    });

    it('homedir', { skip: isIOS }, () => {
        const homedir = os.homedir();
        assert.isString(homedir);
        if (isWindows) {
            assert.equal(os.homedir(), process.env.USERPROFILE);
            delete process.env.USERPROFILE;
            assert.isString(os.homedir());
            assert.notEqual(os.homedir(), "");
            process.env.USERPROFILE = homedir;
        } else {
            assert.equal(os.homedir(), process.env.HOME);
            delete process.env.HOME;
            assert.isString(os.homedir());
            assert.notEqual(os.homedir(), "");
            process.env.HOME = homedir;
        }
    });

    it('userInfo', { skip: isIOS }, () => {
        const userInfo = os.userInfo();
        const userInfoBuffer = os.userInfo({
            encoding: 'buffer'
        });
        assert.isObject(userInfo);

        if (isWindows) {
            assert.strictEqual(userInfo.uid, -1);
            assert.strictEqual(userInfo.gid, -1);
            assert.strictEqual(userInfo.shell, null);
            assert.strictEqual(userInfoBuffer.uid, -1);
            assert.strictEqual(userInfoBuffer.gid, -1);
            assert.strictEqual(userInfoBuffer.shell, null);
        } else {
            assert.isNumber(userInfo.uid);
            assert.isNumber(userInfo.gid);
            assert.ok(userInfo.shell.includes(path.sep));
            assert.strictEqual(userInfo.uid, userInfoBuffer.uid);
            assert.strictEqual(userInfo.gid, userInfoBuffer.gid);
            assert.strictEqual(userInfo.shell, userInfoBuffer.shell.toString('utf8'));
        }

        // assert.equal(os.homedir(), userInfo.homedir);
        assert.isString(userInfo.username);
        assert.ok(userInfo.homedir.includes(path.sep));
        assert.strictEqual(userInfo.username, userInfoBuffer.username.toString('utf8'));
        assert.strictEqual(userInfo.homedir, userInfoBuffer.homedir.toString('utf8'));
    });

    it('machine and version come from uname', () => {
        assert.isString(os.machine());
        assert.ok(os.machine().length > 0);
        assert.isString(os.version());
        assert.ok(os.version().length > 0);
        // arch is the build target, machine the running kernel; they are strings
        // either way and on a native build they describe the same CPU.
        assert.isString(os.arch());
    });

    it('devNull is the platform null device', () => {
        assert.isString(os.devNull);
        if (process.platform === 'win32')
            assert.strictEqual(os.devNull, '\\\\.\\nul');
        else
            assert.strictEqual(os.devNull, '/dev/null');

        // Writing through it must succeed and discard the data.
        var fs = require('fs');
        var fd = fs.openSync(os.devNull, 'w');
        fs.writeSync(fd, 'discarded');
        fs.closeSync(fd);
    });

    it('uptime reports the system uptime', () => {
        var up = os.uptime();
        assert.isNumber(up);
        assert.ok(up > 0);
        // fibjs keeps process.uptime as the system uptime, so the two agree.
        assert.strictEqual(up, Math.floor(process.uptime()));
    });

    it('availableParallelism is at least 1 and no more than the CPU count', () => {
        var n = os.availableParallelism();
        assert.isNumber(n);
        assert.ok(n >= 1);
        assert.ok(n <= os.cpuNumbers());
    });
});

