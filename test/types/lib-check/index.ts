// Regression fixture for the fibjs built-in types with `skipLibCheck: false`.
//
// It checks the Node compatibility surface added on top of the core IDL
// declarations: Web/Node globals, generic core classes, named option/record
// types, positional callbacks and module type exports. Every assertion uses
// only the built-in types (no node_modules, `types: []`).

import * as cp from 'node:child_process';
import * as nodeCrypto from 'node:crypto';
import * as dns from 'node:dns';
import * as dnsPromises from 'node:dns/promises';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as http2 from 'node:http2';
import { AsyncLocalStorage } from 'node:async_hooks';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import * as querystring from 'node:querystring';
import * as util from 'node:util';
import * as v8 from 'node:v8';
import { Readable, Writable } from 'node:stream';
import * as tls from 'node:tls';
import type { UrlObject } from 'node:url';
import type { ZstdOptions } from 'node:zlib';
import type { ZstdOptions as CoreZstdOptions } from 'zlib';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends
    (<T>() => T extends B ? 1 : 2) ? true : false;
type Assignable<From, To> = [From] extends [To] ? true : false;
type Assert<T extends true> = T;

// ---------------------------------------------------------------------------
// G1 Buffer<T>
// ---------------------------------------------------------------------------

const genericBuffer: Buffer<ArrayBuffer> = Buffer.alloc(16);
const anyBuffer: Buffer = Buffer.from('fibjs');
const nonShared: NonSharedBuffer = Buffer.from('x');
const allowShared: AllowSharedBuffer = nonShared;
type _bufferGeneric = Assert<Assignable<typeof genericBuffer, Buffer<ArrayBufferLike>>>;
type _nonShared = Assert<Assignable<NonSharedBuffer, Buffer<ArrayBuffer>>>;

// ---------------------------------------------------------------------------
// G2/G3 Web globals and Fetch/Web named types
// ---------------------------------------------------------------------------

const readableStream = new ReadableStream<number>({
    start(controller) {
        controller.enqueue(1);
        controller.close();
    },
});
const writableStream = new WritableStream<number>({
    write() { },
});
const customEvent = new CustomEvent<number>('n', { detail: 1 });
const customEventDetail: number = customEvent.detail;
const customEventInit: CustomEventInit<number> = { bubbles: true, detail: 1 };

const requestInit: RequestInit = { method: 'POST', headers: { a: '1' }, body: 'x' };
const responseInit: ResponseInit = { status: 200, headers: { a: '1' } };
const headersInit: HeadersInit = [['a', 'b']];
const requestInfo: RequestInfo = 'https://example.com/';
const requestInfoUrl: RequestInfo = new URL('https://example.com/');
const nullHeaders = new Headers(null);
const undefinedHeaders = new Headers(undefined);
const redirectMode: RequestRedirect = 'follow';
const blobParts: BlobPart[] = ['x', new Blob(['y']), new Uint8Array(1)];
const bufferSource: BufferSource = new ArrayBuffer(8);
const rsDefaultReaderCtor: typeof ReadableStreamDefaultReader = ReadableStreamDefaultReader;
const rsDefaultControllerCtor: typeof ReadableStreamDefaultController = ReadableStreamDefaultController;
const rsByobReaderCtor: typeof ReadableStreamBYOBReader = ReadableStreamBYOBReader;
const byteStreamControllerCtor: typeof ReadableByteStreamController = ReadableByteStreamController;
const rsByobRequestCtor: typeof ReadableStreamBYOBRequest = ReadableStreamBYOBRequest;
const wsDefaultWriterCtor: typeof WritableStreamDefaultWriter = WritableStreamDefaultWriter;
const wsDefaultControllerCtor: typeof WritableStreamDefaultController = WritableStreamDefaultController;
const tsDefaultControllerCtor: typeof TransformStreamDefaultController = TransformStreamDefaultController;
const countStrategyCtor: typeof CountQueuingStrategy = CountQueuingStrategy;
const byteLengthStrategyCtor: typeof ByteLengthQueuingStrategy = ByteLengthQueuingStrategy;
type _rsDefaultReader = Assert<Assignable<ReadableStreamDefaultReader<string>, import('stream/web').ReadableStreamDefaultReader<string>>>;
type _rsDefaultController = Assert<Assignable<ReadableStreamDefaultController<string>, import('stream/web').ReadableStreamDefaultController<string>>>;
type _wsDefaultWriter = Assert<Assignable<WritableStreamDefaultWriter<string>, import('stream/web').WritableStreamDefaultWriter<string>>>;
type _tsDefaultController = Assert<Assignable<TransformStreamDefaultController<string>, import('stream/web').TransformStreamDefaultController<string>>>;
// @ts-expect-error a header map value stays non-nullable at runtime too
const invalidHeaderInit = new Headers({ a: undefined });
const bodyInit: BodyInit = new Uint8Array(1);
const jwk: JsonWebKey = { kty: 'oct', k: 'abc' };
const jwkOptional: JsonWebKey = { kty: undefined, alg: undefined, key_ops: ['verify'], oth: [{ r: 'r' }] };
interface FixtureJsonWebKey extends JsonWebKey { kid?: string; }
const fixtureJwk: FixtureJsonWebKey = { kid: '1', kty: 'oct', k: 'abc' };
const coreJwk: FIBJS.Jwk = { kty: 'oct', k: 'abc' };
const listenerOptions: EventListenerOptions = { once: true };
const addListenerOptions: AddEventListenerOptions = { once: true };
const listener: EventListenerOrEventListenerObject = () => { };
const listenerEventTarget = new EventTarget();
listenerEventTarget.addEventListener('x', listener, addListenerOptions);

