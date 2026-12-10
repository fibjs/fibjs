
{
  // `Function(...)` is a typing-only refinement of a `Function` argument: the
  // type name stays 'Function' (the C++ generators look it up by name) and the
  // inline shape travels in the side-car `callback` field, consumed by the
  // d.ts / docs generators only (see tools/util/ir.d.ts). A union whose
  // `Function` alternative is shaped returns the union string wrapped in
  // `{ type, callback }`, so the shape reaches the parameter the same way.
  function typeName(t) {
    if (t !== null && typeof t === 'object' && !Array.isArray(t))
      return t.type !== undefined ? t.type : 'Function';
    return t;
  }

  function callbackOf(t) {
    return (t !== null && typeof t === 'object' && !Array.isArray(t)) ? t.callback : null;
  }

  // the alternative as it appears in the union string: a shaped Function
  // alternative is the plain `Function` type, its shape travels separately
  function unionUnitName(u) {
    return typeof u === 'object' ? (u.type || 'Function') : u;
  }

  // The call operator (`operator(...)`, see the rule below) is a plain method
  // member named `operator` at the IR level: gen_code maps the name to the
  // C++ `_function` call stub and gen_dts to the callable-module (`export =`)
  // and call-signature forms. The historical `Function(...)` spelling is
  // retired - it collided with the `Function` type name (callback shapes).
}

document
  = interface
  / structDecl
  / recordDecl
  / tupleDecl
  / mapDecl
  / callbackDecl
  / scalarDecl
  / opaqueDecl

interface = head:declareHead
  body:interfaceBody _* ";" _* {
    return {
      declare: head,
      members: body
    }
  }

// A shared options record. It is not a JS-visible class: the toolchain emits
// one native class per name, and every interface that uses it includes that
// header. `members` stays empty so the member-oriented tools skip it.
structDecl
  = comments:_* host:hostAnnotation? _* StructToken _* name:Identifier _* "{" _* fields:structFieldList? _* "}" _* ";" _* {
    return {
      declare: {
        comments: comments.join(""),
        type: "struct",
        name: name,
        extend: "object",
        host: host || undefined
      },
      members: [],
      fields: fields || []
    }
  }

// The canonical record spelling. `both` is the default direction; `in` and
// `out` are the direction P5b/P5c consume. For now they are metadata only:
// the declaration is still a struct so every generator sees the same IR.
recordDecl
  = comments:_* host:hostAnnotation? _* RecordToken _* name:Identifier _* direction:recordDirection? _* "{" _* fields:structFieldList? _* "}" _* ";" _* {
    return {
      declare: {
        comments: comments.join(""),
        type: "struct",
        name: name,
        extend: "object",
        recordDirection: direction || "both",
        host: host || undefined
      },
      members: [],
      fields: fields || []
    }
  }

recordDirection
  = "both" !IdentifierChar { return "both"; }
  / "in" !IdentifierChar { return "in"; }
  / "out" !IdentifierChar { return "out"; }

// The header a record is defined in when a class/record include cycle needs
// the definition before the class stubs (HttpRequestOptions in HttpClient).
// This is a declaration fact, not a search over the corpus.
hostAnnotation
  = "@" _* "host" _* "(" _* name:Identifier _* ")" _* {
      return name;
    }

// A tuple is a named record with positional fields. `tuple T(...)` carries
// the same fields member and a marker the serialization stage can read. Its
// fields use the struct-field rule (so `required` works) separated by commas.
tupleDecl
  = comments:_* TupleToken _* name:Identifier _* "(" _* fields:tupleFieldList? _* ")" _* ";" _* {
    return {
      declare: {
        comments: comments.join(""),
        type: "struct",
        name: name,
        extend: "object",
        tuple: true
      },
      members: [],
      fields: fields || []
    }
  }

tupleFieldList
  = first:paramStructItem rest:tupleFieldRest* {
      return [first].concat(rest);
    }

tupleFieldRest
  = _* "," _* item:paramStructItem {
      return item;
    }

