const mode = Number(process.argv[2] || '0');

if (typeof process.send !== 'function' || process.connected !== true)
    process.exit(2);

function echoServer() {
    process.on('message', function (msg) {
        if (!msg)
            return;
        if (msg.cmd === 'echo') {
            process.send({ cmd: 'echo', seq: msg.seq });
        } else if (msg.cmd === 'exit') {
            process.exit(0);
        }
    });
}

if (mode === 0) {
    echoServer();
    process.send({ cmd: 'ready' });
} else if (mode === 1) {
    echoServer();
    process.send({ cmd: 'ready' });
} else if (mode === 2) {
    process.on('message', function (msg) {
        if (msg && msg.cmd === 'disconnect') {
            process.disconnect();
            setTimeout(function () {
                process.exit(0);
            }, 150);
        }
    });
    process.send({ cmd: 'ready' });
} else {
    process.on('message', function () {
        process.exit(0);
    });
    process.send({ cmd: 'ready' });
}
