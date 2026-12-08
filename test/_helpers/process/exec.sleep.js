// Sleep long enough for the parent's timeout to kill this process.
//
// Portable stand-in for `sleep 10` in the child_process timeout tests.
require('coroutine').sleep(10000);