// A named map is a plain JS object dictionary: `map HandlerMap: ...;`.
// It is not a JS-visible class; gen_code expands it to its C++ map
// representation and gen_dts emits a named index-signature interface.
mapDecl
  = comments:_* MapToken _* name:Identifier _* typeParams:genericParams? _* ":" _* value:mapValueType _* ";" _* {
      var vt = value.type;
      var cb = value.callback;
      // A shaped Function keeps its shape in a side-car; a named map stores the
      // shape in `valueCallback` so the d.ts generator can render it.
      if (vt && typeof vt === 'object') {
        cb = vt.callback;
        vt = vt.type;
      }
      return {
        declare: {
          comments: comments.join(""),
          type: "map",
          name: name,
          extend: "object",
          typeParams: typeParams || []
        },
        members: [],
        valueType: vt,
        valueCallback: cb
      };
    }

// A type-only named callback. It declares a callable alias that other
// declarations reference by name; no native class is generated.
callbackDecl
  = comments:_* CallbackToken _* name:Identifier _* typeParams:genericParams? _* "(" _* params:callbackParams? _* ")" _* ret:callbackRet? _* ";" _* {
      return {
        declare: {
          comments: comments.join(""),
          type: "callback",
          name: name,
          extend: "object",
          typeParams: typeParams || []
        },
        members: [],
        callback: {
          params: params || [],
          ret: ret || null
        }
      };
    }

// A type-only scalar (P1d): it names a built-in numeric/boolean-like value
// whose C++ and d.ts representations are facets of the declaration itself, so
// adding one does not require a generator table entry. The first declarations
// describe the existing BooleanLike pseudo-type; generation still reads the
// built-in registry until the corpus declarations are switched over.
//
//   scalar BooleanLike : Boolean {
//       cpp = "bool";
//       ts  = "boolean | number | string";
//       load = lenient;
//   };
scalarDecl
  = comments:_* ScalarToken _* name:Identifier _* base:scalarBase? _* "{" _* facets:typeFacetList _* "}" _* ";" _* {
      return {
        declare: {
          comments: comments.join(""),
          type: "scalar",
          name: name,
          extend: base || "object"
        },
        members: [],
        facets: facets
      };
    }

// An opaque type (P1d): the IDL names the contract, but the value has no
// native representation of its own (HeadersInit is loaded by Headers::load).
//
//   opaque HeadersInit {
//       cpp = "v8::Local<v8::Value>";
//       ts  = "Class_Headers | FIBJS.HeaderMap | (string[])[]";
//       load = "Headers::load";
//   };
opaqueDecl
  = comments:_* OpaqueToken _* name:Identifier _* "{" _* facets:typeFacetList _* "}" _* ";" _* {
      return {
        declare: {
          comments: comments.join(""),
          type: "opaque",
          name: name,
          extend: "object"
        },
        members: [],
        facets: facets
      };
    }

scalarBase
  = ":" _* base:Identifier _* { return base; }

// A `key = value;` list. Values are strings (quoted when they contain spaces
// or punctuation), bare words/paths (`lenient`, `Headers::load`) or numbers;
// the consumer validates which keys it understands.
typeFacetList
  = first:typeFacet rest:typeFacet* { return [first].concat(rest); }

typeFacet
  = _* name:Identifier _* "=" _* value:typeFacetValue _* ";" _* {
      return { name: name, value: value };
    }

typeFacetValue
  = FacetString
  / number
  / FacetWord

FacetString
  = quotation_mark chars:char* quotation_mark { return chars.join(""); }

FacetWord
  = word:$([A-Za-z0-9_:.$<>-]+) { return word; }

// Type parameters of a callback or a map declaration:
//
//   <TReq extends HttpRequest = HttpRequest, TRes extends HttpResponse = HttpResponse>
//
// They are type-only; the C++ side ignores them and the d.ts generator keeps
// them on the emitted alias. The constraint and the default are named types.
genericParams
  = "<" _* first:genericParam rest:("," _* p:genericParam { return p; })* _* ">" {
      return [first].concat(rest);
    }

genericParam
  = _* name:Identifier _* base:("extends" !IdentifierChar _+ b:Identifier { return b; })? _* def:("=" _* d:Identifier { return d; })? _* {
      return { name: name, base: base || null, default: def || null };
    }

