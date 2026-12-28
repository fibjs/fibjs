'use strict';

/**
 * context — the install context: one mutable object the installer's modules
 * share. It carries what `main()` works out from the command line, the npmrc
 * and the machine, so that a module deep in the install can read a decision
 * without the entry script having to thread it through every call.
 *
 * It also owns the download failure list: a failed download is recorded while
 * the wave runs and reported once the wave is done, so that a fiber's exception
 * never ends the process halfway through it.
 *
 * This module requires nothing else from `internal/install/*`: every other
 * module may require it, and it must never require one of them back (a cycle).
 */
const ctx = {};

/**
 * @description the installer's own progress log. `FIBJS_SILENT_INSALL` (sic, the
 *              name the installer has always read) turns it off
 */
const install_log = process.env.FIBJS_SILENT_INSALL ? () => undefined : console.log.bind(console);

/**
 * @description stop the install on a failure that no retry can fix. `coroutine.parallel`
 *              runs the downloads in fibers, and a fiber's exception is swallowed by
 *              the scheduler (`[20020] Internal error`, with nothing said about the
 *              package), while `process.exit()` inside one ends the *process* right
 *              there: the rest of the wave never ran, the run reported success, and the
 *              tree stayed half built. The failures are collected instead and the
 *              install stops once the wave is done — with an exit code, and with the
 *              name of everything that failed
 */
function download_failures() {
    return ctx.download_failures || (ctx.download_failures = []);
}

/**
 * @description record a package that cannot be installed and stop asking for it
 */
function fail_download(what, url, reason) {
    download_failures().push({ what: what, url: url, reason: reason });
}

/**
 * @description end the run when a download phase left failures behind: the code is
 *              non-zero (a failed install must never look like a successful one) and
 *              every package that did not make it is named. The report has already
 *              been printed, so this exits rather than throwing: a stack trace of the
 *              installer's own frames is noise next to the list of packages
 */
function throw_download_failures(stage) {
    const failures = download_failures();

    if (!failures.length)
        return;

    console.error(`[install] ${failures.length} package${failures.length === 1 ? '' : 's'} could not be installed:`);
    (ctx.verbose ? failures : failures.slice(0, 20)).forEach(f => {
        console.error(`  ${f.what}`);
        if (f.url)
            console.error(`    ${f.url}`);
        if (f.reason)
            console.error(`    ${f.reason}`);
    });

    if (!ctx.verbose && failures.length > 20)
        console.error(`  … and ${failures.length - 20} more (--verbose lists them all)`);

    console.error(`  ${stage}: the tree is incomplete — fix the source above and run \`fibjs --install\` again`);
    process.exit(1);
}

/**
 * @description `[45%] ` when a numeric percentage is known, nothing otherwise
 */
function progress_prefix(percent) {
    if (typeof percent !== 'number' || !isFinite(percent))
        return '';

    return '[' + Math.max(0, Math.min(100, Math.round(percent))) + '%] ';
}

/**
 * @description start counting the work items of an install phase: logs read this
 *              done/total state at the moment they print, so the percentage is the
 *              work already completed rather than a share reserved when a task
 *              starts
 */
function progress_begin(total) {
    ctx.install_progress = {
        total: total,
        done: 0,
    };
}

/**
 * @description count one finished work item
 */
function progress_mark_done() {
    const state = ctx.install_progress;

    if (state && state.done < state.total)
        state.done++;
}

/**
 * @description the completed share as a log prefix, empty when no phase is counted
 */
function progress_now_prefix() {
    const state = ctx.install_progress;

    if (!state)
        return '';

    const percent = state.total ? (state.done / state.total) * 100 : 100;

    return progress_prefix(percent);
}

exports.ctx = ctx;
exports.install_log = install_log;
exports.progress_prefix = progress_prefix;
exports.progress_begin = progress_begin;
exports.progress_mark_done = progress_mark_done;
exports.progress_now_prefix = progress_now_prefix;
exports.fail_download = fail_download;
exports.throw_download_failures = throw_download_failures;
