// What is known about one exported symbol: where it is really declared (past any re-exports), its
// declaration with JSDoc, the types it uses, the source of its implementation and the events it
// notifies. get-api shows this; the corpus build indexes it for search.
import { FIRST, NEXT, NONE, NOT_FOUND } from "../numbers.js"
import { signatureText } from "./api-text.js"
import { excerptOf } from "./excerpt.js"
import { parseModule, resolveExport, resolveSpecifier } from "./modules.js"
import { blankComments } from "./scan.js"

const MAX_RELATED = 8
const MAX_RELATED_DEPTH = 2
const MAX_RELATED_CHARS = 1800
const MAX_RELATED_TOTAL = 3000
const MAX_MEMBERS = 40
const MAX_EVENTS = 8
const MAX_DOC_CHARS = 220
const MAX_SIGNATURE_CHARS = 140
const SIGNATURE_LINES = 4
const SUMMARY_CHARS = 120
const MEMBER_INDENT = 2
const SKIPPED_MEMBERS = new Set(["constructor"])
const DECLARATION_LINE =
  /^(?:export\s+)?(?:declare\s+)?(?:default\s+)?(?:abstract\s+)?(?:async\s+)?(?:interface|type|function|const|let|var|class|enum|namespace)\b/m

/**
 * The symbol `name` of an entry (`{ types, js }` from resolveEntry): `{ name, dts, impl, primary }`.
 * `dts` and `impl` are resolveExport results for the declarations and the source; either may be null.
 */
export function resolveSymbol(ws, source, entry, name) {
  const dts = entry.types ? resolveExport(ws, source, entry.types, name) : null
  const impl = entry.js ? resolveExport(ws, source, entry.js, name) : null
  const decl = [dts, impl].find((found) => found?.kind === "decl")
  return { name, dts, impl, primary: decl ?? dts ?? impl }
}

/** `where` text such as `@inglorious/store 12.9.6 (installed) types/test.d.ts`. */
export function whereOf(found) {
  return `${found.source.label} ${found.file}`
}

/** The declaration as code: `{ text, lang, chunk }`, or null when nothing declares the symbol. */
export function declarationOf(symbol) {
  const { dts, impl } = symbol
  if (dts?.kind === "decl") {
    return {
      text: dts.chunks.map((chunk) => chunk.text).join("\n\n"),
      lang: "ts",
      chunk: dts.chunks[FIRST],
      found: dts,
    }
  }
  if (impl?.kind === "decl") {
    const text = jsSignature(impl)
    return {
      text: text || impl.chunks[FIRST].text.split("\n")[FIRST],
      lang: "js",
      chunk: impl.chunks[FIRST],
      found: impl,
    }
  }
  return null
}

// The signature of a name in a source file, with its JSDoc and, for a class or a factory, its methods.
function jsSignature(found) {
  const repo = {
    pathSet: { has: (rel) => found.source.has(rel) },
    read: (rel) => found.source.read(rel),
  }
  const parts = signatureText(found.file, repo).split(/\n\n(?=\S)/)
  const word = new RegExp(String.raw`(?<![\w$])${found.name}(?![\w$])`)
  return parts
    .filter((part) => word.test(part.split("\n").pop() ?? ""))
    .join("\n\n")
}

/** The first paragraph of the JSDoc of a chunk, on one line. */
export function docOf(chunk, limit = MAX_DOC_CHARS) {
  const match = /^\s*\/\*\*([\s\S]*?)\*\//.exec(chunk?.text ?? "")
  if (!match) return ""
  const lines = match[NEXT].split("\n").map((line) =>
    line.replace(/^\s*\*?\s?/, ""),
  )
  const tag = lines.findIndex(
    (line) => line.startsWith("@") || line.startsWith("```"),
  )
  const body = (tag === NOT_FOUND ? lines : lines.slice(FIRST, tag)).join("\n")
  const paragraph = body.trim().split(/\n\s*\n/)[FIRST] ?? ""
  return paragraph.replace(/\s+/g, " ").trim().slice(FIRST, limit)
}

/** `{ text, from, to }`: an implementation excerpt of a function or class, or null. */
export function implementationExcerpt(symbol, maxLines) {
  const impl = symbol.impl?.kind === "decl" ? symbol.impl : null
  const chunk = impl?.chunks.find((item) => item.isFunction)
  if (!chunk) return null
  const lines = chunk.text.split("\n")
  const first = lines.findIndex((line) => DECLARATION_LINE.test(line))
  const code = lines.slice(Math.max(FIRST, first)).join("\n")
  const shown = excerptOf(code, maxLines)
  const from = chunk.startLine + Math.max(FIRST, first)
  return {
    text: shown.text,
    from,
    to: from + code.split("\n").length - NEXT,
    elided: shown.elided,
    where: `${impl.source.npm}/${impl.file}`,
    version: impl.source.label,
  }
}