// The value of a named map. An array suffix is baked into the type itself
// (`NetworkInterfaceInfo[]`), because the C++ alias, the d.ts index signature
// and the runtime shape all treat the value as one whole type.
mapValueType
  = t:UnionType {
      return { type: t };
    }
  / t:fieldBase _* b:arraySuffix {
      return { type: typeName(t) + Array(b + 1).join("[]"), callback: callbackOf(t) };
    }
  / t:fieldBase {
      return { type: typeName(t), callback: callbackOf(t) };
    }

// One or more `[]` suffixes; the action counts them.
arraySuffix
  = b:("[" _* "]")+ { return b.length; }

// Top-level struct fields use `;` separators (the field shape is the same as
// an inline parameter struct). The trailing `;` after the last field is
// allowed; the optional item in structFieldRest makes it a no-op.
structFieldList
  = first:paramStructItem rest:structFieldRest* {
      return [first].concat(rest.filter(function (x) { return x; }));
    }

structFieldRest
  = _* ";" _* item:paramStructItem? {
      return item;
    }

declareHead
  = interfaceHead / moduleHead

interfaceHead
  = comments:_* type:InterfaceToken _* 
    name:Identifier _* 
    extend:(interfaceEntend)? {
    return {
      comments: comments.join(""),
      type: type,
      name: name,
      extend: extend || "object"
    }
  }

moduleHead
  = comments:_* type:ModuleToken _* 
    name:Identifier _*
    alien:moduleAlias? _*
    extend:(interfaceEntend)? {
    return {
      comments: comments.join(""),
      type: type,
      name: name,
      alien: alien || undefined,
      extend: extend || "object",
      module: true
    }
  }

// `module assert_strict as "assert/strict"`: the name the runtime registers
// the unit under, when it is not the IDL unit name. The IDL name stays the
// identity used by references and generated symbols; the alias only changes
// the JavaScript module specifier.
moduleAlias
  = _* "as" _* s:StringLiteral _* {
    return s.substr(1, s.length - 2);
  }

interfaceEntend
  = ":" _* extend:Identifier _* {
    return extend;
  }

interfaceBody
  = "{" members:(constMember / prop / object / object1 / eventDef / callOperator / constructorDecl / callDecl / method / operator)* _* "}" {
    return members;
  }

constMember
  = comments:_* deprecated:deprecatedToken? _* constMode:constToken _* symbol:Identifier _+ name:Identifier def:defValue? _* ";" {
    return {
      memType: "const",
      comments: comments.join(""),
      deprecated: deprecated,
      const: constMode,
      symbol: symbol,
      name: name,
      default: def
    };
  }
  / comments:_* deprecated:deprecatedToken? _* constMode:constToken _* name:Identifier? def:defValue? _* ";" {
    return {
      memType: "const",
      comments: comments.join(""),
      deprecated: deprecated,
      const: constMode,
      symbol: '',
      name: name,
      default: def
    };
  }

prop
  = comments:_* deprecated:deprecatedToken? _* staticMode:staticToken? _* readonly:readonlyToken? _* type:propType _* isarray:("[" _* "]")* _* symbol:"@"? name:Identifier _* ";" {
    // A property (like a member return) may declare more than one array level
    // (`String[][]`). `isarray` keeps the historical boolean spelling for one
    // level and holds the depth for the nested form, which is what gen_code's
    // get_rtype() and gen_dts wrap.
    var depth = isarray.length;
    return {
      memType: "prop",
      comments: comments.join(""),
      deprecated: deprecated,
      static: staticMode,
      readonly: readonly,
      symbol: symbol ? '@' : '',
      name: name,
      type: type,
      isarray: depth > 1 ? depth : (depth === 1 ? true : false)
    };
  }

// A property's type. `type` keeps the map / iterator / struct forms; a union
// on top of them (`readonly XmlNode|Null firstChild;`) is the getter's return,
// and only the getter carries it: the setter's type drops Null/Undefined
// (see gen_code's prop_setter_type). `UnionArrayType` is after `UnionType` so
// an outer union still wins (`(Buffer|Null)[]|Null`): `UnionType` needs the
// `|`, so the plain array falls through.
propType
  = UnionType
  / UnionArrayType
  / NullableType
  / type

