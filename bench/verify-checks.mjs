// Proves each hidden check: it must fail on the untouched fixture and pass on
// the reference solution.  Usage: node bench/verify-checks.mjs [T1,T2,T3]
import { cpSync, existsSync } from "node:fs"
import { join } from "node:path"

import {
  prepareRunDir,
  runChecks,
  RUNS_DIR,
  snapshot,
  TASKS,
  TASKS_DIR,
} from "./lib.mjs"

const ids = (process.argv[2] ?? Object.keys(TASKS).join(",")).split(",")
let bad = 0

for (const task of ids) {
  const dir = join(RUNS_DIR, "verify", task)
  prepareRunDir(task, dir)
  const before = snapshot(dir)

  const untouched = runChecks(task, dir, before)
  cpSync(join(TASKS_DIR, task, "reference"), dir, { recursive: true })
  const reference = runChecks(task, dir, before)

  const show = (r) =>
    `build=${r.build.pass} imports=${r.imports.pass} behavior=${r.behavior.pass}`
  console.log(`${task} untouched: ${show(untouched)} -> pass=${untouched.pass}`)
  console.log(`${task} reference: ${show(reference)} -> pass=${reference.pass}`)
  if (untouched.pass || !reference.pass) {
    bad++
    for (const [name, r] of [
      ["untouched", untouched],
      ["reference", reference],
    ])
      for (const key of ["build", "imports", "behavior"])
        if (!r[key].pass && name === "reference")
          console.log(`--- ${task} ${name} ${key}\n${r[key].detail}`)
  }
  if (!existsSync(join(TASKS_DIR, task, "reference"))) bad++
}
if (bad) {
  console.error(`${bad} task(s) failed verification`)
  process.exit(1)
}
console.log("all checks verified")
