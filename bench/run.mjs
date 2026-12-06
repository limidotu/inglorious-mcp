// Runs the benchmark: node bench/run.mjs --reps N --tasks T1,T2,T3 --out <dir>
//   --configs A,B      configs to run (default both)
//   --resume           skip runs already in <out>/results.jsonl
//   CLAUDE_BIN         path to the claude executable (default: claude on PATH)
//   CLAUDE_ARGS_PREFIX JSON array of arguments placed before the flags (testing a stub)
//   BENCH_ROOT         where fixtures, tools and run directories live
import { spawn, spawnSync } from "node:child_process"
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import {
  BENCH_DIR,
  MCP_CLI,
  prepareRunDir,
  runChecks,
  RUNS_DIR,
  snapshot,
  TASKS,
  TASKS_DIR,
} from "./lib.mjs"

const MODEL = "claude-sonnet-5-5"
const MAX_TURNS = "80"
// 1: Bash limited to pnpm/node/npx/ls. 2: plus the common shell file and text commands (cd, cat, mkdir, tee, printf, echo, sed, cp, mv, touch, rm, grep, head, tail, wc, sort, find, diff, python). The allowlist is not a sandbox: node and python can touch any file.
const HARNESS_VERSION = 2
const TIMEOUT_MS = 15 * 60 * 1000
const BUILTIN_TOOLS = "Read,Edit,Write,Glob,Grep,Bash,Skill"
const ALLOWED = [
  "Read",
  "Edit",
  "Write",
  "Glob",
  "Grep",
  "Skill",
  "Bash(pnpm *)",
  "Bash(node *)",
  "Bash(npx *)",
  "Bash(ls *)",
  "Bash(cd *)",
  "Bash(cat *)",
  "Bash(mkdir *)",
  "Bash(tee *)",
  "Bash(printf *)",
  "Bash(echo *)",
  "Bash(sed *)",
  "Bash(cp *)",
  "Bash(mv *)",
  "Bash(touch *)",
  "Bash(rm *)",
  "Bash(grep *)",
  "Bash(head *)",
  "Bash(tail *)",
  "Bash(wc *)",
  "Bash(sort *)",
  "Bash(find *)",
  "Bash(diff *)",
  "Bash(python *)",
  "Bash(python3 *)",
  "mcp__inglorious__*",
].join(",")
// Variables of the session that launched us, which the child must not inherit.
const STRIP_ENV =
  /^(CLAUDECODE|CLAUDE_CODE_(SESSION_ID|HOST_SESSION_ID|MESSAGING_.*|CHILD_.*))$/

const { values: opts } = parseArgs({
  options: {
    reps: { type: "string", default: "1" },
    tasks: { type: "string", default: Object.keys(TASKS).join(",") },
    configs: { type: "string", default: "A,B" },
    out: { type: "string" },
    resume: { type: "boolean", default: false },
    mcp: { type: "string", default: "npm" },
  },
})
if (!opts.out) throw new Error("--out <dir> is required")
const out = resolve(opts.out)
const reps = Number(opts.reps)
const taskIds = opts.tasks.split(",")
const configs = opts.configs.split(",")
const claude = process.env.CLAUDE_BIN ?? "claude"
const prefix = JSON.parse(process.env.CLAUDE_ARGS_PREFIX ?? "[]")
const runId = new Date().toISOString().replace(/[:.]/g, "-")
mkdirSync(join(out, "streams"), { recursive: true })
const resultsFile = join(out, "results.jsonl")

// --mcp npm: the published package in the tools folder. --mcp local: this
// checkout's src/cli.js (record the commit; used to test unpublished fixes).
if (!["npm", "local"].includes(opts.mcp)) throw new Error("--mcp npm|local")
const LOCAL_CLI = join(BENCH_DIR, "..", "src", "cli.js")
const mcpCli = opts.mcp === "local" ? resolve(LOCAL_CLI) : MCP_CLI
const git = (...args) =>
  spawnSync("git", args, { cwd: BENCH_DIR, encoding: "utf8" }).stdout.trim()
const mcpSource =
  opts.mcp === "local"
    ? {
        source: "local",
        commit: git("rev-parse", "HEAD"),
        dirty: git("status", "--porcelain", "--", "src", "data") !== "",
      }
    : { source: "npm", version: "see fixtures.json inglorious_mcp" }

