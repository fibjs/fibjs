/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/KeyObject.d.ts" />
/**
 * @description A parsed X.509 certificate: reads the subject, issuer, validity, extensions,
 *  public key and fingerprints, and checks host names, IP addresses, e-mail addresses and
 *  signatures
 *
 *  An X509Certificate wraps one certificate. TLS peer/local certificates additionally expose the
 *  rest of the received chain through issuerCertificate. It is the object fibjs hands back wherever a
 *  certificate is read: the TLS layer exposes the peer certificate through
 *  TLSSocket#getPeerX509Certificate(), a SecureContext exposes its leaf chain and trusted CAs
 *  through cert and ca, and crypto.generateX509Certificate() returns the certificate it signed.
 *  The getters only read; trust decisions are made by the explicit check and verify members.
 *
 *  Concepts:
 *
 *  - **Subject and issuer**: each is a distinguished name (DN) printed as one RDN per line
 *    with short attribute names (`C=CN`, `O=Example`, `CN=example.com`, `emailAddress=...`).
 *    The subject names the owner, the issuer names the signer; they are equal for a
 *    self-signed certificate. An empty distinguished name is returned as an empty string.
 *  - **Validity window**: validFrom and validTo are UTC timestamps formatted as
 *    `Mmm d HH:MM:SS YYYY GMT` and accepted by `new Date(...)`. No member enforces the window.
 *  - **Subject alternative names**: the SAN extension is the authoritative source for host
 *    names, IP addresses, e-mail addresses and URIs; the CN is only a legacy fallback used
 *    when the relevant SAN entry type is absent **and** the caller passes
 *    `{ subject: 'always' }`. checkHost('a.example.com') returns the
 *    matching name (for example `*.example.com`) or undefined.
 *  - **Fingerprints**: SHA-1, SHA-256 and SHA-512 digests of the DER encoding, printed as
 *    uppercase hex bytes separated by colons (59, 95 and 191 characters long).
 *  - **PEM and DER**: the constructor accepts PEM text/Buffers and DER Buffers; checkIssued
 *    still parses Buffers as PEM. raw returns the DER, and toString()/toJSON() return the PEM.
 *  - **Explicit trust**: checkIssued compares the issuer name, the key identifiers and (when
 *    the issuer asserts one) its key usage, but does not verify the signature; verify checks
 *    the signature with a public key; checkPrivateKey proves that a private key belongs to
 *    the certified public key. Expiry, revocation and the chain are never validated here.
 *
 *  Obtained from:
 *  - `new crypto.X509Certificate(pem)` — one PEM string or Buffer; when it holds several
 *    certificates only the first is parsed;
 *  - `crypto.generateX509Certificate(options)` — the certificate created from a request or
 *    from a subject and public key;
 *  - `TLSSocket#getPeerX509Certificate()` / `TLSSocket#getX509Certificate()` — the peer and
 *    local certificates of a TLS connection;
 *  - `SecureContext#cert` / `SecureContext#ca` — the leaf chain and trusted CAs of a context;
 *  - `crypto.X509Certificate` — the class reference on the crypto module.
 *
 *  Example 1 — create a self-signed certificate and read its fields:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
 *  const cert = crypto.generateX509Certificate({
 *      subject: { C: 'CN', O: 'Example', CN: 'example.com' },
 *      publicKey: privateKey,
 *      serialNumber: 1,
 *      notBefore: new Date(Date.now() - 30 * 86400000),
 *      notAfter: new Date(),
 *      signature: { digest: 'sha256', key: privateKey },
 *      extensions: [
 *          { type: 'basicConstraints', critical: true, ca: true },
 *          { type: 'keyUsage', critical: true, usages: ['digitalSignature', 'keyCertSign'] }
 *      ]
 *  });
 *
 *  console.log(cert.subject.includes('CN=example.com'));       // true
 *  console.log(cert.ca, cert.pathlen);                          // true -1
 *  console.log(Math.round((new Date(cert.validTo) - new Date(cert.validFrom)) / 86400000)); // 30
 *  console.log(/^[0-9A-F]+$/.test(cert.serialNumber));          // true
 *  console.log(cert.keyUsageBits); // [ 'digitalSignature', 'keyCertSign' ]
 *  console.log(cert.publicKey.type, cert.publicKey.asymmetricKeyType); // public ec
 *  console.log(cert.checkPrivateKey(privateKey));               // true
 *  console.log(cert.fingerprint.length, cert.fingerprint256.length,
 *      cert.fingerprint512.length); // 59 95 191
 *  console.log(new crypto.X509Certificate(cert.toString()).raw.equals(cert.raw)); // true
 *  ```
 *
 *  Example 2 — assemble a chain and check signatures:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  const caKeys = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
 *  const caCert = crypto.generateX509Certificate({
 *      subject: { CN: 'Demo CA' },
 *      publicKey: caKeys.privateKey,
 *      serialNumber: 1,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: caKeys.privateKey },
 *      extensions: [{ type: 'basicConstraints', critical: true, ca: true, pathLength: 0 }]
 *  });
 *
 *  const leafKeys = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
 *  const leafCert = crypto.generateX509Certificate({
 *      csr: crypto.createCertificateRequest({ key: leafKeys.privateKey, subject: { CN: 'leaf.example.com' } }),
 *      issuer: caCert,
 *      serialNumber: 2,
 *      notBefore: new Date(Date.now() - 1000),
 *      notAfter: new Date(Date.now() + 1 * 86400000),
 *      signature: { digest: 'sha256', key: caKeys.privateKey }
 *  });
 *
 *  console.log(leafCert.issuer.includes('CN=Demo CA'));          // true
 *  console.log(leafCert.checkIssued(caCert));                    // true
 *  console.log(leafCert.verify(caKeys.publicKey));               // true
 *  console.log(leafCert.checkPrivateKey(leafKeys.privateKey));   // true
 *  console.log(leafCert.raw.equals(new crypto.X509Certificate(leafCert.raw).raw)); // true
 *  ```
 *
 *  Example 3 — parse a certificate with subject alternative names:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  // A certificate issued outside fibjs, with DNS, IP and e-mail subjectAltName entries
 *  const PEM = `-----BEGIN CERTIFICATE-----
 *  MIIB2DCCAX6gAwIBAgIUdetNWr4pDA8JQT1XAQ9AVkPm9d8wCgYIKoZIzj0EAwIw
 *  HTEbMBkGA1UEAwwSc2FuLWNuLmV4YW1wbGUuY29tMB4XDTI2MTAwNjA1MDc0MloX
 *  DTI5MTAwNTA1MDc0MlowHTEbMBkGA1UEAwwSc2FuLWNuLmV4YW1wbGUuY29tMFkw
 *  EwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEhP/TRsA3cf3NqxwJEh6+wf2IBaqy1WWx
 *  fxDRuE1448Q2dxl180VtZlKEdn63LsGrMXFEqHHUj7ryx3Lk8tDA6aOBmzCBmDAd
 *  BgNVHQ4EFgQU91b+ED5YvlkahKXdCJJPYAU7/vEwHwYDVR0jBBgwFoAU91b+ED5Y
 *  vlkahKXdCJJPYAU7/vEwDwYDVR0TAQH/BAUwAwEB/zBFBgNVHREEPjA8gg9zYW4u
 *  ZXhhbXBsZS5jb22HBH8AAAGHEAAAAAAAAAAAAAAAAAAAAAGBEWFkbWluQGV4YW1w
 *  bGUuY29tMAoGCCqGSM49BAMCA0gAMEUCIQCLlHxsdz8hVv4qfcjwdjM3OPJg48dL
 *  ZMILA2v12CInzwIgbUAH+Xpk9fXMhvJ0i8qVx9WRMF9Fv4tt6N7jsNWfomw=
 *  -----END CERTIFICATE-----`;
 *
 *  const cert = new crypto.X509Certificate(PEM);
 *  console.log(cert.subject);                                          // CN=san-cn.example.com
 *  console.log(cert.subjectAltName.includes('IP Address:127.0.0.1'));  // true
 *  console.log(cert.checkHost('san.example.com'));                     // san.example.com
 *  console.log(cert.checkHost('san-cn.example.com'));                  // undefined, SAN wins
 *  console.log(cert.checkHost('san-cn.example.com', { subject: 'always' })); // san-cn.example.com
 *  console.log(cert.checkIP('127.0.0.1'), cert.checkIP('::1'));        // 127.0.0.1 ::1
 *  console.log(cert.checkEmail('admin@example.com'));                  // admin@example.com
 *  ```
 *
 *   Only PEM or DER input is parsed; when the input holds several certificates only the
 *  first is used. The Netscape type and pathlen members are fibjs extensions, and
 *  checkIssued accepts PEM text or a PEM Buffer instead of requiring an X509Certificate.
 *  The Node.js members subjectName, issuerName, version, validFromDate, validToDate,
 *  signature, signatureAlgorithm, signatureAlgorithmOid, extensions and tbs are provided,
 *  and toLegacyObject returns the legacy object. issuerCertificate is undefined for directly
 *  constructed certificates and populated by TLS peer/local certificates.
 *
 */
