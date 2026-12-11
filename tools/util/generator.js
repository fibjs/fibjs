/**
 * @description generate normalized .idl from defs[_[i18n]].json
 */

const fs = require('fs')
const path = require('path')

const ejs = require('ejs');

/**
 * Write only when the content changed, so re-running the generator does not
 * touch IDL files whose normalized text is identical.
 */
function writeIfChanged(file, content) {
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content)
        return false;

    fs.writeFileSync(file, content);
    console.log(`      ✏️  ${path.basename(file)}`);
    return true;
}

const LOG_PREFIX = `[generator]`;

// Escape string value for IDL output
const _escapeStringValue = (value) => {
    if (typeof value === 'string' && value.startsWith('"') && value.endsWith('"')) {
        // Extract the string content, escape backslashes, and re-wrap
        const content = value.slice(1, -1);
        const escaped = content.replace(/\\/g, '\\\\');
        return '"' + escaped + '"';
    }
    return value;
}

const _formatParamDefaultValue = (param, member) => {
    if (param.default.value) {
        switch (param.default.value) {
            case 'v8::Undefined(isolate->m_isolate)':
                return 'undefined'
            case 'v8::Object::New(isolate->m_isolate)':
                return '{}'
            case 'v8::Array::New(isolate->m_isolate)':
                return '[]'
            case 'NULL':
                return 'null'
        }

        return _escapeStringValue(param.default.value);
    } else if (param.default.const) {
        if (Array.isArray(param.default.const))
            return param.default.const.join('.')
        else if (typeof param.default.const === 'string')
            return param.default.const
    }

    throw new Error(`no default value for method '${member.name}' param '${param.name}'!`)
}

const _formatMethodReturnType = (member) => {
    if (Array.isArray(member.type)) {
        return `(${member.type
            .map(rt => `${rt.type} ${rt.name}`)
            .join(', ')
            }) `
    }
    return member.type ? `${member.type}${member.isarray ? "[]" : ""} ` : ''
}

const _formatParamTypeName = (param) => {
    if (param.type === '...')
        return `...${param.name}`

    if (Array.isArray(param.type)) {
        const fields = param.type
            .map(item => `${item.type} ${item.name}${item.isarray ? '[]' : ''}${item.default ? ` = ${_formatParamDefaultValue(item, { name: item.name })}` : ''}`)
            .join(', ')
        return `(${fields}) ${param.name}${param.isarray ? '[]' : ''}`
    }

    return `${param.type} ${param.name}${param.isarray ? "[]" : ""}`
}

const _formatConstructorObject = (member) => {
    return `${member.name} = ${member.type}`;
}

const ejs_tpl_module = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/generator_module.idl.ejs'), "utf8"));

const ejs_tpl_module_member_const = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/module_member_const.idl.ejs'), "utf8"));
const ejs_tpl_module_member_prop = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/module_member_prop.idl.ejs'), "utf8"));
const ejs_tpl_module_member_object = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/module_member_object.idl.ejs'), "utf8"));
const ejs_tpl_module_member_method = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/module_member_method.idl.ejs'), "utf8"));

// The record/struct formatter: the canonical `record`/`tuple` spellings and
// the legacy `struct` one all normalize to the same declaration shape. A
// record's direction is omitted for the default `both`, exactly like the
// parser stores it.
function formatStructField(field) {
    let type = field.type;

    if (Array.isArray(type))
        type = '(' + type.map(formatStructField).join(', ') + ')';

    let text = (field.required ? 'required ' : '') + type + ' ' + field.name;

    if (field.isarray)
        text += '[]';

    if (field.default) {
        const def = field.default;

        if (def.shape)
            text += ' = { ' + def.shape
                .map(item => item.name + ': ' + item.keys.join(' | '))
                .join(', ') + ' }';
        else
            text += ' = ' + _formatParamDefaultValue({ default: def }, field);
    }

    return text;
}

function normalizeIDLTextFromStructDef(sdef) {
    const declare = sdef.declare;
    const fields = sdef.fields || [];
    const host = declare.host ? `@host(${declare.host}) ` : '';

    if (declare.tuple)
        return `${host}tuple ${declare.name}(${fields.map(formatStructField).join(', ')});\n`;

    if (declare.recordDirection) {
        const direction = declare.recordDirection === 'both'
            ? ''
            : ' ' + declare.recordDirection;

        return `${host}record ${declare.name}${direction} {\n`
            + fields.map(field => '    ' + formatStructField(field) + ';\n').join('')
            + '};\n';
    }

    return `${host}struct ${declare.name} {\n`
        + fields.map(field => '    ' + formatStructField(field) + ';\n').join('')
        + '};\n';
}

