#!/usr/bin/env fibjs
/**
 * Characterization test for the P2a declaration/member model.
 *
 * The generators still read the parser AST; this test pins the classification
 * layer they will switch to in P2c. Counts are printed rather than frozen, but
 * every declaration and member kind must be classified and the representative
 * examples must keep their jsName/cppName/static/async/listener data.
 */

'use strict';

const path = require('path');
const fs = require('fs');
const peg = require('pegjs');
const parser = require('./util/parser');
const model = require('./util/model');
const { nullabilityOf, isNullableOnly } = require('./util/type-utils');

const DECLARATION_KINDS = new Set(['interface', 'module', 'record', 'map', 'callback', 'scalar']);
const MEMBER_KINDS = new Set([
    'constructor', 'call', 'method', 'static-method', 'property', 'event',
    'const', 'index-operator',
]);

function fail(message) {
    throw new Error(`[idl-model test] ${message}`);
}

function expectEqual(actual, expected, label) {
    if (actual !== expected)
        fail(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function declaration(decls, name, kind) {
    const d = decls[name];
    if (!d)
        fail(`declaration '${name}' is missing`);
    expectEqual(d.kind, kind, `${name} kind`);
    return d;
}

function member(decl, predicate, label) {
    const found = decl.members.find(predicate);
    if (!found)
        fail(`${decl.name}: missing ${label}`);
    return found;
}

function main() {
    const defs = parser(path.resolve(__dirname, '../idl'));
    const decls = model.declarations(defs);

    const counts = { declarations: 0, members: 0 };
    const memberCounts = Object.create(null);
    Object.keys(decls).forEach((name) => {
        const d = decls[name];
        if (!DECLARATION_KINDS.has(d.kind))
            fail(`unclassified declaration '${name}': ${d.kind}`);
        counts.declarations++;
        d.members.forEach((m) => {
            if (!MEMBER_KINDS.has(m.kind))
                fail(`unclassified member '${name}.${m.jsName}': ${m.kind}`);
            if (!m.cppName)
                fail(`${name}.${m.jsName}: empty cppName`);
            counts.members++;
            memberCounts[m.kind] = (memberCounts[m.kind] || 0) + 1;
        });
    });

    ['constructor', 'call', 'method', 'static-method', 'property', 'event',
        'const', 'index-operator'].forEach((kind) => {
        if (!memberCounts[kind])
            fail(`no '${kind}' member was classified`);
    });

    const request = declaration(decls, 'HttpRequest', 'interface');
    const ctor = member(request, (m) => m.kind === 'constructor' && m.paramCount === 0, 'zero-argument constructor');
    expectEqual(ctor.jsName, 'HttpRequest', 'constructor jsName');
    expectEqual(ctor.cppName, '_new', 'constructor cppName');
    expectEqual(ctor.static, false, 'constructor static');
    expectEqual(ctor.async.callback, false, 'constructor callback flag');
    expectEqual(ctor.async.promise, false, 'constructor promise flag');

    const assertModule = declaration(decls, 'assert', 'module');
    const call = member(assertModule, (m) => m.kind === 'call', 'call operator');
    expectEqual(call.jsName, 'operator', 'call jsName');
    expectEqual(call.cppName, '_function', 'call cppName');
    expectEqual(call.static, true, 'call static');

    const utilModule = declaration(decls, 'util', 'module');
    const format = member(utilModule, (m) => m.jsName === 'format', 'format()');
    expectEqual(format.kind, 'static-method', 'util.format kind');
    expectEqual(format.static, true, 'util.format static');

    const property = member(request, (m) => m.jsName === 'method', 'method property');
    expectEqual(property.kind, 'property', 'HttpRequest.method kind');
    expectEqual(property.cppName, 'method', 'HttpRequest.method cppName');

    const webSocket = declaration(decls, 'WebSocket', 'interface');    expectEqual(webSocket.eventEmitter, true, 'WebSocket EventEmitter base');
    expectEqual(request.eventEmitter, false, 'HttpRequest EventEmitter base');
    expectEqual(model.isRootBase(defs.object), true, 'object root base');
    expectEqual(model.hasBase(defs.WebSocket), true, 'WebSocket has a base');
    expectEqual(model.baseNameOf(defs.WebSocket), 'EventEmitter', 'WebSocket base name');
    const event = member(webSocket, (m) => m.jsName === 'message', 'message event');
    expectEqual(event.kind, 'event', 'message event kind');
    expectEqual(event.listener.event, 'message', 'message listener event');
    expectEqual(event.listener.params.length, 1, 'message listener param count');

    const stringMap = declaration(decls, 'DOMStringMap', 'interface');
    const named = member(stringMap, (m) => m.kind === 'index-operator' && m.jsName === '[String]', 'named index operator');
    const indexed = member(stringMap, (m) => m.kind === 'index-operator' && m.jsName === '[]', 'indexed index operator');
    expectEqual(named.cppName, '_named_getter', 'named index cppName');
    expectEqual(indexed.cppName, '_indexed_getter', 'indexed index cppName');

    const booleanLike = declaration(decls, 'BooleanLike', 'scalar');
    expectEqual(booleanLike.opaque, false, 'BooleanLike opaque');
    const headersInit = declaration(decls, 'HeadersInit', 'scalar');
    expectEqual(headersInit.opaque, true, 'HeadersInit opaque');
    declaration(decls, 'HttpRequestOptions', 'record');
    declaration(decls, 'HandlerMap', 'map');
    declaration(decls, 'HandlerFunction', 'callback');

    let constMember = null;
    Object.keys(decls).some((name) => {
        constMember = decls[name].members.find((m) => m.kind === 'const');
        return !!constMember;
    });
    if (!constMember)
        fail('no const member was classified');
    expectEqual(constMember.static, true, 'const static');

    // The explicit P2b spellings normalize to the method shape and keep their
    // flags; the model must still classify them as constructor/call.
    const rawParser = peg.generate(fs.readFileSync(path.resolve(__dirname, 'util/idl-def.pegjs'), 'utf8'));
    const explicit = rawParser.parse(fs.readFileSync(path.resolve(__dirname, 'util/fixtures/idl/positive/explicit_constructor_call.idl'), 'utf8'));
    parser.normalizeMembers(explicit);
    const explicitDecl = model.declarationOf(explicit);
    expectEqual(explicitDecl.kind, 'interface', 'explicit fixture kind');
    const explicitCtor = explicitDecl.members.find((m) => m.kind === 'constructor');
    const explicitCall = explicitDecl.members.find((m) => m.kind === 'call');
    if (!explicitCtor || explicitCtor.cppName !== '_new')
        fail('explicit constructor was not classified');
    if (!explicitCall || explicitCall.cppName !== '_function')
        fail('explicit call operator was not classified');

    expectEqual(nullabilityOf('String'), 'none', 'String nullability');
    expectEqual(nullabilityOf('String|Null'), 'null', 'String|Null nullability');
    expectEqual(nullabilityOf('String|Undefined'), 'undefined', 'String|Undefined nullability');
    expectEqual(nullabilityOf('Nullable<String>'), 'null', 'Nullable<String> nullability');
    expectEqual(isNullableOnly('String|Null'), true, 'String|Null nullable-only');
    expectEqual(isNullableOnly('String|Buffer|Null'), false, 'multi-value union nullable-only');
    expectEqual(isNullableOnly('Nullable<String>'), true, 'Nullable<String> nullable-only');
    expectEqual(isNullableOnly('Nullable<String|Buffer>'), false, 'Nullable union nullable-only');

    const nullableFixture = rawParser.parse(fs.readFileSync(path.resolve(__dirname, 'util/fixtures/idl/positive/nullable_positions.idl'), 'utf8'));
    parser.normalizeMembers(nullableFixture);
    parser.annotateNullability(nullableFixture);
    expectEqual(nullableFixture.members[0].nullability, 'null', 'nullable property annotation');
    expectEqual(nullableFixture.members[1].nullability, 'null', 'nullable return annotation');

    const listenerNames = ['on', 'once', 'off', 'addListener', 'removeListener',
        'addEventListener', 'removeEventListener', 'prependListener',
        'prependOnceListener'];
    if (JSON.stringify(model.listenerMethodNames()) !== JSON.stringify(listenerNames))
        fail('listener method names changed');

    console.log(`✅ IDL model classified ${counts.declarations} declarations / ${counts.members} members ` +
        `(${Object.keys(memberCounts).sort().map((k) => `${k}:${memberCounts[k]}`).join(', ')})`);
}

main();
