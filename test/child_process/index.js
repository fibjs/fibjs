// child_process suites, split by the event surface. The spawned helper scripts
// are shared with process/ and live in test/_helpers/process/.
var { describe } = require('node:test');

describe('child_process', () => {
    run(__dirname + "/child_process_test.js");
    run(__dirname + "/child_process_events_test.js");
    run(__dirname + "/child_process_signal_test.js");
    run(__dirname + "/child_process_parity_test.js");
    run(__dirname + "/child_process_ipc_stress_test.js");
    run(__dirname + "/int32_regression_test.js");
});
