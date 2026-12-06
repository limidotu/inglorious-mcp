// The exported signatures and JSDoc of a source file, for entries with no .d.ts. A class, and the
// plain object of handlers an Inglorious type is, also list their methods.
import { FIRST, NEXT, NONE, NOT_FOUND } from "../numbers.js"
import { escapeRegExp } from "../text.js"
import { candidates, isSourcePath, joinPath } from "./parse-exports.js"
import { blankComments, directMatches, matchClose } from "./scan.js"

const MAX_SIGNATURE_CHARS = 6000
const MAX_SOURCE_DEPTH = 2
const MAX_DOC_CHARS = 700
const MAX_MEMBER_DOC_CHARS = 200
const MAX_PARAMS_CHARS = 120
const MAX_MEMBERS = 40
const DOC_START_LENGTH = 3
const DOC_END_LENGTH = 2
const MAX_ONE_LINE_CHARS = 160
const SCAN_WINDOW = 400
const INDENT = "  "
const EXPORT =
  /^export\s+(?:async\s+)?(?<kind>function\*?|const|let|class)\s+(?<name>[\w$]+)/gm
const MEMBER =
  /^[ \t]*(?<modifiers>(?:static[ \t]+)?(?:async[ \t]+)?(?:(?:get|set)[ \t]+)?\*?)[ \t]*(?<name>#?[\w$]+)[ \t]*\(/gm
const SPREAD = /(?<![\w$.])\.\.\.(?<name>[\w$]+)/g
const RETURNED_OBJECT = /\breturn\s*(?=\{)/g
const EXPORTED_FUNCTION =
  /^export\s+(?:async\s+)?(?:function\*?\s+(?<declared>[\w$]+)|const\s+(?<arrow>[\w$]+)\s*=\s*(?:async\s*)?(?=\())\s*\(/gm

/** The exported signatures (with JSDoc) of a source file and of what it re-exports, as text. */
export function signatureText(jsFile, repo) {
  return jsSignatures(jsFile, repo, NONE, new Set())
    .join("\n\n")
    .slice(FIRST, MAX_SIGNATURE_CHARS)
}

// Exported function, const and class signatures with their JSDoc; follows relative re-exports.
function jsSignatures(file, repo, depth, seen) {
  const real = candidates(file).find(
    (path) =>
      repo.pathSet.has(path) && isSourcePath(path) && !/\.d\.ts$/.test(path),
  )
  if (!real || seen.has(real) || depth > MAX_SOURCE_DEPTH) return []
  seen.add(real)
  const text = repo.read(real)
  const blank = blankComments(text)
  const out = []
  for (const match of blank.matchAll(EXPORT)) {
    const listed = withMethods(match, { text, blank, real, repo })
    out.push(withDoc(text, match.index, listed ?? signature(blank, match)))
  }
  if (depth < MAX_SOURCE_DEPTH) {
    for (const match of text.matchAll(
      /^export\s+(?:\*|\{[^}]*\})\s*from\s*["'](?<from>\.{1,2}\/[^"']+)["']/gm,
    )) {
      out.push(
        ...jsSignatures(
          joinPath(real, match.groups.from),
          repo,
          depth + NEXT,
          seen,
        ),
      )
    }
  }
  return out
}

function signature(text, match) {
  const { kind } = match.groups
  const head = match[FIRST]
  const after = match.index + head.length
  if (kind.startsWith("function")) {
    const open = text.indexOf("(", after)
    const close = open === NOT_FOUND ? NOT_FOUND : matchClose(text, open)
    return close === NOT_FOUND
      ? head
      : head + text.slice(open, close + NEXT).replace(/\s+/g, " ")
  }
  if (kind === "class") return head
  const line = text.slice(match.index, match.index + SCAN_WINDOW)
  const arrow = /^[^\n]*?=>/.exec(line)
  return (arrow?.[FIRST] ?? line.split("\n")[FIRST])
    .replace(/\s+/g, " ")
    .trim()
    .slice(FIRST, MAX_ONE_LINE_CHARS)
}

function withDoc(text, index, sig) {
  const doc = docBefore(text, index)
  if (!doc) return sig
  const compact = doc.replace(/\n\s*\*/g, "\n *").slice(FIRST, MAX_DOC_CHARS)
  return `${compact}\n${sig}`
}

// The JSDoc block that ends right before `index`, or "".
function docBefore(text, index) {
  const before = text.slice(FIRST, index).trimEnd()
  if (!before.endsWith("*/")) return ""
  const start = before.lastIndexOf("/**")
  return start === NOT_FOUND ? "" : before.slice(start)
}

// ---- methods ----

// A class, an object literal or a factory's returned object, with a line per public method;
// null when the export is none of those or has nothing to list.
function withMethods(match, { text, blank, real, repo }) {
  const open = bodyOpen(blank, match)
  if (open === NOT_FOUND) return null
  const lines = [
    ...directMatches(blank, open, MEMBER).map((member) =>
      memberLine(text, blank, member),
    ),
    ...directMatches(blank, open, SPREAD).flatMap((spread) =>
      handlerLines(blank, spread.groups.name, { real, repo }),
    ),
  ].filter(Boolean)
  if (!lines.length) return null
  const shown = lines.slice(FIRST, MAX_MEMBERS)
  if (lines.length > MAX_MEMBERS)
    shown.push(`// ... ${lines.length - MAX_MEMBERS} more`)
  const head = match.groups.kind.startsWith("function")
    ? `${signature(blank, match)}:`
    : blank.slice(match.index, open).replace(/\s+/g, " ").trim()
  return [`${head} {`, ...shown.map(indent), "}"].join("\n")
}

// Where the methods start: the class body, the object literal, or the object a factory returns.
function bodyOpen(blank, match) {
  const after = match.index + match[FIRST].length
  const { kind } = match.groups
  if (kind === "class") return blank.indexOf("{", after)
  if (kind === "const") {
    const literal = /^\s*=\s*(?=\{)/.exec(blank.slice(after))
    return literal ? after + literal[FIRST].length : NOT_FOUND
  }
  if (!kind.startsWith("function")) return NOT_FOUND
  const params = paramList(blank, blank.indexOf("(", after))
  const body = params ? blank.indexOf("{", params.end) : NOT_FOUND
  if (body === NOT_FOUND) return NOT_FOUND
  const returned = directMatches(blank, body, RETURNED_OBJECT)[FIRST]
  return returned ? returned.index + returned[FIRST].length : NOT_FOUND
}

// A public method as one line, with its one-line JSDoc above; "" for #private and _internal ones.
function memberLine(text, blank, member) {
  const { modifiers, name } = member.groups
  const params = paramList(blank, member.index + member[FIRST].length - NEXT)
  if (!params || /^[#_]/.test(name)) return ""
  const sig = [modifiers.trim(), name + params.text].filter(Boolean).join(" ")
  return withMemberDoc(text, member.index, sig)
}

// The handlers of `import * as <name> from "./x.js"`, one level deep: a type written as
// `{ ...name }` is exactly the functions that module exports.
function handlerLines(blank, name, { real, repo }) {
  const namespace = new RegExp(
    String.raw`import\s*\*\s*as\s+${escapeRegExp(name)}\s+from\s*["'](?<from>\.{1,2}/[^"']+)["']`,
  )
  const from = namespace.exec(blank)?.groups.from
  const file = from
    ? candidates(joinPath(real, from)).find(
        (path) => repo.pathSet.has(path) && isSourcePath(path),
      )
    : null
  if (!file) return []
  const text = repo.read(file)
  const handlers = blankComments(text)
  return [...handlers.matchAll(EXPORTED_FUNCTION)].map((handler) => {
    const params = paramList(
      handlers,
      handler.index + handler[FIRST].length - NEXT,
    )
    const isFunction =
      handler.groups.declared ||
      (params && /^\s*=>/.test(handlers.slice(params.end)))
    const handlerName = handler.groups.declared ?? handler.groups.arrow
    if (!isFunction || !params || /^_/.test(handlerName)) return ""
    return withMemberDoc(text, handler.index, handlerName + params.text)
  })
}

// The parameter list that opens at `blank[open]`, on one line; null when it never closes.
function paramList(blank, open) {
  const close = open === NOT_FOUND ? NOT_FOUND : matchClose(blank, open)
  if (close === NOT_FOUND) return null
  const text = blank.slice(open, close + NEXT).replace(/\s+/g, " ")
  return {
    text:
      text.length > MAX_PARAMS_CHARS
        ? `${text.slice(FIRST, MAX_PARAMS_CHARS)}...)`
        : text,
    end: close + NEXT,
  }
}

// Only the description of the JSDoc, on one line: the tags and examples are for the .d.ts.
function withMemberDoc(text, index, sig) {
  const doc = docBefore(text, index)
  const lines = doc
    .slice(DOC_START_LENGTH, doc.length - DOC_END_LENGTH)
    .split("\n")
    .map((line) => line.replace(/^\s*\*?\s?/, ""))
  const tag = lines.findIndex((line) => line.startsWith("@"))
  const description = lines
    .slice(FIRST, tag === NOT_FOUND ? lines.length : tag)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
  if (!description) return sig
  return `/** ${description.slice(FIRST, MAX_MEMBER_DOC_CHARS)} */
${sig}`
}

function indent(line) {
  return line
    .split("\n")
    .map((part) => INDENT + part)
    .join("\n")
}