type _requestInit = Assert<Assignable<RequestInit, FIBJS.HttpRequestOptions>>;
type _requestInitCore = Assert<Assignable<FIBJS.HttpRequestOptions, RequestInit>>;
type _responseInit = Assert<Assignable<ResponseInit, FIBJS.HttpResponseOptions>>;
type _responseInitCore = Assert<Assignable<FIBJS.HttpResponseOptions, ResponseInit>>;
type _headersInit = Assert<Equal<HeadersInit, FIBJS.HeadersInit>>;
type _jwkCoreFields = Assert<Assignable<Required<FixtureJsonWebKey>, Record<string, unknown>>>;
type _eventListenerOptions = Assert<Assignable<EventListenerOptions, FIBJS.EventListenerOptions>>;
type _customEventInit = Assert<Assignable<CustomEventInit<number>, FIBJS.DOMEventInit>>;
type _customEventInitCore = Assert<Assignable<FIBJS.DOMEventInit, CustomEventInit<number>>>;
type _addListenerInherits = Assert<Assignable<AddEventListenerOptions, EventListenerOptions>>;

class FixtureEmitter extends EventEmitter<{ ping: [number]; }> { }
const fixtureEmitter = new FixtureEmitter();
const fixtureEmitterCore: Class_EventEmitter = fixtureEmitter;
type _addEventListenerOptions = Assert<Assignable<AddEventListenerOptions, FIBJS.EventListenerOptions>>;

// ---------------------------------------------------------------------------
// G4 NodeJS basics, platform and process.versions
// ---------------------------------------------------------------------------

const platform: NodeJS.Platform = process.platform;
const architecture: NodeJS.Architecture = process.arch as NodeJS.Architecture;
const nodeModuleType: NodeJS.Module = null as unknown as NodeJS.Module;
const hrtimeBigInt: bigint = process.hrtime.bigint();
type _architecture = Assert<Assignable<'x64' | 'arm64', NodeJS.Architecture>>;
const corePlatform: FIBJS.Platform = process.platform;
const osPlatform: NodeJS.Platform = os.platform();
const coreOsPlatform: FIBJS.Platform = os.platform();
const versions: NodeJS.ProcessVersions = process.versions;
const coreVersions: FIBJS.ProcessVersions = process.versions;
const fibjsVersion: string = process.versions.fibjs;
const stackLimit: number = Error.stackTraceLimit;
Error.captureStackTrace(new Error('stack'));

