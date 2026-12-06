// Real uses of a symbol: the lines around where a file that imports it first uses it, and the doc
// paragraphs that talk about it. The corpus build runs `usageIndex` over the examples and docs; the
// server runs `ownUsage` over an installed package's own tests and examples, if it ships any.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

import { FIRST, NEXT, NONE, NOT_FOUND } from "../numbers.js"
import { escapeRegExp } from "../text.js"

export const SNIPPET_LINES = 12
const PER_NAME = 3
const LOOK_BACK = 6
const MAX_PARAGRAPH_CHARS = 600
const MIN_DOC_SCORE = 2 // quoted in backticks, or from the symbol's own package
const MIN_PARAGRAPH_CHARS = 40
const MAX_OWN_FILES = 300
const MAX_OWN_FILE_CHARS = 100_000
const MAX_WALK_DEPTH = 5
const SOURCE_FILE = /\.(m?[jt]sx?|ijs|its|vue|md)$/
const OWN_FOLDERS = /^(examples?|tests?|__tests__|docs)$/
const OWN_FILE = /(\.(test|spec|example)\.[\w.]+$)|(^README\.md$)/i
const LIST_ITEM = /^\s*(?:[-*>[]|\d+\.\s)/
const FENCE = /^[ \t]*```+[ \t]*([\w-]*)[^\n]*\n([\s\S]*?)^[ \t]*```+[ \t]*$/gm
const CODE_FENCE_LANGUAGES = new Set([
  "",
  "js",
  "javascript",
  "jsx",
  "ts",
  "tsx",
  "mjs",
  "ijs",
  "its",
  "vue",
])
const IMPORT_STATEMENT =
  /^[ \t]*import\s+(?:type\s+)?(?<clause>[^;"'`]*?)\s*from\s*["'](?<from>[^"']+)["']/gm

/** `[{ name, local, from }]`: the named imports of a piece of code, and the lines they span. */
export function importsOf(code) {
  const imports = []
  const spans = new Set()
  for (const match of code.matchAll(IMPORT_STATEMENT)) {
    const first = lineAt(code, match.index)
    const last = first + match[FIRST].split("\n").length - NEXT
    for (let at = first; at <= last; at++) spans.add(at)
    const braces = /\{([\s\S]*)\}/.exec(match.groups.clause)
    for (const part of braces?.[NEXT].split(",") ?? []) {
      const item =
        /^(?:type\s+)?(?<name>[\w$]+)(?:\s+as\s+(?<local>[\w$]+))?$/.exec(
          part.trim(),
        )
      if (!item) continue
      imports.push({
        name: item.groups.name,
        local: item.groups.local ?? item.groups.name,
        from: match.groups.from,
      })
    }
  }
  return { imports, spans }
}

/** The first non-import use of `local` in `code`: `{ line, code }` with up to `maxLines` lines. */
export function snippetOf(code, local, spans, maxLines = SNIPPET_LINES) {
  const lines = code.split("\n")
  const word = new RegExp(
    String.raw`(?<![\w$.])${escapeRegExp(local)}(?![\w$])`,
  )
  const use = lines.findIndex((line, at) => !spans.has(at) && word.test(line))
  if (use === NOT_FOUND) return null
  let start = use
  while (
    start > FIRST &&
    use - start < LOOK_BACK &&
    (lines[start].trim() === "" || indentOf(lines[start]) > NONE)
  )
    start--
  while (lines[start].trim() === "" && start < use) start++
  const shown = lines.slice(start, start + maxLines)
  while (shown.length && shown[shown.length - NEXT].trim() === "") shown.pop()
  const margin = Math.min(
    ...shown.filter((line) => line.trim()).map((line) => indentOf(line)),
  )
  return {
    line: start + NEXT,
    code: shown.map((line) => line.slice(margin)).join("\n"),
  }
}

function indentOf(line) {
  return /^[ \t]*/.exec(line)[FIRST].length
}

function lineAt(text, index) {
  let count = NONE
  for (let at = text.indexOf("\n"); at !== NOT_FOUND && at < index;) {
    count++
    at = text.indexOf("\n", at + NEXT)
  }
  return count
}

// Every piece of code of a file: the file itself, or the code fences of a markdown file.
function codeBlocks(text, path) {
  if (!path.endsWith(".md")) return [{ code: text, offset: NONE }]
  const blocks = []
  for (const match of text.matchAll(FENCE)) {
    if (!CODE_FENCE_LANGUAGES.has(match[NEXT].toLowerCase())) continue
    const code = match[NEXT + NEXT]
    const body = match.index + match[FIRST].indexOf(code)
    blocks.push({ code, offset: lineAt(text, body) })
  }
  return blocks
}

/**
 * Candidate uses of imported names in files: `{ [name]: [{ spec, path, line, code }] }`, a few per
 * name, from distinct files. `accept(from)` says which import sources count.
 */
export function usageIndex(files, accept) {
  const found = new Map()
  for (const { path, text } of files) {
    for (const block of codeBlocks(text, path))
      collect(found, block, path, accept)
  }
  const index = {}
  for (const [name, uses] of [...found].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    uses.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path))
    const chosen = []
    for (const use of uses) {
      if (chosen.some((item) => item.path === use.path)) continue
      chosen.push({
        spec: use.spec,
        path: use.path,
        line: use.line,
        code: use.code,
      })
      if (chosen.length >= PER_NAME) break
    }
    index[name] = chosen
  }
  return index
}

