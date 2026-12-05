/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/KeyObject.d.ts" />
/**
 * @description An X.509 certificate request (CSR): a subject and a public key signed by the
 *  matching private key, ready to be turned into a certificate
 *
 *  A CSR proves possession of a private key and asks an issuer to certify the public key. It
 *  is created by crypto.createCertificateRequest, either from an options object (key material
 *  plus subject) or by parsing an existing PEM/DER request. Sign it with
 *  crypto.generateX509Certificate({ csr: req, ... }): the subject and public key are copied
 *  from the request, while the issuer certificate, serial, validity and extensions come from
 *  the generator options. The request itself is not a certificate and has no chain.
 *
 *  Concepts:
 *
 *  - **Signing request**: a CSR carries the subject DN, the public key and attributes, and is
 *    signed by the matching private key so that the issuer can verify that the requester owns
 *    the key. checkPrivateKey performs that check; it is the only verification member here.
 *  - **Subject and extensions**: subject is the DN requested by the applicant; subjectAltName
 *    and infoAccess expose extensions when a parsed request carries them. Requests created by
 *    fibjs contain no extensions, so those members are undefined for them, and the generator
 *    does not copy request extensions unless they are listed in `extensions`.
 *  - **Issuing**: generateX509Certificate signs the request with the issuer private key (which
 *    may differ from the request key), copies the subject and public key, and applies the
 *    explicit extensions. The result is a regular X509Certificate; verify it with the issuer
 *    public key to confirm the signature.
 *  - **PEM and DER**: createCertificateRequest parses PEM text, PEM bytes and DER bytes.
 *  - **Notes**: this class and
 *    crypto.createCertificateRequest are extensions.
 *
 *  Obtained from:
 *  - `crypto.createCertificateRequest({ key, subject, hashAlgorithm })` — create a request
 *    from key material;
 *  - `crypto.createCertificateRequest(pemOrDer)` — parse an existing PEM or DER request from a
 *    string or a Buffer.
 *    The class is not exported as crypto.X509CertificateRequest, so the factory above is the
 *    only way to obtain an instance.
 *
 *  Example 1 — create a request and inspect it:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  const { privateKey, publicKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
 *  const req = crypto.createCertificateRequest({
 *      key: privateKey,
 *      subject: { C: 'CN', O: 'Example', CN: 'example.com' }
 *  });
 *
 *  console.log(req.subject.includes('CN=example.com'));                 // true
 *  console.log(req.publicKey.type, req.publicKey.asymmetricKeyType);    // public ec
 *  console.log(req.toString().startsWith('-----BEGIN CERTIFICATE REQUEST-----')); // true
 *  console.log(req.subjectAltName);                                     // undefined
 *  console.log(req.checkPrivateKey(privateKey));                        // true
 *  try {
 *      req.checkPrivateKey(publicKey);
 *  } catch (e) {
 *      console.log(e.name, e.number);                                   // ERR_INVALID_STATE
 *  }
 *
 *  // The PEM round-trips through the parser and the DER body matches
 *  const parsed = crypto.createCertificateRequest(req.toString());
 *  console.log(parsed.subject === req.subject);   // true
 *  console.log(parsed.raw.equals(req.raw));       // true
 *  ```
 *
 *  Example 2 — sign the request and verify the certificate:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  const caKeys = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
 *  const caCert = crypto.generateX509Certificate({
 *      subject: [{ name: 'CN', value: 'Demo CA' }],
 *      publicKey: caKeys.publicKey,
 *      serialNumber: 1n,
 *      notBefore: new Date(),
 *      notAfter: new Date(Date.now() + 86400000),
 *      signature: { digest: 'sha256', key: caKeys.privateKey },
 *      extensions: [
 *          { type: 'basicConstraints', critical: true, ca: true },
 *          { type: 'keyUsage', critical: true, usages: ['keyCertSign', 'crlSign'] },
 *      ],
 *  });
 *
 *  const leafKeys = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
 *  const req = crypto.createCertificateRequest(
 *      { key: leafKeys.privateKey, subject: { CN: 'shop.example.com' } });
 *  const cert = crypto.generateX509Certificate({
 *      csr: req,
 *      extensions: [
 *          { type: 'keyUsage', critical: true, usages: ['digitalSignature', 'keyEncipherment'] },
 *          { type: 'extendedKeyUsage', usages: ['serverAuth'] },
 *      ],
 *      serialNumber: 2n,
 *      notBefore: new Date(),
 *      notAfter: new Date(Date.now() + 7 * 86400000),
 *      signature: { digest: 'sha256', key: caKeys.privateKey },
 *      issuer: caCert,
 *  });
 *
 *  console.log(cert.subject.includes('CN=shop.example.com')); // true
 *  console.log(cert.issuer.includes('CN=Demo CA'));           // true
 *  console.log(cert.ca, cert.pathlen);                        // false -1
 *  console.log(cert.keyUsage); // [ 'digitalSignature', 'keyEncipherment' ]
 *  console.log(cert.checkIssued(caCert));                     // true
 *  console.log(cert.verify(caKeys.publicKey));                // true
 *  console.log(cert.checkPrivateKey(leafKeys.privateKey));    // true
 *  ```
 *
 */