/** The events the implementation notifies and its JSDoc mentions, in order. */
export function notifiedEvents(symbol) {
  const events = new Set()
  const impl = symbol.impl?.kind === "decl" ? symbol.impl : null
  const code = impl?.chunks.map((chunk) => blankComments(chunk.text)) ?? []
  const docs = [...(impl?.chunks ?? []), ...(symbol.dts?.chunks ?? [])].map(
    (chunk) => chunk.text,
  )
  for (const text of code) {
    for (const match of text.matchAll(
      /\bnotify\(\s*["'](?<name>[\w:.-]+)["']/g,
    ))
      events.add(match.groups.name)
  }
  for (const text of docs) {
    for (const match of text.matchAll(
      /\bnotif(?:y|ies|ying)\s+`(?<name>[\w:.-]+)`/g,
    ))
      events.add(match.groups.name)
  }
  // A list of event names, such as the events a type answers.
  if (/events?$/i.test(symbol.name) && code.length) {
    for (const match of code[FIRST].matchAll(/["']([a-z]\w*)["']/g))
      events.add(match[NEXT])
  }
  return [...events].slice(FIRST, MAX_EVENTS)
}

/** The members of an interface, type literal or class declaration (and its handler keys). */
export function membersOf(declaration) {
  const names = []
  const pattern = new RegExp(
    String.raw`^ {${MEMBER_INDENT}}(?:readonly |static |public )?(?:get |set )?([A-Za-z_$][\w$]*)\??\s*[:(<]`,
    "gm",
  )
  for (const match of declaration.matchAll(pattern)) {
    if (!SKIPPED_MEMBERS.has(match[NEXT]) && !/^_/.test(match[NEXT]))
      names.push(match[NEXT])
  }
  return [...new Set(names)].slice(FIRST, MAX_MEMBERS)
}

/** One-line signature: the first line of the declaration after its comment. */
export function signatureLine(declaration) {
  const lines = declaration.split("\n")
  const at = lines.findIndex((text) => DECLARATION_LINE.test(text))
  if (at === NOT_FOUND) return ""
  return lines
    .slice(at, at + SIGNATURE_LINES)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(FIRST, MAX_SIGNATURE_CHARS)
}

/**
 * Declarations of the types a declaration uses, in the order it mentions them, nearest first:
 * `[{ name, text, where }]`. `shown` (a Set of ids) keeps one type from appearing twice.
 */
export function relatedTypes(ws, symbol, shown) {
  const base = symbol.dts?.kind === "decl" ? symbol.dts : null
  if (!base) return { items: [], omitted: [] }
  const out = []
  const omitted = []
  let total = NONE
  let level = [{ found: base }]
  for (let depth = NONE; depth < MAX_RELATED_DEPTH && level.length; depth++) {
    const next = []
    for (const { found } of level) {
      const module = parseModule(found.source, found.file)
      const body = blankComments(
        found.chunks.map((chunk) => chunk.text).join("\n"),
      )
      for (const id of new Set(body.match(/[A-Za-z_$][\w$]*/g) ?? [])) {
        if (out.length >= MAX_RELATED) return { items: out, omitted }
        const hit = relatedFor(ws, module, found, id)
        if (!hit || hit.name === base.name) continue
        const key = idOf(hit)
        if (shown.has(key)) continue
        const text = clipLines(compact(hit.chunks))
        if (total + text.length > MAX_RELATED_TOTAL) {
          omitted.push(hit.name)
          continue
        }
        shown.add(key)
        total += text.length
        out.push({
          name: hit.name,
          text,
          where:
            hit.file === base.file && hit.source === base.source
              ? ""
              : whereOf(hit),
        })
        next.push({ found: hit })
      }
    }
    level = next
  }
  return { items: out, omitted }
}

function relatedFor(ws, module, found, id) {
  if (id === found.name || !/^[A-Z]/.test(id)) return null
  const local = module?.declared.get(id)
  if (local?.some((chunk) => chunk.isType))
    return {
      kind: "decl",
      source: found.source,
      file: found.file,
      name: id,
      chunks: local,
    }
  const imported = module?.imports.get(id)
  if (!imported || imported.imported === "*") return null
  const target = resolveSpecifier(ws, found.source, found.file, imported.from)
  if (target.external) return null
  const result = resolveExport(
    ws,
    target.source,
    target.file,
    imported.imported,
  )
  return result?.kind === "decl" && result.chunks.some((chunk) => chunk.isType)
    ? result
    : null
}

/** An id that is the same for one declaration however it was reached. */
export function idOf(found) {
  return `${found.source.id}|${found.file}|${found.name}`
}

function clipLines(text) {
  if (text.length <= MAX_RELATED_CHARS) return text
  const cut = text.slice(FIRST, MAX_RELATED_CHARS)
  return `${cut.slice(FIRST, cut.lastIndexOf("\n"))}\n  // ... (cut)`
}

/** How a symbol is described in a list: its kind word. */
export function kindOf(symbol) {
  const found = symbol.primary
  if (found?.kind === "namespace") return "namespace"
  if (found?.kind === "external") return "re-export"
  const chunk = found?.chunks?.[FIRST]
  if (!chunk) return "unknown"
  return chunk.isFunction && chunk.kind === "const" ? "function" : chunk.kind
}

// A related type without its member comments, and with its own JSDoc cut to a one-line summary.
function compact(chunks) {
  return chunks
    .map((chunk) => {
      const summary = docOf(chunk, SUMMARY_CHARS)
      const body = chunk.text
        .replace(/^\s*\/\*\*[\s\S]*?\*\/\s*\n/, "")
        .replace(/^[ \t]+\/\*\*[\s\S]*?\*\/[ \t]*\n/gm, "")
      return summary ? `/** ${summary} */\n${body}` : body
    })
    .join("\n\n")
}
