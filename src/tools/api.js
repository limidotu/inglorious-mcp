import { join } from "node:path"

import { exportedNames } from "../api/modules.js"
import {
  listedKeys,
  resolveEntry,
  splitSpecifier,
  Workspace,
} from "../api/sources.js"
import {
  declarationOf,
  idOf,
  implementationExcerpt,
  kindOf,
  notifiedEvents,
  relatedTypes,
  resolveSymbol,
  whereOf,
} from "../api/symbols.js"
import { docParagraphs, ownUsage } from "../api/usage.js"
import { loadCorpus, snapshotLabel } from "../corpus/load.js"
import { bestDoc } from "../corpus/search.js"
import { FIRST, NEXT, NONE } from "../numbers.js"
import { bareName, escapeRegExp } from "../text.js"

/** Longest answer, in characters, and the share of it one import, and one symbol, may take. */
export const TOTAL_MAX = 48_000
export const SPEC_MAX = 18_000
export const SYMBOL_MAX = 7000
/** Longest implementation excerpt, in lines; at most this many usages and doc paragraphs per symbol. */
export const EXCERPT_LINES = 25
export const USAGES_SHOWN = 2
export const DOCS_SHOWN = 2

const MAX_LISTED_SUBPATHS = 40
const MAX_LISTED_NAMES = 80
const MAX_OMITTED_SHOWN = 12
const EXAMPLES_SHOWN = 2
const MAX_ELSEWHERE = 3
const SEPARATOR_LENGTH = 2
const HEADING_ROOM = 400

/**
 * The API of the given import specifiers as text; `names` narrows each to those declarations.
 * `options.detail` is "full" (default: declaration, JSDoc, implementation excerpt, usage, docs) or
 * "brief" (declarations only); `options.projectDir` is where to look for node_modules.
 */
export function getApiText(specs, names = [], options = {}) {
  const corpus = loadCorpus()
  const detail = options.detail === "brief" ? "brief" : "full"
  const ws = new Workspace(corpus, options.projectDir)
  const budget = Math.min(
    SPEC_MAX,
    Math.floor(TOTAL_MAX / Math.max(NEXT, specs.length)),
  )
  let text = specs
    .map((spec) => describeSpec(ws, spec, names, { budget, detail }))
    .join("\n\n")
  if (text.length > TOTAL_MAX) {
    text = `${text.slice(FIRST, TOTAL_MAX)}\n[cut at ${TOTAL_MAX} characters. Pass names to focus, or fewer specs.]`
  }
  const focus = names.length ? ` Focused on: ${names.join(", ")}.` : ""
  return `${headline(ws, corpus)}${focus} Detail: ${detail}.\n\n${text}`
}

function headline(ws, corpus) {
  return `API of the installed @inglorious packages (${join(ws.projectDir, "node_modules")}) where present, else the offline corpus (Forge ${snapshotLabel(corpus)}); each import says which.`
}

function describeSpec(ws, rawSpec, names, { budget, detail }) {
  const [spec, ...hashed] = rawSpec.trim().split("#")
  const wanted = [...names, ...hashed.flatMap((item) => item.split(","))]
    .map((item) => item.trim())
    .filter(Boolean)
  const parsed = splitSpecifier(spec)
  if (!parsed)
    return `## ${rawSpec}\nNot an import specifier. Use "@inglorious/<pkg>[/<subpath>]".`
  const source = ws.source(parsed.pkg)
  if (!source) {
    const known = ws.corpus.packages
      .filter((item) => Object.keys(item.exports).length)
      .map((item) => item.name)
    return `## ${spec}\nUnknown package "${parsed.pkg}". Known: ${known.join(", ")}.`
  }
  const entry = resolveEntry(source, parsed.sub, listedKeys(ws.corpus, source))
  if (!entry) return `## ${spec}\n${unknownSubpath(ws.corpus, source)}`
  const subpath = parsed.sub
  const label =
    entry.note || !subpath
      ? entry.key === "."
        ? source.npm
        : `${source.npm}${entry.key.slice(NEXT)}`
      : `${source.npm}/${subpath}`
  const head = [
    `## ${label}  (${source.label})${entry.note ? `  (${entry.note})` : ""}`,
  ]
  const drift = versionNote(ws, source)
  if (drift) head.push(drift)
  if (entry.asset) {
    head.push(`An asset (${entry.asset}), not a module: nothing to describe.`)
    return head.join("\n")
  }
  return [
    ...head,
    ...describeEntry(ws, { source, entry, label }, wanted, { budget, detail }),
  ].join("\n")
}