declare class Class_X509Certificate extends Class_object {
    /**
     * @description Creates an X509Certificate from PEM or DER data
     *
     *      The string form is encoded as UTF-8 and parsed as PEM, so a Buffer holding PEM text
     *      works as well. A Buffer or string holding DER is accepted too. When the input contains
     *      several concatenated certificates only the first is used.
     *      @param cert the certificate data as PEM text/bytes or DER bytes
     *
     */
    constructor(cert: Class_Buffer | ArrayBufferView | ArrayBufferLike | string);

    /**
     * @description The subject distinguished name of the certificate
     *
     *      One RDN per line in RFC 2253 form with short attribute names, in the order they appear
     *      in the certificate, for example `C=US\nO=Example\nCN=example.com`. An empty subject
     *      is returned as an empty string.
     *
     */
    readonly subject: string;

    /**
     * @description The serial number of the certificate as uppercase hexadecimal
     *
     *      Produced by OpenSSL from the DER integer, so leading zero bytes are dropped and the
     *      length is not fixed, for example `CDC1903C210924D7`. Together with the issuer name it
     *      identifies a certificate in OCSP and CRL exchanges.
     *
     */
    readonly serialNumber: string;

    /**
     * @description The public key certified by this certificate
     *
     *      Returned as a public KeyObject: type is 'public' and asymmetricKeyType reports the
     *      algorithm. The object is created on first access and cached, so repeated reads return
     *      the same instance. Pass it to verify, to createPublicKey, or export it with
     *      `KeyObject.export`.
     *
     */
    readonly publicKey: Class_KeyObject;

