# fibjs IDL reference

`idl/*.idl` is the single source of truth for the native API surface of fibjs.
One set of declarations drives five outputs:

- the C++ glue headers (`fibjs/include/ifs/**`),
- the TypeScript definitions (`npm/types/dts/**`),
- the manual pages (`fibjs --man`) and the `--check` built-in types,
- the runtime documentation blocks embedded in the binary,
- the site manual (`docs/docs/manual`: `module`, `object` and `record` groups).

The authoritative grammar is `tools/util/idl-def.pegjs`; this document explains
how to write declarations with it. Every comment in the corpus is English,
because `fibjs --man` reads the same text.

## 1. Files and declarations

- One top-level declaration per `.idl` file. The file is named after the
  declaration (`fs.idl` declares `fs`, `File.idl` declares `File`).
- A declaration name must be unique across the whole corpus. Duplicates are
  rejected before any generator runs.
- `idl/collect.json` only groups definitions into manual sections. It has no
  effect on the API.
- Every declaration ends with a semicolon, including `interface`, `module`,
  `struct` and `map`.

There are four declaration forms:

```idl
interface File : Blob { ... };   // a JS-visible class
module process : EventEmitter { ... }; // a singleton module object
struct ConnectOptions { ... };    // a parameter-only options record
map HeaderMap: String|String[]|Number|Boolean|Date; // a plain-object dictionary
```

`interface` and `module` may extend another declaration with `: Base`. The
base contributes its members to the generated class/module. `struct` and `map`
are not JS-visible classes.

## 2. Doc comments

Write the documentation in a `/*! ... */` block immediately before the
declaration or member:

```idl
/*! @brief Short one-line description

 Longer description. Markdown is allowed and is rendered by the manual.

 @param path the file to read
 @return the file contents
*/
static Buffer readFile(String path) async;
```

- `@brief` is optional; the first line is the short description. Start the
  summary with a capital letter and do not end it with a period. A continuation
  line belongs to the same paragraph; use a blank line to start a new one.
- `@param <name>` and `@return` start the parameter/return documentation. Do
  not repeat the word "returns" after `@return`: write the value directly.
  Parameter descriptions start in lowercase and do not repeat the declared
  type or the word "optional".
- Keep comment lines within 100 columns. Tag executable examples
  ` ```JavaScript `, and use `sh`, `sql` or other tags only for content in that
  language.
- Fenced ` ```JavaScript ` blocks are executable examples. The documentation
  checker (X1-X13) requires examples on modules and interfaces and runs them
  in CI; a record is a data shape and is checked through its fields instead.
- `// fragment: <reason>` marks a non-executable block (pseudo-code, options
  listings). `// requires: <service>` marks an example that needs
  `network`, `redis`, `mysql`, `sqlite`, `windows` or `long-running`.
- A `struct` field comment documents one field of a shared record. The field
  summary and detail are rendered on the record page (`fibjs --man <Record>`,
  `manual/record/ifs/<Record>.md`), never inlined into the consumer.
- Describe the runtime on its own terms: no Node.js compatibility or behavior
  comparison in the prose. Runtime names such as `node:fs`, Node-API and
  `Symbol.for('nodejs.*')` are facts and stay as they are.
- Comments are English. The same text is shown by `fibjs --man` and in the
  generated `.d.ts` files.

## 3. Interfaces and modules

```idl
interface Buffer : object
{
    static Buffer alloc(Integer size, Buffer fill = undefined);
    readonly Integer length;
    Integer write(Buffer data);
};

module json
{
    static Value decode(String data);
    static String encode(Value data);
};
```

- `interface` members without `static` are instance members; with `static`
  they are class members.
- `module` declares a singleton object. Its members are normally `static`,
  which is how the module-level API is spelled (the generated object is the
  module itself).
- The constructor of an interface is a method whose name equals the interface
  name:

```idl
HttpRequest(String url, Object options = {});
```

- A `module` (or an interface) may be callable by declaring the call operator;
  see section 6.

## 4. Types

Type names are case-sensitive. The C++/TypeScript mapping of the common types:

