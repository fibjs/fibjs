/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/EventEmitter.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/KeyObject.d.ts" />
/**
 * @description Streaming message-digest (hash) object, also used for HMAC
 *
 *  A Digest computes a fixed-length fingerprint of a byte stream. crypto.createHash
 *  returns an unkeyed digest of a chosen algorithm (for example 'sha256'), while
 *  crypto.createHmac returns the same class computing a keyed digest; for short data
 *  the one-shot crypto.hash function is usually simpler.
 *
 *  Concepts:
 *  - **Streaming vs one-shot**: feed the object with any number of update() calls and
 *    finish with digest(). update() returns the object, so calls can be chained;
 *    digest() is a terminal operation that returns the fingerprint.
 *  - **Stream interface**: createHash/createHmac return the same object,
 *    which also implements the stream face: `source.pipe(hash)` and
 *    `hash.write(chunk)` feed it natively, `hash.end()` finalizes it,
 *    `hash.read()` returns the digest in chunks (honouring setEncoding), and
 *    `hash.pipe(destination)` forwards the finalized digest. This shape lets a
 *    stream pipeline feed the digest and read the result.
 *  - **One-shot rule**: after digest() the object is finalized. Any further update(),
 *    digest() or size access throws "digest has been called". Create a new object to compute another value.
 *  - **Encodings**: update() decodes string data with its codec argument; digest()
 *    encodes the result with the requested codec. Next to the Buffer encodings ('hex',
 *    'base64', 'utf8', ...) fibjs accepts 'base32', 'base58' and the iconv character
 *    sets.
 *  - **Algorithms and size**: names come from crypto.getHashes and are matched
 *    case-insensitively ('sha256', 'SHA-256' and 'sha-256' all work). `size` reports
 *    the output length in bytes, including the default length of XOF algorithms such
 *    as shake128. HMAC binds the message to a secret key; compare tags with
 *    crypto.timingSafeEqual instead of ==.
 *
 *  Obtained from:
 *  - `crypto.createHash(algorithm)` — unkeyed digest;
 *  - `crypto.createHmac(algorithm, key)` — keyed digest (HMAC);
 *  - `new crypto.Hash(algorithm)` / `new crypto.Hmac(algorithm, key)` — the two constructor
 *    forms of the same objects;
 *  - `crypto.hash(algorithm, data[, options])` — one-shot digest for short data (there
 *    is no one-shot HMAC helper; use createHmac).
 *
 *  Example 1 — streaming SHA-512 with chunked updates:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  // update() returns the object, so calls can be chained.
 *  const digest = crypto.createHash('sha512').update('hello').update('world');
 *  console.log(digest.digest('hex'));
 *  // 1594244d52f2d8c12b142bb61f47bc2eaf503d6d9ca8480cae9fcf112f66e496
 *  // 7dc5e8fa98285e36db8af1b8ffa8b84cb15e0fbcf836c3deb803c13f37659a60
 *  console.log(crypto.createHash('sha256').size); // 32
 *  ```
 *
 *  Example 2 — digest() is terminal:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  const digest = crypto.createHash('sha256').update('abc');
 *  console.log(digest.digest('hex').slice(0, 8)); // ba7816bf
 *
 *  try {
 *      digest.update('def');
 *  } catch (e) {
 *      console.log(e.message); // digest has been called
 *  }
 *  ```
 *
 *  Example 3 — HMAC and alternate encodings:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  // An HMAC mixes in a secret key, so only key holders can recompute the tag.
 *  const tag = crypto.createHmac('sha256', 'key')
 *      .update('The quick brown fox jumps over the lazy dog')
 *      .digest('hex');
 *  console.log(tag);
 *  // f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8
 *
 *  // A secret KeyObject gives the same tag as the raw bytes.
 *  const same = crypto.createHmac('sha256', crypto.createSecretKey('key'))
 *      .update('The quick brown fox jumps over the lazy dog')
 *      .digest('hex') === tag;
 *  console.log(same); // true
 *
 *  // fibjs also accepts base32 and base58 output encodings.
 *  console.log(crypto.createHash('sha256').update('abc').digest('base32'));
 *  // xj4bnp4pahh6uqkbidpf3lrceoyagyndsylxvhfucd7wd4qacwwq
 *  ```
 *
 */
