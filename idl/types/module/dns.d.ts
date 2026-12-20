/// <reference path="../_import/_fibjs.d.ts" />
// Additional declarations for the `dns` module; TypeScript merges this block
// with the generated declarations.

declare module 'dns' {
    /** One address returned by lookup with all set. */
    interface LookupAddress {
        address: string;
        family: number;
    }

    /** Options accepted by lookup (Node shape). */
    interface LookupOptions {
        family?: number | "IPv4" | "IPv6" | undefined;
        hints?: number | undefined;
        all?: boolean | undefined;
        order?: "ipv4first" | "ipv6first" | "verbatim" | undefined;
        verbatim?: boolean | undefined;
    }

    /** Options for a single-address lookup. */
    interface LookupOneOptions extends LookupOptions {
        all?: false | undefined;
    }

    /** Options for a lookup returning all addresses. */
    interface LookupAllOptions extends LookupOptions {
        all: true;
    }
}