function versionNote(ws, source) {
  if (source.origin !== "installed") return ""
  const snapshot = ws.snapshot(source.folder)
  if (!snapshot || snapshot.version === source.version) return ""
  return `Installed ${source.version}, corpus snapshot ${snapshot.version}: answering from the installed package.`
}

function unknownSubpath(corpus, source) {
  const keys = listedKeys(corpus, source).filter((key) => key !== ".")
  const shown = keys
    .slice(FIRST, MAX_LISTED_SUBPATHS)
    .map((key) => key.slice(SEPARATOR_LENGTH).replace(/\.js$/, ""))
  const more =
    keys.length > MAX_LISTED_SUBPATHS
      ? `, ${keys.length - MAX_LISTED_SUBPATHS} more`
      : ""
  const root = listedKeys(corpus, source).includes(".")
    ? "a root entry and "
    : ""
  return `Unknown subpath. ${source.npm} has ${root}subpaths: ${shown.join(", ")}${more}.`
}

function describeEntry(
  ws,
  { source, entry, label },
  wanted,
  { budget, detail },
) {
  const out = []
  const exportsOf = new Map()
  for (const file of [entry.types, entry.js].filter(Boolean)) {
    for (const [name, isType] of exportedNames(ws, source, file)) {
      if (!exportsOf.has(name) || !isType) exportsOf.set(name, isType)
    }
  }
  const runtime = [...exportsOf]
    .filter(([, isType]) => !isType)
    .map(([name]) => name)
  const types = [...exportsOf]
    .filter(([, isType]) => isType)
    .map(([name]) => name)
  out.push(
    `runtime exports: ${runtime.length ? list(runtime) : "(none found)"}`,
  )
  if (types.length) out.push(`type-only exports: ${list(types)}`)
  const { picked, missing } = pickNames(
    [...exportsOf]
      .sort(([, a], [, b]) => Number(a) - Number(b))
      .map(([name]) => name),
    wanted,
  )
  if (missing.length)
    out.push(
      `Not exported by ${label}: ${missing.join(", ")}.${elsewhere(ws.corpus, missing)}`,
    )
  const symbols = picked.map((name) => resolveSymbol(ws, source, entry, name))
  out.push(
    ...renderSymbols(ws, symbols, {
      source,
      entry,
      label,
      detail,
      focused: wanted.length > NONE,
      budget: budget - out.join("\n").length - HEADING_ROOM,
    }),
  )
  out.push(...linksFor(ws.corpus, source, label, entry.key, wanted))
  return out
}

function pickNames(available, wanted) {
  if (!wanted.length) return { picked: available, missing: [] }
  const picked = []
  const missing = []
  for (const name of wanted) {
    const hit =
      available.find((item) => item === name) ??
      available.find((item) => item.toLowerCase() === name.toLowerCase())
    if (hit) {
      if (!picked.includes(hit)) picked.push(hit)
    } else missing.push(name)
  }
  return { picked, missing }
}

function elsewhere(corpus, names) {
  const lines = []
  for (const name of names) {
    const hits = (corpus.symbols ?? []).filter(
      (symbol) => symbol.name === name && symbol.kind !== "event",
    )
    if (hits.length)
      lines.push(
        ` ${name} is exported by ${hits
          .slice(FIRST, MAX_ELSEWHERE)
          .map((hit) => hit.spec)
          .join(", ")}.`,
      )
  }
  return lines.join("")
}

// ---- symbols ----

