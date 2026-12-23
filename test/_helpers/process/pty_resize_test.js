#!/usr/bin/env fibjs

// Test script to handle resize signals and output size changes
let lastCols = 0;
let lastRows = 0;

// process.stdout only exposes columns/rows when libuv detects a TTY. On the
// emulated loong64ow CI target glibc's isatty() issues TCGETS2, which
// qemu-user 9.2 rejects with ENOTTY, so stdout falls back to a plain stream
// even though it is the PTY slave. console.width/console.height read
// TIOCGWINSZ directly and still see the PTY size there.
function currentSize() {
    let cols = process.stdout.columns;
    let rows = process.stdout.rows;
    if (!cols || !rows) {
        try {
            cols = console.width;
            rows = console.height;
        } catch (_) { }
    }
    return {
        cols: cols || 80,
        rows: rows || 24
    };
}

function outputSize() {
    const { cols, rows } = currentSize();
    if (cols !== lastCols || rows !== lastRows) {
        console.log(`RESIZE:${cols}x${rows}`);
        lastCols = cols;
        lastRows = rows;
    }
}

// Output initial size
outputSize();

// TTYOutputStream emits 'resize' when SIGWINCH arrives; process.on('SIGWINCH')
// is not wired to OS signals. Only attach when the stream exposes events.
if (process.platform !== 'win32' && typeof process.stdout.on === 'function') {
    process.stdout.on('resize', outputSize);
}

// Check size periodically (covers Windows and emulated TTYs without events)
const interval = setInterval(() => {
    outputSize();
}, 50);

// Keep the process alive for testing. The parent kills us once it has seen the
// resize notification; the timeout only reclaims a helper whose parent died.
setTimeout(() => {
    clearInterval(interval);
    console.log("EXIT");
    process.exit(0);
}, 30000);