operator
  = comments:_* _* deprecated:deprecatedToken? _* readonly:readonlyToken? _* t:fieldType _* name:Identifier _* "[" _* index:StringToken? _* "]" _* ";" {
    return {
      memType: "operator",
      comments: comments.join(""),
      deprecated: deprecated,
      readonly: readonly,
      symbol: '',
      name: index ? "[String]" : "[]",
      type: t.type,
      isarray: t.isarray,
      index: index
    };
  }

// Explicit constructor and call-operator spellings (P2b). The parser
// normalizes them to the historical method shapes (name = interface name /
// name = `operator`) so the generators keep working until P2c switches to the
// member model; the explicit* flags keep the syntax recoverable.
constructorDecl
  = comments:_* deprecated:deprecatedToken? _* ConstructorToken _* "(" params:params? _* ")" _* ";" {
    return {
      memType: "constructor",
      comments: comments.join(""),
      deprecated: deprecated,
      name: "",
      type: null,
      params: params
    };
  }

callDecl
  = comments:_* deprecated:deprecatedToken? _* CallToken _* "(" params:params? _* ")" _* ";" {
    return {
      memType: "call",
      comments: comments.join(""),
      deprecated: deprecated,
      static: null,
      async: null,
      symbol: "",
      name: "operator",
      type: null,
      params: params
    };
  }

eventDef
  = comments:_* deprecated:deprecatedToken? _* eventToken _* name:Identifier _* "(" params:params? _* ")" _* ";" {
    return {
      memType: "event",
      comments: comments.join(""),
      deprecated: deprecated,
      name: name,
      params: params
    };
  }

object
  = comments:_* _* deprecated:deprecatedToken? _* staticMode:staticToken _* name:Identifier _* "=" _* type:Identifier _*  ";" {
    return {
      memType: "object",
      comments: comments.join(""),
      deprecated: deprecated,
      symbol: '',
      name: name,
      type: type,
      newable: true
    };
  }

object1
  = comments:_* _* deprecated:deprecatedToken? _* staticMode:staticToken _* type:Identifier _*  ";" {
    return {
      memType: "object",
      comments: comments.join(""),
      deprecated: deprecated,
      symbol: '',
      name: type,
      type: type
    };
  }

// The call operator (C++ `operator()`, WebIDL `legacycaller`): the module
// object is callable (`test(...)`, `assert(...)`, `describe(...)`) or the
// instances of the interface are (`util.debuglog(section)(msg)`). The optional
// leading type is the operator's return value, omitting it means void. The
// member name `operator` is what gen_code keys the C++ `_function` call stub
// on; keep one spelling - the retired `Function(...)` form registered as a
// plain method instead.
callOperator
  = comments:_* _* deprecated:deprecatedToken? _* staticMode:staticToken? _* "operator" _* "(" params:params? _* ")" _* ";" {
    return {
      memType: "method",
      comments: comments.join(""),
      deprecated: deprecated,
      static: staticMode,
      async: null,
      symbol: '',
      name: "operator",
      type: null,
      params: params
    };
  }
  / comments:_* _* deprecated:deprecatedToken? _* staticMode:staticToken? _* type:extType _* "operator" _* "(" params:params? _* ")" _* ";" {
    var mem = {
      memType: "method",
      comments: comments.join(""),
      deprecated: deprecated,
      static: staticMode,
      async: null,
      symbol: '',
      name: "operator",
      type: typeName(type),
      params: params
    };
    var callback = callbackOf(type);
    if (callback)
      mem.callback = callback;
    return mem;
  }

method
  = comments:_* _* deprecated:deprecatedToken? _* staticMode:staticToken? _* symbol:"@"? name:Identifier _* "(" params:params? _* ")" _* async:async_type? _* ";" {
    return {
      memType: "method",
      comments: comments.join(""),
      deprecated: deprecated,
      static: staticMode,
      async: async,
      symbol: symbol ? '@' : '',
      name: name,
      type: null,
      params: params
    };
  }
  / comments:_* _* deprecated:deprecatedToken? _* staticMode:staticToken? _* type:retType _* isarray:("[" _* "]")* _* symbol:"@"? name:Identifier _* "(" params:params? _* ")" _* async:async_type? _* ";" {
    // A member return may declare more than one array level: `String[][]` is a
    // nested vector and a nested d.ts array. One level keeps `true`, the
    // nested form stores the depth (see get_rtype() in gen_code).
    var depth = isarray.length;
    var mem = {
      memType: "method",
      comments: comments.join(""),
      deprecated: deprecated,
      static: staticMode,
      async: async,
      symbol: symbol ? '@' : '',
      name: name,
      type: typeName(type),
      isarray: depth > 1 ? depth : (depth === 1 ? true : false),
      params: params
    };
    var callback = callbackOf(type);
    if (callback)
      mem.callback = callback;
    return mem;
  }