function renderSymbols(ws, symbols, context) {
  const shown = new Set(
    symbols
      .filter((symbol) => symbol.primary?.chunks)
      .map((symbol) => idOf(symbol.primary)),
  )
  const cores = symbols.map((symbol) => ({
    symbol,
    core: coreOf(ws, symbol, context, shown),
    extras: [],
  }))
  const out = []
  let used = NONE
  const omitted = []
  for (const item of cores) {
    const fits = used + item.core.length <= context.budget
    if (fits || !out.length) {
      out.push(item)
      used += item.core.length
    } else omitted.push(item.symbol.name)
  }
  const cut = []
  if (context.detail === "full") addExtras(ws, out, context, used, cut)
  const lines = out.map((item) => [item.core, ...item.extras].join("\n"))
  if (omitted.length)
    lines.push(
      `[cut: ${omitted.length} more declaration(s) not shown: ${omitted.slice(FIRST, MAX_OMITTED_SHOWN).join(", ")}${omitted.length > MAX_OMITTED_SHOWN ? ", ..." : ""}. Pass names to get just those.]`,
    )
  if (cut.length)
    lines.push(
      `[details (excerpt, usage, docs) left out for: ${cut.slice(FIRST, MAX_OMITTED_SHOWN).join(", ")}${cut.length > MAX_OMITTED_SHOWN ? ", ..." : ""}. Pass names to get them.]`,
    )
  return lines
}

function coreOf(ws, symbol, context, shown) {
  const { source } = context
  const declaration = declarationOf(symbol)
  const kind = kindOf(symbol)
  const found = symbol.primary
  if (!declaration) return `### ${symbol.name}\n${missingNote(symbol, source)}`
  const where = whereOf(found)
  const head = [`### ${symbol.name} (${kind}) in ${where}`]
  const via = chainOf(symbol, source, context)
  if (via) head.push(via)
  const block = ["```" + declaration.lang, declaration.text, "```"]
  const lines = [...head, ...block]
  if (context.detail === "full") {
    const { items: related, omitted } = relatedTypes(ws, symbol, shown)
    if (related.length) {
      let last = ""
      const body = related
        .map((item) => {
          const heading =
            item.where && item.where !== last ? `// ${item.where}\n` : ""
          last = item.where || last
          return heading + item.text
        })
        .join("\n\n")
      lines.push("types it uses:", "```ts", body, "```")
      if (omitted.length)
        lines.push(
          `more types it uses (pass names to expand): ${omitted.join(", ")}`,
        )
    }
  }
  return clip(lines.join("\n"), SYMBOL_MAX)
}

function missingNote(symbol, source) {
  const found = symbol.primary
  if (found?.kind === "external")
    return `Re-exported from "${found.module}", which is not an @inglorious package; see its own docs.`
  if (found?.kind === "namespace")
    return `A namespace of "${found.from}": import it with import * as ${symbol.name} from "${found.from}".`
  return `No declaration found in ${source.npm} ${source.version}.`
}

// "re-exported via ..." when the declaration is not in the entry's own file.
function chainOf(symbol, source, context) {
  const found = symbol.primary
  if (!found?.hops?.length) return ""
  const route = [...found.hops, found]
    .map((hop) => `${hop.source.npm}/${hop.file}`)
    .filter((item, at, all) => all.indexOf(item) === at)
  return `re-exported by ${context.label}; real declaration: ${route.at(-NEXT)}`
}

function addExtras(ws, items, context, usedCore, cut) {
  const prepared = items.map((item) => ({
    item,
    pieces: extrasOf(ws, item.symbol, context),
  }))
  let remaining = context.budget - usedCore
  const share = Math.floor(remaining / Math.max(NEXT, items.length))
  const room = context.focused ? SYMBOL_MAX : Math.min(SYMBOL_MAX, share)
  const leftover = []
  for (const entry of prepared) {
    let taken = clipAmount(entry.item.core.length, room)
    for (const piece of entry.pieces) {
      if (piece.length > taken || piece.length > remaining) {
        leftover.push({ entry, piece })
        continue
      }
      entry.item.extras.push(piece)
      taken -= piece.length
      remaining -= piece.length
    }
  }
  for (const { entry, piece } of leftover) {
    if (piece.length <= remaining) {
      entry.item.extras.push(piece)
      remaining -= piece.length
    }
  }
  for (const { item, pieces } of prepared) {
    if (pieces.length && item.extras.length < pieces.length)
      cut.push(item.symbol.name)
  }
}

