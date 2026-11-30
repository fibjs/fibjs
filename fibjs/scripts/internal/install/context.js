'use strict';

/**
 * context — the install context: one mutable object the installer's modules
 * share. It carries what `main()` works out from the command line, the npmrc
 * and the machine, so that a module deep in the install can read a decision
 * without the entry script having to thread it through every call.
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

exports.ctx = ctx;
exports.install_log = install_log;
