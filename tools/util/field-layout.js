/**
 * @description Shared classification of one IDL record field.
 *
 * A record has two generated directions: a parameter record loads its fields
 * from a plain object (`in`), a return record writes them back (`out`). Both
 * read the same field facts (optional/required, default, Nullable, union,
 * array, map, nested record); only the C++ rendering differs by direction.
 * Keeping the classification here means a field shape is interpreted in one
 * place and the two generators cannot drift apart.
 */
const {
    isUnion,
    splitUnion,
    isNullableType,
    nullableInner,
    isInlineMapType,
    isUnionArray,
} = require('./type-utils');

/**
 * @param {object} item the parser field (`{ name, type, isarray, arrayDepth,
 *     default, required }`)
 * @param {'in'|'out'} direction which side of the record is generated
 * @param {{ isMapType: (type: any) => boolean,
 *           isMapArray: (type: any) => boolean,
 *           isNamedStruct: (type: any) => boolean }} helpers the name-based
 *     predicates that need the IDL corpus
 * @returns {object} the field layout
 */
function classifyField(item, direction, helpers) {
    var type = item.type;
    var nested = Array.isArray(type);

    var layout = {
        name: item.name,
        direction: direction === 'out' ? 'out' : 'in',
        type: type,
        nested: nested,
        optional: !!item.default,
        required: !!item.required,
        depth: item.arrayDepth || (item.isarray ? 1 : 0),
        inlineMap: !nested && isInlineMapType(type),
        map: !nested && helpers.isMapType(type),
        mapArray: !nested && helpers.isMapArray(type),
        nullable: !nested && isNullableType(type),
        namedStruct: !nested && helpers.isNamedStruct(type),
        union: !nested && isUnion(type),
        unionArray: !nested && isUnionArray(type),
    };

    if (layout.union)
        layout.alternatives = splitUnion(type);

    if (layout.nullable)
        layout.inner = nullableInner(type);

    return layout;
}

module.exports = { classifyField };