function normalizeIDLTextFromModuleDef(mdef) {
    const _translate = (input) => input;

    return ejs_tpl_module({
        declare: mdef.declare,
        members: mdef.members || [],
        render_member_block: (member_def, mem_idx) => {
            const ctx = {
                module: mdef,
                member: member_def,
                _translate
            };

            const lineEOL = mem_idx < mdef.members.length - 1 ? '\n' : '';
            switch (member_def.memType) {
                case 'const':
                    return ejs_tpl_module_member_const({
                        ...ctx,
                        _escapeStringValue
                    }) + lineEOL
                case 'prop':
                    return ejs_tpl_module_member_prop({
                        ...ctx
                    }) + lineEOL
                case 'object':
                    return ejs_tpl_module_member_object({
                        ...ctx,
                        _formatConstructorObject
                    }) + lineEOL
                case 'method':
                    return ejs_tpl_module_member_method({
                        ...ctx,
                        _formatParamDefaultValue,
                        _formatParamTypeName,
                        _formatMethodReturnType,
                    }) + lineEOL
            }

            return 'Unknown'
        },
        _translate,
    });
}

const ejs_tpl_interface = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/generator_interface.idl.ejs'), "utf8"));

const ejs_tpl_interface_member_const = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/interface_member_const.idl.ejs'), "utf8"));
const ejs_tpl_interface_member_prop = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/interface_member_prop.idl.ejs'), "utf8"));
const ejs_tpl_interface_member_object = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/interface_member_object.idl.ejs'), "utf8"));
const ejs_tpl_interface_member_method = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/interface_member_method.idl.ejs'), "utf8"));
const ejs_tpl_interface_member_operator = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/interface_member_operator.idl.ejs'), "utf8"));
const ejs_tpl_interface_member_event = ejs.compile(fs.readFileSync(path.resolve(__dirname, './tmpl/interface_member_event.idl.ejs'), "utf8"));

function normalizeIDLTextFromInterfaceDef(mdef) {
    const _translate = (input) => input;

    return ejs_tpl_interface({
        declare: mdef.declare,
        members: mdef.members || [],
        render_member_block: (member_def, mem_idx) => {
            const ctx = {
                module: mdef,
                member: member_def,
                _translate
            };

            const lineEOL = mem_idx < mdef.members.length - 1 ? '\n' : '';
            switch (member_def.memType) {
                case 'const':
                    return ejs_tpl_interface_member_const({
                        ...ctx,
                        _escapeStringValue
                    }) + lineEOL
                case 'prop':
                    return ejs_tpl_interface_member_prop({
                        ...ctx
                    }) + lineEOL
                case 'object':
                    return ejs_tpl_interface_member_object({
                        ...ctx,
                        _formatConstructorObject
                    }) + lineEOL
                case 'method':
                    return ejs_tpl_interface_member_method({
                        ...ctx,
                        _formatParamDefaultValue,
                        _formatParamTypeName,
                        _formatMethodReturnType,
                    }) + lineEOL
                case 'event':
                    return ejs_tpl_interface_member_event({
                        ...ctx,
                        _formatParamTypeName,
                        _formatMethodReturnType,
                    }) + lineEOL
                case 'operator':
                    return ejs_tpl_interface_member_operator({
                        ...ctx,
                    }) + lineEOL
            }

            return 'Unknown'
        },
        _translate,
    });
}

module.exports = (defs) => {
    const totalDefs = Object.keys(defs).length;
    console.log(`   📊 Generating IDL files for ${totalDefs} definitions...`);

    let processedCount = 0;
    for (const [dname, def] of Object.entries(defs)) {
        // TODO: deal with 'interface'

        const targetDir = path.resolve(__dirname, '../../idl')
        if (!fs.existsSync(targetDir)) {
            try {
                fs.mkdirSync(targetDir)
            } catch (error) { }
        };

        const name = def.declare.name;

        switch (def.declare.type) {
            case 'module':
                writeIfChanged(
                    path.resolve(targetDir, `./${name}.idl`),
                    normalizeIDLTextFromModuleDef(def)
                )
                break
            case 'interface':
                writeIfChanged(
                    path.resolve(targetDir, `./${name}.idl`),
                    normalizeIDLTextFromInterfaceDef(def)
                )
                break
        }
        
        processedCount++;
    }
    
    console.log(`   ✅ Generated ${processedCount} IDL files`);
}

// Exposed for tools/test_idl_grammar.js: the grammar tests parse a fixture,
// normalize it with the same templates the corpus generator uses, and parse
// the result again. Keeping the normalizers here (instead of a test copy) is
// what makes the round-trip test meaningful.
module.exports.normalizeIDLTextFromModuleDef = normalizeIDLTextFromModuleDef;
module.exports.normalizeIDLTextFromInterfaceDef = normalizeIDLTextFromInterfaceDef;
module.exports.normalizeIDLTextFromStructDef = normalizeIDLTextFromStructDef;
