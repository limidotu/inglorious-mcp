// The files of each package that get-api reads (declarations and runtime source), so that the
// corpus can answer from them the way it answers from an installed package.
import { exportsMap } from "../../src/api/package-exports.js"
import { FIRST } from "../../src/numbers.js"

const SCRIPT = /\.(d\.ts|m?js|ts|ijs|its|jsx|tsx)$/
const SKIP =
  /(^|\/)(node_modules|dist|coverage|stories|__tests__|__mocks__|type-tests|\.storybook)\/|\.(test|spec|stories)\.|^(vite|vitest|eslint|tsconfig|prettier|babel)[\w.-]*\.[cm]?[jt]s$/
const MAX_FILE_CHARS = 200_000
const DIST = "dist"

/** `{ [folder]: { manifest, files } }` for the packages of a checkout. */
export function readSources(repo, packages) {
  const sources = {}
  for (const pkg of packages) {
    const base = `packages/${pkg.name}/`
    const manifest = JSON.parse(repo.read(`${base}package.json`))
    const folders = targetFolders(manifest)
    const files = {}
    for (const path of repo.paths) {
      if (!path.startsWith(base)) continue
      const rel = path.slice(base.length)
      if (!folders.has(rel.split("/")[FIRST]) || !SCRIPT.test(rel)) continue
      if (SKIP.test(rel)) continue
      const text = repo.read(path)
      if (text.length <= MAX_FILE_CHARS) files[rel] = text
    }
    if (Object.keys(files).length) {
      sources[pkg.name] = {
        manifest: {
          name: manifest.name,
          version: manifest.version,
          exports: manifest.exports,
          main: manifest.main,
          module: manifest.module,
        },
        files,
      }
    }
  }
  return sources
}

// The top-level folders the exports point into; a built `dist` is read from the checkout's `src`.
function targetFolders(manifest) {
  const folders = new Set(["src", "types"])
  const visit = (value) => {
    if (typeof value === "string") {
      const first = value.replace(/^\.\//, "").split("/")[FIRST]
      folders.add(first === DIST ? "src" : first)
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(visit)
    }
  }
  visit(exportsMap(manifest))
  for (const field of [manifest.main, manifest.module, manifest.types])
    if (field) visit(field)
  return folders
}
