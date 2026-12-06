// Where do the turns and the wall time go? Classifies every tool call and turn
// of every stream-json run in a results folder.
//
//   node bench/analyze.mjs [results dir] [--details out.json]
//
// Time attribution: the stream stamps every assistant block and every tool
// result. Events are walked in order and the gap before each event is given to
// the category of the tool call that event belongs to:
//   gap before an assistant tool_use  = model time spent deciding that call
//   gap before its tool_result        = tool execution time of that call
//   gap before a text-only message    = model time of the final answer (other)
// The first gap starts at (last stamp - result.duration_ms), since nothing in
// the stream says when the session began. Tool calls of one message that run
// in parallel are attributed in stamp order, so the sum is exact but the
// split between two parallel calls is approximate.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const args = process.argv.slice(2)
const detailsAt = args.includes("--details")
  ? args[args.indexOf("--details") + 1]
  : null
const dir =
  args.find((a) => !a.startsWith("--") && a !== detailsAt) ??
  "bench/results/full"
const MS = 1000

const CATS = [
  "discovery",
  "orientation",
  "writing",
  "verification",
  "fix",
  "blocked",
  "other",
]
const DISCOVERY_SUBS = [
  "mcp",
  "skill",
  "skill-file",
  "nm-inglorious",
  "nm-other",
]

// ---------- loading ----------

const text = (content) =>
  typeof content === "string"
    ? content
    : (content ?? []).map((c) => c.text ?? "").join("\n")

function loadRun(file, row) {
  const events = readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l))
  const init = events.find((e) => e.subtype === "init")
  const result = events.find((e) => e.type === "result")
  const cwd = init?.cwd ?? ""
  const calls = []
  const byId = new Map()
  const msgs = new Map() // message id -> {calls, hasText, firstTs}
  const timeline = [] // {ts, kind, callId?}
  let endTs = 0
  const denied = new Set()
  const deniedWhy = new Map()
  for (const e of events) {
    for (const k of ["timestamp", "written_at"]) {
      if (e[k]) endTs = Math.max(endTs, Date.parse(e[k]))
    }
    if (e.type === "assistant" && e.message?.id) {
      const ts = Date.parse(e.timestamp)
      const m = msgs.get(e.message.id) ?? { calls: [], hasText: false }
      msgs.set(e.message.id, m)
      for (const c of e.message.content ?? []) {
        if (c.type === "tool_use") {
          const call = {
            id: c.id,
            name: c.name,
            input: c.input ?? {},
            tsUse: ts,
            msg: e.message.id,
            result: "",
            isError: false,
          }
          calls.push(call)
          byId.set(c.id, call)
          m.calls.push(call)
          timeline.push({ ts, kind: "use", call })
        } else if (c.type === "text") {
          m.hasText = true
          timeline.push({ ts, kind: "text", msg: e.message.id })
        }
      }
    } else if (e.type === "system" && e.subtype === "permission_denied") {
      denied.add(e.tool_use_id)
      deniedWhy.set(e.tool_use_id, e.decision_reason ?? e.message ?? "")
    } else if (e.type === "user") {
      const ts = Date.parse(e.timestamp)
      for (const c of e.message?.content ?? []) {
        if (c.type !== "tool_result") continue
        const call = byId.get(c.tool_use_id)
        if (!call) continue
        call.tsRes = ts
        call.result = text(c.content)
        call.isError = Boolean(c.is_error)
        call.denied = denied.has(c.tool_use_id)
        call.deniedWhy = deniedWhy.get(c.tool_use_id)
        timeline.push({ ts, kind: "result", call })
      }
    }
  }
  return {
    file,
    id: `${row.task}-${row.config}-${row.rep}`,
    task: row.task,
    config: row.config,
    wallMs: row.wall_ms,
    durationMs: result?.duration_ms ?? row.duration_ms,
    numTurns: result?.num_turns ?? row.num_turns,
    cwd,
    calls,
    msgs,
    timeline,
    endTs,
  }
}

// ---------- classification ----------

const strip = (s, cwd) =>
  String(s ?? "")
    .split(cwd)
    .join("<run>")
    .split(cwd.replaceAll("\\", "/"))
    .join("<run>")