type _platform = Assert<Assignable<FIBJS.Platform, NodeJS.Platform>>;
type _platformCore = Assert<Assignable<typeof process.platform, FIBJS.Platform>>;
type _osPlatform = Assert<Equal<ReturnType<typeof os.platform>, FIBJS.Platform>>;
type _versions = Assert<Assignable<NodeJS.ProcessVersions, FIBJS.ProcessVersions>>;
type _versionsCore = Assert<Assignable<FIBJS.ProcessVersions, NodeJS.ProcessVersions>>;

// ---------------------------------------------------------------------------
// G5 HTTP header splits
// ---------------------------------------------------------------------------

const incomingHeaders: http.IncomingHttpHeaders = { 'x-forwarded-for': '127.0.0.1' };
const forwarded: string | string[] | undefined = incomingHeaders['x-forwarded-for'];
const outgoingHeaders: http.OutgoingHttpHeaders = { 'x-forwarded-for': '127.0.0.1', 'content-length': 4 };
const outgoingLength: string | string[] | number | undefined = outgoingHeaders['content-length'];
// @ts-expect-error number is not a valid incoming header value
const invalidIncoming: http.IncomingHttpHeaders = { 'x-number': 1 };

// ---------------------------------------------------------------------------
// G6 structural Node streams and spawn stdio narrowing
// ---------------------------------------------------------------------------

const fileReadable: NodeJS.ReadableStream = fs.createReadStream(__filename);
const fileWritable: NodeJS.WritableStream = fs.createWriteStream('/tmp/fibjs-lib-check.out');
const nodeReadable: NodeJS.ReadableStream = new Readable();
const nodeWritable: NodeJS.WritableStream = new Writable();
const thirdPartyReadable: NodeJS.ReadableStream = {
    on() { return this; },
    once() { return this; },
    read() { return null; },
    pipe() { return this; },
    pause() { return this; },
    resume() { return this; },
};

const child = cp.spawn('echo', ['hi']);
const childIn: Class_Stream = child.stdin;
const childOut: Class_Stream = child.stdout;
const childErr: Class_Stream = child.stderr;
const childAlias: cp.ChildProcess = child;
const childNoArgs = cp.spawn('echo');
const childNoArgsOut: Class_Stream = childNoArgs.stdout;
const childPiped = cp.spawn('echo', ['hi'], { stdio: 'pipe' });
const childPipedOut: Class_Stream = childPiped.stdout;
const childPty = cp.spawn('echo', { stdio: 'pty' });
const childPtyOut: Class_Stream = childPty.stdout;
const childIgnored = cp.spawn('echo', ['hi'], { stdio: 'ignore' });
const childIgnoredOut: Class_Stream | null = childIgnored.stdout;
// @ts-expect-error ignored stdout is null
const badIgnoredOut: Class_Stream = childIgnored.stdout;
const childInherited = cp.spawn('echo', { stdio: 'inherit' });
const childInheritedOut: Class_Stream | null = childInherited.stdout;
const childNoNull: cp.ChildProcessWithoutNullStreams = child;
const childByStdio: cp.ChildProcessByStdio<null, Readable, null> =
    child as unknown as cp.ChildProcessByStdio<null, Readable, null>;
const childByStdioPiped: cp.ChildProcessByStdio<Writable, Readable, Readable> =
    child as unknown as cp.ChildProcessByStdio<Writable, Readable, Readable>;
const serializableMessage: cp.Serializable = { type: 'ping', id: 1 };

const urlTarget = new URL('https://example.com/');
const urlRequest = new Request(urlTarget);
const urlHttpRequest = new http.Request(urlTarget);
const urlHttpRequestCopy = new http.Request(urlHttpRequest);
type _promiseRequestComplete = Assert<Equal<Class_HttpRequestPromise['complete'], boolean>>;
type _promiseRequestIterator = Assert<Assignable<Class_HttpRequestPromise, { [Symbol.asyncIterator](): AsyncIterableIterator<any> }>>;
const requestInputUnion: string | Class_HttpRequest | Class_HttpRequestPromise | Class_UrlObject = urlTarget;
const urlHttpRequestUnion = new http.Request(requestInputUnion);
const urlCtorFromUrl = new URL(urlTarget);
const urlFsRead = fs.readFileSync(urlTarget);
const urlWorker = new Worker(urlTarget);
const urlClient = new http.Client();
const urlGetSync = http.getSync(urlTarget);
const urlRequestSync = http.requestSync(urlTarget);
const urlFetch = http.fetch(urlTarget);
const urlGlobalFetch = fetch(urlTarget);
const urlClientGet = urlClient.getSync(urlTarget);
const urlClientRequest = urlClient.requestSync(urlTarget);
const urlClientFetch = urlClient.fetch(urlTarget);
// @ts-expect-error a number is not a request target
new Request(42);

