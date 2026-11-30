'use strict';

/**
 * cli — the installer's own command line: the flags it accepts, the usage text
 * printed for --help, and the parser that turns argv into flags and positionals.
 * Nothing here touches the filesystem or the install context.
 */

// ---------------------- CLI ARGUMENTS :start ------------------------- //

/**
 * @description the installer's own flags. `fibjs --install` passes everything that
 *              follows it straight to this script, so an unknown flag used to be
 *              dropped silently: `fibjs --install --frozen-lockfile` installed
 *              exactly as if the flag were not there. Flags are declared here
 *              instead — an unknown `-` argument fails the install, and a flag the
 *              plan has but the code has not (yet) says so out loud.
 *
 * `stage` marks a flag of plans/installer-lockfile-plan.md that is not implemented
 * yet: it is rejected together with its stage, never ignored.
 */
const ARG_SPECS = [
    { names: ['--help', '-h'], flag: 'help' },
    { names: ['--save', '-S'], flag: 'save' },
    { names: ['--save-dev', '-D'], flag: 'save_dev' },
    { names: ['--target'], flag: 'target', value: true },
    { names: ['--ignore-scripts'], flag: 'ignore_scripts' },
    { names: ['--no-strict-scripts'], flag: 'no_strict_scripts' },

    // npm's cross-platform preparation: override the os/cpu/libc that optional
    // native packages are matched against (npm's `--os`, `--cpu`, `--libc`)
    { names: ['--os'], flag: 'os', value: true },
    { names: ['--cpu'], flag: 'cpu', value: true },
    { names: ['--libc'], flag: 'libc', value: true },

    // refresh what the ranges allow, like `npm update`: the lockfile follows, the
    // ranges in package.json do not
    { names: ['--update'], flag: 'update' },

    // npm compatible flags: a script written for npm should not start failing just
    // because fibjs reads the same arguments now. Mapped where fibjs has the same
    // concept, ignored with a notice where it has none.
    { names: ['--production'], flag: 'omit_dev' },
    // npm's two escape hatches from a peer conflict. Ignoring them while also
    // refusing the tree would leave a project that npm installs with
    // `--legacy-peer-deps` with no way to install it here at all
    { names: ['--force'], flag: 'force' },
    { names: ['--legacy-peer-deps'], flag: 'legacy_peer_deps' },

    { names: ['--no-audit', '--no-fund', '--silent'], flag: 'npm_ignored' },

    // list every sync error instead of the first screenful
    { names: ['--verbose'], flag: 'verbose' },

    // the package cache (P2)
    { names: ['--cache'], flag: 'cache', value: true },
    { names: ['--no-cache'], flag: 'no_cache' },
    { names: ['--offline'], flag: 'offline' },
    // `--prefer-offline` is what the installer does by default: accepted so an
    // npm command line keeps working, and it changes nothing
    { names: ['--prefer-offline'], flag: 'prefer_offline' },
    { names: ['--prefer-online'], flag: 'prefer_online' },
    { names: ['--cache-clean'], flag: 'cache_clean' },

    // planned, not implemented yet (rejected instead of silently ignored)
    { names: ['--lockfile-only'], flag: 'lockfile_only' },
    { names: ['--omit'], flag: 'omit', value: true, multiple: true },
    { names: ['--include'], flag: 'include', value: true, multiple: true },

    // the frozen install (P1)
    { names: ['--frozen-lockfile', '--ci'], flag: 'frozen' },
    { names: ['--no-package-lock'], flag: 'no_package_lock' },
    { names: ['--dry-run'], flag: 'dry_run' },
    { names: ['--no-strict-integrity'], flag: 'no_strict_integrity' },
    // a peer edge the lockfile cannot meet is npm's ERESOLVE: `npm ci` refuses such
    // a lockfile even when it was written with `--legacy-peer-deps`, and `--ci`
    // does the same unless this is passed
    { names: ['--no-strict-peer'], flag: 'no_strict_peer' },
];