declare class Class_X509CertificateRequest extends Class_object {
    /**
     * @description The subject distinguished name of the request
     *
     *      One RDN per line in RFC 2253 form, for example `C=CN\nO=Example\nCN=example.com`, in
     *      the order the entries were passed to createCertificateRequest. A request created
     *      without a subject is valid and returns an empty string.
     *
     */
    readonly subject: string;

    /**
     * @description The subject distinguished name as raw DER and decoded RDNs
     *
     *      The same shape as X509Certificate#subjectName: `raw` is the complete DER-encoded
     *      Name and `rdns` groups the attributes of each relative distinguished name. A valid
     *      empty name has an empty `rdns` array.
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
     * @description The PKCS#10 request version
     *
     *      X.509 CSR version 1, encoded as 0 in PKCS#10 and reported as `1` here, matching
     *      X509Certificate#version.
     *
     */
    readonly version: number;

    /**
     * @description The request signature and its algorithm
     *
     *      The same shape as X509Certificate#signature: the algorithm OID, optional DER
     *      parameters and the signature octets. Reading this member does not verify the
     *      signature; use checkPrivateKey for key possession.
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
     * @description The signature algorithm name reported by OpenSSL
     *
     *      This is the long OpenSSL name for the algorithm that signed the request, for
     *      example `sha256WithRSAEncryption` or `ecdsa-with-SHA256`. An OID that OpenSSL
     *      cannot resolve is reported as an error, like a damaged request;
     *      signatureAlgorithmOid does not depend on the name mapping.
     *
     */
    readonly signatureAlgorithm: string;

    /**
     * @description The signature algorithm OID in dotted-decimal form
     *
     *      The canonical dotted-decimal OID of the algorithm that signed the request, for
     *      example `1.2.840.113549.1.1.11` for RSA with SHA-256. Unlike signatureAlgorithm it
     *      does not depend on OpenSSL having a short or long name for the algorithm.
     *
     */
    readonly signatureAlgorithmOid: string;

    /**
     * @description The extensions requested by the CSR
     *
     *      Each entry exposes the extension OID, its critical flag and the raw extnValue
     *      bytes, in the order they appear in the request. A request created by fibjs has no
     *      extensions, so this is an empty array.
     *
     */
    readonly extensions: {
        oid: string;
        critical: boolean;
        value: Class_Buffer;
    }[];

    /**
     * @description The DER-encoded CertificationRequestInfo covered by the signature
     *
     *      Unlike raw, which contains the complete PKCS#10 request, this member contains only
     *      the CertificationRequestInfo: the exact bytes the signature covers. It is copied
     *      from the request encoding, not reconstructed from decoded fields.
     *
     */
    readonly tbs: Class_Buffer;

    /**
     * @description The public key carried by the request
     *
     *      Returned as a public KeyObject (type 'public', asymmetricKeyType reports the algorithm),
     *      the key that generateX509Certificate copies into the certificate when `csr` is used.
     *      Export it with KeyObject.export, for example as SPKI PEM, to compare it with a
     *      certificate or hand it to another tool.
     *
     */
    readonly publicKey: Class_KeyObject;

    /**
     * @description The subject alternative names of the request
     *
     *      The same comma-separated OpenSSL text as X509Certificate#subjectAltName (`DNS:name`,
     *      `IP Address:...`, `email:...`). Requests created by crypto.createCertificateRequest
     *      never carry the extension, so this is undefined for them; a request parsed from another
     *      tool may expose it. generateX509Certificate does not copy it unless the caller adds a
     *      subjectAltName extension explicitly.
     *
     */
    readonly subjectAltName: string | undefined;

    /**
     * @description The authority information access extension of the request
     *
     *      One entry per line in the form `<method> - <location>`, the same format as
     *      X509Certificate#infoAccess. Undefined for requests created by fibjs, which add no
     *      extensions, and not copied into the certificate unless the caller lists it explicitly.
     *
     */
    readonly infoAccess: string | undefined;

    /**
     * @description The DER encoding of the request
     *
     *      A Buffer with the raw PKCS#10 request, suitable for sending to a CA or storing. The
     *      parser accepts PEM and DER; the same bytes round-trip through
     *      createCertificateRequest.
     *
     */
    readonly raw: Class_Buffer;

    /**
     * @description Checks whether a private key matches the request
     *
     *      Returns true when privateKey is the private half of the public key in the request,
     *      false for another private key. The argument must be a private KeyObject: a public or
     *      secret KeyObject throws Error [ERR_INVALID_STATE] with the message "key must be a private
     *      KeyObject.", and a value that is not a KeyObject fails the argument type check with a
     *      TypeError [20005] (X509Certificate#checkPrivateKey raises TypeError [20004] instead).
     *      A CA uses this check to confirm that the applicant owns the key before issuing.
     *
     *      Example: prove the request owns a private key:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      const { privateKey, publicKey } = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const other = crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' });
     *      const req = crypto.createCertificateRequest(
     *          { key: privateKey, subject: { CN: 'example.com' } });
     *
     *      console.log(req.checkPrivateKey(privateKey));       // true
     *      console.log(req.checkPrivateKey(other.privateKey)); // false
     *      try {
     *          req.checkPrivateKey(publicKey);
     *      } catch (e) {
     *          console.log(e.name, e.number);                  // ERR_INVALID_STATE
     *      }
     *      ```
     *      @param privateKey the private key to check
     *      @return returns true when the key matches, false otherwise
     *
     */
    checkPrivateKey(privateKey: Class_KeyObject): boolean;

}