function clipAmount(coreLength, room) {
  return Math.max(NONE, room - Math.min(coreLength, room) / SEPARATOR_LENGTH)
}

// The excerpt, the events, the usage and the docs of a symbol, as separate pieces of text.
function extrasOf(ws, symbol, context) {
  const pieces = []
  if (symbol.primary?.kind !== "decl") return pieces
  const excerpt = implementationExcerpt(symbol, EXCERPT_LINES)
  if (excerpt) {
    const elided = excerpt.elided ? `, ${excerpt.elided} lines left out` : ""
    pieces.push(
      [
        `implementation (${excerpt.where} lines ${excerpt.from}-${excerpt.to}${elided}):`,
        "```js",
        excerpt.text,
        "```",
      ].join("\n"),
    )
  }
  const events = notifiedEvents(symbol)
  if (events.length && !/events?$/i.test(symbol.name))
    pieces.push(`notifies: ${events.join(", ")}`)
  const uses = usageFor(ws, symbol, context)
  if (uses.length) {
    pieces.push(
      [
        "usage:",
        ...uses.flatMap((use) => [
          `${use.path}:${use.line}`,
          "```js",
          use.code,
          "```",
        ]),
      ].join("\n"),
    )
  }
  const docs = docParagraphs(ws.corpus, symbol.name, {
    prefer: [context.source.folder, symbol.primary?.source?.folder].filter(
      Boolean,
    ),
    max: DOCS_SHOWN,
  })
  if (docs.length)
    pieces.push(
      ["docs:", ...docs.map((doc) => `- ${doc.path}: ${doc.text}`)].join("\n"),
    )
  return pieces
}

function usageFor(ws, symbol, context) {
  const folders = new Set(
    [context.source.folder, symbol.primary?.source?.folder].filter(Boolean),
  )
  const own = [context.source, symbol.primary?.source]
    .filter((source, at, all) => source && all.indexOf(source) === at)
    .flatMap((source) => ownUsage(source, symbol.name))
  const spec = context.label.replace(/\.js$/, "")
  const indexed = (ws.corpus.usage?.[symbol.name] ?? [])
    .filter((use) => folders.has(bareName(use.spec).split("/")[FIRST]))
    .sort(
      (a, b) =>
        Number(b.spec.replace(/\.js$/, "") === spec) -
        Number(a.spec.replace(/\.js$/, "") === spec),
    )
  return [...own, ...indexed].slice(FIRST, USAGES_SHOWN)
}

function clip(text, limit) {
  if (text.length <= limit) return text
  const cut = text.slice(FIRST, limit)
  return `${cut.slice(FIRST, cut.lastIndexOf("\n"))}\n[cut: declaration longer than ${limit} characters. Pass names to focus.]`
}

function list(names) {
  if (names.length <= MAX_LISTED_NAMES) return names.join(", ")
  return `${names.slice(FIRST, MAX_LISTED_NAMES).join(", ")}, ... ${names.length - MAX_LISTED_NAMES} more`
}

function linksFor(corpus, source, spec, key, names) {
  const out = []
  const sub =
    key === "." ? "" : key.slice(SEPARATOR_LENGTH).replace(/\.js$/, "")
  const query = [
    ...names,
    ...(sub ? sub.split("/") : []),
    source.folder,
    "api",
  ].join(" ")
  const doc = bestDoc(query, source.folder)
  if (doc) out.push(`doc: ${doc.title} - read-doc ${doc.url}`)
  const importer = new RegExp(`["']${escapeRegExp(spec)}(?:\\.js)?["']`)
  const size = (example) =>
    example.files.reduce((total, file) => total + file.content.length, NONE)
  const examples = corpus.examples
    .filter((example) =>
      example.files.some((file) => importer.test(file.content)),
    )
    .sort((a, b) => size(a) - size(b))
    .slice(FIRST, EXAMPLES_SHOWN)
  if (examples.length)
    out.push(
      `examples importing it: ${examples.map((example) => example.name).join(", ")} (get-example)`,
    )
  return out
}
