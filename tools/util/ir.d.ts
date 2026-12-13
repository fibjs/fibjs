declare namespace FIBJS_IDL {
    /**
     * @description the IDL data types of fibjs; the type of every parameter, member and variable is one of the following
     */
    export type IIDLDataType =
        null
        | 'Value'
        | 'Array'
        | 'ArrayBuffer'
        | 'TypedArray'
        | 'ArrayBufferView'
        | 'Buffer'
        | 'String'
        | 'Boolean'
        | 'BooleanLike'
        | 'Integer'
        | 'Long'
        | 'Number'

    export type IIDLDataTuple = IIDLParam[]

    /**
     * @description the nullability marker normalized from `T|Null`,
     * `T|Undefined` and `Nullable<T>`; `none` for an ordinary type.
     */
    export type IIDLNullability = 'none' | 'null' | 'undefined'

    /**
    * @description the inline callback shape of a `Function(...)` parameter or
    * return type, or of the `Function(...)` alternative of a parameter union;
    * typing-only, the runtime and the C++ side still see one `Function` value
    */
    export interface IIDLCallbackShape {
        /**
         * @description the callback parameters declared between the parentheses
         */
        params: IIDLParam[]
        /**
         * @description the callback return type as written in the IDL (a type
         * name, or the struct item list when it is a `(...)` struct); null when
         * no `=> Type` was declared, which renders as `void`. A nested callback
         * shape in the return position keeps its type name only, it is not kept
         * recursively.
         */
        ret: IIDLDataType | IIDLDataTuple | null
    }

    /**
    * @description parameter information in the IDL, describing constructors and member functions
    */
    export interface IIDLParam {
        /**
         * @description the parameter type; `A|B` is a parameter-position union
         * whose alternatives are the runtime conversion's preference order
         * (the C++ side receives one `std::variant`).
         * An array is the inline `(...)` struct used as an options record: the
         * C++ side receives one generated `obj_ptr<Options_...>` class.
         */
        type: string | IIDLDataTuple,
        /**
         * @description normalized nullability of this position (P3a)
         */
        nullability?: IIDLNullability,
        /**
         * @description the parameter name; absent only on a narrowed overload,
         * where `mark()` fills it from the runtime overload that names the
         * same position
         */
        name?: string,
        /**
         * @description `[]` in the declaration; truthy means the parameter is
         * an array of the declared type (`T[]`). Struct fields reuse the same
         * flag for a field array (`String[] exclude`).
         */
        isarray?: boolean | string,
        /**
         * @description the documentation information parsed from the comment area
         */
        doc?: IParsedDoc,
        /**
         * @description the raw comment text before a struct field; kept because
         * the grammar and the d.ts generator share the field shape
         */
        comments?: string,
        /**
         * @description true for a typed rest parameter inside a callback shape
         * (`...captures String[]`); the d.ts renders it as `...captures: string[]`.
         * The untyped rest (`...args`) keeps `type: "..."` and is not `rest`.
         */
        rest?: boolean,
        /**
         * @description the default value; null means there is no default value
         */
        default: {
            value: string
        } | null,
        /**
         * @description true only for a struct field declared `required`: the key
         * must be present and non-null. Meaningless for a parameter (parameters
         * are required by arity instead) and for return-position struct fields.
         */
        required?: boolean,
        /**
         * @description the inline callback shape when the parameter was declared
         * as `Function(...)`, or when the `Function` alternative of a union
         * carries one; absent for a bare `Function` or any other type
         */
        callback?: IIDLCallbackShape,
        /**
         * @description the accepted shape of a record parameter, written
         * `= { field: literal | ..., ... }` after the parameter. It is not a
         * default value: it narrows which option records the overload
         * describes (tools/util/narrowed-overloads.js). An overload carrying
         * a shape is type-only.
         */
        shape?: { name: string, keys: string[] }[],
        /**
         * @description true when the parameter type is a literal or a union of
         * literals (`"buffer"`, `"" | "buffer"`). An overload carrying one is
         * type-only: the runtime overload after it accepts the values.
         */
        literalType?: boolean
    }

    export interface ISimpleParsedDoc {
        descript: string
        detail: string[]
    }

    /**
    * @description the documentation information parsed from the comment area
    * 
    * the first line of the brief area is parsed into descript, the rest is parsed line by line into the detail object
    * 
    * params holds the parameter information parsed from the params areas
    */
    export interface IParsedDoc {
        descript: string
        detail?: string[]
        /**
         * @description the documentation information parsed from the parameter
         */
        params: {
            name: IIDLParam['name']
            descript?: IParsedDoc['descript']
            detail?: IParsedDoc['detail']
        }[]
    }

    export type IDeclareType = "interface" | "module" | "struct" | "map" | "callback" | "scalar" | "opaque";

    /**
    * @description the declaration of an IDL object
    */
    export interface IDeclare<TType extends IDeclareType> {
        /**
         * @description whether it is a module
         */
        module: TType extends 'module' ? true : false | undefined
        /**
         * @description the comment part
         */
        comments: string

        /**
         * @description the type of the declared object
         * 
         * @value interface - a built-in object
         * @value module - a module
         */
        type: TType

        /**
         * @description the name of the module or built-in object
         */
        name: string

        /**
         * @description the parent type of the declared object type
         */
        extend: string

        /**
         * @description callback/map type parameters; absent or empty when the
         * declaration is not generic (type-only on the d.ts side)
         */
        typeParams?: IIDLTypeParam[]

        doc?: IParsedDoc
    }

    export interface IMember {
        /**
         * @description the member name
         *
         * The call operator (`operator(...)` in the IDL, idl-def.pegjs) keeps
         * the literal name `operator`: gen_code turns it into the C++
         * `_function` call stub, gen_dts into the callable-module /
         * call-signature declarations.
         */
        name: string
        /**
         * @description the member type
         * 
         * @value method a member method
         * @value method a member object
         */
        memType: "method" | "object" | "prop" | "operator" | "const"
        /**
         * @description the comment information
         */
        comments: string
        /**
         * @description whether it is deprecated; true means deprecated
         */
        deprecated: true | null
        /**
         * @description truthy means a constant
         */
        const: true | null | 'const'
        /**
         * @description true only; means a static member
         */
        static: null
        /**
         * @description true only; means a method that supports asynchronous calls
         */
        async: null
        /**
         * @description truthy means a symbol member
         */
        symbol: "@"
        /**
         * @description truthy means a read-only property
         */
        readonly: null | 'readonly' | true
        /**
         * @description the member type
         * 
         * when memType is 'method', this is the return type
         */
        type?: IIDLDataType | IIDLDataTuple
        /**
         * @description normalized nullability of the member type (P3a)
         */
        nullability?: IIDLNullability
        /**
         * @description the inline callback shape when the method returns a
         * `Function(...)`; typing-only, see IIDLParam['callback']
         */
        callback?: IIDLCallbackShape
        /**
         * @description the default value; for a member whose memType is 'const' it is the enum constant.
         */
        default?: {
            value: string
        }
        params: IIDLParam[]
        doc: IParsedDoc

        /**
         * @description true for a narrowed overload (a literal parameter type
         * or a record shape). It never reaches gen_code: a later runtime
         * overload of the same member accepts the values and keeps the union
         * return. gen_dts emits it as a more specific TypeScript overload.
         */
        typeOnly?: boolean

        /**
         * @description true when the member was written with the explicit
         * `constructor(...)` spelling (P2b); the parser keeps the historical
         * method shape and records the explicit syntax here.
         */
        explicitConstructor?: boolean

        /**
         * @description true when the member was written with the explicit
         * `call(...)` spelling (P2b); the parser keeps `name: "operator"` and
         * records the explicit syntax here.
         */
        explicitCall?: boolean

        /**
         * @description member overloads; meaningful for members whose memType is 'method'
         */
        overs?: {
            memType: IMember['memType']
            comments: IMember['comments']
            deprecated: IMember['deprecated']
            static: IMember['static']
            async: IMember['async']
            symbol: IMember['symbol']
            name: IMember['name']
            type: IMember['type']
            params: IMember['params']
            doc: IMember['doc']
            typeOnly?: IMember['typeOnly']
        }[]
    }

    /**
    * @description the base of a module or an object in fibjs
    */
    export interface IIDLTypeParam {
        /**
         * @description the type parameter name (`TReq`)
         */
        name: string
        /**
         * @description the named constraint after `extends`, or null
         */
        base: string | null
        /**
         * @description the named default after `=`, or null
         */
        default: string | null
    }

    /**
     * @description one `key = value;` facet of a scalar/opaque declaration
     */
    export interface ITypeFacet {
        name: string
        value: string | number
    }

    export interface IIDLDefinition<T extends IDeclareType> {
        /**
         * @description the basic description of the module
         */
        declare: IDeclare<T>
        /**        * @description the value type of a named `map Name: T;` declaration;
        * absent for interfaces, modules and structs. T is a `fieldType`, so it
        * may be a union, an array or a shaped `Function(...)`.
        */
        valueType?: IIDLDataType | IIDLDataTuple
        /**
         * @description normalized nullability of the map value (P3a)
         */
        valueNullability?: IIDLNullability
        /**
        * @description the inline callback shape carried by a named map value
        * that ends in a shaped `Function(...)` alternative
        */
        valueCallback?: IIDLCallbackShape        /**
         * @description the call signature of a top-level `callback Name(...)`
         * declaration; type-only, no native class is generated
         */
        callback?: IIDLCallbackShape        /**         * @description the members, including properties, static properties, functions, etc.
         */
        members: IMember[]
        /**
         * @description the facets of a `scalar Name : Base { ... };` or
         * `opaque Name { ... };` declaration; absent for the other kinds. The
         * consumers validate the keys they understand (`cpp`, `ts`, `load`).
         */
        facets?: ITypeFacet[]
        /**
         * @description the fields of a top-level `struct` declaration; absent
         * (or empty) for an interface or module. The declaration has no
         * `members`: it is an input record, not a JS-visible class.
         */
        fields?: IIDLDataTuple
        /**
         * @description the collection it belongs to
         */
        collect: string
    }

    /**
    * @description a built-in object in fibjs, such as Buffer or MySQL
    */
    export type IClazz = IIDLDefinition<"interface">

    /**
    * @description a static module in fibjs
    */
    export type IModule = IIDLDefinition<"module">

    /**
    * @description a shared options record, not a JS-visible class
    */
    export type IStruct = IIDLDefinition<"struct">
}

export = FIBJS_IDL;