// ---------------------------------------------------------------------------
// H1 AsyncLocalStorage<T>
// ---------------------------------------------------------------------------

interface AlsStore { id: number; }
const als = new AsyncLocalStorage<AlsStore>();
const alsAlias: AsyncLocalStorage<AlsStore> = als;
const alsStore: AlsStore | undefined = als.getStore();
const alsRun: number = als.run({ id: 1 }, (value: number) => value + 1, 1);
als.enterWith({ id: 2 });
const defaultAls = new AsyncLocalStorage();
const defaultStore: any = defaultAls.getStore();

type _alsAlias = Assert<Assignable<typeof als, AsyncLocalStorage<AlsStore>>>;

// ---------------------------------------------------------------------------
// H2 Node module type exports (single source with core named types)
// ---------------------------------------------------------------------------

const pathType: path.PlatformPath = path.posix;
const pathSame: typeof path.posix = path.posix;
const pathType2: path.PlatformPath = pathSame;
const urlObject: UrlObject = { pathname: '/x', query: { ok: true } };
const urlObjectFromCore: UrlObject = {} as Class_UrlObject;
const ioType: cp.IOType = 'pipe';
// @ts-expect-error unknown stdio descriptor
const badIoType: cp.IOType = 'socket';
const spawnOptions: cp.SpawnOptions = { cwd: '.', detached: false };
const requestOptions: http.RequestOptions = { method: 'GET' };
const requestOptionsCore: FIBJS.HttpRequestOptions = requestOptions;
const queryInput: querystring.ParsedUrlQueryInput = {
    a: 'x',
    b: 1,
    c: true,
    d: null,
    e: ['x', 1],
    f: 1n,
};
// @ts-expect-error nested object is not accepted by Node's ParsedUrlQueryInput
const badQueryInput: querystring.ParsedUrlQueryInput = { nested: { ok: false } };
const tlsOptions: tls.ConnectionOptions = { host: 'localhost', port: 443, minDHSize: 1024 };
const tlsOptionsCore: FIBJS.TlsConnectOptions = tlsOptions;
const h2Options: http2.SessionOptions = { maxSettings: 32, settings: { enablePush: false } };
const h2ClientOptions: http2.ClientSessionOptions = { maxReservedRemoteStreams: 10 };
const lookupFunction: net.LookupFunction = (hostname, options, callback) => {
    const h: string = hostname;
    const o: import('node:dns').LookupOptions = options;
    callback(null, '127.0.0.1');
    callback(null, '127.0.0.1', 4);
    callback(null, [{ address: '127.0.0.1', family: 4 }]);
    console.log(h, o);
};
const ipcOptions: net.IpcNetConnectOpts = { path: '/tmp/sock' };
// @ts-expect-error IPC options do not accept lookup (Node shape)
const badIpcOptions: net.IpcNetConnectOpts = { path: '/tmp/sock', lookup: lookupFunction };
const tcpOptions: net.TcpNetConnectOpts = { port: 80, lookup: lookupFunction };
const tcpOptionsCore: FIBJS.ConnectOptions = tcpOptions;
const lookupAddress: dns.LookupAddress = { address: '127.0.0.1', family: 4 };
const lookupAddressCore: FIBJS.LookupAddress = lookupAddress;
const lookupAddressBack: dns.LookupAddress = lookupAddressCore;
const lookupOptions: dns.LookupOptions = { all: true, family: 4, order: 'ipv4first' };
// @ts-expect-error LookupOptions family only accepts Node's literal/string forms
const badLookupOptions: dns.LookupOptions = { family: 'IPv9' };
const addressInfo: net.AddressInfo = { address: '127.0.0.1', family: 'IPv4', port: 0 };
const addressInfoCore: ReturnType<Class_TcpServer['address']> = addressInfo;