declare class Class_Digest extends Class_EventEmitter {
    /**
     * @description Digest constructor, creates an empty unkeyed digest
     *
     *      The constructor form of crypto.createHash: algorithm is a name from crypto.getHashes,
     *      matched case-insensitively ('sha256', 'SHA-256' and 'sha-256' are the same name), and the
     *      object starts empty and ready for update(); digest() returns the same value the factory
     *      built object returns. An unknown name throws a TypeError with code
     *      ERR_CRYPTO_INVALID_DIGEST, exactly like crypto.createHash.
     *
     *      Example — the constructor is the createHash form:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      const digest = new crypto.Hash('sha256').update('abc');
     *      console.log(digest.digest('hex').slice(0, 8)); // ba7816bf
     *      ```
     *
     *      @param algorithm the digest algorithm name
     *
     */
    constructor(algorithm: string);

    /**
     * @description Digest constructor, creates an empty keyed (HMAC) digest
     *
     *      The constructor form of crypto.createHmac: key is the secret the message is bound to and
     *      accepts the same shapes as the factory (a Buffer, a string decoded as utf8, or a secret
     *      KeyObject). An XOF algorithm such as shake128 is rejected with
     *      ERR_CRYPTO_INVALID_DIGEST, and a non-secret KeyObject fails with
     *      ERR_INVALID_ARG_TYPE, matching createHmac.
     *
     *      Example — the constructor is the createHmac form:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      const tag = new crypto.Hmac('sha256', 'secret').update('hello').digest('hex');
     *      const same = crypto.createHmac('sha256', 'secret').update('hello').digest('hex');
     *      console.log(tag === same); // true
     *      ```
     *
     *      @param algorithm the digest algorithm name
     *      @param key the secret key of the HMAC
     *
     */
    constructor(algorithm: string, key: Class_Buffer | ArrayBufferView | ArrayBufferLike | string | Class_KeyObject);

    /**
     * @description Updates the digest information with the given data
     *
     *      data may be a Buffer or a string decoded with codec (default "utf8"); a Buffer
     *      ignores codec. Returns the Digest itself, so update().update().digest() chains.
     *      It may be called any number of times before digest(); an unknown codec throws
     *      "encoding: Unknown charset" and calling it after digest() throws "digest has
     *      been called". The HMAC form returned by crypto.createHmac behaves identically.
     *
     *      @param data the data block
     *      @param codec the encoding format; allowed values are: "buffer", "hex", "base32", "base58", "base64", "utf8", or a character set supported by the iconv module
     *      @return the message digest object itself
     *
     */
    update(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, codec?: string): Class_Digest;

    /**
     *  the 'buffer' codec returns the raw bytes; any other codec the encoded digest
     */
    digest(codec: "buffer"): Class_Buffer;

    digest(codec: string): string;

    /**
     *  the 'buffer' codec returns the raw bytes; any other codec the encoded digest
     */
    digest(): Class_Buffer;

    /**
     * @description Computes and returns the digest
     *
     *      The result is a Buffer by default or a string in codec; next to the Buffer
     *      encodings, 'base32', 'base58' and the iconv character sets are accepted. It may
     *      be called only once: a second digest(), a later update() or a size access throws
     *      "digest has been called", so create a fresh object to hash more data. For HMAC
     *      digests the result is the authentication tag, which should be compared with
     *      crypto.timingSafeEqual.
     *
     *      Example: the same digest in three encodings:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      console.log(crypto.createHash('sha256').update('abc').digest('hex'));
     *      // ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
     *      console.log(crypto.createHash('sha256').update('abc').digest('base64'));
     *      // ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=
     *      console.log(crypto.createHash('sha256').update('abc').digest('base32'));
     *      // xj4bnp4pahh6uqkbidpf3lrceoyagyndsylxvhfucd7wd4qacwwq
     *      ```
     *
     *      @param codec the encoding format; allowed values are: "buffer", "hex", "base32", "base58", "base64", "utf8", or a character set supported by the iconv module
     *      @return the digest representation in the specified encoding
     *
     */
    digest(codec?: string): Class_Buffer | string;

    /**
     * @description Queries the digest size in bytes of the current message digest algorithm
     *
     *      For example 32 for sha256, 64 for sha512 and 16 for the default shake128 output.
     *      Accessing it after digest() throws "digest has been called". Read-only.
     *
     *      @return the digest size in bytes
     *
     */
    readonly size: number;