| IDL type | C++ | TypeScript |
| --- | --- | --- |
| `String` | `exlib::string` | `string` |
| `Integer` | `int32_t` | `number` |
| `Long` | `int64_t` | `number` |
| `Int64`, `UInt64` | `Int64`, `UInt64` | `bigint` |
| `Number` | `double` | `number` |
| `Boolean` | `bool` | `boolean` |
| `BooleanLike` | `bool` | `boolean \| number \| string` |
| `HeadersInit` | `v8::Local<v8::Value>` | `Class_Headers \| FIBJS.HeaderMap \| (string[])[]` |
| `Date` | `date_t` | `Date` |
| `Buffer` | `obj_ptr<Buffer_base>` | `Class_Buffer` |
| `ArrayBuffer` | `std::shared_ptr<v8::BackingStore>` | `ArrayBuffer` |
| `Uint8Array` | `v8::Local<v8::Uint8Array>` | `Uint8Array` |
| `TypedArray` | `v8::Local<v8::TypedArray>` | `FIBJS.TypedArray` |
| `Function` | `v8::Local<v8::Function>` | `(...args: any[]) => any` |
| `Object` | `v8::Local<v8::Object>` | `FIBJS.GeneralObject` |
| `Array` | `v8::Local<v8::Array>` | `any[]` |
| `NArray` | `obj_ptr<NArray>` | `any[]` |
| `NObject` | `obj_ptr<NObject>` | `FIBJS.GeneralObject` |
| `Value`, `Variant` | `v8::Local<v8::Value>`, `Variant` | `any` |
| `Self` | `v8::Local<v8::Object>` | `this` |
| a declared name | `obj_ptr<Name_base>` | the generated class type |

`Long` is a 64-bit integer exposed as a JS number; values beyond `2^53` lose
precision. Use `Int64`/`UInt64` when the full range must survive.

`Boolean` is a real boolean when it is a **parameter or property**: the generated
stub tries the strict conversion first and retries the lenient one, so a
non-boolean falls back to `ToBoolean` (the historical argument behaviour). A
`Boolean` **struct field** is loaded once, strictly, so `{ fatal: 1 }` is a type
error there. Use `BooleanLike` for a field that is read by JS truthiness: its
loader uses the lenient conversion, so any value is accepted (`0`, `''`, `null`
and `undefined` are false; everything else, including `{}` and `[]`, is true).

`Nullable<T>` is the nullable type for fields, properties and method returns:
it accepts any of those types, a union included (`Nullable<HeadersInit>` in
`HttpRequestOptions`), and the C++ member is a nested optional. An absent key
leaves the outer `optional` empty, an explicit `null` sets an engaged empty
inner optional (`depth: null` = no limit in `InspectOptions`) and anything else
is converted into the inner optional as `T`. In a property or method-return
position the C++ side keeps the bare value and reports absence through
`result_t` (`return_null()`), exactly like the `T|Null` spelling, while d.ts
still says `T | null`. It is not a parameter type, and a `Nullable<T>` field is
never a union alternative.

`BooleanLike` 是 `idl/BooleanLike.idl` 中声明的 scalar：C++（`bool`）、
TypeScript（`boolean | number | string`）与宽松 loader 都是该声明的 facet；
校验器使用的 runtime 接受集仍保留在 `tools/util/builtin-types.json`。

`HeadersInit` 是 `Headers` 构造器输入的 WebIDL 名称：一个 `Headers` 对象、一个
普通 header map，或 name/value 二元组数组。它是 `idl/HeadersInit.idl` 中的
opaque 声明：`ts` facet 列出三种形式（嵌套二元组数组在 d.ts 中写作
`(string[])[]`），运行时用 `Headers::load` 转换。它只能作为字段类型。

`Nullable<T>` and `HeadersInit` are not generic types, so neither needs a
whitelist entry.

`void` is not a type name in this IDL: a member with no return value omits the
type before its name, and `void` is only used as a callback annotation
(`Function(...) => void`).

The last six entries (`Value`, `Variant`, `Array`, `Object`, `NArray`,
`NObject`) are the **generic types**. They erase the type information at the
TypeScript boundary and are subject to the exemption gate in section 8.

Three pairs inside that set render identically in the generated d.ts:

| pair | d.ts |
| --- | --- |
| `Value` / `Variant` | `any` |
| `Object` / `NObject` | `FIBJS.GeneralObject` |
| `Array` / `NArray` | `any[]` |

The choice between the two spellings of a pair is therefore a **runtime** one,
never a typing one:

