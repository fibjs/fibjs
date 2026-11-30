// The tls handler parameter unions (Handler|Handler[]|Function|Object|String)
// across the server constructor forms. Moved out of tls_test.js for the
// line budget.
var { describe, it } = require('node:test');
var assert = require('assert');

var tls = require("tls");
var crypto = require("crypto");

// The tls handler parameter unions (Handler|Handler[]|Function|Object|String)
// across the server constructor forms; the listener receives a TLSSocket.
describe('the tls parameter unions', () => {
    var mq_ = require('mq');

    it('every server constructor accepts every declared handler shape', () => {
        var pk = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
        var ca = crypto.createCertificateRequest({ key: pk.privateKey, subject: { CN: 'fibjs.org' } })
            .issue({ key: pk.privateKey, ca: true, validFrom: new Date(new Date() - 1000), issuer: { CN: 'fibjs.org' } });
        var ctx = tls.createSecureContext({ key: pk.privateKey, cert: ca.pem });

        var fn = function (socket) { socket.end(); };
        var shapes = [fn, new mq_.Handler(fn), [fn], { '/': fn }];

        shapes.forEach(h => {
            tls.createServer(ctx, h).close();
            new tls.Server(ctx, h).close();
            new tls.Handler(ctx, h);
        });

        new tls.Server(ctx, 0, fn).close();
    });
});