    /**
     * @description The subject alternative names as a single comma-separated line
     *
     *      The OpenSSL text form: `DNS:name`, `IP Address:1.2.3.4`, `email:...`, `URI:...`,
     *      `DirName:...`, `Registered ID:...` and `othername:...`, for example
     *      `DNS:example.com, IP Address:127.0.0.1, email:admin@example.com`. Values that contain
     *      separators or control characters are quoted and escaped as `\uXXXX`. Returns undefined
     *      when the extension is absent, which is the common case for certificates created by
     *      crypto.generateX509Certificate, since it does not add SAN entries unless the extensions
     *      option asks for them.
     *
     */
    readonly subjectAltName: string | undefined;

    /**
     * @description The authority information access extension, one entry per line
     *
     *      Each line is `<method> - <location>`, for example
     *      `OCSP - URI:http://ocsp.example.com/` or
     *      `CA Issuers - URI:http://ca.example.com/ca.cert`; several entries are separated by
     *      newlines. Returns undefined when the extension is absent.
     *
     */
    readonly infoAccess: string | undefined;

    /**
     * @description The issuer distinguished name of the certificate
     *
     *      Same one-RDN-per-line format as subject, and equal to the subject for a self-signed
     *      certificate. The issuer is metadata of the signature: it says who signed the
     *      certificate, not whether the signer is trusted. When no issuer certificate is supplied,
     *      crypto.generateX509Certificate creates a self-signed certificate and the issuer equals
     *      the subject.
     *
     */
    readonly issuer: string;

