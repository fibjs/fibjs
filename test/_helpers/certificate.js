// Test-only certificate builder: signs a CSR with crypto.generateX509CertificateSync.
// It creates the issuer certificate from the supplied subject and key so each
// fixture is self-contained; production code never needs this helper.
var crypto = require('crypto');

var serial = 1n;

function nextSerial() {
    return serial++;
}

function subjectToArray(subject) {
    return Object.keys(subject || {}).map((name) => ({ name, value: subject[name] }));
}

function signatureOptions(key, digest) {
    var signature = { key };
    if (digest)
        signature.digest = digest;
    return signature;
}

function signCertificate(req, options) {
    options = options || {};

    var key = options.key;
    if (!key)
        throw new Error('signCertificate helper requires options.key');

    var validFrom = options.validFrom || new Date();
    var validTo = options.validTo || new Date(validFrom.getTime() + (options.days || 100) * 86400000);
    var digest = options.hashAlgorithm;

    var issuerSubject = options.issuer;
    if (!issuerSubject || Object.keys(issuerSubject).length === 0) {
        // A request may have an empty subject; the generator still needs a
        // stable issuer for the fixture.
        issuerSubject = { CN: 'fibjs test issuer' };
    }

    var issuer = crypto.generateX509CertificateSync({
        subject: subjectToArray(issuerSubject),
        publicKey: crypto.createPublicKey(key),
        serialNumber: nextSerial(),
        notBefore: new Date(new Date() - 1000),
        notAfter: new Date(Date.now() + 365 * 86400000),
        signature: signatureOptions(key, digest),
        extensions: [
            { type: 'basicConstraints', critical: true, ca: true },
            { type: 'keyUsage', critical: true, usages: ['keyCertSign', 'crlSign'] },
            { type: 'subjectKeyIdentifier', value: 'auto' },
        ],
    });

    var extensions = [
        {
            type: 'basicConstraints',
            critical: true,
            ca: options.ca === true || options.pathlen >= 0,
            pathLength: options.pathlen === undefined ? -1 : options.pathlen,
        },
    ];

    if (options.keyUsage)
        extensions.push({ type: 'keyUsage', critical: true, usages: options.keyUsage });
    if (options.type)
        extensions.push({ type: 'netscapeCertType', critical: false, usages: options.type });

    return crypto.generateX509CertificateSync({
        csr: req,
        extensions,
        serialNumber: nextSerial(),
        notBefore: validFrom,
        notAfter: validTo,
        signature: signatureOptions(key, digest),
        issuer,
    });
}

module.exports = { signCertificate };
