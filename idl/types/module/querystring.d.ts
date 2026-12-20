// Additional declarations for the `querystring` module; TypeScript merges this
// block with the generated declarations.

declare module 'querystring' {
    /** The result of querystring.parse(). */
    interface ParsedUrlQuery extends NodeJS.Dict<string | string[]> {}

    /** The input value accepted by querystring.stringify for one field. */
    interface ParsedUrlQueryInput extends
        NodeJS.Dict<
            | string
            | number
            | boolean
            | bigint
            | ReadonlyArray<string | number | boolean | bigint>
            | null
        > {}
}
