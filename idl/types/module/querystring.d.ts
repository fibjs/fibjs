// Additional declarations for the `querystring` module; TypeScript merges this
// block with the generated declarations.

declare module 'querystring' {
    /** The input value accepted by querystring.stringify for one field. */
    interface ParsedUrlQueryInput {
        [key: string]: string | number | boolean
            | readonly (string | number | boolean)[]
            | ParsedUrlQueryInput
            | null | undefined;
    }
}
