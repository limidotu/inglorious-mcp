// Shared helpers for the benchmark: paths, run directories, hidden checks.
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { validateImportsText } from "../src/tools/validate.js"

export const BENCH_DIR = dirname(fileURLToPath(import.meta.url))
export const TASKS_DIR = join(BENCH_DIR, "tasks")

// Everything generated lives outside the repo, so the repo's .mcp.json and
// CLAUDE.md can never be picked up by an agent run.
export const ROOT = process.env.BENCH_ROOT ?? join(tmpdir(), "inglorious-bench")
export const TOOLS_DIR = join(ROOT, "bench-tools")
export const FIXTURES_DIR = join(ROOT, "bench-fixtures")
export const RUNS_DIR = join(ROOT, "bench-runs")

export const MCP_CLI = join(
  TOOLS_DIR,
  "node_modules",
  "inglorious-mcp",
  "src",
  "cli.js",
)

// Which fixture each task starts from, and how its project is checked.
export const TASKS = {
  T1: { fixture: "app", typecheck: ["exec", "tsc", "-p", "tsconfig.app.json"] },
  T2: { fixture: "game", typecheck: ["typecheck"] },
  T3: { fixture: "app", typecheck: ["exec", "tsc", "-p", "tsconfig.app.json"] },
  T4: { fixture: "app", typecheck: ["exec", "tsc", "-p", "tsconfig.app.json"] },
  T5: { fixture: "game", typecheck: ["typecheck"] },
  // Held-out (written before the MCP improvements, never run beforehand).
  T6: { fixture: "app", typecheck: ["exec", "tsc", "-p", "tsconfig.app.json"] },
  T7: { fixture: "game", typecheck: ["typecheck"] },
}

const HIDDEN_SPEC = {
  app: "src/hidden.bench.test.ts",
  game: "test/hidden.bench.test.ts",
}
const SKIP = new Set(["node_modules", "dist", ".git"])
const CHECK_TIMEOUT_MS = 300_000
const SOURCE = /\.(ts|tsx|js|jsx|mjs)$/
const DETAIL_CHARS = 1500

export function pnpm(args, cwd, timeout = CHECK_TIMEOUT_MS) {
  const done = spawnSync(["pnpm", ...args].join(" "), {
    cwd,
    shell: true,
    encoding: "utf8",
    timeout,
    env: { ...process.env, CI: "1" },
  })
  return {
    ok: done.status === 0,
    out: `${done.stdout ?? ""}${done.stderr ?? ""}`,
  }
}

function copyProject(from, to) {
  cpSync(from, to, {
    recursive: true,
    filter: (src) => !SKIP.has(basename(src)),
  })
}

/** A fresh copy of the fixture plus the task's visible overlay, installed. */
export function prepareRunDir(task, dir) {
  const { fixture } = TASKS[task]
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  copyProject(join(FIXTURES_DIR, fixture), dir)
  const overlay = join(TASKS_DIR, task, "overlay")
  if (existsSync(overlay)) cpSync(overlay, dir, { recursive: true })
  // Dependencies come from the pnpm store: not part of the timed run.
  const flags = ["--frozen-lockfile", "--ignore-scripts"]
  let install = pnpm(["install", "--offline", ...flags], dir)
  if (!install.ok) install = pnpm(["install", ...flags], dir)
  if (!install.ok) throw new Error(`install failed in ${dir}\n${install.out}`)
}

function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, base, out)
    else out.push(relative(base, full).replaceAll("\\", "/"))
  }
  return out
}

/** path -> content hash, to find what the agent changed. */
export function snapshot(dir) {
  const files = {}
  for (const file of walk(dir)) {
    files[file] = createHash("sha1")
      .update(readFileSync(join(dir, file)))
      .digest("hex")
  }
  return files
}

export function changedFiles(dir, before) {
  const after = snapshot(dir)
  return Object.keys(after).filter(
    (file) => before[file] !== after[file] && !file.startsWith("."),
  )
}

const tail = (text) => text.trim().slice(-DETAIL_CHARS)

/**
 * The three hidden checks. The hidden spec is copied in only now, after the
 * agent has finished, so the agent can never see it.
 */
export function runChecks(task, dir, before) {
  const { fixture, typecheck } = TASKS[task]
  const result = {}

  const types = pnpm(typecheck, dir)
  const build = types.ok ? pnpm(["build"], dir) : types
  result.build = { pass: types.ok && build.ok, detail: tail(build.out) }

  const files = changedFiles(dir, before).filter((file) => SOURCE.test(file))
  const errors = []
  for (const file of files) {
    const text = validateImportsText(
      readFileSync(join(dir, file), "utf8"),
      file,
    )
    for (const line of text.split("\n"))
      if (line.startsWith("❌")) errors.push(line)
  }
  result.imports = {
    pass: errors.length === 0,
    detail: errors.join("\n"),
    files: files.length,
  }

  const spec = join(dir, HIDDEN_SPEC[fixture])
  mkdirSync(dirname(spec), { recursive: true })
  cpSync(join(TASKS_DIR, task, "check", "hidden.test.ts"), spec)
  const args = ["exec", "vitest", "run", HIDDEN_SPEC[fixture]]
  if (fixture === "app") args.push("--project", "unit")
  const test = pnpm(args, dir)
  rmSync(spec, { force: true })
  result.behavior = { pass: test.ok, detail: tail(test.out) }

  result.pass = result.build.pass && result.imports.pass && result.behavior.pass
  return result
}

export function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}