const MCP_CONFIGS = {
  A: { mcpServers: {} },
  B: {
    mcpServers: {
      inglorious: { command: "node", args: [mcpCli, "--slim"] },
    },
  },
}

// Errors of the account or the service, not of the task: stop the batch.
const HARNESS_ERROR =
  /api_error|rate.?limit|usage limit|429|overloaded|not logged in|no_credential|authentication|invalid api key|credit balance|quota/i
function harnessError(file, metrics, agent) {
  if (agent.exit === -1) return `spawn failed: ${agent.stderr}`
  const text = existsSync(file) ? readFileSync(file, "utf8") : ""
  const result = text
    .split("\n")
    .filter(Boolean)
    .findLast((l) => l.includes('"type":"result"'))
  const parsed = result ? JSON.parse(result) : null
  const hit = [
    parsed?.is_error ? `${parsed.api_error ?? ""} ${parsed.result ?? ""}` : "",
    parsed?.terminal_reason === "api_error" ? "api_error" : "",
    /rate_limit_event[^}]*"status":"(rejected|blocked)/.test(text)
      ? "rate limit rejected"
      : "",
    metrics.subtype === "no_result" ? `no result; stderr: ${agent.stderr}` : "",
    agent.stderr,
  ].find((s) => s && (HARNESS_ERROR.test(s) || s.startsWith("no result")))
  return hit ? hit.slice(0, 300) : null
}

/** The order of runs: configs interleaved per task, first config alternating per rep. */
function plan() {
  const order = []
  for (let rep = 0; rep < reps; rep++) {
    const pair = rep % 2 === 0 ? configs : [...configs].reverse()
    for (const task of taskIds)
      pair.forEach((config, position) =>
        order.push({ task, config, rep, position }),
      )
  }
  return order
}

function killTree(child) {
  if (process.platform === "win32")
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"])
  else child.kill("SIGKILL")
}

function runAgent({ task, config, dir, stream }) {
  const mcpFile = join(dir, "..", `${task}-${config}.mcp.json`)
  writeFileSync(mcpFile, JSON.stringify(MCP_CONFIGS[config]))
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--model",
    MODEL,
    "--setting-sources",
    "project",
    "--strict-mcp-config",
    "--mcp-config",
    mcpFile,
    "--permission-mode",
    "acceptEdits",
    "--allowedTools",
    ALLOWED,
    "--tools",
    BUILTIN_TOOLS,
    "--max-turns",
    MAX_TURNS,
  ]
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !STRIP_ENV.test(key)),
  )
  const prompt = readFileSync(join(TASKS_DIR, task, "prompt.md"), "utf8")
  const started = Date.now()
  return new Promise((done) => {
    const child = spawn(claude, [...prefix, ...args], {
      cwd: dir,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    })
    let timedOut = false
    let stderr = ""
    const timer = setTimeout(() => {
      timedOut = true
      killTree(child)
    }, TIMEOUT_MS)
    child.stdout.on("data", (chunk) => appendFileSync(stream, chunk))
    child.stderr.on("data", (chunk) => (stderr += chunk))
    child.on("error", (error) => {
      clearTimeout(timer)
      done({
        wall_ms: Date.now() - started,
        exit: -1,
        timedOut,
        stderr: String(error),
      })
    })
    child.on("close", (exit) => {
      clearTimeout(timer)
      done({
        wall_ms: Date.now() - started,
        exit,
        timedOut,
        stderr: stderr.slice(-2000),
      })
    })
    child.stdin.end(prompt)
  })
}