    /**
     * @description Whether the certificate is a CA certificate
     *
     *      True when the basic constraints extension marks the certificate as a CA (CA:TRUE),
     *      false when the extension is absent or marks a leaf. X.509 requires the CA flag on
     *      certificates that sign other certificates; a certificate made by
     *      crypto.generateX509Certificate is not a CA unless a basicConstraints extension sets
     *      ca: true.
     *
     */
    readonly ca: boolean;

    /**
     * @description The path length constraint of the CA certificate
     *
     *      The `pathlen` value of the basic constraints extension: the number of intermediate CA
     *      certificates allowed below this one. Returns -1 when the extension or the constraint
     *      is absent, and 0 when the certificate must sign end-entity certificates directly.
     *      Meaningful only when ca is true.
     *
     */
    readonly pathlen: number;

    /**
     * @description The extended key usage extension as an array of dotted-decimal OIDs
     *
     *      Node.js semantics: each element is an OID from the Extended Key Usage extension
     *      (2.5.29.37), for example '1.3.6.1.5.5.7.3.1' for server authentication. Returns
     *      undefined when the extension is absent.
     *
     */
    readonly keyUsage: string[] | undefined;

    /**
     * @description The key usage extension as an array of names
     *
     *      fibjs extension carrying the Key Usage bits (2.5.29.15) that older versions exposed as
     *      keyUsage. Values follow the OpenSSL bit order, so the array is sorted by bit position
     *      and not by the order given to crypto.generateX509Certificate: 'digitalSignature',
     *      'nonRepudiation', 'keyEncipherment', 'dataEncipherment', 'keyAgreement', 'keyCertSign',
     *      'cRLSign' and 'encipherOnly'. Returns undefined when the extension is absent.
     *      'decipherOnly' is listed by older documentation but is rejected as an unknown item.
     *
     */
    readonly keyUsageBits: string[] | undefined;

    /**
     * @description The Netscape certificate type extension as an array of names
     *
     *      The legacy Netscape type list, in bit order: 'client', 'server', 'email', 'objsign',
     *      'reserved', 'sslCA', 'emailCA' and 'objCA'. Returns undefined when the extension is
     *      absent; set it with a netscapeCertType extension passed to crypto.generateX509Certificate.
     *      This member is an extension of the class.
     *
     */
    readonly type: string[] | undefined;

    /**
     * @description The start of the validity period as a UTC timestamp
     *
     *      The OpenSSL text form `Mmm d HH:MM:SS YYYY GMT`, already in UTC and accepted by
     *      `new Date(...)`. The window is not enforced anywhere: compare the value with the
     *      current time yourself when validity matters.
     *
     */
    readonly validFrom: string;

    /**
     * @description The end of the validity period as a UTC timestamp
     *
     *      Same format as validFrom. For certificates created by crypto.generateX509Certificate it
     *      is controlled by the notAfter option. Expiry is not enforced: a TLS handshake checks it,
     *      these getters do not.
     *
     */
    readonly validTo: string;

    /**
     * @description The DER encoding of the first certificate
     *
     *      A Buffer with the raw certificate, independent of the input form. The DER can be written to
     *      a file or embedded in a protocol, and can be passed back to the constructor.
     *
     */
    readonly raw: Class_Buffer;

