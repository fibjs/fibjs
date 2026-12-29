// An enumerable export getter that throws must not abort an ESM import of
// this CommonJS module: the throwing property is skipped, the rest is kept.
Object.defineProperty(exports, 'bomb', {
    enumerable: true,
    get() {
        throw new Error('bomb getter');
    }
});
exports.good = 'ok';