- `Object` / `Array` carry the JS value itself (`v8::Local<...>`), so they are
  only usable where v8 is reachable. As parameters they accept a plain JS
  object / array and nothing else (`IsJSObject`, `v->IsArray()`).
- `NObject` / `NArray` are owned native containers (`obj_ptr<...>`). They can
  be **built in a native fiber**, where creating a v8 object is not allowed:
  database rows, DNS response records and child-process output are the usual
  cases. An `NObject` parameter also accepts a plain JS object and copies it
  into the owned form; an `NObject` return is converted to a fresh plain object
  when it crosses back into JS.
- `NArray` and `NArray[]` exist as return and field types only: there is no
  parameter converter for them (`GetArgumentValue(obj_ptr<NArray>&)` is not
  defined), so a parameter spelled `NArray` does not compile. Use `Array` for
  an input and `NArray`/`NArray[]` for an output that must survive the fiber.

A member that returns records built in a fiber therefore uses `NObject[]` and
still declares `FIBJS.GeneralObject[]`, which is what `Statement.all()` does.

The **return position of a method may be a union** (`String|Buffer readlink(
String path)`): the C++ side becomes one class-level `std::variant` alias
(`Union_readlink_ret`), which the generated virtual, the stubs and the async
bridge (the `ASYNC_*` macro or `AsyncCallTemplates.h`) all name, and the d.ts
is the TypeScript union. The
implementation fills the alias with the alternative that applies (`retVal =
path;` / `retVal = buffer;`), and `GetReturnValue` hands either form back. A
union is not allowed as a property, operator or array type.

`Self` is the receiver, for a member that returns the object it was called on
so calls can be chained (`EventEmitter#on`, `#off`, `#setMaxListeners`). The
runtime already hands the emitter back, so the C++ return is the same V8 handle
an `Object` return uses; the declaration says `this`, which stays correct in
every subclass (a pure-JS `EventEmitter` subclass included). It is
**return-position only**: `gen_code` rejects a `Self` parameter, struct field or
return-record field.

### 4.1 Arrays

Array spelling depends on the position:

```idl
// parameters: the [] follows the parameter name
static NArray glob(String patterns[], Object options = {});

// return values, properties and struct fields: the [] follows the type
static String[] readLines(String fname);
readonly String[] usages;
struct ChooseFileOptions { DialogFilter[] filters; };

// return records may be arrays of records (the [] follows the field name):
(Integer x, (String oid, String value)[][] rdns) foo();
```

`String patterns[]` and `(String a, Integer b)[]` are both accepted where the
grammar allows an array; the generator emits `std::vector<T>` and `T[]`.

### 4.2 Unions

A union is written `A|B`. It is allowed in method parameters, event
parameters, struct fields and a method's return value (see “return position”
above); it is not allowed as a property, operator or array type.

The declaration order is the runtime conversion's preference order. The
validators enforce the order that keeps every alternative reachable:

```idl
Buffer|String            // Buffer first
String|Integer           // String before the numeric forms
Buffer|String|Integer    // Buffer, then String, then the numeric forms
```

The rule of thumb is `Buffer < String < Integer/Long/Number < Date < Boolean
< Value/Variant`, with `Value`/`Variant` last. A union with a `String`
alternative also has a lenient pass that renders Dates, Buffers and objects
with their own `toString()`; a later structured overload must therefore be
declared after the `String` overloads (see section 7).

An alternative may also be **an array of a named record**
(`StringMap|SubjectAttribute[]`): the alternative becomes
`std::vector<obj_ptr<SubjectAttribute>>`, each element is loaded by the record
converter, and the declaration reads `FIBJS.StringMap | FIBJS.SubjectAttribute[]`.
It is how an option that accepts both a dictionary and an ordered list is
typed; an *inline* record cannot be an alternative, so name the record first.

### 4.3 Function shapes

A bare `Function` renders as `(...args: any[]) => any`. To document the
callback contract, add a shape:

```idl
static FSWatcher watch(String fname, Function(String eventType, String|Buffer filename) callback);
Object on(Value ev, Function(...args) func);
```

A shape is typing-only: the runtime still accepts any function. Shapes drive
the `.d.ts` contextual typing and the documentation. When a shaped overload
and a bare `Function` overload coexist, put the shaped one first; otherwise the
bare one swallows it (section 7).