    /**
     * @description The structured subject distinguished name
     *
     *      `raw` is the complete DER-encoded Name; `rdns` holds the RDNs in encoded order, each
     *      an array of `{ oid, value }` attributes. Attribute values that cannot be converted to
     *      UTF-8 are returned as an empty string.
     *
     */
    readonly subjectName: {
        raw: Class_Buffer;
        rdns: ({
            oid: string;
            value: string;
        }[])[];
    };

    /**
     * @description The structured issuer distinguished name
     *
     *      Same shape as subjectName: `raw` holds the DER encoding of the X509_NAME and `rdns`
     *      groups attributes by their encoded RDN set, preserving their order.
     *
     */
    readonly issuerName: {
        raw: Class_Buffer;
        rdns: ({
            oid: string;
            value: string;
        }[])[];
    };

    /**
     * @description The certificate version: 1, 2 or 3
     *
     *      A certificate without an encoded version field is version 1.
     *
     */
    readonly version: number;

    /**
     * @description The start of the validity period as a Date
     *
     *      Seconds precision; an unparsable notBefore produces an invalid Date.
     *
     */
    readonly validFromDate: Date;

    /**
     * @description The end of the validity period as a Date
     *
     *      Seconds precision; an unparsable notAfter produces an invalid Date.
     *
     */
    readonly validToDate: Date;

    /**
     * @description The certificate signature
     *
     *      `algorithm.oid` is the dotted-decimal algorithm OID, `algorithm.parameters` the
     *      complete DER-encoded parameters (omitted when the algorithm has none), and `value` a
     *      Buffer with the signature bytes.
     *
     */
    readonly signature: {
        algorithm: {
            oid: string;
            parameters?: Class_Buffer;
        };
        value: Class_Buffer;
    };

    /**
     * @description The signature algorithm name
     *
     *      Examples: `ecdsa-with-SHA256`, `ED25519`, `sha256WithRSAEncryption`. An OID that OpenSSL
     *      cannot resolve is reported as an error; signatureAlgorithmOid does not depend on the
     *      name mapping.
     *
     */
    readonly signatureAlgorithm: string;

    /**
     * @description The signature algorithm OID in dotted-decimal form
     *
     *      For example `1.2.840.113549.1.1.11` for sha256WithRSAEncryption. The OID is returned
     *      even when OpenSSL cannot map it to a known algorithm name.
     *
     */
    readonly signatureAlgorithmOid: string;

    /**
     * @description All certificate extensions in encoded order
     *
     *      An array of `{ oid, critical, value }`; `value` contains the `extnValue` bytes without
     *      the OCTET STRING tag and length. Repeated OIDs are preserved. Each access returns new
     *      objects and Buffers.
     *
     */
    readonly extensions: {
        oid: string;
        critical: boolean;
        value: Class_Buffer;
    }[];

    /**
     * @description The raw DER encoding of the TBSCertificate
     *
     *      The exact bytes covered by the certificate signature; each access returns a new
     *      Buffer.
     *
     */
    readonly tbs: Class_Buffer;

    /**
     * @description The issuer certificate when one is available
     *
     *      Undefined for directly constructed certificates; TLS peer certificates expose the
     *      next certificate in the chain, with the same object cached on repeated access.
     *
     */
    readonly issuerCertificate: Class_X509Certificate | undefined;

    /**
     * @description The SHA-1 fingerprint of the DER encoding
     *
     *      Uppercase hexadecimal bytes separated by colons, 59 characters long, for example
     *      `B0:69:4C:35:...`. Fingerprints are stable identifiers used to pin a certificate;
     *      prefer fingerprint256 for new code because SHA-1 is no longer collision resistant.
     *
     */
    readonly fingerprint: string;

    /**
     * @description The SHA-256 fingerprint of the DER encoding
     *
     *      Uppercase hexadecimal bytes separated by colons, 95 characters long. This is the
     *      fingerprint to pin or compare in new code.
     *
     */
    readonly fingerprint256: string;

