var crypto = require('crypto');
var tls = require('tls');
var coroutine = require('coroutine');
var signCertificate = require('../_helpers/certificate').signCertificate;

var pk = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
var pk1 = crypto.generateKeyPair('rsa', { modulusLength: 2048 });

var ca = signCertificate(crypto.createCertificateRequest({
    key: pk.privateKey,
    subject: { CN: 'fibjs.org' }
}), {
    key: pk.privateKey,
    ca: true,
    issuer: { CN: 'fibjs.org' }
});

var crt = signCertificate(crypto.createCertificateRequest({
    key: pk1.privateKey,
    subject: { CN: 'localhost' }
}), {
    key: pk.privateKey,
    issuer: { CN: 'fibjs.org' }
});

var connectOpts = { rejectUnauthorized: false, rejectUnverified: false };
var PREFACE = Buffer.from('PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n');
var HEADERS_200 = Buffer.from([0x88]);

function beFrame(type, flags, streamId, payload) {
    var len = payload ? payload.length : 0;
    var head = Buffer.alloc(9);
    head[0] = (len >> 16) & 0xff;
    head[1] = (len >> 8) & 0xff;
    head[2] = len & 0xff;
    head[3] = type;
    head[4] = flags;
    head[5] = (streamId >> 24) & 0x7f;
    head[6] = (streamId >> 16) & 0xff;
    head[7] = (streamId >> 8) & 0xff;
    head[8] = streamId & 0xff;
    return payload ? Buffer.concat([head, payload]) : head;
}

function hpackInt(value, prefixBits, prefixMask) {
    var max = (1 << prefixBits) - 1;
    if (value < max)
        return [prefixMask | value];
    var out = [prefixMask | max];
    value -= max;
    while (value >= 128) {
        out.push((value & 0x7f) | 0x80);
        value = (value - (value & 0x7f)) / 128;
    }
    out.push(value);
    return out;
}

function hpackString(str) {
    var b = Buffer.from(str);
    return Buffer.concat([Buffer.from(hpackInt(b.length, 7, 0x00)), b]);
}

function hpackLiteral(name, value) {
    return Buffer.concat([Buffer.from([0x00]), hpackString(name), hpackString(value)]);
}

function settingsFrame(entries) {
    var payload = Buffer.alloc(entries.length * 6);
    for (var i = 0; i < entries.length; i++) {
        var id = entries[i][0], val = entries[i][1];
        var off = i * 6;
        payload[off] = (id >> 8) & 0xff;
        payload[off + 1] = id & 0xff;
        payload[off + 2] = (val >>> 24) & 0xff;
        payload[off + 3] = (val >>> 16) & 0xff;
        payload[off + 4] = (val >>> 8) & 0xff;
        payload[off + 5] = val & 0xff;
    }
    return beFrame(4, 0, 0, payload);
}

function goawayFrame(lastStreamId, errorCode, opaque) {
    var extra = opaque ? opaque.length : 0;
    var payload = Buffer.alloc(8 + extra);
    payload[0] = (lastStreamId >> 24) & 0x7f;
    payload[1] = (lastStreamId >> 16) & 0xff;
    payload[2] = (lastStreamId >> 8) & 0xff;
    payload[3] = lastStreamId & 0xff;
    payload[4] = (errorCode >>> 24) & 0xff;
    payload[5] = (errorCode >>> 16) & 0xff;
    payload[6] = (errorCode >>> 8) & 0xff;
    payload[7] = errorCode & 0xff;
    if (opaque)
        opaque.copy(payload, 8);
    return beFrame(7, 0, 0, payload);
}

function parseFrames(data) {
    var buf = Buffer.from(data);
    if (buf.length >= PREFACE.length && buf.slice(0, PREFACE.length).equals(PREFACE))
        buf = buf.slice(PREFACE.length);
    var pos = 0;
    var frames = [];
    while (buf.length - pos >= 9) {
        var len = (buf[pos] << 16) | (buf[pos + 1] << 8) | buf[pos + 2];
        if (buf.length - pos < 9 + len)
            break;
        frames.push({
            type: buf[pos + 3],
            flags: buf[pos + 4],
            streamId: ((buf[pos + 5] & 0x7f) << 24) | (buf[pos + 6] << 16)
                | (buf[pos + 7] << 8) | buf[pos + 8],
            length: len,
            payload: buf.slice(pos + 9, pos + 9 + len)
        });
        pos += 9 + len;
    }
    return frames;
}

function waitUntil(pred, timeoutMs) {
    var deadline = Date.now() + (timeoutMs || 1000);
    while (!pred() && Date.now() < deadline)
        coroutine.sleep(5);
    return pred();
}

function makeServerContext(alpn) {
    return tls.createSecureContext({
        key: pk1.privateKey.export(),
        cert: crt.toString(),
        requestCert: false,
        alpnProtocols: alpn || ['h2']
    }, true);
}

module.exports = {
    pk1: pk1,
    ca: ca,
    crt: crt,
    connectOpts: connectOpts,
    PREFACE: PREFACE,
    HEADERS_200: HEADERS_200,
    beFrame: beFrame,
    hpackInt: hpackInt,
    hpackString: hpackString,
    hpackLiteral: hpackLiteral,
    settingsFrame: settingsFrame,
    goawayFrame: goawayFrame,
    parseFrames: parseFrames,
    waitUntil: waitUntil,
    makeServerContext: makeServerContext
};