Callbacks can also return a shaped value with `=>`:

```idl
EventSource(String url, Function(Object ev) => void handler);
```

A callback rest may carry a type. Write `...name Type[]`; the generator emits
`...name: Type[]` in the `.d.ts` and the docs:

```idl
map HttpRouteMap:
    Handler|String|Function(HttpRequest req, ...captures String[]) => void;
```

An untyped rest (`...params`) stays `any[]`: the mq kernel intentionally keeps
the caller-defined arguments dynamic.

A whole parenthesized union array is also a parameter type; this is the
conversion used by `Chain` and `Handler` arrays:

```idl
Chain((Handler|String|Function(object req, ...params) => void)[] hdlrs);
```

### 4.4 `Map<T>` and named maps

`Map<T>` is a plain JavaScript object used as a dictionary, not an ES `Map`.
Inline maps accept only a named type, an array of a named type or a nested
map:

```idl
static setAll(Map<String> values);
```

A named map declares the dictionary type once and supports the full value
grammar (unions, arrays, callback shapes):

```idl
map HeaderMap: String|String[]|Number|Boolean|Date;
map HandlerMap: Handler|HandlerMap|String|Function(Value req, ...params) => void
    |(Handler|HandlerMap|String|Function(Value req, ...params) => void)[];
map ValueMap: Value;
```

A named map is not a class and cannot be constructed with `new`; the generated
TypeScript is an index-signature interface. A map name must not collide with
an interface, module or struct name. A named map may declare type parameters
when its values refer to them; the declaration then renders as a generic
type alias, and the C++ side still sees the same `OrderedMap`:

```idl
map HttpRouteMap<TReq extends HttpRequest = HttpRequest>:
    Handler|HttpRouteMap<TReq>|String|HttpRouteHandler<TReq>
    |(Handler|HttpRouteMap<TReq>|String|HttpRouteHandler<TReq>)[];
```

### 4.5 Named callbacks

A top-level `callback` declaration gives a callable type a name; it is type-only
and generates no native class. The C++ side expands the name to `Function`, and
the d.ts corpus keeps the name as an alias in `FIBJS` and re-exports it from
the modules that accept it:

```idl
callback HttpServerHandler<
    TReq extends HttpRequest = HttpRequest,
    TRes extends HttpResponse = HttpResponse
>(
    TReq req,
    TRes res
) => void;

callback HttpRouteHandler<TReq extends HttpRequest = HttpRequest>(
    TReq req,
    ...captures String[]
) => void;
```

The constraint and default are required when a declaration is generic; they are
named types. A callback name is global and must not collide with an interface,
module, map or struct. A callback may be used wherever a named type is accepted
(parameters, returns, named map values and unions). A callback whose declared
return is `void` renders as `void`, which also accepts an async implementation:
TypeScript allows a function returning `Promise<T>` where `void` is expected, so
no promise-flavored request or response enters the parameter list.

The generated server input aliases (`HttpServerInput`, `TcpServerInput`,
`TlsServerInput`) describe handler/listener forms only. A route map is not part
of them: use `HttpRouteMap` for a map value, or pass the map literal directly to
the constructor, which selects the typed map overload. Raw TCP/TLS listeners do
not accept route maps at all.

### 4.6 Inline records and named structs

A return record (or a nested field) is written inline:

```idl
(Integer bytesRead, Buffer buffer) read(...);
```

A parameter record may be inline or named:

```idl
// inline: the fields live at the call site
static foo((String name, Boolean force = false) options = {});

// named: reusable, still parameter-only
struct ConnectOptions {
    String host = "localhost";
    Integer port = 0;
    Integer timeout = 0;
};
```

`struct` rules:

- Fields are separated by `;`; the trailing `;` is optional.
- Every top-level field is optional unless marked `required`.
- `required T name` cannot declare a default value.
- A parameter with a default (`options = {}`) must not reference a record with
  a required top-level field: the default-constructed record is passed without
  running `load()`, so the requirement would be skipped silently.
- A named struct is parameter-only. Returns must use an inline record.
- Field types may be scalars, arrays, unions, nested records, named structs,
  `Map<T>`/named maps, `Iterator<T>` and callback shapes.