function collect(found, block, path, accept) {
  const { imports, spans } = importsOf(block.code)
  for (const item of imports) {
    if (!accept(item.from)) continue
    const snippet = snippetOf(block.code, item.local, spans)
    if (!snippet) continue
    const entry = {
      spec: item.from,
      path,
      line: snippet.line + block.offset,
      code: snippet.code,
      score: scoreOf(snippet.code, item.local, path),
    }
    found.set(item.name, [...(found.get(item.name) ?? []), entry])
  }
}

// More context and a call or a spread beat a bare mention; examples beat prose.
function scoreOf(code, local, path) {
  const rows = Math.min(code.split("\n").length, SNIPPET_LINES)
  const call = new RegExp(
    String.raw`(?<![\w$.])${escapeRegExp(local)}\s*[(,)\]}]`,
  )
  return (
    rows +
    (call.test(code) ? NEXT + NEXT : NONE) +
    (path.endsWith(".md") ? NONE : NEXT)
  )
}

/** Uses of `name` in the tests, examples and README an installed package ships, if any. */
export function ownUsage(source, name) {
  if (!source.root) return []
  if (!source.ownFiles) source.ownFiles = readOwnFiles(source.root)
  const out = []
  for (const { path, text } of source.ownFiles) {
    for (const block of codeBlocks(text, path)) {
      const { imports, spans } = importsOf(block.code)
      for (const item of imports.filter((entry) => entry.name === name)) {
        const snippet = snippetOf(block.code, item.local, spans)
        if (snippet)
          out.push({
            spec: item.from,
            path: `${source.npm}/${path}`,
            line: snippet.line + block.offset,
            code: snippet.code,
          })
      }
    }
  }
  return out
}

function readOwnFiles(root) {
  const files = []
  const walk = (dir, depth, inside) => {
    if (files.length >= MAX_OWN_FILES || depth > MAX_WALK_DEPTH) return
    let entries
    try {
      entries = readdirSync(join(root, dir), { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules")
          walk(rel, depth + NEXT, inside || OWN_FOLDERS.test(entry.name))
      } else if (
        SOURCE_FILE.test(entry.name) &&
        (inside || OWN_FILE.test(entry.name)) &&
        files.length < MAX_OWN_FILES
      ) {
        const text = readSmall(join(root, rel))
        if (text) files.push({ path: rel, text })
      }
    }
  }
  walk("", NONE, false)
  return files
}

function readSmall(path) {
  try {
    if (statSync(path).size > MAX_OWN_FILE_CHARS) return ""
    return readFileSync(path, "utf8")
  } catch {
    return ""
  }
}

/**
 * Up to `max` paragraphs of the docs that mention `name`: `[{ path, text }]`. Paragraphs of the
 * packages in `prefer` and ones that quote the name in backticks come first. Code is left out.
 */
export function docParagraphs(corpus, name, { prefer = [], max }) {
  const word = new RegExp(String.raw`(?<![\w$])${escapeRegExp(name)}(?![\w$])`)
  const quoted = new RegExp(`\`${escapeRegExp(name)}[\`(]`)
  const found = []
  for (const doc of corpus.docs) {
    if (!["doc", "readme", "skill"].includes(doc.kind)) continue
    if (!doc.content.includes(name)) continue
    for (const paragraph of prose(doc.content)) {
      if (!word.test(paragraph) || LIST_ITEM.test(paragraph)) continue
      const text = paragraph.replace(/\s+/g, " ").trim()
      if (text.length < MIN_PARAGRAPH_CHARS) continue
      const score =
        (quoted.test(paragraph) ? NEXT + NEXT : NONE) +
        (prefer.includes(doc.package) ? NEXT + NEXT : NONE) +
        (doc.kind === "skill" ? NONE : NEXT)
      if (score >= MIN_DOC_SCORE)
        found.push({ path: doc.path, text: clip(text), score })
    }
  }
  found.sort((a, b) => b.score - a.score || a.text.length - b.text.length)
  const chosen = []
  for (const item of found) {
    if (chosen.some((other) => other.path === item.path)) continue
    chosen.push({ path: item.path, text: item.text })
    if (chosen.length >= max) break
  }
  return chosen
}

// The paragraphs of a markdown page that are not code, not headings and not tables.
function prose(markdown) {
  const out = []
  let fenced = false
  let current = []
  const flush = () => {
    if (current.length) out.push(current.join("\n"))
    current = []
  }
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced
      flush()
    } else if (fenced || /^\s*([|#<]|---)/.test(line)) flush()
    else if (line.trim() === "") flush()
    else current.push(line)
  }
  flush()
  return out
}

function clip(text) {
  if (text.length <= MAX_PARAGRAPH_CHARS) return text
  const cut = text.slice(FIRST, MAX_PARAGRAPH_CHARS)
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "))
  return `${stop > MIN_PARAGRAPH_CHARS ? cut.slice(FIRST, stop + NEXT) : cut} ...`
}
