var io = require('io')

var is = new io.BufferedStream(process.stdin)

// The default EOL (empty, auto-detect) accepts both `\r\n` and `\n`, which is
// what win32 needs: the parent writes `os.EOL` (`\r\n`). Pinning it to `'\n'`
// leaves the `\r` in every line, so `.exit` never matched and this script kept
// waiting for another line - a deadlock on win32, where the parent waits for
// `exit` that never comes.

var input = null
while (true) {
    input = is.readLine()

    // the pipe has no more data: the parent is gone, so spinning on null lines
    // would only burn a core
    if (input === null)
        break

    if (input === '.exit') {
        console.log('exit')
        break
    }

    if (input)
        console.log(`> your input is: ${input}`)
    else
        console.log(`> you input nothing`)
}