type _pathType = Assert<Assignable<typeof path.posix, path.PlatformPath>>;
type _urlObject = Assert<Assignable<Class_UrlObject, UrlObject>>;
type _spawnOptions = Assert<Assignable<cp.SpawnOptions, cp.CommonSpawnOptions>>;
type _requestOptions = Assert<Assignable<http.RequestOptions, http.ClientRequestArgs>>;
type _tlsOptions = Assert<Assignable<tls.ConnectionOptions, FIBJS.TlsConnectOptions>>;
type _h2Settings = Assert<Equal<http2.SessionOptions['settings'], http2.Settings | undefined>>;
type _ipcOptions = Assert<Assignable<net.IpcNetConnectOpts, { path: string }>>;
type _tcpOptions = Assert<Assignable<net.TcpNetConnectOpts, FIBJS.ConnectOptions>>;
type _lookupAddress = Assert<Equal<dns.LookupAddress, FIBJS.LookupAddress>>;
console.log(pathType, pathType2, urlObject, urlObjectFromCore, ioType, badIoType,
    spawnOptions, requestOptions, requestOptionsCore, queryInput, badQueryInput,
    tlsOptions, tlsOptionsCore, h2Options, h2ClientOptions, lookupFunction,
    ipcOptions, badIpcOptions, tcpOptions, tcpOptionsCore, lookupAddress,
    lookupAddressCore, lookupAddressBack, lookupOptions, badLookupOptions,
    addressInfo, addressInfoCore);

// ---------------------------------------------------------------------------
// H3 createRequire(URL) and .resolve
// ---------------------------------------------------------------------------

const requireFromUrl = createRequire(new URL('file:///tmp/x.js'));
const resolvedUrl: string = requireFromUrl.resolve('node:fs');
const loadedUrl: any = requireFromUrl('node:fs');
const requireFromPath = createRequire('/tmp/x.js');
const resolvedPath: string = requireFromPath.resolve('node:path');

// ---------------------------------------------------------------------------
// I1 child_process.spawnSync encoding overloads
// ---------------------------------------------------------------------------

const spawnUtf8 = cp.spawnSync('echo', ['hi'], { encoding: 'utf8' });
const spawnUtf8Out: string = spawnUtf8.stdout;
const spawnUtf8Err: string = spawnUtf8.stderr;
const spawnDefault = cp.spawnSync('echo', ['hi']);
const spawnDefaultOut: Buffer = spawnDefault.stdout;
const spawnBuffer = cp.spawnSync('echo', { encoding: 'buffer' });
const spawnBufferOut: Buffer = spawnBuffer.stdout;
const spawnUtf8Command = cp.spawnSync('echo', { encoding: 'utf8' });
const spawnUtf8CommandOut: string = spawnUtf8Command.stdout;
const spawnPipedOut: Buffer = cp.spawnSync('echo', ['hi'], { stdio: 'pipe' }).stdout;
const spawnPtyUtf8Out: string = cp.spawnSync('echo', ['hi'], { stdio: 'pty', encoding: 'utf8' }).stdout;
const spawnPipeArrayOut: string = cp.spawnSync('echo', ['hi'], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).stdout;
const spawnInherit = cp.spawnSync('echo', ['hi'], { stdio: 'inherit' });
const spawnInheritOut: Buffer | string | null = spawnInherit.stdout;
const spawnInheritArray = cp.spawnSync('echo', ['hi'], { stdio: ['inherit', 'inherit', 'inherit'] });
const spawnInheritArrayOut: Buffer | string | null = spawnInheritArray.stdout;
cp.execFile('echo', ['hi'], (err, stdout, stderr) => {
    const out: string = stdout;
    const errOut: string = stderr;
    if (err) {
        const code: number | undefined = err.code;
        console.log(code);
    }
    console.log(out, errOut);
});
cp.execFile('echo', ['hi'], { encoding: 'buffer' }, (err, stdout, stderr) => {
    const out: Buffer = stdout;
    const errOut: Buffer = stderr;
    console.log(err, out, errOut);
});
cp.execFile('echo', ['hi'], { stdio: 'pty', encoding: 'utf8' }, (err, stdout, stderr) => {
    const out: string = stdout;
    const errOut: string = stderr;
    console.log(err, out, errOut);
});
cp.execFile('echo', ['hi'], { stdio: 'inherit' }, (err, stdout, stderr) => {
    const out: Buffer | string | null = stdout;
    const errOut: Buffer | string | null = stderr;
    console.log(err, out, errOut);
});