    /**
     * @description The SHA-512 fingerprint of the DER encoding
     *
     *      Uppercase hexadecimal bytes separated by colons, 191 characters long.
     *
     */
    readonly fingerprint512: string;

    /**
     * @description Checks whether the certificate matches an e-mail address
     *
     *      Returns email when the address matches and undefined when it does not. By default only
     *      the SAN e-mail entries are consulted; `{ subject: 'always' }` falls back to the
     *      e-mailAddress RDN of the subject, and `{ subject: 'never' }` disables that fallback
     *      (SAN entries are still matched). A non-matching address, even one that is not a valid
     *      mailbox, simply returns undefined; only an address holding an embedded NUL byte throws
     *      `Invalid name` (ERR_INVALID_ARG_VALUE). An unknown options.subject value throws
     *      ERR_INVALID_ARG_VALUE.
     *
     *      options supports the following properties:
     *      - subject: 'default', 'always' or 'never'. Default: 'default'.
     *
     *      Example: the subject e-mailAddress entry is only used with subject: 'always':
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const cert = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({
     *          key: privateKey,
     *          subject: { CN: 'mailer', emailAddress: 'admin@example.com' }
     *      }),
     *          issuer: crypto.generateX509Certificate({ subject: { CN: 'Demo CA' }, publicKey: privateKey, serialNumber: 1, notBefore: new Date(Date.now() - 1000), notAfter: new Date(Date.now() + 86400000), signature: { digest: 'sha256', key: privateKey }, extensions: [{ type: 'basicConstraints', critical: true, ca: true }] }),
     *          serialNumber: 3,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: privateKey }
     *      });
     *
     *      // No SAN e-mail address: the default does not consult the subject
     *      console.log(cert.checkEmail('admin@example.com'));                        // undefined
     *      console.log(cert.checkEmail('admin@example.com', { subject: 'always' })); // admin@example.com
     *      console.log(cert.checkEmail('other@example.com', { subject: 'always' })); // undefined
     *      console.log(cert.checkEmail('admin@example.com', { subject: 'never' }));  // undefined
     *      ```
     *      @param email the e-mail address to match
     *      @param options the options
     *      @return returns email on a match, undefined otherwise
     *
     */
    checkEmail(email: string, options?: {
        subject?: string;
    }): string | undefined;

