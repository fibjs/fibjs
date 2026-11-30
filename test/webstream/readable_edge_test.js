// ReadableStream edge cases: from()/pull/cancel/reader promises, why a
// stream closes and the BYOB controller validation. Split from
// webstream_test.js for the line budget.
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');

const {
  ReadableStream,
  ReadableStreamDefaultReader,
  ReadableStreamDefaultController,
  ReadableStreamBYOBReader,
  ReadableByteStreamController,
  ReadableStreamBYOBRequest,
  WritableStream,
  WritableStreamDefaultWriter,
  WritableStreamDefaultController,
  TransformStream,
  TransformStreamDefaultController,
  CountQueuingStrategy,
  ByteLengthQueuingStrategy
} = globalThis;

// Helper: delay for async tests
const delay = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));


// =============================================================================
// Test Suite: ReadableStream.from() edge cases
// =============================================================================
describe('ReadableStream.from() edge cases', () => {

  it('should throw for non-iterable', () => {
    assert.throws(() => ReadableStream.from({}), {
      code: 'ERR_ARG_NOT_ITERABLE',
    });
  });

  it('should throw for null', () => {
    assert.throws(() => ReadableStream.from(null), { name: 'TypeError' });
  });

  it('should throw for undefined', () => {
    assert.throws(() => ReadableStream.from(undefined), { name: 'TypeError' });
  });

});

// =============================================================================
// Test Suite: getReader mode validation
// =============================================================================
describe('getReader() mode validation', () => {

  it('should throw for invalid mode values', () => {
    const stream = new ReadableStream();

    ['', null, 'asdf'].forEach((mode) => {
      assert.throws(() => stream.getReader({ mode }), {
        code: 'ERR_INVALID_ARG_VALUE',
      });
    });
  });

  it('should throw for invalid options type', () => {
    const stream = new ReadableStream();

    [1, 'asdf'].forEach((options) => {
      assert.throws(() => stream.getReader(options), {
        code: 'ERR_INVALID_ARG_TYPE',
      });
    });
  });

});

// =============================================================================
// Test Suite: Pull behavior
// =============================================================================
describe('Pull behavior', () => {

  it('should call pull when queue is empty and reader reads', async () => {
    let pullCount = 0;

    const stream = new ReadableStream({
      pull(controller) {
        pullCount++;
        if (pullCount <= 3) {
          controller.enqueue(pullCount);
        } else {
          controller.close();
        }
      }
    });

    const reader = stream.getReader();

    // First pull is triggered automatically
    await delay(0);
    assert.strictEqual(pullCount, 1);

    const r1 = await reader.read();
    assert.deepStrictEqual(r1, { value: 1, done: false });
  });

  it('should not call pull when queue has enough items', async () => {
    let pullCount = 0;

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('a');
        controller.enqueue('b');
        controller.close();
      },
      pull() {
        pullCount++;
      }
    });

    await delay(0);
    // pull should not be called since we already have items and closed
    assert.strictEqual(pullCount, 0);
  });

  it('should call pull based on highWaterMark', async () => {
    let pullCount = 0;

    const stream = new ReadableStream({
      pull(controller) {
        pullCount++;
        controller.enqueue(pullCount);
      }
    }, { highWaterMark: 4 });

    await delay(10);
    // Should fill up to highWaterMark
    assert.strictEqual(pullCount, 4);
  });

  it('should wait for pull promise to resolve before calling again', async () => {
    let pullCount = 0;
    let resolvePull;

    const stream = new ReadableStream({
      async pull(controller) {
        pullCount++;
        if (pullCount === 1) {
          await new Promise(r => resolvePull = r);
        }
        controller.enqueue(pullCount);
      }
    }, { highWaterMark: 3 }); // higher highWaterMark to trigger multiple pulls

    const reader = stream.getReader();

    // Read to trigger pull
    reader.read();
    await delay(10);
    assert.strictEqual(pullCount, 1);

    // Resolve first pull and wait
    resolvePull();
    await delay(20);
    // After resolve, pull should be called again due to highWaterMark
    assert.ok(pullCount >= 2, `Expected pullCount >= 2, got ${pullCount}`);

    reader.releaseLock();
  });

});