- An async parameter may not reference a record with the non-generic V8
  handle fields (`Function`, `RegExp`, `Promise`, `TypedArray`, `ArrayBuffer`):
  these handles have no field-level gate and do not cross the async phase.
  The generic handles (`Object`, `Array`, `Value`, `Variant`) are allowed:
  every copy/field must be whitelisted with a reason by
  `check_generic_types`, and the option record is expected to convert them to
  owned values during the synchronous phase (see `HttpRequestOptions`).
- A struct that refers to a class whose async members take that struct (a
  mutual reference) states where its definition belongs with
  `@host(<Class>)`; the generator defines it in that class's header after the
  class declaration and the record's own header forwards to it. Hosting is a
  declaration fact, not a search over the corpus.

The canonical record spellings are `record` and `tuple`; `struct` remains as
the legacy spelling. `record` adds the direction the async glue needs:

```idl
record DnsSrvRecord out { String target; Integer port; };  // read-only result
record JwkOtherPrime both { String d; String p; };         // default
tuple SubjectAttribute (String oid, String value);         // positional fields
```

`out` records only cross back to JS (no `load()` is generated), while `in`
records are loaded from a JS value and are not returned. `both` is the
default. `tuple` is a named record whose fields spread over positional
callback arguments. `@host(<Class>)` is the explicit hosting annotation
described above and applies to both `struct` and `record`.

### 4.7 `Iterator<T>`

`Iterator<T>` declares a fibjs iterator whose values have type `T`:

```idl
Iterator<XmlNode> @iterator();
Iterator<Number> keys();
```

`Iterator` is itself an interface (the iterator protocol). A declaration that
returns `Iterator<T>` generates the element type in the `.d.ts` and is also
recognized by the `@iterator`/`@asyncIterator` symbol members (section 6).

### 4.8 Defaults and variadics

```idl
static read(String path, Integer size = -1, Object options = {});
static String sh(Array strings, ...args);
```

- `= <value>` makes a parameter optional. Supported literals: numbers
  (including octal), strings, `true`, `false`, `null`, `undefined`, `{}`
  and `[]`.
- `= Identifier` / `= Module.Identifier` references a named constant and is
  resolved by the C++ generator.
- `...` must be the last parameter (or the last callback parameter). A bare
  `...` with no name and `...args` are both accepted.

## 5. async and promise

Two markers declare an asynchronous member. They are not interchangeable:

| Marker | JS call form | Callback overload | Promise alias |
| --- | --- | --- | --- |
| `async` | fiber call returns `T` directly | yes, error-first callback | `nameAsync` |
| `promise` | original name returns `Promise<T>` | no | original name |

Both markers also generate:

- `nameSync` (the fiber/sync form) and `nameAsync` (the promise form), unless a
  member with that name is already declared;
- the member in the class/module `promises` object (`Class_X.promises`,
  `<name>.promises`), which every async member exposes;
- the `<name>/promises` submodule for a module that has async members.

Examples:

```idl
// fiber-first: read() returns the value on a fiber, and also accepts a callback
static Buffer readFile(String path) async;

// promise-first: text() returns Promise<String> under the same name
String text() promise;
```

Do not declare `nameSync`/`nameAsync` aliases by hand unless the API really has
a separate native member; the generator adds them for `async`. Argument errors
are reported synchronously at the call boundary; operation errors surface on
the callback/Promise path (or throw on the fiber call).

## 6. Members

### Methods and overloads

Repeating a method name declares an overload group:

```idl
static connect(String url) async;
static connect(Object options) async;
static connect(String url, Object options) async;
```

There is no `void` return type: a member that returns nothing omits the type
before the name. (`void` only appears as a callback annotation, as in
`Function(...) => void`.)

Overload ordering rules (enforced by idlc):

- union alternatives: narrowest first (`Buffer < String < Integer/Long/Number
  < Date < Boolean < Value/Variant`);
- `String` overloads last when a later structured overload would otherwise be
  swallowed by the lenient string conversion;
- a shaped `Function(...)` overload before a bare `Function` fallback.

A constructor is a method whose name equals the interface name. Constructors
are ordinary overload members and follow the same rules.

### Return types selected by an argument

A member whose return type depends on an argument declares the cases as
**narrowed overloads** above the runtime overload. Two forms narrow a
parameter:

- a literal parameter type: `"buffer" encoding`, `"" | "buffer" options`;
- a record shape after the parameter type: `ReadFileOptions = { encoding: undefined | "" | "buffer" }`.

A narrowing is a type sketch, not a runtime declaration: its parameter names
may be omitted (the runtime overload names the position), and the toolchain
never emits a C++ function for it. The runtime overload is the last one of a
signature and keeps the union return; gen_code and the manual only see the
runtime overloads, while gen_dts emits the narrowed overloads first as more
specific TypeScript signatures.

```idl
// the raw bytes for no encoding, an empty label or 'buffer'
static Buffer readFile(FileHandle|String|Integer fname, ReadFileOptions = { encoding: undefined | "" | "buffer" }) async;
// any other encoding decodes the content
static String readFile(FileHandle|String|Integer fname, ReadFileOptions options) async;

static Buffer|String readFile(FileHandle|String|Integer fname, ReadFileOptions options = {}) async;
```

- a narrowed overload must be covered by a later overload of the same member
  that accepts the same values (`ReadFileOptions` above); the widening it
  contributes is part of the runtime union (`Buffer|String`);
- a shape narrows one record parameter: a field key list containing
  `undefined` may be absent (the generated field is optional), the other keys
  are literal values of the field's declared type;
- the `else` arm is the same signature without a narrowing, written with the
  selector required (`String readFile(FileHandle|String|Integer fname,
  ReadFileOptions options)`); it narrows a whole call and must precede the
  runtime overload;
- the omitted-argument form is typed by the arm its default belongs to;
  `gen_dts` emits that no-argument signature itself (`digest()` returns a
  `Buffer` because the default codec is `buffer`, while `hash(a, d)` returns a
  `String` because the default output encoding is `hex`);
- the fallback for a dynamic value is the runtime overload's declared union,
  so an arbitrary encoding still type-checks.

Everything is checked by `tools/util/narrowed-overloads.js` (literal kinds,
shape fields and values, coverage by a runtime overload, ordering, parameter
names). A member that returns several types independently of its arguments
keeps a plain union (`Buffer|String`) and needs no narrowing.

### Properties

```idl
readonly Integer length;
static readonly Array argv;
readonly String[] usages;
```

`readonly` only affects the generated TypeScript. Array properties put `[]`
after the type. Property types use a narrower grammar than parameters: a named
type, `Iterator<T>`, `Map<T>`, an inline record or an array of them; unions and
callback shapes are not accepted.

A writable property may carry `Null`/`Undefined` in its type: that is the
getter's surface (the runtime may report "nothing"), while the setter keeps the
single value type. `gen_dts` emits the pair as a TypeScript accessor
(`get nodeValue(): string | null; set nodeValue(v: string);`); `gen_code` keeps
the C++ getter/setter on the value type and signals the empty answer with
`return_null()`/`return_undefined()`.

### Events

```idl
event message(Buffer msg, DgramRinfo rinfo);
event exit(Value code, Value signal);
```

An event declares the listener signature. The generator emits the typed
`on`/`once`/`addListener` overloads for the event and documents the event in
the manual. Event parameters use the full parameter grammar (unions, records,
callback shapes).

### The call operator

```idl
// the module itself is callable: test(...), assert(...)
operator(Value actual, Value message = undefined);

// the instances are callable: util.debuglog(section)(msg)
operator(String section);
```

The call operator is the member named `operator`. It maps to the C++ call
stub and to the callable module/class declaration in `.d.ts`. The historical
`Function(...)` spelling is rejected.

### Symbol members

Prefix a member name with `@` to declare a well-known symbol member:

```idl
Iterator @iterator();       // [Symbol.iterator]
Iterator @asyncIterator();  // [Symbol.asyncIterator]
```

The generated property is emitted under `[Symbol.iterator]` /
`[Symbol.asyncIterator]`. The same spelling is used in comments and in the
manual.

### Indexed accessors

```idl
Variant operator[String];   // obj["key"]
readonly MenuItem operator[]; // obj[0]
```

`operator[String]` is the named/indexed getter; `operator[]` is the numeric
indexed getter. Add `readonly` when there is no indexed setter.

### Exposed classes and aliases

```idl
static Buffer;             // expose an existing class on this module/class
static URL = UrlObject;     // expose UrlObject under the newable name URL
```

