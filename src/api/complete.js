// Fills in the export lists the plain scan could not finish: an entry that re-exports from another
// package (`export * from "@inglorious/x"`) is read through the module graph instead.
import { NONE } from "../numbers.js"
import { exportedNames } from "./modules.js"
import { resolveEntry } from "./sources.js"

const KEY_PREFIX = 2 // the "./" of an export key

/** Completes `scan.exports`, `scan.typeExports` and `scan.unknownSubpaths` in place. */
export function completeExports(ws, source, scan) {
  const still = []
  for (const key of scan.unknownSubpaths) {
    const entry =
      key === "."
        ? resolveEntry(source, "")
        : resolveEntry(source, key.slice(KEY_PREFIX))
    const files = [entry?.types, entry?.js].filter(Boolean)
    if (!files.length) {
      still.push(key)
      continue
    }
    const names = new Map()
    let incomplete = false
    for (const file of files) {
      const found = exportedNames(ws, source, file)
      incomplete ||= found.incomplete
      for (const [name, isType] of found) {
        if (!names.has(name) || !isType) names.set(name, isType)
      }
    }
    if (incomplete) still.push(key)
    scan.exports[key] = [...names]
      .filter(([, isType]) => !isType)
      .map(([name]) => name)
      .sort()
    scan.typeExports[key] = [...names]
      .filter(([, isType]) => isType)
      .map(([name]) => name)
      .sort()
  }
  scan.unknownSubpaths = still
  scan.unknown = still.length > NONE
}
