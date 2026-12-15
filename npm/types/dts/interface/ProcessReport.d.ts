/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/object.d.ts" />
/**
 * @description Runtime diagnostic report configuration and generator
 *
 *  `process.report` is the diagnostic report interface of the process module. The
 *  properties control where and how reports are written (`directory`, `filename`,
 *  `compact`, `signal`, `reportOnFatalError`, `reportOnSignal`,
 *  `reportOnUncaughtException`, `excludeNetwork` and `excludeEnv`);
 *  `getReport` builds the report as a plain object and `writeReport` serializes it
 *  as JSON to a file and returns the file path.
 *
 *  Example — generate a diagnostic report object:
 *  ```JavaScript
 *  const process = require('process');
 *
 *  const report = process.report.getReport();
 *  console.log(report.header.reportVersion);
 *  console.log(report.header.processId);
 *  console.log(typeof report.javascriptHeap.usedMemory);
 *  ```
 *
 *  Example — write a report to a file chosen by the caller:
 *  ```JavaScript
 *  const process = require('process');
 *  const fs = require('fs');
 *  const os = require('os');
 *  const path = require('path');
 *
 *  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-report-'));
 *  const file = process.report.writeReport(path.join(dir, 'report.json'));
 *  console.log(fs.existsSync(file)); // true
 *  fs.rmSync(dir, { recursive: true, force: true });
 *  ```
 *
 */
declare class Class_ProcessReport extends Class_object {
    /**
     * @description The directory where reports are written
     *
     *      Empty by default, meaning the current working directory. A non-empty value
     *      is used as the base directory when `writeReport` is called without a
     *      filename or with a relative filename.
     *
     */
    directory: string;

    /**
     * @description The file name used when a report is written
     *
     *      Empty by default, in which case `writeReport` generates a unique file name
     *      from the process id and the current time.
     *
     */
    filename: string;

    /**
     * @description Whether the JSON report is written without line breaks, default false
     *
     *      When true `writeReport` serializes the report on a single line without
     *      indentation; when false the JSON is pretty-printed with two-space indents.
     *
     */
    compact: boolean;

    /**
     * @description The signal name used for signal-triggered reports, default 'SIGUSR2'
     *
     *      Stores the signal name that `reportOnSignal` monitors, for example
     *      `'SIGUSR2'` or `'SIGUSR1'`. The value is configuration metadata exposed to
     *      diagnostic tooling; fibjs does not install a report signal handler.
     *
     */
    signal: string;

    /**
     * @description Whether a fatal error triggers a report, default false
     *
     *      Configuration flag for diagnostic tooling. The value is stored and returned
     *      by the property; fibjs does not terminate the process to write a report.
     *
     */
    reportOnFatalError: boolean;

    /**
     * @description Whether the configured signal triggers a report, default false
     *
     *      Configuration flag paired with `signal`. The value is stored and returned by
     *      the property for tools that inspect or configure report behavior.
     *
     */
    reportOnSignal: boolean;

    /**
     * @description Whether an uncaught exception triggers a report, default false
     *
     *      Configuration flag for diagnostic tooling; fibjs stores and reports the
     *      current setting through the property without changing exception handling.
     *
     */
    reportOnUncaughtException: boolean;

    /**
     * @description Whether network interface information is omitted from reports, default false
     *
     *      When true `getReport` and `writeReport` leave network interface details out
     *      of the generated report object; fibjs does not enumerate interfaces itself,
     *      so the flag is preserved as configuration metadata.
     *
     */
    excludeNetwork: boolean;

    /**
     * @description Whether environment variables are omitted from reports, default false
     *
     *      When true the `environmentVariables` section of the generated report is
     *      empty; when false it contains the current process environment as a string
     *      map.
     *
     */
    excludeEnv: boolean;

    /**
     * @description Builds a diagnostic report object
     *
     *      The returned plain object contains `header`, `javascriptStack`,
     *      `javascriptHeap`, `nativeStack`, `resourceUsage`, `libuv`, `workers`,
     *      `environmentVariables` and `sharedObjects`. The `err` argument may be an
     *      Error whose message and stack are included in `javascriptStack`; it is
     *      ignored when omitted or not an error.
     *
     *      Example — inspect the header and heap summary:
     *      ```JavaScript
     *      const process = require('process');
     *
     *      const report = process.report.getReport();
     *      console.log(report.header.event); // JavaScript API
     *      console.log(report.header.cwd);
     *      ```
     *      @param err an optional error value to include in the report
     *      @return the diagnostic report object
     *
     */
    getReport(err?: any): any;

    /**
     * @description Writes a diagnostic report as JSON and returns the file path
     *
     *      `filename` may be absolute or relative to `directory`; when it is empty a
     *      unique name is generated with the current timestamp and process id. The
     *      directory is created if needed. The returned path is the absolute path of
     *      the written file. A write failure throws an Error carrying the failing
     *      path.
     *
     *      Example — write a compact report to the configured directory:
     *      ```JavaScript
     *      const process = require('process');
     *      const fs = require('fs');
     *      const os = require('os');
     *      const path = require('path');
     *
     *      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fibjs-report-'));
     *      process.report.directory = dir;
     *      process.report.compact = true;
     *      const written = process.report.writeReport('diag.json');
     *      console.log(fs.existsSync(written)); // true
     *      fs.rmSync(dir, { recursive: true, force: true });
     *      ```
     *      @param filename the output file name, empty for an automatic name
     *      @param err an optional error value to include in the report
     *      @return the absolute path of the written report file
     *
     */
    writeReport(filename?: string, err?: any): string;

}