async_type
  = asyncToken
  / promiseToken

params
  = first:param nexts:nextparam* {
     return [first].concat(nexts);
  }

nextparam
  = "," param:param {
    return param;
  }

param
  = paramitem
  / paramopt

paramopt
  = _* "..." _* name:Identifier? {
    return name ? 
    {
      type: "...",
      name: name,
      default: null
    } : {
      type: null,
      name: "...",
      default: null
    }
  }

paramitem
  = _* type:paramType _* name:Identifier? _* isarray:("[" _* "]")? def:def? {
    var param = {
      type: typeName(type),
      isarray: isarray,
      default: def && !def.shape ? def : null
    };
    // A type-only overload may omit the name: the covering overload names the
    // position (tools/util/narrowed-overloads.js fills it in).
    if (name)
      param.name = name;
    var callback = callbackOf(type);
    if (callback)
      param.callback = callback;
    // A non-empty object in the default position is a shape, not a value:
    // `ReadFileOptions options = { encoding: undefined | "" | "buffer" }`
    // says which option records the overload describes. It is type-only (see
    // tools/util/narrowed-overloads.js).
    if (def && def.shape)
      param.shape = def.shape;
    if (type && typeof type === 'object' && type.literal)
      param.literalType = true;
    return param;
  }

type
  = IteratorType
  / MapType
  / NamedGenericType
  / Identifier
  / struct

// `Buffer|String` / `Buffer|KeyObject|Object|String`: a parameter-position
// union. The alternatives are the runtime conversion's preference order (see
// plans/idl-union-types-2026-10-02.md); the C++ side receives one
// `std::variant` (see gen_code). Alternatives are named types, `Iterator<T>`,
// an array of a named type (`Handler[]`, the shapes a value-array parameter
// element accepts and, since `SubjectAttribute[]`, the array of a named record)
// or a shaped `Function(...)` (typing-only: the shape travels in the
// parameter's `callback` field, the alternative stays `Function`); an inline
// struct, `...` and string literals are not alternatives.
paramType
  = LiteralUnionType
  / UnionType
  / UnionArrayType
  / paramStruct
  / extType

// A literal type (`"buffer"`, `""`, `1`, `true`) or a union of literals. It
// names the values an overload accepts, not a runtime conversion: an overload
// using one is type-only and must be covered by a runtime overload (see
// tools/util/narrowed-overloads.js). The literal kinds of one union must agree.
LiteralUnionType
  = first:LiteralType rest:(_* "|" _* l:LiteralType { return l; })* {
      return { type: [first].concat(rest).join('|'), literal: true };
    }

LiteralType
  = StringLiteral
  / number
  / trueToken
  / falseToken