    /**
     * @description Writes data into the digest for a stream destination
     *
     *      Equivalent to update(data, codec) for a string and update(data) for a
     *      Buffer, but returns the boolean a stream destination expects instead
     *      of the Digest itself. `source.pipe(hash)` reaches this method. Writing after
     *      end() or digest() throws. The call is synchronous.
     *
     *      @param data the data block
     *      @param encoding the encoding used to decode a string data
     *      @return true; a Digest never reports back pressure
     *
     */
    write(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, encoding?: string): boolean;

    /**
     * @description Finalizes the digest for a stream destination
     *
     *      The fingerprint is computed now and
     *      becomes available through read() (and digest() still works). Emits
     *      'finish'; calling it twice is a no-op. The call is synchronous.
     *
     *      @return the current object
     *
     */
    end(): Class_Digest;

    /**
     * @description Finalizes the digest after writing a last block
     *
     *      Writes data like write(), then behaves as end(). This is the overload a
     *      pipe uses when it closes its destination with a trailing chunk.
     *
     *      @param data the last data block
     *      @param encoding the encoding used to decode a string data
     *      @return the current object
     *
     */
    end(data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, encoding?: string): Class_Digest;

    /**
     * @description Reads the finalized digest for a stream destination
     *
     *      Returns null until end() (or digest()) has finalized the message. With no
     *      size or a negative size it returns all remaining data; size == 0 returns
     *      null; a positive size reads at most that many bytes, or characters when
     *      setEncoding was called, so repeated calls consume the fingerprint in
     *      chunks. The result is a Buffer by default, or a string when setEncoding was
     *      called (for example 'hex' or 'base64'). Once every byte has been read,
     *      further calls return null, like reading a consumed stream.
     *
     *      @param size maximum bytes, or characters with an encoding; negative means all remaining
     *      @return the digest chunk, or null when it is not ready or already consumed
     *
     */
    read(size?: number): Class_Buffer | string | null;

    /**
     * @description Sets the encoding used by read
     *
     *      Stream pipelines call `hash.setEncoding('hex')` before `hash.read()`. Only
     *      read is affected; digest(codec) keeps taking its codec argument. Returns
     *      the object so the call chains.
     *
     *      @param encoding the output encoding
     *      @return the current object
     *
     */
    setEncoding(encoding: string): Class_Digest;

    /**
     * @description Pipes the finalized digest into a destination, like a stream producer
     *
     *      Establishes a flowing pipe: when end() finalizes the digest, the fingerprint
     *      is emitted as 'data' and the destination is ended. The usual direction of a
     *      hash is the opposite one (`source.pipe(hash)`), but this makes
     *      `pipeline(source, hash, destination)` and `hash.pipe(destination)` work.
     *
     *      @param destination the destination stream object
     *      @param options pipe options; `end: false` leaves the destination open
     *      @return the destination
     *
     */
    pipe(destination: any, options?: {
        end?: boolean;
    }): any;

    /**
     * @description Queries whether the digest still accepts writes
     *
     *      False after end() or digest(); stream destinations use it to decide
     *      whether pipe should keep writing. Read-only.
     *
     */
    readonly writable: boolean;

    /**
     * @description Queries whether the finalized digest is still readable
     *
     *      True until read() or a flowing 'data' listener consumes the fingerprint,
     *      like the readable side of a stream producer; false after digest() or
     *      destroy(). Read-only.
     *
     */
    readonly readable: boolean;

    /**
     * @description Minimal stream state view
     *
     *      stream/promises.pipeline uses the presence of `_readableState` and
     *      `_writableState` to tell a stream from an options object; `ended` mirrors
     *      whether the digest has been consumed.
     *
     */
    readonly _readableState: FIBJS.GeneralObject;

    /**
     * @description Minimal writable state view; present so pipeline treats this
     *      object as a stream destination
     *
     */
    readonly _writableState: FIBJS.GeneralObject;

    /**
     * @description Destroys the stream view of the digest
     *
     *      The digest remains readable when it was already finalized. An err is
     *      emitted as the 'error' event, and 'close' is emitted like a stream.
     *
     *      @param err optional error object
     *      @return the current object
     *
     */
    destroy(err?: any): Class_Digest;

}

