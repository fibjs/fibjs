import util from 'util';

// A synchronous wait inside a module body runs microtasks while V8 is still
// evaluating the graph.  The pending top-level await of ./tla.mjs must stay
// queued until the evaluation has finished; running it here used to abort V8
// with "Check failed: status() >= kEvaluatingAsync."
const value = util.sync(async () => {
    await 0;
    return 42;
})();

export default value;
