// Finds a Forge release on GitHub and downloads it: no checkout needed, and the corpus can be
// pinned to one commit. Set GITHUB_TOKEN to lift the anonymous API rate limit.
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve, sep } from "node:path"
import process from "node:process"
import { gunzipSync } from "node:zlib"

import { REPO } from "../../src/config.js"
import { FIRST, NEXT, NONE } from "../../src/numbers.js"

const API = `https://api.github.com/repos/${REPO}`
const PACKAGE_TAG = /^@inglorious\//
const PAGE_SIZE = 100
const MAX_PAGES = 15
const DAY_MS = 86_400_000
const BLOCK = 512
const NAME_END = 100
const SPACE = 0x20
const SIZE_START = 124
const SIZE_END = 136
const TYPE_AT = 156
const PREFIX_START = 345
const PREFIX_END = 500
const OCTAL = 8
const PAX_LENGTH_END = 10
const SKIPPED = new Set([
  ".git",
  ".turbo",
  ".vercel",
  "coverage",
  "dist",
  "node_modules",
  "storybook-static",
])

/**
 * Resolves a git ref (branch, tag or sha) to `{ ref, sha, date }`. Without a ref it picks the
 * latest release: the newest commits carrying `@inglorious/*` tags, and among those within a day
 * of the newest, the one with the most tags.
 */
export async function resolveRelease(ref) {
  if (ref) return commitInfo(ref, ref)
  const tags = await packageTags()
  const bySha = new Map()
  for (const { name, sha } of tags)
    bySha.set(sha, [...(bySha.get(sha) ?? []), name])
  const found = []
  for (let page = NEXT; page <= MAX_PAGES && found.length === NONE; page++) {
    const commits = await api(`/commits?per_page=${PAGE_SIZE}&page=${page}`)
    if (commits.length === NONE) break
    for (const { sha, commit } of commits) {
      if (bySha.has(sha))
        found.push({ sha, date: commit.committer.date, tags: bySha.get(sha) })
    }
  }
  if (found.length === NONE)
    throw new Error("No @inglorious/* release tag found in the recent history.")
  // The newest tagged commit may carry one tag of a bigger release made the same day.
  const newest = Date.parse(found[FIRST].date)
  const window = found.filter(({ date }) => newest - Date.parse(date) <= DAY_MS)
  const best = window.reduce((top, item) =>
    item.tags.length > top.tags.length ? item : top,
  )
  return { ref: best.tags[FIRST], sha: best.sha, date: best.date }
}

async function commitInfo(ref, label) {
  const { sha, commit } = await api(`/commits/${encodeURIComponent(ref)}`)
  return { ref: label, sha, date: commit.committer.date }
}

async function packageTags() {
  const tags = []
  for (let page = NEXT; page <= MAX_PAGES; page++) {
    const batch = await api(`/tags?per_page=${PAGE_SIZE}&page=${page}`)
    for (const { name, commit } of batch)
      if (PACKAGE_TAG.test(name)) tags.push({ name, sha: commit.sha })
    if (batch.length < PAGE_SIZE) break
  }
  return tags
}

async function api(path) {
  const headers = {
    accept: "application/vnd.github+json",
    "user-agent": "inglorious-mcp-build",
  }
  if (process.env.GITHUB_TOKEN)
    headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const response = await fetch(`${API}${path}`, { headers })
  if (!response.ok)
    throw new Error(
      `GitHub API ${path}: ${response.status} ${response.statusText}. Set GITHUB_TOKEN if you hit the rate limit.`,
    )
  return response.json()
}

/** Downloads the tarball of one commit and extracts its files into `dir`. */
export async function downloadRelease(sha, dir) {
  const url = `https://codeload.github.com/${REPO}/tar.gz/${sha}`
  const response = await fetch(url, {
    headers: { "user-agent": "inglorious-mcp-build" },
  })
  if (!response.ok)
    throw new Error(
      `Download ${url}: ${response.status} ${response.statusText}`,
    )
  const tar = gunzipSync(Buffer.from(await response.arrayBuffer()))
  return extractTar(tar, dir)
}

/** A minimal tar reader: regular files only, with ustar prefixes and pax `path` records. */
export function extractTar(tar, dir) {
  const root = resolve(dir)
  let offset = NONE
  let longPath = null
  let count = NONE
  while (offset + BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + BLOCK)
    if (header.every((byte) => byte === NONE)) break
    const size = parseInt(text(header, SIZE_START, SIZE_END), OCTAL) || NONE
    const type = String.fromCharCode(header[TYPE_AT])
    const start = offset + BLOCK
    const body = tar.subarray(start, start + size)
    offset = start + Math.ceil(size / BLOCK) * BLOCK
    if (type === "x") {
      longPath = paxPath(body) ?? longPath
      continue
    }
    if (type === "g") continue
    const prefix = text(header, PREFIX_START, PREFIX_END)
    const name =
      longPath ?? (prefix ? `${prefix}/` : "") + text(header, FIRST, NAME_END)
    longPath = null
    if (type !== "0" && type !== "\0") continue
    const relative = name.split("/").slice(NEXT)
    if (relative.length === NONE || relative.some((part) => SKIPPED.has(part)))
      continue
    const target = resolve(root, ...relative)
    if (!target.startsWith(root + sep)) continue // never write outside `dir`
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, body)
    count++
  }
  return count
}

function text(buffer, from, to) {
  const slice = buffer.subarray(from, to)
  const end = slice.indexOf(NONE)
  return slice
    .subarray(FIRST, end === -NEXT ? slice.length : end)
    .toString("utf8")
}

function paxPath(body) {
  let at = NONE
  while (at < body.length) {
    const space = body.indexOf(SPACE, at)
    const length = parseInt(body.subarray(at, space).toString(), PAX_LENGTH_END)
    if (!length) break
    const record = body
      .subarray(space + NEXT, at + length - NEXT)
      .toString("utf8")
    if (record.startsWith("path=")) return record.slice("path=".length)
    at += length
  }
  return null
}
