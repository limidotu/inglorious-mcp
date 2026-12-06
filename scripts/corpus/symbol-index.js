// The list of API symbols search indexes: every exported name, type, class method, handler key and
// event of every package entry, each with the get-api specifier that reaches its real declaration.
import { exportedNames } from "../../src/api/modules.js"
import { corpusSource, resolveEntry, Workspace } from "../../src/api/sources.js"
import {
  declarationOf,
  docOf,
  idOf,
  kindOf,
  membersOf,
  notifiedEvents,
  resolveSymbol,
  signatureLine,
} from "../../src/api/symbols.js"
import { FIRST, NEXT } from "../../src/numbers.js"

const MAX_EVENT_SYMBOLS = 3
const KEY_PREFIX = 2 // the "./" of an export key

/**
 * `[{ name, kind, spec, pkg, doc, sig, members, events }]` for the corpus-like object
 * `{ packages, sources }`, plus one `kind: "event"` record per event name and package.
 */
export function symbolIndex(corpus) {
  const ws = new Workspace(corpus, undefined, { installed: false })
  const found = new Map()
  for (const pkg of corpus.packages) {
    const source = corpusSource(corpus, pkg.name.toLowerCase())
    if (!source) continue
    for (const key of entryKeys(pkg)) {
      const sub = key === "." ? "" : key.slice(KEY_PREFIX)
      const entry = resolveEntry(source, sub)
      if (!entry || entry.asset) continue
      const spec = `${pkg.npm}${key === "." ? "" : key.slice(NEXT)}`
      collect(ws, found, { source, entry, spec, pkg })
    }
  }
  const symbols = [...found.values()].map((item) => item.record)
  return [...symbols, ...eventRecords(symbols)].sort(
    (a, b) => a.name.localeCompare(b.name) || a.spec.localeCompare(b.spec),
  )
}

// Concrete keys of the package; the ./x form of a wildcard match is the same file as ./x.js.
function entryKeys(pkg) {
  const keys = new Set([
    ...Object.keys(pkg.exports),
    ...Object.keys(pkg.typeExports ?? {}),
  ])
  return [...keys].filter(
    (key) => key.endsWith(".js") || !keys.has(`${key}.js`),
  )
}

function collect(ws, found, { source, entry, spec, pkg }) {
  const names = new Map()
  for (const file of [entry.types, entry.js].filter(Boolean)) {
    for (const [name] of exportedNames(ws, source, file)) names.set(name, true)
  }
  for (const name of names.keys()) {
    const symbol = resolveSymbol(ws, source, entry, name)
    const declaration = declarationOf(symbol)
    if (!declaration) continue
    const id = symbol.primary.chunks ? idOf(symbol.primary) : `${spec}#${name}`
    const direct = [entry.types, entry.js].includes(symbol.primary.file)
    const record = recordOf(symbol, declaration, { spec, pkg })
    const known = found.get(id)
    const better =
      !known ||
      (direct && !known.direct) ||
      (direct === known.direct && spec.length < known.record.spec.length)
    if (better) found.set(id, { record, direct })
  }
}

function recordOf(symbol, declaration, { spec, pkg }) {
  const text = declaration?.text ?? ""
  return {
    name: symbol.name,
    kind: kindOf(symbol),
    spec,
    pkg: pkg.name,
    doc: docOf(declaration?.chunk ?? symbol.impl?.chunks?.[FIRST]),
    sig: signatureLine(text),
    members: membersOf(text),
    events: notifiedEvents(symbol),
  }
}

function eventRecords(symbols) {
  const events = new Map()
  for (const symbol of symbols) {
    for (const event of symbol.events) {
      const key = `${symbol.pkg}|${event}`
      const known = events.get(key) ?? {
        name: event,
        kind: "event",
        spec: symbol.spec,
        pkg: symbol.pkg,
        doc: "",
        sig: "",
        members: [],
        events: [],
        of: [],
      }
      if (known.of.length < MAX_EVENT_SYMBOLS) known.of.push(symbol.name)
      events.set(key, known)
    }
  }
  return [...events.values()]
}
