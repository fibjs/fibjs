var { describe, it, todo, before, after, beforeEach, afterEach } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var android = process.platform === 'android';

var io = require('io');
var os = require('os');
var fs = require('fs');
var http = require('http');
var net = require('net');
var zip = require('zip');
var coroutine = require("coroutine");
var path = require("path");

var tls = require("tls");
var crypto = require("crypto");
var signCertificate = require('../_helpers/certificate').signCertificate;

const {
    generateFakeMp4
} = require('./http_files/range_test/fake');

var base_port = coroutine.vmid * 10000;

// Compression needs at least 1 KB of body, so the gzip tests use one shared
// body large enough to be compressed.
var gzip_body = "0123456789".repeat(205);

var pk = crypto.generateKeyPair('rsa', {
    modulusLength: 2048
});
var pk1 = crypto.generateKeyPair('rsa', {
    modulusLength: 2048
});

var ca = signCertificate(crypto.createCertificateRequest({
    key: pk.privateKey,
    subject: {
        CN: "fibjs.org"
    }
}), {
    key: pk.privateKey,
    ca: true,
    issuer: {
        CN: "fibjs.org"
    }
});

var crt = signCertificate(crypto.createCertificateRequest({
    key: pk1.privateKey,
    subject: {
        CN: "localhost"
    }
}), {
    key: pk.privateKey,
    issuer: {
        CN: "fibjs.org"
    }
});

function Step() {
    this.step = 0;
    this.wait = (n) => {
        while (this.step != n)
            coroutine.sleep(1);
        this.step++;
    };
}

function cookie_data(cookie) {
    var o = {
        name: cookie.name,
        value: cookie.value
    };

    if (isFinite(cookie.expires))
        o.expires = cookie.expires;
    if (cookie.domain != "")
        o.domain = cookie.domain;
    if (cookie.path != "")
        o.path = cookie.path;
    if (cookie.secure)
        o.secure = true;
    if (cookie.httpOnly)
        o.httpOnly = true;

    return o;
}

function set_header_for_head_req(r, cookie_for) {
    if (r.method.toUpperCase() === 'HEAD') {
        cookie_for['head'] = r.headers.cookie
        if (r.hasHeader("test_header")) {
            r.response.setHeader('test_header', 'foobar')
        } else {
            r.response.setHeader('no_test_header', 'true')
        }
    }
}

module.exports = {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
};
