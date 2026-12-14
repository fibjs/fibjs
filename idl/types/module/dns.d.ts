/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `dns` module; TypeScript merges this block
// with the generated declarations.

declare module 'dns' {
    /** One address returned by lookup with all set. */
    type LookupAddress = FIBJS.LookupAddress;

    /** Options accepted by lookup. */
    interface LookupOptions {
        family?: number | 'IPv4' | 'IPv6';
        hints?: number;
        all?: boolean;
        verbatim?: boolean;
        order?: 'verbatim' | 'ipv4first' | 'ipv6first';
    }
}