// ---------------------------------------------------------------------------
// I2 dns.lookup all/first overloads and callback positions
// ---------------------------------------------------------------------------

const lookupAll: dns.LookupAddress[] = dns.lookup('localhost', { all: true });
const lookupOne = dns.lookup('localhost');
const lookupOneAddress: any = lookupOne.address;
const lookupOneFamily: number = lookupOne.family;
const lookupPromiseAll: Promise<dns.LookupAddress[]> = dnsPromises.lookup('localhost', { all: true });
dns.lookup('localhost', (err, address, family) => {
    const e: Error | undefined | null = err;
    const a: any = address;
    const f: number = family;
});
dns.lookup('localhost', { all: true }, (err, addresses) => {
    const e: Error | undefined | null = err;
    const list: dns.LookupAddress[] = addresses;
});
dns.lookup('localhost', 4, (err, address, family) => {
    const e: Error | undefined | null = err;
    const a: any = address;
    const f: number = family;
});

// ---------------------------------------------------------------------------
// I4 / D4 process.env and named core ProcessEnv
// ---------------------------------------------------------------------------

process.env.FIBJS_LIB_CHECK = '1';
const envValue: string | undefined = process.env.FIBJS_LIB_CHECK;
process.env.FIBJS_LIB_CHECK = undefined;
delete process.env.FIBJS_LIB_CHECK;
const nodeEnv: NodeJS.ProcessEnv = process.env;
const coreEnv: FIBJS.ProcessEnv = process.env;
const envFromNode: FIBJS.ProcessEnv = nodeEnv;
const envFromCore: NodeJS.ProcessEnv = coreEnv;
type _envNode = Assert<Assignable<NodeJS.ProcessEnv, FIBJS.ProcessEnv>>;
type _envCore = Assert<Assignable<FIBJS.ProcessEnv, NodeJS.ProcessEnv>>;

// ---------------------------------------------------------------------------
// D1 child_process Node callback forms (3 args) and Node helper types
// ---------------------------------------------------------------------------

const execChild: cp.ChildProcess = cp.exec('echo hi', (err, stdout, stderr) => {
    const e: Error | null = err;
    const execErr: cp.ExecException | null = err;
    const code: number | string | null | undefined = err && err.code;
    const out: string = stdout;
    const errOut: string = stderr;
    console.log(e, execErr, code, out, errOut);
});
const execFileChild: cp.ChildProcess = cp.execFile('echo', ['hi'], { encoding: 'utf8' }, (err, stdout, stderr) => {
    const e: Error | null = err;
    const out: string | null = stdout;
    const errOut: string | null = stderr;
    console.log(e, out, errOut);
});
const execFileBufChild: cp.ChildProcess = cp.execFile('echo', ['hi'], (err, stdout, stderr) => {
    const e: Error | null = err;
    const out: Buffer | string | null = stdout;
    const errOut: Buffer | string | null = stderr;
    console.log(e, out, errOut);
});
const cpOptions: cp.ExecOptions = { encoding: 'utf8', maxBuffer: 1024, shell: '/bin/sh' };
const cpFileOptions: cp.ExecFileOptionsWithStringEncoding = { encoding: 'utf8' };
const cpExecFileChild: cp.ChildProcess = cp.execFile('echo', ['hi'], cpOptions, (err, stdout, stderr) => {
    const e: cp.ExecException | null = err;
    const out: Buffer | string = stdout;
    const errOut: Buffer | string = stderr;
    console.log(e, out, errOut);
});
const cpStdio: cp.StdioOptions = ['pipe', 'ignore'];
const cpSync: cp.SpawnSyncReturns<string> = cp.spawnSync('echo', ['hi'], { encoding: 'utf8' });
const cpSyncOut: string | null = cpSync.stdout;
console.log(execChild, execFileChild, execFileBufChild, cpOptions, cpFileOptions, cpExecFileChild, cpStdio, cpSyncOut);