/** Everything the metrics need, from the raw stream. */
function parseStream(file) {
  const events = existsSync(file)
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .flatMap((line) => {
          try {
            return [JSON.parse(line)]
          } catch {
            return []
          }
        })
    : []
  const init = events.find((e) => e.type === "system" && e.subtype === "init")
  const result = events.findLast((e) => e.type === "result")
  const tools = {}
  const skillUse = { skill_calls: 0, skill_file_reads: 0 }
  for (const event of events) {
    if (event.type !== "assistant") continue
    for (const block of event.message?.content ?? []) {
      if (block.type !== "tool_use") continue
      tools[block.name] = (tools[block.name] ?? 0) + 1
      if (block.name === "Skill") skillUse.skill_calls++
      if (
        block.name === "Read" &&
        /[\\/]\.(claude|agents)[\\/]skills[\\/]/.test(
          block.input?.file_path ?? "",
        )
      )
        skillUse.skill_file_reads++
    }
  }
  const usage = result?.usage ?? {}
  const sum = (key) => usage[key] ?? 0
  const mcpCalls = Object.entries(tools)
    .filter(([name]) => name.startsWith("mcp__"))
    .reduce((n, [, count]) => n + count, 0)
  return {
    init: init && {
      model: init.model,
      skills: init.skills,
      mcp_servers: init.mcp_servers,
      tools: init.tools,
      claude_code_version: init.claude_code_version,
    },
    duration_ms: result?.duration_ms ?? null,
    duration_api_ms: result?.duration_api_ms ?? null,
    num_turns: result?.num_turns ?? null,
    total_cost_usd: result?.total_cost_usd ?? null,
    is_error: result?.is_error ?? true,
    subtype: result?.subtype ?? "no_result",
    terminal_reason: result?.terminal_reason ?? null,
    usage: {
      input: sum("input_tokens"),
      cache_creation: sum("cache_creation_input_tokens"),
      cache_read: sum("cache_read_input_tokens"),
      output: sum("output_tokens"),
    },
    tool_calls: tools,
    tool_calls_total: Object.values(tools).reduce((a, b) => a + b, 0),
    mcp_calls: mcpCalls,
    ...skillUse,
  }
}

const done = new Set()
if (opts.resume && existsSync(resultsFile))
  for (const line of readFileSync(resultsFile, "utf8")
    .split("\n")
    .filter(Boolean)) {
    const row = JSON.parse(line)
    done.add(`${row.task}-${row.config}-${row.rep}`)
  }

const runs = plan()
writeFileSync(
  join(out, "run-info.json"),
  JSON.stringify(
    {
      runId,
      reps,
      taskIds,
      configs,
      model: MODEL,
      maxTurns: MAX_TURNS,
      harness: HARNESS_VERSION,
      allowed: ALLOWED,
      claude,
      mcp: mcpSource,
      fixtures: JSON.parse(
        readFileSync(join(BENCH_DIR, "fixtures.json"), "utf8"),
      ),
      order: runs,
    },
    null,
    2,
  ),
)

let index = 0
for (const { task, config, rep, position } of runs) {
  index++
  const key = `${task}-${config}-${rep}`
  if (done.has(key)) continue
  const dir = join(RUNS_DIR, runId, key)
  const stream = join(out, "streams", `${key}.jsonl`)
  console.error(`[${index}/${runs.length}] ${key} (position ${position})`)
  prepareRunDir(task, dir)
  const before = snapshot(dir)
  const agent = await runAgent({ task, config, dir, stream })
  const metrics = parseStream(stream)
  const problem = harnessError(stream, metrics, agent)
  if (problem) {
    appendFileSync(
      join(out, "harness-errors.jsonl"),
      JSON.stringify({
        runId,
        task,
        config,
        rep,
        position,
        harness_error: problem,
        wall_ms: agent.wall_ms,
        ...metrics,
      }) + "\n",
    )
    console.error("HARNESS ERROR, stopping the batch: " + problem)
    process.exit(2)
  }
  const checks = runChecks(task, dir, before)
  const row = {
    runId,
    task,
    config,
    rep,
    position,
    wall_ms: agent.wall_ms,
    exit: agent.exit,
    timed_out: agent.timedOut,
    ...metrics,
    checks: Object.fromEntries(
      ["build", "imports", "behavior"].map((name) => [name, checks[name].pass]),
    ),
    pass: checks.pass && !agent.timedOut,
    check_detail: Object.fromEntries(
      ["build", "imports", "behavior"]
        .filter((n) => !checks[n].pass)
        .map((n) => [n, checks[n].detail]),
    ),
    stderr: agent.stderr || undefined,
    run_dir: dir,
  }
  appendFileSync(resultsFile, `${JSON.stringify(row)}\n`)
  console.error(
    `  wall ${(row.wall_ms / 1000).toFixed(0)}s turns ${row.num_turns} cost ${row.total_cost_usd} mcp ${row.mcp_calls} pass ${row.pass} ${JSON.stringify(row.checks)}`,
  )
}