`static Name;` exposes the type as-is. `static Alias = Type;` exposes a
newable constructor alias; the runtime constructor remains the target type.

### Constants

```idl
const Integer FATAL = 0;
const TITLE = "fibjs";
```

A typed constant names its type (`const Integer NAME = ...`); the untyped
form keeps the literal type chosen by the generator. Constants are documented
in the manual and emitted as class/module constants.

## 7. Static validation before generation

`tools/idlc.js` runs the validators before it writes anything. A failure exits
non-zero and leaves the generated files untouched. The current checks:

| Checker | Rule |
| --- | --- |
| `check_overloads.js` | a `String` parameter may not swallow a later structured overload |
| `check_callback_shapes.js` | a bare `Function` may not shadow a shaped `Function(...)` |
| `check_unions.js` | union alternatives must be ordered and unique; defaults must be reachable |
| `check_map_types.js` | inline maps only take named types/arrays/nested maps; named maps must not collide with other declarations |
| `check_struct_fields.js` | a defaulted record may not declare a required top-level field |
| `check_generic_types.js` | every generic type position must be on the reviewed whitelist |
| `check_idl_docs.js` | X1-X13 documentation ratchet, required examples and executable examples |

Run the compiler with the built binary:

```sh
bin/Linux_x64_release/fibjs tools/idlc.js
```

The compiler regenerates `fibjs/include/ifs/**`, `npm/types/dts/**` and
`fibjs/scripts/internal/fibjs-types.js`. Commit the generated files together
with the IDL change. Pure comment changes do not change the C++ headers.

## 8. Generic types and the exemption whitelist

### 8.1 Why they are discouraged

`Value`, `Variant`, `Array`, `Object`, `NArray` and `NObject` render as `any`,
`any[]` or `FIBJS.GeneralObject`. They:

- remove `--check`/`tsc` type errors at the call site;
- hide the accepted value shapes from the manual;
- bypass the union conversion and overload ordering analysis;
- make the generated documentation ambiguous.

A new API should normally use a named type, a union, an inline/named record or
a callback shape. A generic type is allowed only when a narrower type cannot
express the runtime contract, and then it must be recorded in the whitelist.

### 8.2 Whitelist location and schema

The whitelist is `tools/util/generic_types_whitelist.json`. Each entry is an
object:

```json
{
  "def": "http",
  "kind": "param",
  "type": "Object",
  "members": ["get", "post"],
  "reason": "options bag: request options are a plain object; a named options struct is pending"
}
```

- `def` (required): the declaration name, or `*` for all definitions (avoid
  `*` unless the exemption truly applies to every definition).
- `member` / `members`: restrict the entry to one member or a list of members.
  They are mutually exclusive. Omit both for a declaration-level entry.
- `kind`: one of `param`, `return`, `property`, `event`, `operator`,
  `callback-param`, `callback-return`, `field`, `map`. Omit to match every
  position kind.
- `param`: the parameter/event/field name. For callback positions it is the
  outer parameter; field paths may be dotted (`signature.key`).
- `callbackParam`: the callback's own parameter name (optional).
- `type`: one of the six generic types, or the name of a named map whose value
  reaches one. Omit to cover the six generic types at the matched site; a
  named alias is never covered by an entry that does not name it.
- `recursive` (map entries only): must be `true`. A declaration-level `map`
  entry is only allowed for a self-referencing alias (see 8.3).
- `reason` (required): the runtime constraint that forces the exemption. See
  section 8.4.

Entries are matched in order, first match wins. Every entry must match at
least one current position; an entry that matches nothing is reported as
`stale` and fails the build. An entry missing `reason`, or naming an unknown
`kind`/`type`, is reported as `invalid` and fails the build.

Omitting a field broadens the entry: an omitted `param` covers every matching
parameter of the member(s), and an omitted `type` covers every generic
alternative at the site. Use the broad form only when the reason applies to
every position it covers.

### 8.3 Covered positions

The gate walks the complete parsed corpus:

- method and constructor parameters (including unions, inline records, named
  structs and callback shapes);
- method/operator return values (including inline records);
- properties;
- event parameters;
- callback parameters and callback return values;
- fields of named structs (`field`) and fields of inline records (they keep
  the enclosing `param`/`return`/`property` kind; nested fields use dotted
  paths);
- the value type of a named `map` declaration.

