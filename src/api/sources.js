// Where the API of an @inglorious package is read from: the version installed in the project
// (`node_modules/@inglorious/<folder>`), or else the snapshot in the corpus. Both look the same to
// the rest of the code: a manifest, and files read by their path inside the package, on demand.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import process from "node:process"

import { FIRST, NEXT, NOT_FOUND } from "../numbers.js"
import { bareName } from "../text.js"
import { exportsMap } from "./package-exports.js"
import { candidates, pickCondition, pickTypes } from "./parse-exports.js"

const ASSET = /\.(css|json|svg|png|woff2?|ttf|webp|jpe?g|gif|ico)$/
const DIST = "dist/"

const installed = new Map()
const corpusSources = new WeakMap()

/** The directory whose node_modules to read: `projectDir`, else the nearest folder with a package.json. */
export function projectDirOf(projectDir, cwd = process.cwd()) {
  if (projectDir) return resolve(cwd, projectDir)
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    if (existsSync(join(dir, "package.json"))) return dir
    if (dirname(dir) === dir) return resolve(cwd)
  }
}

/** One package's files, from the project or the corpus; null when neither has the package. */
export class Workspace {
  constructor(corpus, projectDir, { installed: useInstalled = true } = {}) {
    this.corpus = corpus
    this.useInstalled = useInstalled
    this.projectDir = projectDirOf(projectDir)
    this.sources = new Map()
  }

  /** The source for a package folder or npm name: installed first, then the corpus snapshot. */
  source(ref) {
    const folder = bareName(ref).toLowerCase()
    if (!this.sources.has(folder)) {
      this.sources.set(
        folder,
        (this.useInstalled ? installedSource(this.projectDir, folder) : null) ??
          corpusSource(this.corpus, folder),
      )
    }
    return this.sources.get(folder)
  }

  /** The corpus snapshot of a package, even when a newer one is installed. */
  snapshot(ref) {
    return corpusSource(this.corpus, bareName(ref).toLowerCase())
  }
}

/** The installed package, or null. Looks in `dir` and in every folder above it, as node does. */
export function installedSource(dir, folder) {
  if (!/^\w[\w.-]*$/.test(folder)) return null
  for (let at = dir; ; at = dirname(at)) {
    const root = join(at, "node_modules", "@inglorious", folder)
    if (existsSync(join(root, "package.json"))) return openInstalled(root)
    if (dirname(at) === at) return null
  }
}

function openInstalled(root) {
  const manifestPath = join(root, "package.json")
  const stamp = statSync(manifestPath).mtimeMs
  const known = installed.get(root)
  if (known?.stamp === stamp) return known.source
  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"))
  } catch {
    return null
  }
  const files = new Map()
  const present = new Map()
  const source = {
    id: `installed:${root}`,
    origin: "installed",
    folder: basename(root),
    npm: manifest.name,
    version: manifest.version ?? "?",
    manifest,
    modules: new Map(),
    has(rel) {
      if (!present.has(rel)) present.set(rel, existsSync(join(root, rel)))
      return present.get(rel)
    },
    read(rel) {
      if (!files.has(rel)) {
        let text
        try {
          text = readFileSync(join(root, rel), "utf8")
        } catch {
          text = undefined
        }
        files.set(rel, text)
      }
      return files.get(rel)
    },
    root,
  }
  source.label = `${source.npm} ${source.version} (installed)`
  installed.set(root, { stamp, source })
  return source
}

/** The corpus snapshot of a package, or null when the corpus has no source files for it. */
export function corpusSource(corpus, folder) {
  let byFolder = corpusSources.get(corpus)
  if (!byFolder) corpusSources.set(corpus, (byFolder = new Map()))
  if (byFolder.has(folder)) return byFolder.get(folder)
  const pkg = corpus.packages.find((item) => item.name.toLowerCase() === folder)
  const stored = corpus.sources?.[pkg?.name]
  let source = null
  if (pkg && stored) {
    source = {
      id: `corpus:${pkg.name}`,
      origin: "corpus",
      folder: pkg.name,
      npm: pkg.npm,
      version: pkg.version,
      manifest: stored.manifest,
      modules: new Map(),
      has: (rel) => rel in stored.files,
      read: (rel) => stored.files[rel],
      label: `${pkg.npm} ${pkg.version} (corpus snapshot)`,
    }
  }
  byFolder.set(folder, source)
  return source
}

/** `{ pkg, sub }` of an import specifier such as `@inglorious/engine/core/engine.js`. */
export function splitSpecifier(spec) {
  const parsed = /^(?:@inglorious\/)?(?<pkg>[^/\s]+)(?:\/(?<sub>.+))?$/.exec(
    spec.trim(),
  )
  return parsed
    ? { pkg: parsed.groups.pkg, sub: parsed.groups.sub ?? "" }
    : null
}

