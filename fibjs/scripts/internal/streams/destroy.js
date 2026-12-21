'use strict';

// undocumented cb() API, needed for core, not for public API
function destroy(err, cb) {
  const readableDestroyed = this._readableState &&
    this._readableState.destroyed;
  const writableDestroyed = this._writableState &&
    this._writableState.destroyed;

  if (readableDestroyed || writableDestroyed) {
    if (cb) {
      cb(err);
    } else if (err) {
      if (!this._writableState) {
        process.nextTick(emitErrorNT, this, err);
      } else if (!this._writableState.errorEmitted) {
        this._writableState.errorEmitted = true;
        process.nextTick(emitErrorNT, this, err);
      }
    }
    return this;
  }

  // we set destroyed to true before firing error callbacks in order
  // to make it re-entrance safe in case destroy() is called within callbacks

  if (this._readableState) {
    this._readableState.destroyed = true;
  }

  // if this is a duplex stream mark the writable part as destroyed as well
  if (this._writableState) {
    this._writableState.destroyed = true;
  }

  // The teardown reports through this callback, and 'close' is what tells the
  // world that it finished (`emitClose`, on by default, and
  // `{ emitClose: false }` turns it off). The order matters: an error is
  // emitted *before* 'close', never after, so a consumer that treats 'close'
  // as "nothing more will arrive" is right. Node code listens for both, and
  // `stream/promises.finished()` and the async iterator depend on them.
  this._destroy(err || null, (err) => {
    // The error the stream carried, which is what `errored` reports; null means
    // it was destroyed without one.
    if (this._readableState)
      this._readableState.errored = err || null;
    if (this._writableState)
      this._writableState.errored = err || null;

    if (!cb && err) {
      if (!this._writableState) {
        process.nextTick(emitErrorAndCloseNT, this, err);
      } else if (!this._writableState.errorEmitted) {
        this._writableState.errorEmitted = true;
        process.nextTick(emitErrorAndCloseNT, this, err);
      } else {
        process.nextTick(emitCloseNT, this);
      }
    } else if (cb) {
      process.nextTick(emitCloseNT, this);
      cb(err);
    } else {
      process.nextTick(emitCloseNT, this);
    }
  });

  return this;
}

function emitErrorAndCloseNT(self, err) {
  emitErrorNT(self, err);
  emitCloseNT(self);
}

function undestroy() {
  if (this._readableState) {
    this._readableState.destroyed = false;
    this._readableState.reading = false;
    this._readableState.ended = false;
    this._readableState.endEmitted = false;
  }

  if (this._writableState) {
    this._writableState.destroyed = false;
    this._writableState.ended = false;
    this._writableState.ending = false;
    this._writableState.finalCalled = false;
    this._writableState.prefinished = false;
    this._writableState.finished = false;
    this._writableState.errorEmitted = false;
  }
}

function emitErrorNT(self, err) {
  self.emit('error', err);
}

function emitCloseNT(self) {
  // `closed` reports that the stream has finished closing, whether or not the
  // close event itself is emitted (`emitClose: false`).
  if (self._readableState)
    self._readableState.closed = true;
  if (self._writableState)
    self._writableState.closed = true;

  if (self._writableState && !self._writableState.emitClose)
    return;
  if (self._readableState && !self._readableState.emitClose)
    return;

  // Consumers waiting for 'close' get it here; state.closed is already true.
  self.emit('close');
}

// Destroy the stream once every side it has finished and autoDestroy is on.
// A Duplex has both states, so it only becomes destroyed after both sides end.
function maybeAutoDestroy(stream) {
  const readableState = stream._readableState;
  const writableState = stream._writableState;
  if (!readableState && !writableState)
    return;
  if (readableState && !readableState.autoDestroy)
    return;
  if (writableState && !writableState.autoDestroy)
    return;
  if (readableState && !readableState.endEmitted)
    return;
  if (writableState && !writableState.finished)
    return;
  if ((readableState && readableState.destroyed) ||
      (writableState && writableState.destroyed))
    return;
  if (typeof stream.destroy !== 'function')
    return;
  stream.destroy();
}

module.exports = {
  destroy,
  undestroy,
  maybeAutoDestroy
};
