/**
 * @description Shared helpers for IDL type strings.
 *
 * A union (`Buffer|String`, `Buffer|KeyObject|Object|String`) is a
 * parameter-position type whose alternatives are joined with `|` in
 * declaration order — that order is the runtime conversion's preference order
 * (see plans/idl-union-types-2026-10-02.md); the C++ side receives one
 * `std::variant`. The IR keeps the plain string so every generator that only
 * compares type names keeps working.
 */

/**
 * @description Is the type a union string (`A|B`)?
 *
 * The split ignores a `|` nested in a generic argument, so a nullable union
 * (`Nullable<A|B>`) or a map value stays one type.
 */
function isUnion(type) {
    return typeof type === 'string' && splitUnion(type).length > 1;
}

/**
 * @description The alternatives of a union, or `[type]` for a plain type.
 */
function splitUnion(type) {
    if (typeof type !== 'string')
        return [type];

    var out = [];
    var depth = 0;
    var start = 0;

    for (var i = 0; i < type.length; i++) {
        var c = type[i];
        if (c === '<' || c === '(')
            depth++;
        else if (c === '>' || c === ')')
            depth--;
        else if (c === '|' && depth === 0) {
            out.push(type.slice(start, i));
            start = i + 1;
        }
    }

    out.push(type.slice(start));
    return out;
}

/**
 * @description Is the type an array whose element is a union (`(A|B)[]`)?
 *
 * The element union travels inside the parentheses, so the type is not a
 * union itself (`isUnion` stays false): the array is the value, each element
 * is one of the alternatives stored in the parentheses. `(Buffer|Null)[]` is
 * the reply list of an mget, `(Stream|Null)[]` a fixed stdio table.
 */
function isUnionArray(type) {
    return typeof type === 'string' && /^\(.+\)\[\]$/.test(type);
}

/**
 * @description The union inside a `(A|B)[]`, or null.
 */
function unionArrayInner(type) {
    if (!isUnionArray(type))
        return null;
    return /^\((.+)\)\[\]$/.exec(type)[1];
}

/**
 * @description Is the type a nullable field type (`Nullable<T>`)?
 *
 * A field declared nullable distinguishes an explicit `null` from a missing
 * key: null is a present field with no value, while an absent key leaves the
 * field untouched. The C++ member is a nested `std::optional`.
 */
function isNullableType(type) {
    return typeof type === 'string' && /^Nullable<.+>$/.test(type);
}

/**
 * @description The inner type of a `Nullable<T>`, or null.
 */
function nullableInner(type) {
    if (!isNullableType(type))
        return null;
    return /^Nullable<(.+)>$/.exec(type)[1];
}

/**
 * @description Join alternatives into the canonical union string.
 */
function joinUnion(types) {
    return types.join('|');
}

/**
 * @description The nullability marker of a type: `Nullable<T>` and `T|Null`
 * report `null`, `T|Undefined` reports `undefined`, everything else `none`.
 * A union carrying both markers reports `null`; the value type still carries
 * the `Undefined` alternative.
 */
function nullabilityOf(type) {
    if (isNullableType(type))
        return 'null';
    if (typeof type !== 'string' || !isUnion(type))
        return 'none';
    const alternatives = splitUnion(type);
    if (alternatives.indexOf('Null') >= 0)
        return 'null';
    if (alternatives.indexOf('Undefined') >= 0)
        return 'undefined';
    return 'none';
}

/**
 * @description Whether the type is one value type plus Null/Undefined, or a
 * `Nullable<T>` wrapping one non-union type. These are the aliases P3 can
 * lower to a bare value plus result_t::return_null/undefined.
 */
function isNullableOnly(type) {
    if (isNullableType(type)) {
        const inner = nullableInner(type);
        return !!inner && !isUnion(inner);
    }
    if (typeof type !== 'string' || !isUnion(type))
        return false;
    const alternatives = splitUnion(type);
    const values = alternatives.filter((alt) => alt !== 'Null' && alt !== 'Undefined');
    return values.length === 1 && values.length !== alternatives.length;
}

/**
 * @description Is the type an inline `Map<T>` plain-object dictionary?
 */
function isInlineMapType(type) {
    return typeof type === 'string' && /^Map<.+>$/.test(type);
}

/**
 * @description The value type of an inline `Map<T>`, or null.
 */
function mapValueType(type) {
    if (!isInlineMapType(type))
        return null;
    return /^Map<(.+)>$/.exec(type)[1];
}

/**
 * @description Is the type an inline map, or a named `map Name: ...;`
 * declaration present in `namedMaps`?
 */
function isMapType(type, namedMaps) {
    return isInlineMapType(type) || !!(namedMaps && namedMaps[type]);
}

module.exports = {
    isUnion,
    splitUnion,
    joinUnion,
    isUnionArray,
    unionArrayInner,
    isInlineMapType,
    mapValueType,
    isMapType,
    isNullableType,
    nullableInner,
    nullabilityOf,
    isNullableOnly,
};
