// Read-only JS view of the embedded @fibjs/types corpus. The corpus itself is
// served by fs under @fibjs/types/ (see tools/gen_builtin_types.js); the
// embedded manifest carries the version and the declaration file list.
'use strict';

const fs = require('fs');

const TYPES_ROOT = '@fibjs/types/';
const MANIFEST_FILE = '__manifest__.json';

let manifestCache;

function manifest() {
    if (manifestCache)
        return manifestCache;

    let parsed = null;

    try {
        parsed = JSON.parse(fs.readTextFile(TYPES_ROOT + MANIFEST_FILE));
    } catch (e) {
        parsed = null;
    }

    manifestCache = {
        version: parsed && typeof parsed.version === 'string' ? parsed.version : '',
        files: parsed && Array.isArray(parsed.files) ? parsed.files : []
    };

    return manifestCache;
}

let fileSet;

function list() {
    return manifest().files;
}

function has(rel) {
    if (!fileSet)
        fileSet = new Set(manifest().files);

    return fileSet.has(rel);
}

function read(rel) {
    try {
        return fs.readTextFile(TYPES_ROOT + rel);
    } catch (e) {
        return undefined;
    }
}

module.exports = {
    version: manifest().version,
    list,
    has,
    read
};