// =============================================================================
// Test Suite: Cancel behavior
// =============================================================================
describe('Cancel behavior', () => {

  it('should pass cancel reason to cancel callback', async () => {
    let receivedReason;

    const stream = new ReadableStream({
      cancel(reason) {
        receivedReason = reason;
      }
    });

    const reason = { custom: 'reason' };
    await stream.cancel(reason);

    assert.strictEqual(receivedReason, reason);
  });

  it('should resolve cancel even after stream is closed', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.close();
      }
    });

    // Should resolve without error
    await stream.cancel();
  });

  it('should resolve cancel multiple times', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.close();
      }
    });

    const [r1, r2] = await Promise.all([
      stream.cancel(),
      stream.cancel(),
    ]);

    assert.strictEqual(r1, undefined);
    assert.strictEqual(r2, undefined);
  });

  it('should reject cancel when stream is errored', async () => {
    const error = new Error('test error');

    const stream = new ReadableStream({
      start(controller) {
        controller.error(error);
      }
    });

    await assert.rejects(stream.cancel(), error);
  });

  it('should call cancel when reader cancels', async () => {
    let cancelCalled = false;

    const stream = new ReadableStream({
      cancel() {
        cancelCalled = true;
      }
    });

    const reader = stream.getReader();
    await reader.cancel();

    assert.strictEqual(cancelCalled, true);
  });

});

// =============================================================================
// Test Suite: Reader closed promise
// =============================================================================
describe('Reader closed promise', () => {

  it('should resolve when stream closes', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.close();
      }
    });

    const reader = stream.getReader();
    await reader.closed;
  });

  it('should reject when stream errors', async () => {
    const error = new Error('boom');
    const stream = new ReadableStream({
      start(controller) {
        controller.error(error);
      }
    });

    const reader = stream.getReader();
    await assert.rejects(reader.closed, error);
  });

  it('should reject after releaseLock', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.close();
      }
    });

    const reader = stream.getReader();
    // Wait for closed promise to resolve
    await reader.closed;

    reader.releaseLock();

    // After releaseLock on a closed stream, reader.closed is rejected
    await assert.rejects(reader.closed, {
      name: 'TypeError'
    });
  });

  it('should get new rejected promise after releaseLock on readable stream', async () => {
    const stream = new ReadableStream();

    const reader = stream.getReader();
    reader.releaseLock();

    // After releaseLock, accessing reader.closed should reject
    await assert.rejects(reader.closed, {
      name: 'TypeError',
    });
  });

});

// =============================================================================
// Test Suite: Queuing Strategy details
// =============================================================================
describe('Queuing Strategy details', () => {

  it('should use ByteLengthQueuingStrategy correctly', () => {
    const strategy = new ByteLengthQueuingStrategy({ highWaterMark: 1024 });

    assert.strictEqual(strategy.highWaterMark, 1024);
    assert.strictEqual(strategy.size(new ArrayBuffer(100)), 100);
    assert.strictEqual(strategy.size(new Uint8Array(50)), 50);
  });

  it('should use CountQueuingStrategy correctly', () => {
    const strategy = new CountQueuingStrategy({ highWaterMark: 5 });

    assert.strictEqual(strategy.highWaterMark, 5);
    assert.strictEqual(strategy.size('anything'), 1);
    assert.strictEqual(strategy.size({ large: 'object' }), 1);
  });

  it('should allow extracted size function to work', () => {
    const strategy = new ByteLengthQueuingStrategy({ highWaterMark: 1 });
    const { size } = strategy;

    // size should work even when extracted
    assert.strictEqual(size(new ArrayBuffer(10)), 10);
  });

  it('should handle negative desiredSize', () => {
    let controller;
    new ReadableStream({
      start(c) { controller = c; }
    }, { highWaterMark: 1 });

    controller.enqueue('a');
    assert.strictEqual(controller.desiredSize, 0);

    controller.enqueue('b');
    assert.strictEqual(controller.desiredSize, -1);

    controller.enqueue('c');
    assert.strictEqual(controller.desiredSize, -2);
  });

});