/** A relative path of the package that exists, trying the `dist/` -> `src/` move the corpus makes. */
export function locate(source, rel) {
  if (!rel) return null
  const base = rel.replace(/^\.\//, "")
  const tries = [base]
  if (base.startsWith(DIST)) {
    const inSrc = `src/${base.slice(DIST.length)}`
    tries.push(inSrc, inSrc.replace(/\.d\.ts$/, ".ts"))
  }
  for (const path of tries) {
    const hit = candidates(path).find((item) => source.has(item))
    if (hit) return hit
  }
  return null
}

/**
 * Where an import specifier's subpath points: `{ key, types, js }` (paths inside the package),
 * `{ key, asset }`, or null. `keys` are the concrete export keys known for the package, used to
 * guess `ui/controls/input` for `./input`.
 */
export function resolveEntry(source, sub, keys = []) {
  const map = exportsMap(source.manifest)
  const bare = sub.replace(/\.js$/, "")
  const wants = !sub
    ? ["."]
    : sub.endsWith(".js")
      ? [`./${sub}`, `./${bare}`]
      : [`./${sub}.js`, `./${sub}`]
  for (const exactOnly of [true, false]) {
    for (const want of wants) {
      const entry = entryAt(source, map, want, exactOnly)
      if (entry) return entry
    }
  }
  const alias = aliasKey(keys, sub)
  const entry = alias ? entryAt(source, map, alias.key, false) : null
  return entry ? { ...entry, note: alias.note(source) } : null
}

function entryAt(source, map, want, exactOnly) {
  const hit = matchExport(map, want, exactOnly)
  if (!hit) return null
  const fill = (path) =>
    typeof path === "string"
      ? hit.star === null
        ? path
        : path.replaceAll("*", hit.star)
      : null
  const js = fill(pickCondition(hit.target))
  if (js && ASSET.test(js)) return { key: hit.key, asset: js }
  const types = locate(source, fill(pickTypes(hit.target)))
  const impl = locate(source, js)
  if (!types && !impl) return null
  return { key: hit.key, types, js: impl }
}

function matchExport(map, want, exactOnly) {
  if (want in map) return { key: want, target: map[want], star: null }
  let best = null
  if (exactOnly) return best
  for (const key of Object.keys(map)) {
    const at = key.indexOf("*")
    if (at === NOT_FOUND) continue
    const prefix = key.slice(FIRST, at)
    const suffix = key.slice(at + NEXT)
    const fits =
      want.length > prefix.length + suffix.length &&
      want.startsWith(prefix) &&
      want.endsWith(suffix)
    if (fits && (!best || prefix.length > best.prefix.length)) {
      best = {
        key,
        prefix,
        target: map[key],
        star: want.slice(prefix.length, want.length - suffix.length),
      }
    }
  }
  return best
}

// "ui/controls/input" may mean the export key ./input: the group folder is not part of the key.
function aliasKey(keys, sub) {
  const bare = (key) => key.replace(/\.js$/, "")
  const want = `./${sub}`
  const last = bare(want).split("/").pop()
  const lastOf = (key) => bare(key).split("/").pop()
  const named = (key) => ({
    key,
    note: (source) =>
      `resolved ${source.npm}/${sub} to ${source.npm}${key.slice(NEXT)}`,
  })
  const loose = keys.filter(
    (key) =>
      key !== "." &&
      lastOf(key) === last &&
      (bare(key) === `./${last}` || bare(want).endsWith(bare(key).slice(NEXT))),
  )
  if (loose.length === NEXT) return named(loose[FIRST])
  const tail = keys.filter((key) => key !== "." && lastOf(key) === last)
  return tail.length === NEXT ? named(tail[FIRST]) : null
}

/** The export keys a package lists: those the corpus found, else the plain keys of its exports map. */
export function listedKeys(corpus, source) {
  const pkg = corpus.packages.find((item) => item.name === source.folder)
  const keys = pkg ? Object.keys(pkg.exports) : []
  if (keys.length) return keys
  return Object.keys(exportsMap(source.manifest)).filter(
    (key) => !key.includes("*"),
  )
}

const MAX_LISTED_FILES = 20_000

/** Every file of an installed package, as a checkout-style repo under `packages/<folder>/`. */
export function installedRepo(source) {
  if (source.repo) return source.repo
  const prefix = `packages/${source.folder}/`
  const paths = []
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(join(source.root, dir), { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name
      if (paths.length >= MAX_LISTED_FILES || entry.name === "node_modules")
        continue
      if (entry.isDirectory()) walk(rel)
      else paths.push(`${prefix}${rel}`)
    }
  }
  walk("")
  paths.sort()
  source.repo = {
    paths,
    pathSet: new Set(paths),
    read: (path) => source.read(path.slice(prefix.length)) ?? "",
  }
  return source.repo
}