    /**
     * @description Checks whether the certificate matches a host name
     *
     *      Returns the name that matched (the exact name or the wildcard pattern as stored in the
     *      certificate) or undefined. Matching is case-insensitive and uses the SAN DNS entries.
     *      The CN of the subject is consulted only with `{ subject: 'always' }`. A leading `*.`
     *      matches a single label by default; `foo*` is a partial wildcard. Both are matched
     *      against the certificate text, not the queried name.
     *
     *      options supports the following properties:
     *      - subject: 'default', 'always' or 'never'. Default: 'default'.
     *      - wildcards: allow wildcard patterns. Default: true.
     *      - partialWildcards: allow partial patterns such as `foo*`. Default: true.
     *      - multiLabelWildcards: when true, `*.example.com` also matches
     *        `a.b.example.com`. Default: false.
     *      - singleLabelSubdomains: restrict wildcards to one label. Default: false.
     *
     *      A name holding an embedded NUL byte throws `Invalid name` (ERR_INVALID_ARG_VALUE);
     *      other non-matching names, malformed or not, return undefined. An unknown subject value
     *      throws ERR_INVALID_ARG_VALUE. The boolean options reject non-boolean values with a
     *      TypeError [20005].
     *
     *      Example: wildcard and partial wildcard matching:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      const { privateKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const wildcard = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({ key: privateKey, subject: { CN: '*.example.com' } }),
     *          issuer: crypto.generateX509Certificate({ subject: { CN: 'Demo CA' }, publicKey: privateKey, serialNumber: 1, notBefore: new Date(Date.now() - 1000), notAfter: new Date(Date.now() + 86400000), signature: { digest: 'sha256', key: privateKey }, extensions: [{ type: 'basicConstraints', critical: true, ca: true }] }),
     *          serialNumber: 4,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: privateKey }
     *      });
     *
     *      console.log(wildcard.checkHost('a.example.com', { subject: 'always' }));  // *.example.com
     *      console.log(wildcard.checkHost('A.EXAMPLE.COM', { subject: 'always' }));  // *.example.com
     *      console.log(wildcard.checkHost('a.b.example.com', { subject: 'always' })); // undefined
     *      console.log(wildcard.checkHost('a.b.example.com', { subject: 'always', multiLabelWildcards: true })); // *.example.com
     *      console.log(wildcard.checkHost('a.example.com', { subject: 'always', wildcards: false })); // undefined
     *
     *      const partial = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({ key: privateKey, subject: { CN: 'foo*.example.com' } }),
     *          issuer: crypto.generateX509Certificate({ subject: { CN: 'Demo CA' }, publicKey: privateKey, serialNumber: 1, notBefore: new Date(Date.now() - 1000), notAfter: new Date(Date.now() + 86400000), signature: { digest: 'sha256', key: privateKey }, extensions: [{ type: 'basicConstraints', critical: true, ca: true }] }),
     *          serialNumber: 5,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: privateKey }
     *      });
     *      console.log(partial.checkHost('foobar.example.com', { subject: 'always' })); // foo*.example.com
     *      console.log(partial.checkHost('foobar.example.com', { subject: 'always', partialWildcards: false })); // undefined
     *      ```
     *      @param name the host name to match
     *      @param options the options
     *      @return returns the matching name from the certificate, undefined otherwise
     *
     */
    checkHost(name: string, options?: {
        subject?: string;
        wildcards?: boolean;
        partialWildcards?: boolean;
        multiLabelWildcards?: boolean;
        singleLabelSubdomains?: boolean;
    }): string | undefined;

    /**
     * @description Checks whether the certificate matches an IP address
     *
     *      The address must appear as an iPAddress entry of the SAN extension; the subject is
     *      never consulted, so a certificate that only carries a CN does not match any address and
     *      address checking always requires a certificate built with IP SAN entries. IPv4 and IPv6
     *      accept their usual text forms ('127.0.0.1', '::1'). Returns ip on a match and undefined
     *      otherwise; a malformed address throws ERR_INVALID_STATE.
     *      @param ip the IPv4 or IPv6 address to match
     *      @return returns ip on a match, undefined otherwise
     *
     */
    checkIP(ip: string): string | undefined;

