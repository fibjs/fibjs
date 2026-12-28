// Exits immediately while a grandchild keeps stdout open and writes more than
// the parent's maxBuffer later. The parent's overflow is therefore detected
// only after the direct child has already exited.
//
// The grandchild is detached: on Windows libuv puts non-detached children in
// a global job object that kills them when the direct parent exits.
var child_process = require('child_process');

var child = child_process.spawn(process.execPath, [
    '-e',
    'setTimeout(function () { process.stdout.write("x".repeat(4000)); process.exit(0); }, 200)'
], { stdio: 'inherit', detached: true, windowsHide: true });
child.on('error', function () { });
child.unref();
process.exit(0);
