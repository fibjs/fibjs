/**
 * IDL named callback support.
 *
 * A top-level `callback Name(...) => ...;` declaration is type-only: no native
 * class is generated. Callback names are resolved before C++ generation (to
 * `Function`) and kept as named type references in the d.ts corpus.
 *
 * Callback names are unique IDL identifiers, so replacing them token-wise in a
 * type expression is enough for the C++ side. Generic callback/map parameters
 * are type-only: the d.ts generator keeps them, while C++ strips them.
 */

function collectCallbacks(defs) {
    const callbacks = {};
    Object.keys(defs).forEach((name) => {
        const def = defs[name];
        if (def && def.declare && def.declare.type === 'callback')
            callbacks[name] = def;
    });
    return callbacks;
}

function collectMaps(defs) {
    const maps = {};
    Object.keys(defs).forEach((name) => {
        const def = defs[name];
        if (def && def.declare && def.declare.type === 'map')
            maps[name] = def;
    });
    return maps;
}

function callbackNames(callbacks) {
    return new Set(Object.keys(callbacks));
}

function replaceAlias(type, aliases, maps) {
    if (typeof type !== 'string')
        return type;

    let out = type;
    aliases.forEach((name) => {
        const generic = new RegExp('\\b' + name + '\\s*<[^<>]*>', 'g');
        out = out.replace(generic, 'Function');
        out = out.replace(new RegExp('\\b' + name + '\\b', 'g'), 'Function');
    });
    maps.forEach((name) => {
        const generic = new RegExp('\\b' + name + '\\s*<[^<>]*>', 'g');
        out = out.replace(generic, name);
    });
    return out;
}

function expandShape(shape, aliases, maps) {
    if (!shape)
        return shape;

    return {
        ...shape,
        params: (shape.params || []).map((param) => ({
            ...param,
            type: expandValue(param.type, aliases, maps),
        })),
        ret: expandValue(shape.ret, aliases, maps),
    };
}

function expandValue(value, aliases, maps) {
    if (Array.isArray(value))
        return value.map((item) => ({
            ...item,
            type: expandValue(item.type, aliases, maps),
        }));

    return replaceAlias(value, aliases, maps);
}

function expandParam(param, aliases, maps) {
    const next = {
        ...param,
        type: expandValue(param.type, aliases, maps),
    };
    if (param.callback)
        next.callback = expandShape(param.callback, aliases, maps);
    return next;
}

function expandMember(member, aliases, maps) {
    const next = {
        ...member,
        params: (member.params || []).map((param) => expandParam(param, aliases, maps)),
    };
    if (member.type !== undefined)
        next.type = expandValue(member.type, aliases, maps);
    if (member.callback)
        next.callback = expandShape(member.callback, aliases, maps);
    if (member.overs)
        next.overs = member.overs.map((over) => expandMember(over, aliases, maps));
    return next;
}

/**
 * Build the C++-facing copy: every named callback reference becomes `Function`
 * (including arrays/unions and nested callback shapes). Callback declarations
 * themselves are removed because they have no native representation.
 */
function expandForCode(defs) {
    const callbacks = collectCallbacks(defs);
    const aliases = Array.from(callbackNames(callbacks));
    const maps = Object.keys(collectMaps(defs));
    const copy = JSON.parse(JSON.stringify(defs));

    Object.keys(copy).forEach((name) => {
        const def = copy[name];
        if (!def || !def.declare)
            return;
        if (def.declare.type === 'callback') {
            delete copy[name];
            return;
        }

        if (def.valueType !== undefined)
            def.valueType = expandValue(def.valueType, aliases, maps);
        if (def.valueCallback)
            def.valueCallback = expandShape(def.valueCallback, aliases, maps);
        if (def.fields)
            def.fields = def.fields.map((field) => ({
                ...field,
                type: expandValue(field.type, aliases, maps),
            }));
        def.members = (def.members || []).map((member) => expandMember(member, aliases, maps));
    });

    return copy;
}

/**
 * Callback -> modules that should re-export the named type.
 *
 * Direct module references are scanned. HTTP callbacks are also referenced by
 * global maps (`HttpRouteMap`) and global classes; their public import point is
 * the `http` module, so the first cut carries that explicit mapping. A later
 * pass can derive it transitively from map/struct references.
 */