// A single- or double-quoted string with no escape sequences: the values are
// encoding labels, format names and the empty string.
StringLiteral "string literal"
  = '"' chars:[^"]* '"' { return '"' + chars.join("") + '"'; }
  / "'" chars:[^']* "'" { return "'" + chars.join("") + "'"; }

trueToken      = "true"
falseToken     = "false"
undefinedToken = "undefined"
nullToken      = "null"

// A parameter-position struct is an options record: its fields may be
// scalars, arrays (`String[]`), unions (`String|Integer`), nested structs or
// shaped callbacks. The return-position `struct` below accepts the same
// scalar/array/union/nested shapes; `fieldName[]` is the array spelling used
// when the element is a union (`String|Long values[]`).
paramStruct
  = "(" items:paramStructItems? _* ")" {
      return items;
    }

paramStructItems
  = first:paramStructItem nexts:paramStructNext* {
      return [first].concat(nexts);
    }

paramStructNext
  = "," item:paramStructItem {
      return item;
    }

paramStructItem
  = _* required:requiredToken? _* t:fieldType _* name:Identifier def:def? {
      if (required && def)
        error('the required field "' + name + '" cannot declare a default value');

      var item = {
        type: t.type,
        name: name,
        default: def
      };
      if (required)
        item.required = true;
      if (t.isarray)
        item.isarray = t.isarray;
      if (t.callback)
        item.callback = t.callback;
      return item;
    }

// `UnionType` first: it owns `String[]|Foo` (ArrayUnit) and `Function(...)`.
// A lone `String[]` makes UnionType fail on its missing `|`, then the array
// alternative below takes it; the array-first order would commit to `String[]`
// and hide the union.
fieldType
  = t:UnionType {
      return { type: t };
    }
  / t:fieldBase _* "[" _* "]" {
      return { type: typeName(t), isarray: true, callback: callbackOf(t) };
    }
  / t:fieldBase {
      return { type: typeName(t), callback: callbackOf(t) };
    }

fieldBase
  = CallbackType
  / UnionArrayType
  / paramStruct
  / NullableType
  / MapType
  / IteratorType
  / NamedGenericType
  / Identifier

UnionType
  = first:unionUnit rest:unionTail+ {
      var units = [first].concat(rest);
      var callback = null;

      units.forEach(u => {
        var c = callbackOf(u);
        if (c)
          callback = c;
      });

      var type = units.map(unionUnitName).join('|');
      return callback ? { type: type, callback: callback } : type;
    }

unionTail
  = _* "|" _* unit:unionUnit {
      return unit;
    }

unionUnit
  = IteratorType
  / UnionArrayUnit
  / ArrayUnit
  / MapArrayUnit
  / MapType
  / CallbackType
  / NamedGenericType
  / Identifier

// `Handler[]` inside a union: the alternative is an array whose element is the
// named type (`std::vector<obj_ptr<Handler_base>>` on the C++ side).
ArrayUnit
  = name:Identifier _* "[" _* "]" {
      return name + '[]';
    }

// A map array in a union (`Map<String>[]`): the C++ side is a vector of the
// map's plain-object representation.
MapArrayUnit
  = value:MapType _* "[" _* "]" {
      return value + '[]';
    }

// An array whose element is a union: `(Buffer|Null)[]` for the reply list of
// an mget, `(Stream|Null)[]` for a fixed stdio table. The parentheses keep the
// type out of the union grammar (`isUnion` splits at depth 0 only), so the
// value is an array and every element is one of the alternatives.
UnionArrayType
  = "(" _* inner:UnionType _* ")" _* "[" _* "]" {
      var type = '(' + typeName(inner) + ')[]';
      var callback = callbackOf(inner);
      return callback ? { type: type, callback: callback } : type;
    }

// The same form as one alternative of an outer union
// (`(Buffer|Null)[]|Null` when the whole list may be null too).
UnionArrayUnit
  = "(" _* inner:UnionType _* ")" _* "[" _* "]" {
      var type = '(' + typeName(inner) + ')[]';
      var callback = callbackOf(inner);
      return callback ? { type: type, callback: callback } : type;
    }

// `Nullable<T>` is a field type that distinguishes an explicit `null` from a
// missing key; T is any field type, a union included (`Nullable<Headers|Map>`).
// It is also accepted in a property or method-return position from P3a, where
// the value type is the inner type and the out-of-band result carries null.
// The C++ member is a nested optional and the d.ts type gains `| null`.
NullableType
  = "Nullable" _* "<" _* inner:NullableInner _* ">" {
      return 'Nullable<' + inner + '>';
    }

NullableInner
  = u:UnionType {
      return typeof u === 'object' ? u.type : u;
    }
  / v:MapType {
      return v;
    }
  / v:IteratorType {
      return v;
    }
  / v:Identifier {
      return v;
    }

// A named generic type application such as `HttpRouteHandler<TReq>` or
// `HttpRouteMap<TReq>`. `Map<T>` and `Iterator<T>` keep their dedicated rules
// above; this rule carries the type arguments through the IR as written, and
// the C++ alias expansion strips them where the target is type-only.
NamedGenericType
  = name:Identifier _* "<" _* args:genericArgList _* ">" {
      return name + '<' + args.join(',') + '>';
    }

genericArgList
  = first:genericArg rest:("," _* arg:genericArg { return arg; })* {
      return [first].concat(rest);
    }

genericArg
  = _* arg:Identifier _* {
      return arg;
    }

// `Map<T>` is a plain JS object dictionary; T is a named type, a named type
// array or a nested map (unions/shapes use a named map instead).
MapType
  = "Map" _* "<" _* value:MapValueType _* ">" {
      return 'Map<' + value + '>';
    }

MapValueType
  = MapType
  / name:Identifier _* "[" _* "]" {
      return name + '[]';
    }
  / NamedGenericType
  / Identifier

// `extType` is the only way to reach `CallbackType`: it is used by `paramitem`
// and by the method return position, so `prop` (which keeps `type`), `operator`
// and the return-position struct fields (which use `Identifier`) can never
// carry a shape.
extType
  = CallbackType
  / type

// The return position of a method: a union there is rendered as the TypeScript
// union and as one class-level `std::variant` alias in C++ (`String|Buffer` on
// fs.readlink, for example). `UnionType` needs its `|`, so a plain `String`
// falls through to `extType`; an array of a union (`(Buffer|Null)[]`) falls
// through to `UnionArrayType` for the same reason.
retType
  = UnionType
  / UnionArrayType
  / NullableType
  / extType

CallbackType
  = "Function" _* "(" params:callbackParams? _* ")" ret:callbackRet? {
      return { callback: { params: params || [], ret: ret || null } };
    }

callbackParams
  = first:callbackParam nexts:nextCallbackParam* {
      return [first].concat(nexts);
    }

nextCallbackParam
  = "," param:callbackParam {
      return param;
    }

callbackParam
  = _* "..." _* name:Identifier _* type:paramType _* isarray:("[" _* "]")? _* {
      // A typed rest (`...captures String[]`) is the only way to give a
      // callback's captures a type; the untyped rest below stays `any[]`.
      return {
        type: typeName(type),
        name: name,
        isarray: isarray,
        rest: true,
        default: null
      };
    }
  / _* "..." _* name:Identifier? _* {
      return { type: "...", name: name || "...", default: null };
    }
  / _* type:paramType _* name:Identifier _* isarray:("[" _* "]")? _* {
      var param = {
        type: typeName(type),
        isarray: isarray,
        name: name,
        default: null
      };
      var callback = callbackOf(type);
      if (callback)
        param.callback = callback;
      return param;
    }

callbackRet
  = _* "=>" _* type:extType {
      return typeName(type);
    }

// `Iterator<T>` is a typing-only refinement of the plain Iterator: the
// runtime returns the same object, the d.ts carries the element type. The
// element is a named type or an array of one (`Iterator<String[]>` for the
// [name, value] pairs of a collection, whose element is the pair array).
IteratorType
  = "Iterator" _* "<" _* arg:Identifier arr:"[]"? _* ">" {
      return 'Iterator<' + arg + (arr || '') + '>';
    }

struct
  = "(" items:items? _* ")" {
    return items
  }

items
  = first:itemtype nexts:nextitem* {
     return [first].concat(nexts);
  }

nextitem
  = "," itemtype:itemtype {
    return itemtype;
  }

itemtype
  = _* type:(paramStruct / UnionType / MapType / Identifier) _* isarray1:("[" _* "]")* _* name:Identifier isarray2:("[" _* "]")* def:def? {
    var item = {
      type: type,
      name: name,
      default:def
    };
    var depth = isarray1.length + isarray2.length;
    if (depth) {
      item.isarray = true;
      item.arrayDepth = depth;
    }
    return item;
  }


// `= { key: literal | ..., ... }` after a struct parameter is a shape, not a
// default value: it lists the option fields whose values select this overload.
// A plain `= {}` stays a default (the empty record), and a parameter carrying a
// shape is therefore required, like the narrowed overloads it belongs to.
def
  = _* "=" _* shape:shapeBag { return { shape: shape }; }
  / defValue
  / defConst

shapeBag
  = "{" _* first:shapeField rest:shapeFieldTail* _* "}" {
      return [first].concat(rest);
    }

shapeFieldTail
  = _* "," _* f:shapeField { return f; }

shapeField
  = name:Identifier _* ":" _* keys:shapeKeyList {
      return { name: name, keys: keys };
    }

shapeKeyList
  = first:shapeKey rest:(_* "|" _* k:shapeKey { return k; })* {
      return [first].concat(rest);
    }

// `undefined` makes the field optional in the generated d.ts (the key may be
// absent); the other keys are literal types of the field's declared type.
shapeKey
  = StringLiteral
  / number
  / trueToken
  / falseToken
  / undefinedToken
  / nullToken

defConst
  =  _* "=" _* m:Identifier c:("." Identifier)? {
    return {
      const: c ? [m,c.join("").slice(1)] : m
    };
  }

defValue
  = _* "=" _* value:value {
    return {
      value: value
    };
  }

value
  = false
  / true
  / null
  / undefined
  / objectVal
  / arrayVal
  / oct
  / number
  / string

false = "false" { return 'false'; }
true  = "true"  { return 'true';  }
null  = "null"  { return 'NULL';  }
undefined = "undefined" { return 'v8::Undefined(isolate->m_isolate)';}

objectVal = "{" _* "}" { return "v8::Object::New(isolate->m_isolate)" }
arrayVal = "[" _* "]" { return "v8::Array::New(isolate->m_isolate)"; }

number "number"
  = minus? int frac? exp? { return text(); }

oct "oct"
  = zero OCTDIG+ { return text(); }

decimal_point = "."
digit1_9      = [1-9]
e             = [eE]
exp           = e (minus / plus)? DIGIT+
frac          = decimal_point DIGIT+
int           = zero / (digit1_9 DIGIT*)
minus         = "-"
plus          = "+"
zero          = "0"

string "string"
  = quotation_mark chars:char* quotation_mark { return '"' + chars.join("") + '"'; }

char
  = unescaped
  / escape
    sequence:(
        '"'
      / "\\"
      / "/"
      / "b" { return "\b"; }
      / "f" { return "\f"; }
      / "n" { return "\n"; }
      / "r" { return "\r"; }
      / "t" { return "\t"; }
      / "u" digits:$(HEXDIG HEXDIG HEXDIG HEXDIG) {
          return String.fromCharCode(parseInt(digits, 16));
        }
    )
    { return sequence; }

escape         = "\\"
quotation_mark = '"'
unescaped      = [^\0-\x1F\x22\x5C]

DIGIT  = [0-9]
OCTDIG = [0-7]
HEXDIG = [0-9a-f]i

Identifier "identifier"
  = start:IdentifierStart chars:IdentifierChar* {
     return start + chars.join("");
  }

IdentifierStart
  = [_a-z]i

IdentifierChar
  = [_a-z0-9-]i
_
  = (WhiteSpace / LineTerminator / Comment)

Comment "comment"
  = MultiLineComment
  / SingleLineComment

MultiLineComment
  = "/*" comments:(!"*/" SourceCharacter)* "*/" {
    return comments.map(i => i[1]).join("");
  }

MultiLineCommentNoLineTerminator
  = "/*" comments:(!("*/" / LineTerminator) SourceCharacter)* "*/" {
    return comments.map(i => i[1]).join("");
  }

SingleLineComment
  = "//" comments:(!LineTerminator SourceCharacter)* {
    return comments.map(i => i[1]).join("");
  }

WhiteSpace
  = [\t ] {
    return '';
  }

LineTerminator
  = [\n\r] {
    return '';
  }

SourceCharacter
  = .

/* Tokens */

// `required` is a field modifier, not a type name: the boundary check keeps
// `requiredFoo` an ordinary identifier.
requiredToken   = "required" !IdentifierChar
ModuleToken     = "module"
InterfaceToken  = "interface"
StructToken     = "struct"
RecordToken     = "record" !IdentifierChar
TupleToken      = "tuple" !IdentifierChar
CallbackToken   = "callback" !IdentifierChar
MapToken        = "map" !IdentifierChar
ScalarToken     = "scalar" !IdentifierChar
OpaqueToken     = "opaque" !IdentifierChar
ConstructorToken = "constructor" !IdentifierChar
CallToken       = "call" !IdentifierChar
StringToken     = "String"
staticToken     = "static"
eventToken      = "event"
deprecatedToken = "deprecated"
readonlyToken   = "readonly"
asyncToken      = "async"
promiseToken    = "promise"
constToken      = "const"