A named struct used as a parameter is checked once at its `struct` declaration,
not again at every use site. A named struct alternative inside a union keeps
its name and is emitted as the `FIBJS.<Name>` alias in the `.d.ts`, so the
union stays structured instead of degrading to `Object`.

A named map whose value type reaches a generic type is **not** reviewed the
same way: the alias hides an untyped value at every position that declares it,
so the declaration is not the review unit. `map AnyMap: Value;` used to need one
`map` entry and then released every use site; the gate now reports each use
site with `type` set to the alias name, and a declaration-level entry for a
non-recursive alias is `invalid`. The one exception is a recursive alias, whose
value names the map itself (`HandlerMap`, the nested route tree): its shape
cannot be written inline because the IDL has no recursive union, so it keeps one
`map` entry marked `"recursive": true`, which the gate verifies against the
declaration.

### 8.4 Exemption management principles

1. **Narrow first.** Before adding an entry, try a named type, a union, an
   options record or a callback shape. A union also needs call-form tests for
   the runtime acceptance it introduces.
2. **Permanent vs debt.** The reason should make the category clear:
   - `caller value:` the value is owned by the caller and has no useful static
     type (assertions, serializers, context values, event payloads);
   - `dynamic value:` the result type depends on a runtime option (encoding,
     format, rrtype, row mode);
   - `heterogeneous collection:` elements have different types by contract;
   - `event object:` the listener receives a duck-typed event object;
   - `duck-typed object:` the object is a JWK, algorithm dictionary, stream
     destination or another object whose shape is runtime-dependent;
   - `node compat:` the shape is fixed by Node compatibility;
   - `signature compatibility:` the argument is intentionally ignored or
     loosely converted; removing/narrowing it would reject calls that earlier
     versions accepted (for example ignored trailing options);
   - `host object:` a special host object that the plain `Object` converter
     cannot accept;
   - `toolchain blocked:` the narrow type needs an IDL/generator capability
     that does not exist yet (return unions/nullable returns, an EventInfo
     interface, JWK, a typed live array, a loose boolean field);
   - `options bag:` the API accepts a plain options object. These are **debt**:
     the preferred fix is a named options struct. When a struct is introduced,
     remove the entry in the same change.
3. **Prefer the narrowest entry.** Start with `def` + `member`/`members` +
   `kind` + `type`. An entry without `member`/`members` (def-only or
   def-plus-type) is reserved for declarations whose entire contract at that
   position is generic (for example `assert`, `types`, `util`) and must be
   justified in the reason.
4. **An alias is not a review unit.** A named map with a generic value
   (`map AnyMap: Value;`) must be narrowed itself (`StringMap`, `HeaderMap`,
   `CodecParams`, `RedisScoreMap`, ...) or justified at each use site; one
   declaration entry cannot stand for them, because it also releases the sites
   that are added later. Only a recursive alias may keep a single entry (8.3),
   and it must say `"recursive": true`.
5. **Reason must be a constraint, not a preference.** "It is convenient",
   "changing it is work" or "it is old" are not reasons. Name the value that
   cannot be represented, or mark the entry as `options bag:` debt.
6. **No speculative entries.** An entry that matches nothing is stale and
   fails. Do not pre-register future members.
7. **Keep entries in sync.** Renaming a member, moving a parameter or removing
   a generic type requires updating or deleting the entry in the same change.
8. **Every new or changed entry is reviewed.** The review asks: can this be
   narrowed without changing the runtime acceptance? If yes, narrow it. If no,
   does the reason name the exact constraint and the tests that pin it?
9. **The generic types are a ratchet.** Exemptions may shrink; they must not
   grow without review. The CI gate is a hard failure, not a warning.

### 8.5 Workflow when an API changes

1. Change the IDL and run `bin/Linux_x64_release/fibjs tools/idlc.js`.
2. If the gate reports an unlisted occurrence:
   - narrow the declaration, or
   - add an entry with a reason that meets section 8.4.
3. If the gate reports a stale entry, remove it (or fix the entry if the
   member was renamed).
4. Run the relevant call-form tests and the documentation/examples checks.
5. Commit the IDL, the whitelist and the regenerated artifacts together.

The gate covers parameters, return values, properties, events, callback
shapes, struct fields and named maps, so a new generic type cannot be added
silently anywhere in the API.
