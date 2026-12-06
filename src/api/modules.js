// Reads a module's top-level statements, from a .d.ts or a source file: what it declares, imports
// and re-exports. `resolveExport` then follows re-exports (`export * from`, `export { a as b }
// from`, across packages) until a name reaches the file that really declares it.
import { FIRST, NEXT, NOT_FOUND } from "../numbers.js"
import { joinPath } from "./parse-exports.js"
import { blankComments, matchClose, splitTop } from "./scan.js"
import { locate, resolveEntry } from "./sources.js"

const MAX_HOPS = 12
const DECLARATION =
  /^(?<exp>export\s+)?(?:declare\s+)?(?<def>default\s+)?(?:abstract\s+)?(?:async\s+)?(?<kind>interface|type|function|const|let|var|class|enum|namespace)\s*\*?\s*(?<name>[\w$]+)/
const IMPORT =
  /^import\s+(?:type\s+)?(?<clause>[^;"'`]*?)\s*from\s*["'](?<from>[^"']+)["']/gm
const EXPORT_FROM =
  /^export\s+(?:type\s+)?(?<clause>\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*["'](?<from>[^"']+)["']/gm
const EXPORT_LIST = /^export\s+(?:type\s+)?\{(?<list>[^}]*)\}(?!\s*from)/gm
const EXPORT_DEFAULT =
  /^export\s+default\s+(?:(?:async\s+)?function\*?\s*|class\s+)?(?<name>[\w$]+)?/gm
const ARROW_VALUE = /=\s*(?:async\s*)?(?:\(|[\w$]+\s*=>|function\b)/
const TYPE_KINDS = new Set(["interface", "type"])
const SCRIPT_TAIL = /\.d\.ts$|\.(m?js|jsx|ts|tsx|mts|ijs|its)$/

export function isDeclarationFile(file) {
  return /\.d\.ts$/.test(file)
}

/**
 * `{ text, chunks, exported, declared, named, stars, namespaces, imports }` of one file, or null
 * when the package has no such file. Cached on the source.
 */
export function parseModule(source, file) {
  if (source.modules.has(file)) return source.modules.get(file)
  const text = source.read(file)
  const parsed = text === undefined ? null : readModule(text, file)
  source.modules.set(file, parsed)
  return parsed
}

function readModule(text, file) {
  const blank = blankComments(text)
  const chunks = splitChunks(text)
  const module = {
    file,
    text,
    chunks,
    exported: new Map(),
    declared: new Map(),
    named: [],
    stars: [],
    namespaces: [],
    imports: new Map(),
  }
  for (const chunk of chunks) {
    if (!chunk.name) continue
    add(module.declared, chunk.name, chunk)
    if (chunk.exported) add(module.exported, chunk.name, chunk)
    if (chunk.isDefault) add(module.exported, "default", chunk)
  }
  for (const match of blank.matchAll(EXPORT_FROM)) {
    const { clause, from } = match.groups
    if (clause.startsWith("{")) {
      for (const item of listItems(clause)) module.named.push({ ...item, from })
    } else {
      const namespace = /as\s+([\w$]+)/.exec(clause)
      if (namespace) module.namespaces.push({ name: namespace[NEXT], from })
      else module.stars.push(from)
    }
  }
  for (const match of blank.matchAll(EXPORT_LIST)) {
    for (const item of listItems(`{${match.groups.list}}`))
      module.named.push(item)
  }
  for (const match of blank.matchAll(EXPORT_DEFAULT)) {
    const { name } = match.groups
    if (name && !module.exported.has("default"))
      module.named.push({ local: name, exported: "default" })
  }
  for (const match of blank.matchAll(IMPORT)) {
    for (const item of importItems(match.groups.clause))
      module.imports.set(item.local, { ...item, from: match.groups.from })
  }
  return module
}

function add(map, name, chunk) {
  map.set(name, [...(map.get(name) ?? []), chunk])
}

// `{ a, b as c, type d }` as [{ local, exported }].
function listItems(clause) {
  const open = clause.indexOf("{")
  const close = matchClose(clause, open)
  const inner = clause.slice(
    open + NEXT,
    close === NOT_FOUND ? undefined : close,
  )
  const items = []
  for (const part of splitTop(inner)) {
    const text = part.trim().replace(/^type\s+(?!as\b)/, "")
    const pair =
      /^(?<local>[\w$]+|"[^"]*")(?:\s+as\s+(?<exported>[\w$]+|"[^"]*"))?$/.exec(
        text,
      )
    if (!pair) continue
    const strip = (name) => name.replace(/^"|"$/g, "")
    items.push({
      local: strip(pair.groups.local),
      exported: strip(pair.groups.exported ?? pair.groups.local),
    })
  }
  return items
}

// An import clause as [{ local, imported }]; `imported` is "default" or "*" for those forms.
function importItems(clause) {
  const items = []
  const braces = /\{[\s\S]*\}/.exec(clause)
  if (braces) {
    for (const item of listItems(braces[FIRST]))
      items.push({ local: item.exported, imported: item.local })
  }
  const rest = clause.replace(/\{[\s\S]*\}/, "")
  const namespace = /\*\s*as\s+([\w$]+)/.exec(rest)
  if (namespace) items.push({ local: namespace[NEXT], imported: "*" })
  const plain = /^\s*(?:type\s+)?([\w$]+)\s*,?\s*$/.exec(
    rest.replace(/\*\s*as\s+[\w$]+/, ""),
  )
  if (plain && !namespace)
    items.push({ local: plain[NEXT], imported: "default" })
  return items
}

// Top-level declarations, each with the comment block right above it; text outside any
// declaration stays with the chunk before it.
function splitChunks(text) {
  const lines = text.split("\n")
  const starts = []
  let commentFrom = NOT_FOUND
  let inBlock = false
  for (let at = FIRST; at < lines.length; at++) {
    const line = lines[at]
    if (inBlock) {
      if (line.includes("*/")) inBlock = false
      continue
    }
    if (/^\/\*/.test(line) || /^\/\//.test(line)) {
      if (commentFrom === NOT_FOUND) commentFrom = at
      if (/^\/\*/.test(line) && !line.includes("*/")) inBlock = true
    } else if (line.trim() === "") {
      if (commentFrom !== NOT_FOUND && /^\/\//.test(lines[commentFrom]))
        commentFrom = NOT_FOUND
    } else if (/^\S/.test(line)) {
      const match = DECLARATION.exec(line)
      const statement = /^(import|export|declare)\b/.test(line)
      if (match || statement) {
        starts.push({
          at: commentFrom === NOT_FOUND ? at : commentFrom,
          line: at,
          match,
        })
        commentFrom = NOT_FOUND
      }
    }
  }
  return starts.map((start, position) => {
    const end = starts[position + NEXT]?.at ?? lines.length
    const { exp, def, kind, name } = start.match?.groups ?? {}
    return {
      name: name ?? "",
      kind: kind ?? "",
      exported: Boolean(exp),
      isDefault: Boolean(def),
      isFunction:
        kind === "function" ||
        kind === "class" ||
        (kind === "const" && ARROW_VALUE.test(lines[start.line])),
      isType: TYPE_KINDS.has(kind),
      startLine: start.at + NEXT,
      endLine: end,
      text: lines.slice(start.at, end).join("\n").trim(),
    }
  })
}

/**
 * Where an import specifier of a file points: `{ source, file }` inside a package, or
 * `{ external }` for something that is not an @inglorious package (or has no such file).
 */
export function resolveSpecifier(ws, source, file, spec) {
  const dts = isDeclarationFile(file)
  if (spec.startsWith(".")) {
    const target = relativeFile(source, joinPath(file, spec), dts)
    return target ? { source, file: target } : { external: spec }
  }
  const parsed = /^@inglorious\/(?<pkg>[^/]+)(?:\/(?<sub>.+))?$/.exec(spec)
  if (!parsed) return { external: spec }
  const other = ws.source(parsed.groups.pkg)
  if (!other) return { external: spec }
  const entry = resolveEntry(other, parsed.groups.sub ?? "")
  const target = dts ? (entry?.types ?? entry?.js) : (entry?.js ?? entry?.types)
  return target ? { source: other, file: target } : { external: spec }
}

function relativeFile(source, path, dts) {
  const base = path.replace(SCRIPT_TAIL, "")
  const tries = dts
    ? [
        `${base}.d.ts`,
        `${base}/index.d.ts`,
        path,
        `${base}.js`,
        `${base}/index.js`,
      ]
    : [path, `${base}.js`, `${base}/index.js`, `${base}.d.ts`, `${base}.ts`]
  for (const rel of tries) {
    const hit = locate(source, rel)
    if (hit && !/\/$/.test(rel)) return hit
  }
  return null
}

/**
 * The declaration of `name` as seen from `file`, through any re-exports:
 * `{ kind: "decl", source, file, name, chunks, hops }`, `{ kind: "namespace" | "external", ... }`,
 * or null. `hops` lists the modules the name passed through, nearest first.
 */
export function resolveExport(ws, source, file, name) {
  return follow(ws, { source, file, name, hops: [], seen: new Set() })
}

function follow(ws, { source, file, name, hops, seen }) {
  const key = `${source.id}|${file}|${name}`
  if (seen.has(key) || hops.length > MAX_HOPS) return null
  seen.add(key)
  const module = parseModule(source, file)
  if (!module) return null
  const own = module.exported.get(name)
  if (own) return { kind: "decl", source, file, name, chunks: own, hops }
  const next = (target, wanted) =>
    follow(ws, {
      ...target,
      name: wanted,
      hops: [...hops, { source, file }],
      seen,
    })
  for (const item of module.named.filter((entry) => entry.exported === name)) {
    const found = item.from
      ? through(
          ws,
          source,
          file,
          item.from,
          (target) => next(target, item.local),
          item.local,
        )
      : local(ws, module, { source, file, hops, seen }, item.local)
    if (found) return found
  }
  const namespace = module.namespaces.find((entry) => entry.name === name)
  if (namespace)
    return { kind: "namespace", source, file, name, from: namespace.from, hops }
  if (name === "default") return null
  for (const from of module.stars) {
    const found = through(
      ws,
      source,
      file,
      from,
      (target) => next(target, name),
      name,
    )
    if (found) return found
  }
  return null
}

// Follows one import specifier: into the file it names, or out to an external module.
function through(ws, source, file, spec, run, name) {
  const target = resolveSpecifier(ws, source, file, spec)
  if (target.external)
    return { kind: "external", module: spec, name, source, file, hops: [] }
  return run(target)
}

// `export { local }` with no `from`: the local declaration, or the import it came from.
function local(ws, module, context, name) {
  const { source, file, hops, seen } = context
  const chunks = module.declared.get(name)
  if (chunks) return { kind: "decl", source, file, name, chunks, hops }
  const imported = module.imports.get(name)
  if (!imported) return null
  return through(
    ws,
    source,
    file,
    imported.from,
    (target) =>
      imported.imported === "*"
        ? { kind: "namespace", ...target, name, from: imported.from, hops }
        : follow(ws, {
            ...target,
            name: imported.imported,
            hops: [...hops, { source, file }],
            seen,
          }),
    imported.imported,
  )
}

/**
 * Every name a module exports, with whether it is a type: its own declarations and the lists and
 * star re-exports it forwards, in the order the file gives them. `names.incomplete` is true when
 * a star re-export pointed outside the packages that could be read.
 */
export function exportedNames(ws, source, file) {
  const names = new Map()
  names.incomplete = false
  collectNames(ws, { source, file }, { names, seen: new Set() })
  return names
}

function collectNames(ws, { source, file }, { names, seen }) {
  const key = `${source.id}|${file}`
  if (seen.has(key)) return
  seen.add(key)
  const module = parseModule(source, file)
  if (!module) {
    names.incomplete = true
    return
  }
  for (const [name, chunks] of module.exported)
    if (!names.has(name))
      names.set(
        name,
        chunks.every((chunk) => chunk.isType),
      )
  for (const item of module.named) {
    if (names.has(item.exported)) continue
    const found = resolveExport(ws, source, file, item.exported)
    names.set(
      item.exported,
      Boolean(found?.chunks?.every((chunk) => chunk.isType)),
    )
  }
  for (const { name } of module.namespaces) names.set(name, false)
  for (const from of module.stars) {
    const target = resolveSpecifier(ws, source, file, from)
    if (target.external) names.incomplete = true
    else collectNames(ws, target, { names, seen })
  }
}