// The single source of truth for the installer's command line: every entry of
// ARG_SPECS appears here, and nothing else does. `fibjs --install --help` prints
// this, and so does every argument error (plans/cli-help-convention.md).
function usage_text() {
    return [
        'Usage: fibjs --install [options] [package]',
        '',
        'Install the dependencies in the local node_modules folder. Without a',
        'package argument the project in the current directory is installed; with',
        'one, that package is installed, and nothing is recorded in package.json',
        'unless --save or --save-dev is given.',
        '',
        'Options:',
        '  -h, --help                  print this message',
        '  -S, --save                  save the installed package into dependencies',
        '  -D, --save-dev              save the installed package into devDependencies',
        '  --target <dir>              install into <dir> (its package.json is used)',
        '  --ignore-scripts            do not run lifecycle scripts',
        '  --no-strict-scripts         a failed lifecycle script of a non-optional',
        '                              package is a warning instead of an error',
        '  --update [package]          resolve again to the newest the ranges allow,',
        '                              and write the lockfile. package.json is not',
        '                              touched',
        '',
        'Lockfile:',
        '  --ci, --frozen-lockfile     install exactly what the lockfile says, and',
        '                              fail when it does not match package.json',
        '  --lockfile-only             write the lockfile without installing',
        '  --no-package-lock           ignore the lockfile',
        '  --no-strict-integrity       install lockfile entries that carry no',
        '                              integrity, instead of refusing them',
        '  --no-strict-peer            install a lockfile whose peer dependencies',
        '                              cannot be met, instead of refusing it',
        '  --dry-run                   report what would be written, write nothing',
        '  --verbose                   list every lockfile sync error, not just the',
        '                              first 20',
        '',
        'What lands in node_modules:',
        '  --omit=dev,optional,peer    leave those types out of node_modules (the',
        '                              lockfile still describes them)',
        '  --include=dev,optional,peer',
        '                              take a type back (overrides --omit)',
        '',
        'Cross-platform preparation (like npm, and exported to lifecycle scripts):',
        '  --os=<os>                   match optional dependencies against <os>',
        '                              (darwin, win32, linux, ...) instead of this',
        '                              machine. Optional packages for other',
        '                              platforms are skipped, as npm does',
        '  --cpu=<cpu>                 match optional dependencies against <cpu>',
        '                              (x64, arm64, ia32, ...)',
        '  --libc=<libc>               libc to match (glibc, musl; an explicit',
        '                              value is used for any target, like npm)',
        '',
        'Cache:',
        '  --cache <dir>               keep the downloaded tarballs in <dir>',
        '  --offline                   fail when a package is not in the cache',
        '  --prefer-online             download again and refresh the cache',
        '  --no-cache                  neither read nor write the cache',
        '  --cache-clean               empty the cache and exit',
        '',
        'npm compatible (accepted so npm style scripts keep working):',
        '  --production                same as --omit=dev',
        '  --no-audit, --no-fund, --force, --legacy-peer-deps, --silent',
        '                              no equivalent in fibjs, ignored with a notice',
        '',
        'Notes:',
        '  devDependencies are installed by default, like npm, and NODE_ENV=production',
        '  means --omit=dev. package-lock.json is read and written the way npm does',
        '  it (npm-shrinkwrap.json wins over it). Resolving keeps the versions the',
        '  lockfile pins; --update is how the newest the ranges allow is asked for.',
        '  An unknown option is rejected, it used to be ignored silently.',
        '',
        'Run `fibjs --help` for the global options.',
    ].join('\n');
}

/**
 * @description parse the script arguments into flags and positionals. A flag that
 *              takes a value accepts both `--flag value` and `--flag=value`; `--`
 *              ends the flags, everything after it is a positional argument
 * @returns { flags, positionals, unknown, missing_value, pending, ignored }
 */
function parse_argv(argv) {
    const result = { flags: {}, positionals: [], unknown: null, missing_value: null, pending: null, ignored: [] };
    let positional_only = false;

    for (let i = 0; i < argv.length; i++) {
        const token = argv[i];

        if (positional_only) {
            result.positionals.push(token);
            continue;
        }

        if (token === '--') {
            positional_only = true;
            continue;
        }

        if (token === '' || token[0] !== '-') {
            result.positionals.push(token);
            continue;
        }

        const equal = token.indexOf('=');
        const name = equal > 0 ? token.slice(0, equal) : token;
        let value = equal > 0 ? token.slice(equal + 1) : undefined;

        const spec = ARG_SPECS.find(s => s.names.indexOf(name) > -1);
        if (!spec) {
            result.unknown = name;
            return result;
        }

        if (spec.value && value === undefined) {
            if (i + 1 >= argv.length) {
                result.missing_value = name;
                return result;
            }
            value = argv[++i];
        }

        if (spec.stage) {
            result.pending = { name: name, stage: spec.stage };
            return result;
        }

        const value_or_true = value === undefined ? true : value;

        if (spec.multiple) {
            // npm takes `--omit=dev --omit=optional`, and so does this
            if (result.flags[spec.flag] === undefined)
                result.flags[spec.flag] = [value_or_true];
            else
                result.flags[spec.flag].push(value_or_true);
        } else {
            result.flags[spec.flag] = value_or_true;
        }

        if (spec.flag === 'npm_ignored')
            result.ignored.push(name);
    }

    return result;
}

/**
 * @description what not to install, npm's `omit`: `dev` by default when NODE_ENV
 *              says production, `--omit=<kind>` adds one, `--include=<kind>` takes
 *              it back (the last word on a kind wins)
 * @returns { dev, optional, peer }
 */
function resolve_omit(flags, env) {
    const omit = { dev: env.NODE_ENV === 'production', optional: false, peer: false };
    const kinds = Object.keys(omit);

    // `--production` is npm's older spelling of `--omit=dev`
    if (flags.omit_dev)
        omit.dev = true;

    function apply(list, values) {
        (values || []).forEach(value => {
            String(value).split(',').forEach(raw => {
                const kind = raw.trim();

                if (kind === '')
                    return;

                if (kinds.indexOf(kind) < 0) {
                    console.warn(`[install] unknown dependency type to ${list}: ${kind}` +
                        ` (${kinds.join(', ')})`);
                    return;
                }

                omit[kind] = list === 'omit';
            });
        });
    }

    apply('omit', flags.omit);
    apply('include', flags.include);

    return omit;
}

/**
 * @description report a bad command line the way a command line tool should: the
 *              reason, the usage, and a non zero exit code (the caller is a CI job
 *              as often as it is a human)
 */
function arg_error(message) {
    console.error(message);
    console.error(usage_text());
    process.exit(1);
}

exports.ARG_SPECS = ARG_SPECS;
exports.usage_text = usage_text;
exports.parse_argv = parse_argv;
exports.resolve_omit = resolve_omit;
exports.arg_error = arg_error;
