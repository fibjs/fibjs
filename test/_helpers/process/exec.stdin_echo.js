// Echo everything read from stdin back to stdout.
//
// Portable stand-in for `cat` in the child_process {input} tests: `cat` does
// not exist on a plain Windows box, and the Windows runner has no Git
// usr/bin on PATH either.
//
// readAll() returns null for an empty stream (it reports "already at end"
// that way), so guard the write: `input: ""` has to produce empty output.
var data = process.stdin.readAll();
if (data)
    process.stdout.write(data);