const callTarget = (call) => {
  const i = call.input
  if (call.name === "Bash") return i.command ?? ""
  if (call.name === "Read") return i.file_path ?? ""
  if (call.name === "Glob") return `${i.path ?? ""} ${i.pattern ?? ""}`
  if (call.name === "Grep") return `${i.path ?? ""} ${i.pattern ?? ""}`
  if (call.name === "Skill") return i.skill ?? ""
  return JSON.stringify(i)
}

const VERIFY_RE =
  /(^|[;&|(]\s*|\b(exec|npx|pnpm|npm|yarn|dlx)\s+)(tsc|vitest|eslint|vite)\b|\b(pnpm|npm|yarn)\s+(run\s+)?(build|test|typecheck|lint|dev|check)\b/
const BASH_WRITE_RE =
  /(^|\s)(cat\s*>|tee\s|sed\s+-i|mkdir\b|cp\b|mv\b)|>>|<<\s*['"]?EOF/
const FAIL_RE =
  /error TS\d+|\bFAIL\b|\d+ failed|ELIFECYCLE|Build failed|error during build|Could not resolve|Failed to resolve|ERR_PACKAGE_PATH|Exit code [1-9]|✗|AssertionError/

function discoverySub(call) {
  const t = callTarget(call)
  const n = call.name
  if (n === "Skill") return "skill"
  if (n.startsWith("mcp__inglorious__")) {
    return n.endsWith("validate-imports") ? null : "mcp"
  }
  if (!["Read", "Grep", "Glob", "Bash"].includes(n)) return null
  if (n === "Bash" && (VERIFY_RE.test(t) || BASH_WRITE_RE.test(t))) return null
  if (
    /node_modules[\\/]+@inglorious|node_modules[\\/]+\.pnpm[\\/]+@inglorious/.test(
      t,
    )
  )
    return "nm-inglorious"
  if (
    /node_modules[\\/]+[^\s"'|;]/.test(t) &&
    !/-path\s+\S*node_modules/.test(t)
  )
    return "nm-other"
  if (/\.(claude|agents)[\\/]+skills|SKILL\.md/.test(t)) return "skill-file"
  return null
}

function classify(call, state) {
  const n = call.name
  if (call.denied) return { cat: "blocked", sub: n }
  if (n.endsWith("validate-imports"))
    return { cat: "verification", sub: "mcp-validate" }
  const sub = discoverySub(call)
  if (sub) return { cat: "discovery", sub }
  const t = callTarget(call)
  if (
    ["Edit", "Write", "NotebookEdit"].includes(n) ||
    (n === "Bash" && !VERIFY_RE.test(t) && BASH_WRITE_RE.test(t))
  )
    return { cat: state.failPending ? "fix" : "writing", sub: n }
  if (n === "Bash" && VERIFY_RE.test(t))
    return {
      cat: "verification",
      sub: /dev|vite\b(?!st)/.test(t) ? "dev" : "check",
    }
  if (["Read", "Grep", "Glob"].includes(n))
    return { cat: "orientation", sub: n }
  if (
    n === "Bash" &&
    /^\s*(cd [^&;]+(&&|;)\s*)?(ls|cat|head|find|pwd|dir|type|tail|grep|rg|wc)\b/.test(
      t,
    )
  )
    return { cat: "orientation", sub: "Bash" }
  return { cat: "other", sub: n }
}

// walk the calls in order, flagging fix edits and collecting failures
function annotate(run) {
  const state = { failPending: false }
  run.failures = []
  let lastFailure = null
  let episode = 0
  for (const call of run.calls) {
    const c = classify(call, state)
    call.cat = c.cat
    call.sub = c.sub
    if (call.cat === "verification" && call.sub !== "dev") {
      const failed = call.isError || FAIL_RE.test(call.result)
      if (failed) {
        lastFailure = {
          episode,
          run: run.id,
          task: run.task,
          config: run.config,
          cmd: strip(callTarget(call), run.cwd).slice(0, 200),
          error: strip(call.result, run.cwd).slice(0, 1500),
          fixEdits: [],
        }
        run.failures.push(lastFailure)
      } else {
        if (lastFailure) episode += 1
        lastFailure = null
      }
      state.failPending = failed
    } else if (call.cat === "fix" && lastFailure) {
      lastFailure.fixEdits.push(strip(callTarget(call), run.cwd).slice(0, 300))
    }
  }
  run.fixLoops = run.failures.filter((f) => f.fixEdits.length).length
  run.episodes = new Set(run.failures.map((f) => f.episode)).size
  run.denied = run.calls.filter((c) => c.denied).length
  // discovery calls that come after a failed verification
  let failed = false
  run.discoveryAfterFail = 0
  for (const call of run.calls) {
    if (call.cat === "verification" && call.sub !== "dev")
      failed = call.isError || FAIL_RE.test(call.result)
    else if (call.cat === "discovery" && failed) run.discoveryAfterFail += 1
  }
}

// ---------- turns and time ----------

function accountTurnsAndTime(run) {
  const turns = Object.fromEntries(CATS.map((c) => [c, 0]))
  const secs = Object.fromEntries(CATS.map((c) => [c, 0]))
  const subTurns = {}
  const subSecs = {}
  const add = (o, k, v) => {
    o[k] = (o[k] ?? 0) + v
  }
  for (const c of run.calls) {
    turns[c.cat] += 1
    add(subTurns, `${c.cat}/${c.sub}`, 1)
  }
  // num_turns also counts model turns that made no tool call (final answer)
  turns.other += Math.max(0, run.numTurns - run.calls.length)
  const tl = run.timeline.toSorted((a, b) => a.ts - b.ts)
  let cursor = Math.min(tl[0].ts, run.endTs - run.durationMs)
  run.startupGapMs = tl[0].ts - cursor
  for (const ev of tl) {
    const gap = Math.max(0, ev.ts - cursor) / MS
    cursor = Math.max(cursor, ev.ts)
    const cat = ev.kind === "text" ? "other" : ev.call.cat
    const sub =
      ev.kind === "text" ? "other/text" : `${ev.call.cat}/${ev.call.sub}`
    secs[cat] += gap
    add(subSecs, sub, gap)
    if (ev.kind === "use") ev.call.modelSecs = gap
    if (ev.kind === "result") ev.call.toolSecs = gap
  }
  run.turns = turns
  run.secs = secs
  run.subTurns = subTurns
  run.subSecs = subSecs
}

// ---------- reporting ----------

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const f1 = (x) => x.toFixed(1)
const pct = (x, tot) => (tot ? `${Math.round((100 * x) / tot)}%` : "0%")

function table(head, rows) {
  const out = [
    `| ${head.join(" | ")} |`,
    `|${head.map(() => "---").join("|")}|`,
  ]
  for (const r of rows) out.push(`| ${r.join(" | ")} |`)
  return out.join("\n")
}

function groupRuns(runs, keyFn) {
  const g = new Map()
  for (const r of runs) {
    const k = keyFn(r)
    g.set(k, [...(g.get(k) ?? []), r])
  }
  return [...g.entries()].sort(([a], [b]) => a.localeCompare(b))
}

function categoryTable(runs, field, keyFn) {
  const rows = groupRuns(runs, keyFn).map(([k, rs]) => {
    const per = CATS.map((c) => mean(rs.map((r) => r[field][c])))
    const tot = per.reduce((a, b) => a + b, 0)
    return [
      k,
      rs.length,
      ...per.map((v) => `${f1(v)} (${pct(v, tot)})`),
      f1(tot),
    ]
  })
  return table(["group", "runs", ...CATS, "total"], rows)
}

function subTable(runs, field, keyFn) {
  const rows = groupRuns(runs, keyFn).map(([k, rs]) => {
    const per = DISCOVERY_SUBS.map((s) =>
      mean(rs.map((r) => r[field][`discovery/${s}`] ?? 0)),
    )
    return [k, ...per.map(f1)]
  })
  return table(["group", ...DISCOVERY_SUBS], rows)
}

const normPath = (call, run) => {
  const t = strip(callTarget(call), run.cwd)
  const m = t.match(
    /node_modules[\\/]+(?:\.pnpm[\\/]+[^\\/]+[\\/]+node_modules[\\/]+)?(@?[^\\/\s]+(?:[\\/][^\\/\s]+)?)[\\/]*([^\s"']*)/,
  )
  if (m)
    return `nm:${m[1].replaceAll("\\", "/")}/${m[2].replaceAll("\\", "/")}`.slice(
      0,
      90,
    )
  return t.replace(/\s+/g, " ").slice(0, 90)
}

const FAIL_CAUSES = [
  [
    "wrong import path/subpath",
    /Cannot find module|Package subpath|Failed to resolve import|ERR_PACKAGE_PATH|Could not resolve|TS2307|TS7016/,
  ],
  [
    "non-existent export",
    /has no exported member|does not provide an export|No matching export|TS2305|TS2724|TS2614/,
  ],
  [
    "wrong event/handler name",
    /TS2345.*EventType|not assignable to parameter of type .EventType/,
  ],
  [
    "own .d.ts declarations vs handlers",
    /not assignable to type .\w*(Type|Entity|Events)\b|TS2344|TS2430|TS2416|TS2420|TS2741|Target signature provides too few/,
  ],
  ["strict-TS in own test code", /TS2532|TS2488|TS7006|TS18048|TS2538|TS2571/],
  ["wrong API shape/signature", /error TS\d+/],
  ["test-logic failure", /AssertionError|FAIL |\d+ failed|✗|×/],
  ["lint rule", /no-console|eslint|@typescript-eslint/],
]
function causeOf(f) {
  for (const [name, re] of FAIL_CAUSES) if (re.test(f.error)) return name
  return "other"
}

// ---------- main ----------

const rows = readFileSync(join(dir, "results.jsonl"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .filter((r) => !r.harness_error)
const runs = rows.map((row) => {
  const run = loadRun(
    join(dir, "streams", `${row.task}-${row.config}-${row.rep}.jsonl`),
    row,
  )
  annotate(run)
  accountTurnsAndTime(run)
  return run
})

const classOf = (task) =>
  task >= "T6" ? "T6-T7" : task >= "T4" ? "T4-T5" : "T1-T3"
const key = (r) => `${r.task} ${r.config}`
const grp = (r) => `${classOf(r.task)} ${r.config}`
const out = []
const say = (s = "") => out.push(s)

say(`# Analysis of ${runs.length} runs in ${dir}\n`)
say("## Turns per run by category (mean, share)\n")
say(categoryTable(runs, "turns", key))
say("\n### Grouped\n")
say(categoryTable(runs, "turns", grp))
say("\n## Seconds per run by category (mean, share)\n")
say(categoryTable(runs, "secs", key))
say("\n### Grouped\n")
say(categoryTable(runs, "secs", grp))
say("\n## Discovery split, turns per run\n")
say(subTable(runs, "subTurns", key))
say("\n## Discovery split, seconds per run\n")
say(subTable(runs, "subSecs", key))

say("\n## Run totals\n")
say(
  table(
    [
      "group",
      "runs",
      "turns",
      "wall s",
      "stream span s",
      "startup gap s",
      "failure episodes",
      "fix loops",
      "blocked calls",
      "discovery calls after a failure",
    ],
    groupRuns(runs, key).map(([k, rs]) => [
      k,
      rs.length,
      f1(mean(rs.map((r) => r.numTurns))),
      f1(mean(rs.map((r) => r.wallMs / MS))),
      f1(mean(rs.map((r) => r.durationMs / MS))),
      f1(mean(rs.map((r) => r.startupGapMs / MS))),
      f1(mean(rs.map((r) => r.episodes))),
      f1(mean(rs.map((r) => r.fixLoops))),
      f1(mean(rs.map((r) => r.denied))),
      f1(mean(rs.map((r) => r.discoveryAfterFail))),
    ]),
  ),
)

say(
  "\n## Overhead outside the model/tool loop (wall_ms - duration_ms), seconds\n",
)
say(
  table(
    ["config", "runs", "mean s", "min", "max"],
    groupRuns(runs, (r) => r.config).map(([k, rs]) => {
      const v = rs.map((r) => (r.wallMs - r.durationMs) / MS)
      return [k, rs.length, f1(mean(v)), f1(Math.min(...v)), f1(Math.max(...v))]
    }),
  ),
)

// A: what is read to learn the APIs
say("\n## Config A: discovery targets (calls over all runs of the task)\n")
for (const task of [...new Set(runs.map((r) => r.task))].sort()) {
  const count = new Map()
  const runsHere = runs.filter((r) => r.task === task && r.config === "A")
  for (const r of runsHere)
    for (const c of r.calls.filter((x) => x.cat === "discovery")) {
      const k = `${c.sub} ${normPath(c, r)}`
      count.set(k, (count.get(k) ?? 0) + 1)
    }
  say(`### ${task} A (${runsHere.length} runs)\n`)
  for (const [k, v] of [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14))
    say(`- ${v}x ${k}`)
  say()
}

// B: discovery after an MCP answer
say("\n## Config B: MCP calls and discovery that follows\n")
const bDetails = []
for (const r of runs.filter((x) => x.config === "B")) {
  const mcp = r.calls.filter((c) => c.sub === "mcp")
  const firstMcp = r.calls.indexOf(mcp[0])
  const after =
    firstMcp < 0
      ? []
      : r.calls
          .slice(firstMcp + 1)
          .filter((c) => c.cat === "discovery" && c.sub !== "mcp")
  const before =
    firstMcp < 0
      ? r.calls.filter((c) => c.cat === "discovery")
      : r.calls.slice(0, firstMcp).filter((c) => c.cat === "discovery")
  bDetails.push({
    run: r.id,
    mcp: mcp.map((c) => ({
      tool: c.name.split("__")[2],
      input: JSON.stringify(c.input).slice(0, 300),
      secs: (c.tsRes - c.tsUse) / MS,
      resultChars: c.result.length,
      result: c.result.slice(0, 6000),
    })),
    discoveryBeforeFirstMcp: before.map((c) => `${c.sub} ${normPath(c, r)}`),
    discoveryAfterFirstMcp: after.map((c) => `${c.sub} ${normPath(c, r)}`),
  })
}
say(
  table(
    ["run", "MCP calls", "discovery before 1st MCP", "discovery after 1st MCP"],
    bDetails.map((d) => [
      d.run,
      d.mcp.map((m) => m.tool).join(",") || "-",
      d.discoveryBeforeFirstMcp.length,
      d.discoveryAfterFirstMcp.length,
    ]),
  ),
)
say()
for (const g of groupRuns(
  runs.filter((x) => x.config === "B"),
  (r) => r.task,
)) {
  const ds = bDetails.filter((d) => d.run.startsWith(g[0]))
  say(
    `- ${g[0]} B: runs with any MCP call ${ds.filter((d) => d.mcp.length).length}/${ds.length}; ` +
      `runs that still read nm/skills after an MCP call ${ds.filter((d) => d.discoveryAfterFirstMcp.length).length}/${ds.length}; ` +
      `mean MCP call seconds ${f1(mean(ds.flatMap((d) => d.mcp.map((m) => m.secs))))}`,
  )
}
const validateCalls = runs.flatMap((r) =>
  r.calls.filter((c) => c.name.endsWith("validate-imports")),
)
say(`\nvalidate-imports calls over all runs: ${validateCalls.length}`)

// blocked calls: what the permission layer refused
say("\n## Blocked calls (permission_denied)\n")
const shapeOf = (c) => {
  const t = callTarget(c)
  if (/<<\s*['"]?\w+/.test(t) || /(^|\s)cat\s*>/.test(t))
    return "heredoc/redirect file write"
  if (/sed\s+-i/.test(t)) return "sed -i"
  if (/\|\s*(grep|head|tail)/.test(t) && /requires approval/.test(c.result))
    return "pipe to grep/head (needs approval)"
  if (/requires approval/.test(c.result))
    return "compound command needs approval"
  return "other"
}
const blocked = runs.flatMap((r) =>
  r.calls.filter((c) => c.denied).map((c) => ({ r, c })),
)
const why = new Map()
for (const { c } of blocked) {
  const k = `${shapeOf(c)} - ${String(c.deniedWhy ?? "").slice(0, 70)}`
  const e = why.get(k) ?? { n: 0, secs: 0 }
  e.n += 1
  e.secs += (c.modelSecs ?? 0) + (c.toolSecs ?? 0)
  why.set(k, e)
}
say(
  table(
    ["shape - reason", "calls", "seconds"],
    [...why.entries()]
      .sort((a, b) => b[1].n - a[1].n)
      .map(([k, e]) => [k, e.n, f1(e.secs)]),
  ),
)

// per-tool MCP numbers
say("\n## MCP tool calls in B\n")
const byTool = new Map()
for (const c of runs
  .filter((r) => r.config === "B")
  .flatMap((r) => r.calls.filter((x) => x.name.startsWith("mcp__")))) {
  const t = c.name.split("__")[2]
  const e = byTool.get(t) ?? { n: 0, chars: 0, secs: 0, model: 0 }
  e.n += 1
  e.chars += c.result.length
  e.secs += (c.tsRes - c.tsUse) / MS
  e.model += c.modelSecs ?? 0
  byTool.set(t, e)
}
say(
  table(
    [
      "tool",
      "calls",
      "mean result chars",
      "mean tool s",
      "mean model s before call",
    ],
    [...byTool.entries()].map(([t, e]) => [
      t,
      e.n,
      Math.round(e.chars / e.n),
      f1(e.secs / e.n),
      f1(e.model / e.n),
    ]),
  ),
)

// run-level means from results.jsonl
say("\n## Run means from results.jsonl\n")
say(
  table(
    [
      "group",
      "runs",
      "wall s",
      "turns",
      "cost $",
      "cache_creation tok",
      "output tok",
      "mcp calls",
    ],
    groupRuns(rows, (r) => `${classOf(r.task)} ${r.config}`).map(([k, rs]) => [
      k,
      rs.length,
      f1(mean(rs.map((r) => r.wall_ms / MS))),
      f1(mean(rs.map((r) => r.num_turns))),
      mean(rs.map((r) => r.total_cost_usd)).toFixed(3),
      Math.round(mean(rs.map((r) => r.usage.cache_creation))),
      Math.round(mean(rs.map((r) => r.usage.output))),
      f1(mean(rs.map((r) => r.mcp_calls))),
    ]),
  ),
)
const bRuns = runs.filter((r) => r.config === "B")
const verifs = bRuns.map(
  (r) =>
    r.calls.filter((c) => c.cat === "verification" && c.sub !== "dev").length,
)
say(
  `
B runs with at least one tsc/test/build verification: ${verifs.filter((v) => v > 0).length}/${bRuns.length}; mean verifications per run ${f1(mean(verifs))}`,
)
say(
  `B runs where a node_modules/skill read came before the first MCP call: ${bDetails.filter((d) => d.discoveryBeforeFirstMcp.length).length}/${bDetails.length}`,
)

// failures: one episode = failed verifications until the next pass
const failures = runs.flatMap((r) =>
  r.failures.map((f) => ({ ...f, cause: causeOf(f) })),
)
const episodes = []
for (const f of failures) {
  const e = episodes.find((x) => x.run === f.run && x.episode === f.episode)
  if (e) {
    e.verifications += 1
    e.fixEdits += f.fixEdits.length
  } else
    episodes.push({
      run: f.run,
      task: f.task,
      config: f.config,
      episode: f.episode,
      cause: f.cause,
      verifications: 1,
      fixEdits: f.fixEdits.length,
      error: f.error,
    })
}
say(
  "\n## Failure episodes by cause of the first failed verification (regex, reviewed by hand in DIAGNOSIS.md)\n",
)
const causes = [...FAIL_CAUSES.map(([n]) => n), "other"]
say(
  table(
    ["group", "episodes", "fix edits", ...causes],
    groupRuns(episodes, (e) => `${classOf(e.task)} ${e.config}`).map(
      ([k, es]) => [
        k,
        es.length,
        es.reduce((a, e) => a + e.fixEdits, 0),
        ...causes.map((c) => es.filter((e) => e.cause === c).length),
      ],
    ),
  ),
)
const failedRuns = (cfg) =>
  runs.filter((r) => r.config === cfg && r.failures.length).length
say(
  `
runs with at least one failed verification: A ${failedRuns("A")}/${runs.filter((r) => r.config === "A").length}, B ${failedRuns("B")}/${runs.filter((r) => r.config === "B").length}`,
)
say(
  `blocked calls (permission_denied events), all runs: ${runs.reduce((a, r) => a + r.denied, 0)}`,
)

console.log(out.join("\n"))
if (detailsAt)
  writeFileSync(
    detailsAt,
    JSON.stringify(
      {
        failures,
        episodes,
        b: bDetails,
        runs: runs.map((r) => ({
          id: r.id,
          calls: r.calls.map((c) => ({
            n: c.name,
            cat: c.cat,
            sub: c.sub,
            target: strip(callTarget(c), r.cwd).slice(0, 200),
            err: c.isError,
            model: c.modelSecs,
            tool: c.toolSecs,
          })),
        })),
      },
      null,
      2,
    ),
  )
