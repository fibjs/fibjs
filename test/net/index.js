// Network suites: sockets/servers, datagrams and DNS.
run(__dirname + "/net_test.js");
run(__dirname + "/dgram_test.js");
if (process.platform != "android")
    run(__dirname + "/dns_test.js");
run(__dirname + "/blocklist_test.js");
