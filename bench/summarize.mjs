// Markdown summary of a results.jsonl: node bench/summarize.mjs <out dir or results.jsonl>
import { readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const target = process.argv[2] ?? "bench/results/pilot"
const file = statSync(target).isDirectory()
  ? join(target, "results.jsonl")
  : target
const rows = readFileSync(file, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .filter((r) => !r.harness_error)

const total = (r) =>
  r.usage.input + r.usage.cache_creation + r.usage.cache_read + r.usage.output
const METRICS = [
  ["wall (s)", (r) => r.wall_ms / 1000, 1],
  ["total tokens", total, 0],
  ["output tokens", (r) => r.usage.output, 0],
  ["API-price estimate ($)", (r) => r.total_cost_usd, 3],
  ["turns", (r) => r.num_turns, 0],
  ["tool calls", (r) => r.tool_calls_total, 0],
  ["MCP calls", (r) => r.mcp_calls, 0],
]

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const fmt = (x, d) =>
  x == null || Number.isNaN(x)
    ? "n/a"
    : x.toLocaleString("en-US", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      })
const range = (xs, d) =>
  `${fmt(median(xs), d)} (${fmt(Math.min(...xs), d)}-${fmt(Math.max(...xs), d)})`
const pct = (a, b) => (a ? ((b - a) / a) * 100 : NaN)
const signed = (x) =>
  Number.isNaN(x) ? "n/a" : `${x > 0 ? "+" : ""}${x.toFixed(0)}%`

const tasks = [...new Set(rows.map((r) => r.task))].sort()
const group = (task, config) =>
  rows.filter((r) => r.task === task && r.config === config)

const lines = [
  "API-price estimate: Claude Code total_cost_usd, what the run would cost at API prices; the runs used a Claude Pro subscription, so nothing was billed per run.",
  "",
  `Source: ${file}  (${rows.length} runs; cells are median (min-max))`,
  "",
]
lines.push(
  "| task | config | n | pass | " + METRICS.map((m) => m[0]).join(" | ") + " |",
)
lines.push("|---|---|---|---|" + METRICS.map(() => "---").join("|") + "|")
for (const task of tasks)
  for (const config of ["A", "B"]) {
    const g = group(task, config)
    if (!g.length) continue
    const passes = g.filter((r) => r.pass).length
    lines.push(
      `| ${task} | ${config} | ${g.length} | ${passes}/${g.length} | ` +
        METRICS.map(([, get, d]) => range(g.map(get), d)).join(" | ") +
        " |",
    )
  }

lines.push(
  "",
  "B vs A, change in median (negative = B is cheaper or faster)",
  "",
)
lines.push(
  "| task | pass A | pass B | " + METRICS.map((m) => m[0]).join(" | ") + " |",
)
lines.push("|---|---|---|" + METRICS.map(() => "---").join("|") + "|")
const overall = METRICS.map(() => [])
const byClass = {
  "skills-covered (T1-T3)": METRICS.map(() => []),
  "beyond the skills (T4-T5)": METRICS.map(() => []),
  "held out (T6-T7)": METRICS.map(() => []),
}
const classOf = (task) =>
  ["T1", "T2", "T3"].includes(task)
    ? "skills-covered (T1-T3)"
    : ["T6", "T7"].includes(task)
      ? "held out (T6-T7)"
      : "beyond the skills (T4-T5)"
for (const task of tasks) {
  const a = group(task, "A")
  const b = group(task, "B")
  if (!a.length || !b.length) continue
  const cells = METRICS.map(([, get], i) => {
    const d = pct(median(a.map(get)), median(b.map(get)))
    if (!Number.isNaN(d) && Number.isFinite(d)) {
      overall[i].push(d)
      byClass[classOf(task)][i].push(d)
    }
    return signed(d)
  })
  const rate = (g) => `${g.filter((r) => r.pass).length}/${g.length}`
  lines.push(`| ${task} | ${rate(a)} | ${rate(b)} | ${cells.join(" | ")} |`)
}
lines.push(
  `| mean of tasks | | | ${overall.map((xs) => (xs.length ? signed(xs.reduce((s, x) => s + x, 0) / xs.length) : "n/a")).join(" | ")} |`,
)

lines.push("", "By class: mean of the per-task median changes, B vs A", "")
lines.push("| class | " + METRICS.map((m) => m[0]).join(" | ") + " |")
lines.push("|---|" + METRICS.map(() => "---").join("|") + "|")
for (const [name, cols] of Object.entries(byClass))
  lines.push(
    `| ${name} | ${cols.map((xs) => (xs.length ? signed(xs.reduce((s, x) => s + x, 0) / xs.length) : "n/a")).join(" | ")} |`,
  )

const b = rows.filter((r) => r.config === "B" && !r.harness_error)
if (b.length)
  lines.push(
    "",
    `Config B called MCP tools in ${b.filter((r) => r.mcp_calls > 0).length}/${b.length} runs (${b.reduce((n, r) => n + r.mcp_calls, 0)} calls).`,
  )
console.log(lines.join("\n"))