function collectModuleExports(defs) {
    const callbacks = collectCallbacks(defs);
    const aliases = callbackNames(callbacks);
    const exportsByCallback = {};

    const add = (callback, moduleName) => {
        if (!aliases.has(callback) || !moduleName)
            return;
        if (!exportsByCallback[callback])
            exportsByCallback[callback] = new Set();
        exportsByCallback[callback].add(moduleName);
    };

    Object.keys(defs).forEach((name) => {
        const def = defs[name];
        if (!def || !def.declare || !def.declare.module)
            return;
        const moduleName = def.declare.name;
        const visit = (value) => {
            if (typeof value !== 'string')
                return;
            aliases.forEach((alias) => {
                if (new RegExp('\\b' + alias + '\\b').test(value))
                    add(alias, moduleName);
            });
        };
        (def.members || []).forEach((member) => {
            visit(member.type);
            (member.params || []).forEach((param) => visit(param.type));
            if (member.callback) {
                (member.callback.params || []).forEach((param) => visit(param.type));
                visit(member.callback.ret);
            }
            (member.overs || []).forEach((over) => {
                visit(over.type);
                (over.params || []).forEach((param) => visit(param.type));
            });
        });
    });

    // HTTP callbacks are used by global classes/maps that are imported through
    // the http module; keep the public entry points stable for the first cut.
    const fixed = {
        HttpServerHandler: 'http',
        HttpRouteHandler: 'http',
        HandlerFunction: 'mq',
    };
    Object.keys(fixed).forEach((name) => add(name, fixed[name]));
    // http2 accepts the same typed route map; expose its element callback at
    // the module boundary even though only the map name appears in its members.
    add('HttpRouteHandler', 'http2');

    // Promise variants share the same handler contracts; keep the aliases on
    // the module the user actually imports.
    add('HttpServerHandler', 'http/promises');
    add('HttpRouteHandler', 'http/promises');
    add('HttpServerHandler', 'http2/promises');
    add('HttpRouteHandler', 'http2/promises');
    add('TcpServerListener', 'net/promises');
    add('TlsServerListener', 'tls/promises');
    add('HandlerFunction', 'mq/promises');

    const out = {};
    Object.keys(exportsByCallback).forEach((name) => {
        out[name] = Array.from(exportsByCallback[name]);
    });
    return out;
}

/**
 * Named map -> modules that should re-export the type alias. A map is a
 * type-only declaration as far as JavaScript is concerned, so this follows the
 * same public-import rule as named callbacks: the module that accepts the map
 * in its API. `HttpRouteMap` is hand-written on the C++ side and referenced by
 * the HTTP classes, so its public entry point stays `http`.
 */
function collectMapModuleExports(defs) {
    const maps = collectMaps(defs);
    const aliases = new Set(Object.keys(maps));
    const exportsByMap = {};

    const add = (mapName, moduleName) => {
        if (!aliases.has(mapName) || !moduleName)
            return;
        if (!exportsByMap[mapName])
            exportsByMap[mapName] = new Set();
        exportsByMap[mapName].add(moduleName);
    };

    Object.keys(defs).forEach((name) => {
        const def = defs[name];
        if (!def || !def.declare || !def.declare.module)
            return;
        const moduleName = def.declare.name;
        const visit = (value) => {
            if (typeof value !== 'string')
                return;
            aliases.forEach((alias) => {
                if (new RegExp('\\b' + alias + '\\b').test(value))
                    add(alias, moduleName);
            });
        };
        (def.members || []).forEach((member) => {
            visit(member.type);
            (member.params || []).forEach((param) => visit(param.type));
            (member.overs || []).forEach((over) => {
                visit(over.type);
                (over.params || []).forEach((param) => visit(param.type));
            });
        });
    });

    // HTTP route maps are accepted by global classes and the http module's
    // factories; `http` is the stable public import point.
    add('HttpRouteMap', 'http');
    add('HttpRouteMap', 'http/promises');
    add('HttpRouteMap', 'http2/promises');
    add('HandlerMap', 'net/promises');
    add('HandlerMap', 'tls/promises');
    add('HandlerMap', 'mq/promises');

    const out = {};
    Object.keys(exportsByMap).forEach((name) => {
        out[name] = Array.from(exportsByMap[name]);
    });
    return out;
}

module.exports = {
    collectCallbacks,
    expandForCode,
    collectModuleExports,
    collectMapModuleExports,
};
