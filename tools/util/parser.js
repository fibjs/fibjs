var peg = require("pegjs");
var fs = require("fs");
var path = require("path");
var { nullabilityOf } = require('./type-utils');

var _ppegjs = path.resolve(__dirname, './idl-def.pegjs')

var grammar = fs.readFileSync(_ppegjs, 'utf8');

var parser = peg.generate(grammar);

/**
 * Normalize the P2b explicit `constructor(...)` / `call(...)` members to the
 * historical method shapes the generators still consume. The flags keep the
 * explicit syntax recoverable for P2c.
 */
function normalizeMembers(def) {
  (def.members || []).forEach(function (member) {
    if (member.memType === 'constructor') {
      const normalized = {
        memType: 'method',
        comments: member.comments,
        deprecated: member.deprecated,
        static: null,
        async: null,
        symbol: '',
        name: def.declare.name,
        type: null,
        params: member.params
      };
      Object.keys(member).forEach(function (key) { delete member[key]; });
      Object.assign(member, normalized);
      member.explicitConstructor = true;
    } else if (member.memType === 'call') {
      member.memType = 'method';
      member.name = 'operator';
      member.explicitCall = true;
    }
  });
}

function annotateType(holder, type) {
  if (holder && typeof type === 'string')
    holder.nullability = nullabilityOf(type);
}

function annotateParams(params) {
  (params || []).forEach(function (param) {
    annotateType(param, param.type);
    if (Array.isArray(param.type))
      param.type.forEach(function (field) { annotateType(field, field.type); });
  });
}

/**
 * Add the P3a `nullability` marker to every typed position. The generators
 * still read the type string; this is normalized IR for the later lowering.
 */
function annotateNullability(def) {
  (def.members || []).forEach(function (member) {
    annotateType(member, member.type);
    annotateParams(member.params);
    (member.overs || []).forEach(function (over) {
      annotateType(over, over.type);
      annotateParams(over.params);
    });
    if (member.callback) {
      annotateParams(member.callback.params);
      annotateType(member.callback, member.callback.ret);
    }
  });
  (def.fields || []).forEach(function (field) { annotateType(field, field.type); });
  if (def.valueType)
    annotateType(def, def.valueType);
  if (def.callback) {
    annotateParams(def.callback.params);
    annotateType(def.callback, def.callback.ret);
  }
}

function parser_comment(comment) {
  var lines;
  var doc = {
    descript: '',
    detail: [],
    params: []
  };

  function check_padding() {
    var sp = 0;
    var s;

    lines.forEach(l => {
      var r = /^\s*/.exec(l)[0];
      if (r !== '') {
        if (sp === 0 || sp > r.length) {
          sp = r.length;
          s = r;
        }
      }
    });

    if (sp) {
      lines = lines.map(line => {
        if (line.substr(0, sp) === s)
          return line.substr(sp);
        return line;
      });
    }
  }

  // A summary/description paragraph is the run of non-empty, non-structural
  // lines after the tag. A blank line, a list/heading/fence or the next tag
  // ends it; the remaining lines stay in `detail`.
  function startsBlock(line) {
    var t = line.trim();
    return /^(```|~~~|#{1,6}(\s|$)|[-*+]\s|\d+[.)]\s|>|\|)/.test(t);
  }

  function addText(holder, line) {
    var t = line.trim();
    if (!t)
      return;
    holder.descript = holder.descript ? holder.descript + ' ' + t : t;
  }

  function read_lines() {
    lines = comment.split('\n');
    lines = lines.map(line => {
      return line.trimRight();
    });

    while (lines.length && !lines[0].trim())
      lines.shift();

    check_padding();
  }

  function get_docs() {
    var now = doc;
    var first = true;

    lines.forEach(l => {
      var re = /^\s*@((param)\s+([^\s]+)|return)\s*(.*)/g;
      var r = re.exec(l);

      if (r) {
        if (r[1] === 'return') {
          doc["return"] = now = {
            descript: r[4],
            detail: []
          };
        } else if (r[2] === 'param') {
          doc.params.push(now = {
            name: r[3],
            descript: r[4],
            detail: []
          });
        }
        first = true;
      } else if (!l.trim()) {
        first = false;
        now.detail.push(l);
      } else if (first && !startsBlock(l)) {
        addText(now, l);
      } else {
        first = false;
        now.detail.push(l);
      }
    });
  }

  comment = comment.replace(/^\s*!?\s*(@brief)?\s*/, '');
  comment = comment.replace(/\s*$/, '');

  if (comment == '')
    return doc;

  read_lines();
  get_docs();

  return doc;
}

/**
 * @param {string} baseFolder 
 * @param {Record<string, import('./ir').IIDLDefinition>} defs 
 * @returns {Record<string, import('./ir').IIDLDefinition>} 
 */
module.exports = function (baseFolder, defs) {
  var defs1 = {};
  var collect = {};
  var sources = {};
  
  const files = fs.readdirSync(baseFolder).sort();
  const idlFiles = files.filter(f => path.extname(f) === '.idl');

  let parsedCount = 0;

  files.forEach(f => {
    if (f === 'collect.json') {
      f = path.join(baseFolder, f);
      collect = JSON.parse(fs.readFileSync(f, 'utf8'));
    } else if (path.extname(f) == '.idl') {
      f = path.join(baseFolder, f);
      var def = parser.parse(fs.readFileSync(f, 'utf8'));
      var name = def.declare.name;

      // One top-level declaration per file, and one definition per name: a
      // duplicate would silently replace the earlier declaration (including a
      // named map colliding with an interface) before any validator sees it.
      if (sources[name])
        throw new Error(`duplicate IDL declaration '${name}' in ${sources[name]} and ${f}`);
      sources[name] = f;

      def.declare.doc = parser_comment(def.declare.comments);
      (def.fields || []).forEach(function (field) {
        field.doc = parser_comment(field.comments || '');
      });
      normalizeMembers(def);
      annotateNullability(def);
      for (var m in def.members) {
        var member = def.members[m];
        member.doc = parser_comment(member.comments);
        member.sourceClass = def.declare.name; // Mark with the class where it's defined
      }

      defs1[def.declare.name] = def;
      parsedCount++;
    }
  });

  var defs2 = {};
  for (var g in collect) {
    collect[g].forEach(n => {
      var def = defs1[n];
      if (def) {
        def.collect = g;
        defs2[n] = def;
        delete defs1[n];
      } else {
        console.warn(`Warning: collect.json references '${n}' but no corresponding .idl file found`);
      }
    });
  }

  for (var n in defs1) {
    defs2[n] = defs1[n];
  }

  if (defs) {
    for (var n in defs) {
      defs[n].__skip = true;
      defs2[n] = defs[n];
    }
  }

  if (defs2['object'] && defs2['object'].declare) {
    delete defs2['object'].declare.extend;
  }

  return defs2;
};

module.exports.normalizeMembers = normalizeMembers;
module.exports.annotateNullability = annotateNullability;