    /**
     * @description Checks whether the certificate claims to be issued by another one
     *
     *      The issuer may be an X509Certificate, a PEM string or a Buffer holding PEM text. The
     *      check compares the issuer name and key identifiers and rejects an issuer whose key
     *      usage extension asserts no certificate signing, but the signature, the validity
     *      window and the chain are not verified, so a certificate that carries the same issuer
     *      name but was signed by another key still passes. Use verify with the issuer public key
     *      to check the signature. A Buffer is parsed as PEM, so DER bytes are rejected.
     *
     *      Example: the issuer name matches even when the signature does not:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      const caKeys = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const leafKeys = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const leaf = crypto.generateX509Certificate({
     *          csr: crypto.createCertificateRequest({ key: leafKeys.privateKey, subject: { CN: 'leaf.example.com' } }),
     *          issuer: crypto.generateX509Certificate({ subject: { CN: 'Demo CA' }, publicKey: caKeys.privateKey, serialNumber: 1, notBefore: new Date(Date.now() - 1000), notAfter: new Date(Date.now() + 86400000), signature: { digest: 'sha256', key: caKeys.privateKey }, extensions: [{ type: 'basicConstraints', critical: true, ca: true }] }),
     *          serialNumber: 6,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: caKeys.privateKey }
     *      });
     *
     *      // Another certificate that uses the same issuer name but a different key
     *      const sameName = crypto.generateX509Certificate({
     *          subject: { CN: 'Demo CA' },
     *          publicKey: leafKeys.privateKey,
     *          serialNumber: 7,
     *          notBefore: new Date(Date.now() - 1000),
     *          notAfter: new Date(Date.now() + 1 * 86400000),
     *          signature: { digest: 'sha256', key: leafKeys.privateKey },
     *          extensions: [{ type: 'basicConstraints', critical: true, ca: true }]
     *      });
     *
     *      console.log(leaf.checkIssued(sameName));       // true, the issuer name matches
     *      console.log(leaf.checkIssued(sameName.toString())); // true, PEM strings are accepted
     *      console.log(leaf.verify(caKeys.publicKey));    // true, the real signature verifies
     *      console.log(leaf.verify(sameName.publicKey));  // false, the key does not match
     *      ```
     *      @param issuer the issuer certificate, PEM text or PEM bytes
     *      @return returns true when the issuer matches, false otherwise
     *
     */
    checkIssued(issuer: Class_X509Certificate | Class_Buffer | ArrayBufferView | ArrayBufferLike | string): boolean;

    /**
     * @description Checks whether a private key belongs to the certificate
     *
     *      Returns true when privateKey is the private half of the public key certified by this
     *      certificate, false for another private key. The argument must be a private KeyObject:
     *      a public or secret key throws TypeError [20004]. A TLS server performs this check at
     *      configuration time; see verify for signatures over the certificate.
     *      @param privateKey the private key to check
     *      @return returns true when the key matches, false otherwise
     *
     */
    checkPrivateKey(privateKey: Class_KeyObject): boolean;

    /**
     * @description Verifies the certificate signature with a public key
     *
     *      Returns true when the signature over the certificate was made by the private key that
     *      matches publicKey, false otherwise. The key must be a public KeyObject: a private key
     *      throws TypeError [20004]. Only the signature is checked - the issuer name, the validity
     *      window and the chain are not inspected - so combine it with checkIssued or an explicit
     *      policy when validating a certificate.
     *      @param publicKey the public key to verify the signature with
     *      @return returns true when the signature verifies, false otherwise
     *
     */
    verify(publicKey: Class_KeyObject): boolean;

    /**
     * @description Returns the legacy certificate object used by the old tls API
     *
     *      Mirrors Node.js: `subject` and `issuer` are maps keyed by the OpenSSL short
     *      attribute name (`C`, `O`, `CN`, `emailAddress`, ...); `subjectaltname` and
     *      `infoAccess` are the text forms or undefined. RSA certificates fill `modulus`
     *      (uppercase hexadecimal), `exponent` (`0x...`), `pubkey` (SubjectPublicKeyInfo
     *      DER) and `bits`; EC certificates fill `pubkey` (uncompressed point), `bits`,
     *      `asn1Curve` and `nistCurve`; Ed25519 leaves those fields undefined.
     *      `ext_key_usage` is the EKU OID array or undefined. Every key is present even
     *      when its value is undefined, matching Node.js.
     *      @return returns the legacy certificate object
     *
     */
    toLegacyObject(): {
        subject: FIBJS.StringMap;
        issuer: FIBJS.StringMap;
        subjectaltname: string | undefined;
        infoAccess: string | undefined;
        ca: boolean;
        modulus: string | undefined;
        exponent: string | undefined;
        pubkey: Class_Buffer | undefined;
        bits: number | undefined;
        valid_from: string;
        valid_to: string;
        fingerprint: string;
        fingerprint256: string;
        fingerprint512: string;
        ext_key_usage: string[] | undefined;
        serialNumber: string;
        raw: Class_Buffer;
        asn1Curve: string | undefined;
        nistCurve: string | undefined;
    };

}