// =============================================================================
// Test Suite: BYOB Reader edge cases
// =============================================================================
describe('BYOB Reader edge cases', () => {

  it('should reject read with zero-length view', async () => {
    const stream = new ReadableStream({
      type: 'bytes',
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
      }
    });

    const reader = stream.getReader({ mode: 'byob' });
    const view = new Uint8Array(0);

    await assert.rejects(reader.read(view), {
      code: 'ERR_INVALID_STATE',
    });
  });

  it('should reject read with detached buffer view', async () => {
    const stream = new ReadableStream({
      type: 'bytes',
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
      }
    });

    const reader = stream.getReader({ mode: 'byob' });
    const buffer = new ArrayBuffer(10);
    const view = new Uint8Array(buffer);

    // Detach the buffer by transferring it
    structuredClone(buffer, { transfer: [buffer] });

    await assert.rejects(reader.read(view), {
      code: 'ERR_INVALID_STATE',
    });
  });

  it('should support read with options.min', async () => {
    const stream = new ReadableStream({
      type: 'bytes',
      pull(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3, 4, 5]));
      }
    });

    const reader = stream.getReader({ mode: 'byob' });
    const buffer = new Uint8Array(10);

    const result = await reader.read(buffer, { min: 3 });

    assert.strictEqual(result.done, false);
    assert.ok(result.value.length >= 3);
  });

  it('should throw for invalid min option', async () => {
    const stream = new ReadableStream({ type: 'bytes' });
    const reader = stream.getReader({ mode: 'byob' });

    await assert.rejects(reader.read(new Uint8Array(10), { min: 0 }), {
      code: 'ERR_INVALID_ARG_VALUE',
    });

    await assert.rejects(reader.read(new Uint8Array(10), { min: -1 }), {
      code: 'ERR_INVALID_ARG_VALUE',
    });

    await assert.rejects(reader.read(new Uint8Array(10), { min: 1.5 }), {
      code: 'ERR_INVALID_ARG_VALUE',
    });
  });

  it('should throw when min > view.length', async () => {
    const stream = new ReadableStream({ type: 'bytes' });
    const reader = stream.getReader({ mode: 'byob' });

    await assert.rejects(reader.read(new Uint8Array(5), { min: 10 }), {
      code: 'ERR_OUT_OF_RANGE',
    });
  });

  it('should handle releaseLock after reading', async () => {
    const stream = new ReadableStream({ type: 'bytes' });
    const reader = stream.getReader({ mode: 'byob' });

    reader.releaseLock();
    reader.releaseLock(); // Should not throw

    await assert.rejects(reader.read(new Uint8Array(10)), {
      code: 'ERR_INVALID_STATE',
    });
  });

});

// =============================================================================
// Test Suite: ByteStreamController enqueue validation
// =============================================================================
describe('ByteStreamController enqueue validation', () => {

  it('should throw for non-ArrayBufferView enqueue', () => {
    let controller;
    new ReadableStream({
      type: 'bytes',
      start(c) { controller = c; }
    });

    assert.throws(() => controller.enqueue(1), {
      code: 'ERR_INVALID_ARG_TYPE',
    });

    assert.throws(() => controller.enqueue('string'), {
      code: 'ERR_INVALID_ARG_TYPE',
    });
  });

  it('should throw enqueue after close', () => {
    let controller;
    new ReadableStream({
      type: 'bytes',
      start(c) { controller = c; }
    });

    controller.close();

    assert.throws(() => controller.enqueue(new Uint8Array(10)), {
      code: 'ERR_INVALID_STATE',
    });
  });

  it('should throw close after close', () => {
    let controller;
    new ReadableStream({
      type: 'bytes',
      start(c) { controller = c; }
    });

    controller.close();

    assert.throws(() => controller.close(), {
      code: 'ERR_INVALID_STATE',
    });
  });

  it('should throw for zero-length chunk', () => {
    let controller;
    new ReadableStream({
      type: 'bytes',
      start(c) { controller = c; }
    });

    assert.throws(() => controller.enqueue(new Uint8Array(0)), {
      code: 'ERR_INVALID_STATE',
    });
  });

});

// Run test
console.log('Running ReadableStream tests...');