// ---------------------------------------------------------------------------
// D3 crypto.getRandomValues generic
// ---------------------------------------------------------------------------

const randomBytes = nodeCrypto.getRandomValues(new Uint8Array(16));
const randomBytesTyped: Uint8Array = randomBytes;
const randomBig = nodeCrypto.getRandomValues(new BigInt64Array(2));
const randomBigTyped: BigInt64Array = randomBig;
const randomWeb = nodeCrypto.webcrypto.getRandomValues(new Uint8Array(8));
const randomWebTyped: Uint8Array = randomWeb;
const randomGlobal = crypto.getRandomValues(new Uint8Array(8));
const randomGlobalTyped: Uint8Array = randomGlobal;

// ---------------------------------------------------------------------------
// Node compatibility additions: parseArgs, BlockList, process.report, etc.
// ---------------------------------------------------------------------------

const parsed = util.parseArgs({
    args: ['--name', 'fibjs'],
    options: { name: { type: 'string' } },
    allowPositionals: true,
    tokens: true
});
const parsedName: any = parsed.values['name'];
const parsedPositionals: string[] = parsed.positionals;
const parsedTokens: any[] | undefined = parsed.tokens;

const blockList = new net.BlockList();
blockList.addAddress('127.0.0.1');
blockList.addRange('10.0.0.1', '10.0.0.9', 'ipv4');
blockList.addSubnet('2001:db8::', 32, 'ipv6');
const blocked: boolean = blockList.check('127.0.0.1');
const blockRules: string[] = blockList.rules;
const isList: boolean = net.BlockList.isBlockList(blockList);

const report = process.report;
const reportObject: any = report.getReport();
const reportWithError: any = report.getReport(new Error('x'));
const reportPath: string = report.writeReport('diag.json');
const reportPathWithError: string = report.writeReport('diag.json', new Error('x'));
const reportSignal: string = report.signal;
const reportCompact: boolean = report.compact;

const versionsV8: string = process.versions.v8;
const versionsOptional: string | undefined = process.versions.electron;

const target = new EventTarget();
target.addEventListener('x', () => { }, true);
target.addEventListener('x', () => { }, { once: true });
target.removeEventListener('x', () => { }, false);

const bodyResponse = new Response('hello');
const bodyCancel: Promise<void> = bodyResponse.body.cancel();
const bodyIterator: AsyncIterableIterator<any> = bodyResponse.body[Symbol.asyncIterator]();
const bodyUsedFlag: boolean = bodyResponse.bodyUsed;

const httpRequest = new http.Request();
const requestComplete: boolean = httpRequest.complete;
const requestIterator: AsyncIterableIterator<any> = httpRequest[Symbol.asyncIterator]();
async function readRequestBody() {
    for await (const chunk of httpRequest)
        console.log(chunk);
}
console.log(requestComplete, requestIterator, readRequestBody);

const bufferFileCtor: typeof Class_File = (require('buffer') as any).File;
const bufferFile: File = new bufferFileCtor(['a'], 'a.txt');

v8.setFlagsFromString('');

const globalRequireResolve: string = require.resolve('fs');
const globalRequireCache: { [key: string]: any } = require.cache;
const globalRequireMain: any = require.main;

const zstdOptions: ZstdOptions = { level: 3, params: {} };
const zstdCoreOptions: CoreZstdOptions = zstdOptions;
type _zstdOptions = Assert<Equal<ZstdOptions, FIBJS.ZstdOptions>>;

type _lookupOptions = Assert<Equal<dns.LookupOptions['family'], number | 'IPv4' | 'IPv6' | undefined>>;
type _lookupFunction = Assert<Assignable<FIBJS.LookupFunction, net.LookupFunction>>;
type _ioType = Assert<Equal<cp.IOType, 'overlapped' | 'pipe' | 'ignore' | 'inherit'>>;
type _bodyInit = Assert<Equal<BodyInit, FIBJS.BodyInit>>;
type _listenerType = Assert<Equal<EventListenerOrEventListenerObject, FIBJS.EventListenerOrEventListenerObject>>;
type _parsedResult = Assert<Assignable<typeof parsed, FIBJS.ParseArgsResult>>;
