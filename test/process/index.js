// process suite. The subprocess scripts it spawns are shared with
// child_process/ and live in test/_helpers/process/.
run(__dirname + "/process_test.js");
run(__dirname + "/report_test.js");
