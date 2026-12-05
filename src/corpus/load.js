import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { FIRST } from "../numbers.js"
import { bareName } from "../text.js"

export const CORPUS_PATH = fileURLToPath(
  new URL("../../data/corpus.json", import.meta.url),
)

let corpus

/** The corpus built by `npm run build:corpus`; it ships in the npm tarball. */
export function loadCorpus() {
  if (corpus) return corpus
  try {
    corpus = JSON.parse(readFileSync(CORPUS_PATH, "utf8"))
  } catch (error) {
    throw new Error(
      `The corpus (data/corpus.json) is missing or unreadable: ${error.message}. Run \`npm run build:corpus\` in the inglorious-mcp repository.`,
      { cause: error },
    )
  }
  return corpus
}

const SHORT_SHA = 7
const DATE_LENGTH = 10

/** The Forge snapshot the corpus was built from, such as `@inglorious/web@6.33.0, fb01fb6, 2026-12-03`. */
export function snapshotLabel(corpus) {
  const { forge } = corpus
  if (!forge) return `commit ${corpus.commit.slice(FIRST, SHORT_SHA)}`
  return `${forge.ref}, ${forge.sha.slice(FIRST, SHORT_SHA)}, ${forge.date.slice(FIRST, DATE_LENGTH)}`
}

export function findPackage(corpus, ref) {
  const key = bareName(ref).toLowerCase()
  return corpus.packages.find(
    (pkg) =>
      pkg.name.toLowerCase() === key ||
      pkg.npm.toLowerCase() === ref.trim().toLowerCase(),
  )
}

export function findExample(corpus, ref) {
  const key = ref
    .trim()
    .toLowerCase()
    .replace(/^examples\//, "")
  return corpus.examples.find(
    (example) =>
      example.name.toLowerCase() === key ||
      `${example.category}/${example.name}`.toLowerCase() === key,
  )
}
