# Where the benchmark turns and time go

Source: the 50 runs in `bench/results/full/` (5 tasks x 2 configs x 5 reps, all passed). Everything below is produced by `node bench/analyze.mjs bench/results/full` (add `--details out.json` for the per-call dump with the MCP answers and the failure texts). No `src/` code was changed.

Config A is Forge Agent Skills only. Config B is skills plus `inglorious-mcp --slim` (search, get-example, get-api, validate-imports).

## Headline

| group (mean per run) | wall s A | wall s B | turns A | turns B |
| -------------------- | -------- | -------- | ------- | ------- |
| T1-T3                | 61.9     | 64.2     | 19.1    | 19.4    |
| T4                   | 99.1     | 75.3     | 32.0    | 24.6    |
| T5                   | 177.0    | 158.3    | 46.2    | 42.6    |

B is not faster on T1-T3 (where the skills already name what is needed). B is clearly faster on T4 (-24% wall, -23% turns) and modestly on T5 (-11% wall, -8% turns). n = 5 per cell, so a difference under about 1 turn per category is noise.

Two things dominate both configs and are not about API discovery at all:

1. **Blocked Bash calls**: 150 of the 1,213 tool calls (12%, 3 per run) were refused by the permission layer (`--permission-mode acceptEdits` plus an allowlist). They cost about 975 s in total, about 22% of all wall time, equally in A and B.
2. **Verification**: `tsc` + `vitest` + `build` runs are 20-25% of wall time on every task.

API discovery (the part an MCP can attack) is 15-25% of turns and 6-20% of time.

## Method notes

- A **turn** is a tool call. The result's `num_turns` is the number of tool calls plus the final answer turn(s) (for example T1-A-0: 14 calls, `num_turns` 17), so the per-category turns add up to `num_turns`. Turns with no tool call go to "other".
- **Time** is attributed from the stream's own timestamps. Events are walked in order and the gap before each event goes to the category of the tool call the event belongs to: the gap before a `tool_use` is model time spent producing that call (thinking plus writing out its arguments); the gap before its `tool_result` is tool execution. The first gap starts at (last stamp - `duration_ms`), about 2 s, because nothing in the stream says when the session began. Tool calls issued in parallel are attributed in stamp order, so the sum is exact but the split between two parallel calls is approximate. "Seconds in category" therefore includes the model time that led to the call, not only the tool.
- Categories: **discovery** (Read/Grep/Glob/Bash into `node_modules` or the skill files, Skill calls, MCP search/get-api/get-example), **orientation** (the fixture's own files), **writing** (Edit/Write, Bash file writes), **verification** (tsc, vitest, build, lint), **fix** (a write after a failed verification, until the next verification), **blocked** (calls the harness refused, from `permission_denied` events; kept apart because they are neither discovery nor writing), **other**.
- Project `.d.ts` files (for example `types/index.d.ts`) count as orientation. Only `.d.ts` files inside `node_modules` count as discovery.
- Known limitation: a failure is detected from the tool result text (`error TS`, `FAIL`, `AssertionError`, non-zero exit). Debug probes that the agent writes on purpose (`dbg.test.ts` that is meant to fail and print) therefore count as failed verifications. The "episode" count joins consecutive failures until a pass.
- The 50 rows come from two harness invocations (run ids `2026-12-05T21-45-57` and `23-22-29`; one rate-limited T2-A-3 was re-run). The summary is by `task-config-rep`.

## Turns per run, by category (mean, share of the run)

| group       | discovery | orientation | writing    | verification | fix       | blocked   | other     | total |
| ----------- | --------- | ----------- | ---------- | ------------ | --------- | --------- | --------- | ----- |
| T1 A        | 2.6 (14%) | 2.2 (12%)   | 8.4 (45%)  | 1.2 (6%)     | 0.0       | 1.8 (10%) | 2.6 (14%) | 18.8  |
| T1 B        | 2.0 (11%) | 2.4 (14%)   | 8.4 (48%)  | 1.8 (10%)    | 0.0       | 1.6 (9%)  | 1.2 (7%)  | 17.4  |
| T2 A        | 4.4 (23%) | 1.2 (6%)    | 7.2 (38%)  | 1.4 (7%)     | 0.4 (2%)  | 2.4 (13%) | 2.0 (11%) | 19.0  |
| T2 B        | 3.2 (15%) | 1.4 (6%)    | 8.4 (39%)  | 3.0 (14%)    | 0.8 (4%)  | 3.2 (15%) | 1.6 (7%)  | 21.6  |
| T3 A        | 1.6 (8%)  | 3.0 (15%)   | 8.2 (42%)  | 1.6 (8%)     | 1.0 (5%)  | 1.8 (9%)  | 2.2 (11%) | 19.4  |
| T3 B        | 1.6 (8%)  | 5.0 (26%)   | 8.0 (42%)  | 1.8 (9%)     | 0.0       | 1.4 (7%)  | 1.4 (7%)  | 19.2  |
| T4 A        | 8.0 (25%) | 2.0 (6%)    | 11.0 (34%) | 3.4 (11%)    | 0.8 (3%)  | 3.4 (11%) | 3.4 (11%) | 32.0  |
| T4 B        | 6.2 (25%) | 1.6 (7%)    | 11.2 (46%) | 1.8 (7%)     | 0.8 (3%)  | 2.0 (8%)  | 1.0 (4%)  | 24.6  |
| T5 A        | 9.4 (20%) | 1.0 (2%)    | 11.4 (25%) | 7.2 (16%)    | 7.8 (17%) | 6.0 (13%) | 3.4 (7%)  | 46.2  |
| T5 B        | 8.8 (21%) | 1.4 (3%)    | 13.0 (31%) | 6.8 (16%)    | 3.4 (8%)  | 6.4 (15%) | 2.8 (7%)  | 42.6  |
| **T1-T3 A** | 2.9 (15%) | 2.1 (11%)   | 7.9 (42%)  | 1.4 (7%)     | 0.5 (2%)  | 2.0 (10%) | 2.3 (12%) | 19.1  |
| **T1-T3 B** | 2.3 (12%) | 2.9 (15%)   | 8.3 (43%)  | 2.2 (11%)    | 0.3 (1%)  | 2.1 (11%) | 1.4 (7%)  | 19.4  |
| **T4-T5 A** | 8.7 (22%) | 1.5 (4%)    | 11.2 (29%) | 5.3 (14%)    | 4.3 (11%) | 4.7 (12%) | 3.4 (9%)  | 39.1  |
| **T4-T5 B** | 7.5 (22%) | 1.5 (4%)    | 12.1 (36%) | 4.3 (13%)    | 2.1 (6%)  | 4.2 (13%) | 1.9 (6%)  | 33.6  |

## Wall seconds per run, by category (mean, share)

| group       | discovery  | orientation | writing    | verification | fix        | blocked    | other      | total |
| ----------- | ---------- | ----------- | ---------- | ------------ | ---------- | ---------- | ---------- | ----- |
| T1 A        | 3.6 (6%)   | 4.3 (8%)    | 16.4 (29%) | 10.8 (19%)   | 0.0        | 13.5 (24%) | 7.4 (13%)  | 56.1  |
| T1 B        | 3.2 (6%)   | 4.6 (8%)    | 15.9 (29%) | 10.8 (20%)   | 0.0        | 14.6 (26%) | 6.1 (11%)  | 55.2  |
| T2 A        | 10.7 (17%) | 2.5 (4%)    | 14.2 (23%) | 11.0 (18%)   | 0.5 (1%)   | 16.4 (26%) | 6.7 (11%)  | 61.9  |
| T2 B        | 8.1 (11%)  | 3.2 (4%)    | 16.6 (22%) | 17.2 (22%)   | 1.4 (2%)   | 20.5 (27%) | 9.4 (12%)  | 76.3  |
| T3 A        | 3.0 (5%)   | 5.0 (8%)    | 16.6 (28%) | 13.3 (23%)   | 1.1 (2%)   | 12.9 (22%) | 6.9 (12%)  | 58.8  |
| T3 B        | 1.5 (3%)   | 6.3 (12%)   | 16.8 (32%) | 8.8 (17%)    | 0.0        | 12.6 (24%) | 5.7 (11%)  | 51.7  |
| T4 A        | 14.6 (15%) | 2.0 (2%)    | 19.4 (20%) | 24.2 (25%)   | 0.7 (1%)   | 17.1 (18%) | 18.0 (19%) | 95.9  |
| T4 B        | 10.9 (15%) | 2.4 (3%)    | 19.1 (26%) | 15.1 (21%)   | 1.5 (2%)   | 14.8 (21%) | 8.2 (11%)  | 72.1  |
| T5 A        | 34.1 (20%) | 1.2 (1%)    | 23.1 (13%) | 34.8 (20%)   | 24.9 (14%) | 34.2 (20%) | 21.3 (12%) | 173.6 |
| T5 B        | 23.7 (15%) | 5.5 (4%)    | 28.8 (19%) | 30.2 (19%)   | 6.4 (4%)   | 39.9 (26%) | 20.5 (13%) | 155.0 |
| **T1-T3 A** | 5.8 (10%)  | 3.9 (7%)    | 15.7 (27%) | 11.7 (20%)   | 0.5 (1%)   | 14.3 (24%) | 7.0 (12%)  | 58.9  |
| **T1-T3 B** | 4.3 (7%)   | 4.7 (8%)    | 16.4 (27%) | 12.3 (20%)   | 0.5 (1%)   | 15.9 (26%) | 7.1 (12%)  | 61.1  |
| **T4-T5 A** | 24.3 (18%) | 1.6 (1%)    | 21.3 (16%) | 29.5 (22%)   | 12.8 (9%)  | 25.7 (19%) | 19.7 (15%) | 134.8 |
| **T4-T5 B** | 17.3 (15%) | 3.9 (3%)    | 23.9 (21%) | 22.7 (20%)   | 4.0 (3%)   | 27.4 (24%) | 14.4 (13%) | 113.5 |

(The stream span in these tables is a little shorter than `wall_ms`: the 1.0 s (A) or 1.4 s (B) of process start-up and shutdown sits outside the stream.)

## Discovery split, turns (seconds) per run

| group | MCP       | Skill tool | skill file read | node_modules read |
| ----- | --------- | ---------- | --------------- | ----------------- |
| T1 A  | 0         | 1.4 (1.4)  | 0               | 1.2 (2.3)         |
| T1 B  | 1.2 (1.4) | 0          | 0.2 (0.4)       | 0.6 (1.4)         |
| T2 A  | 0         | 1.0 (1.0)  | 0.6 (1.5)       | 2.8 (8.3)         |
| T2 B  | 0.6 (1.1) | 0.4 (1.0)  | 0               | 2.2 (6.0)         |
| T3 A  | 0         | 1.2 (2.0)  | 0.4 (1.0)       | 0                 |
| T3 B  | 1.4 (1.4) | 0.2 (0.1)  | 0               | 0                 |
| T4 A  | 0         | 1.2 (0.3)  | 0.2 (0.4)       | 6.6 (13.8)        |
| T4 B  | 3.0 (3.3) | 0          | 0               | 3.2 (7.6)         |
| T5 A  | 0         | 1.8 (1.2)  | 0.2 (0)         | 7.4 (32.8)        |
| T5 B  | 1.0 (1.3) | 1.0 (0.5)  | 0               | 6.8 (22.0)        |

The MCP calls themselves are cheap: mean tool time 0.1 s for `get-api` and `search` (17 calls each) and 0.0 s for `get-example` (2 calls). Their answers are large, though: `get-api` averages 14.2k characters (21-32k for the multi-spec calls in T2, T4, T5) and `get-example web-charts` is 33.6k. Time is spent by the model reading and writing, not by the server.

## Question 1. In A, what do agents read to learn Forge APIs, and would one MCP call have answered it?

A discovery turns per run: T1 2.6, T2 4.4, T3 1.6, T4 8.0, T5 9.4. The dominant source is `node_modules/@inglorious/**/src/*.js` (the implementation, not the types), then the skills.

| task | what A reads (calls over 5 runs)                                                                                                                                                                          | one MCP call enough?                                                                                                           |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| T1   | skills `web-best-practices` (4), `web` (3); `web/types/test.d.ts` (2) and `store/types/test.d.ts` (2)                                                                                                     | yes for the test helpers: one `get-api @inglorious/web/test`, if it followed the re-export (see Q2)                            |
| T2   | skill `engine` (4); `engine/src/behaviors/controls/kinematic/modern.js` (2), `physics/clamped.js`, `input/controls.js`, `renderer-2d/src/shapes/{text,rectangle}.js`, `renderer-2d/types/shapes/*`        | yes: a single `get-api` with those five specs returned them (21-32k chars in T2-B-0, B-2, B-3)                                 |
| T3   | skill `store` (5)                                                                                                                                                                                         | the skill already answers it                                                                                                   |
| T4   | `charts/types/index.d.ts` (4), `charts/src/realtime/*` (4), `charts/src/decorators/with-realtime.js`, `charts/package.json` (2), skill `forge-best-practices` (4)                                         | the types, yes; the behaviour in `with-realtime.js`, only if the answer carried it (see Q2)                                    |
| T5   | `engine/src/behaviors/physics/*` (4, includes `jumpable.js`), `engine/src` listings (3+), `utils/src/math/vector.js` (2), `utils/src/physics/gravity.js`; skill `engine` (5), `engine-best-practices` (2) | only if the agent knew the module name; nothing in the skills mentions `jumpable`, and `search` cannot find it (see Q2 and Q6) |

## Question 2. In B, after an MCP call, did the agent still read `node_modules`/skills for the same thing?

Yes, often. Of the 21 B runs that made at least one MCP call, 13 still read `node_modules` or a skill afterwards (T1 2/5, T2 2/3, T3 0/4, T4 5/5, T5 4/4). In addition, in 12 of 25 B runs (4 of them never called the MCP) a `node_modules`/skill read came before the first MCP call: the MCP is usually the second or third call, after a first `ls; cat package.json; cat types/index.d.ts` and often alongside a read of the package source.

What was missing or wrong in the answers (inspected from the actual `tool_result` text):

1. **`get-api` does not follow re-exports.** T1-B-4 asked `get-api {"specs":["@inglorious/web/test"]}` and got only
   `export { createMockApi, trigger } from "@inglorious/store/test.js"` / `export { render } from "lit-html"`.
   The next call was `cat node_modules/@inglorious/store/types/test.d.ts`, which holds the real signatures of `trigger` and `createMockApi`. A reads the same file in two T1 runs, so the gap is real, not a quirk of one B agent.
2. **The answer has types, not behaviour.** T4-B-1 received `get-api` for `@inglorious/charts` and `@inglorious/charts/realtime` (23,554 chars, includes `StreamEntity`, `RealtimeHandlers`, `withRealtime`) and the next call was
   `cat src/decorators/with-realtime.js; ls src/realtime; grep -n "StreamEntity" -A25 types/index.d.ts`.
   The source shows what the types do not: `create` initialises `entity.realtime.pending`, `streamPush` while paused pushes to `pending`, `streamPlay` flushes it. A run that skipped this contract failed: T4-A-2 got `TypeError: Cannot read properties of undefined (reading 'push')` at `with-realtime.js:45` because its test called `streamPush` on an entity that `create` had not run on.
3. **Agents re-read exactly what they asked for.** T2-B-2 called `get-api` with `clamped.js` and `modern.js` in its specs, then ran `cat node_modules/@inglorious/engine/src/behaviors/physics/clamped.js; cat .../kinematic/modern.js | head -60`. T2-B-3 did the same for `clamped.js` and `text.js`. The `.d.ts` answer is accurate; the agent wants the implementation (what `clamped` does to the position), which the `.d.ts` does not give. Nothing in the answer says "this is the whole public contract", so the agent verifies.
4. **Search finds nothing for API symbols.** `search "jumpable platform land"` (T5-B-0, scope examples) returned `web-openui-chat` as hit 1; the same query without scope returns a create-app mobile-assets doc. Run against the shipped corpus, `search "jumpable"` returns `No hits for "jumpable" (scope all). Try another word, a symbol name, or list-docs.` The index covers skills, docs, READMEs and examples, not the `.d.ts` export names or their JSDoc ("Jumps on `jump`, falls, and stands on anything in the `platform` collision group"). So for the one task that needs `jumpable`, the 4 B runs that searched all fell back to `ls`/`cat` in `engine/src/behaviors` (T5 B still spends 6.8 `node_modules` turns, against 7.4 in A).
5. **Size.** `get-api` answers of 21-32k characters are a lot to read when the agent wanted 3 declarations; `names` narrows them and 7 of 17 calls used it.

## Question 3. What causes the fix loops, and what could a tool have prevented?

Across 50 runs: A had 10/25 runs with a failed verification and B 9/25. Failure episodes (a run of failed verifications until the next pass), classified by hand from the error text:

| cause                                                            | episodes A | episodes B | where                                                                                                                                                                                                                                                                                                                                                                                        | preventable up front by a tool?                                                                                                                                                |
| ---------------------------------------------------------------- | ---------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| wrong import path/subpath                                        | 0          | 0          | none in 50 runs                                                                                                                                                                                                                                                                                                                                                                              | n/a: nothing for validate-imports to catch                                                                                                                                     |
| non-existent export                                              | 0          | 0          | none                                                                                                                                                                                                                                                                                                                                                                                         | n/a                                                                                                                                                                            |
| wrong event/handler name                                         | 1          | 0          | T4-A-4: `TS2345 '#${string}:streamPause' is not assignable to EventType<...AppEvents...>`                                                                                                                                                                                                                                                                                                    | yes: a typing recipe for the project's `AppEvents`                                                                                                                             |
| own `types/*.d.ts` vs the library's handler types                | 1          | 3          | T4-A-2, T4-B-0: `Target signature provides too few arguments. Expected 3 or more, but got 1` on `withRealtime(Chart)`; T4-B-3: `Property 'id' is missing ... LiveLineEntity`, `Parameter 'api' implicitly has an 'any' type`; T5-B-3 `HeroType`                                                                                                                                              | yes: the fix was `Omit<ChartType, keyof RealtimeHandlers> & RealtimeHandlers` (T4-A-2, T4-B-0), which `get-api` could print as the "how to declare this in your `types/`" line |
| strict TS in the agent's own test code                           | 4          | 3          | T5 mostly: `TS2532 Object is possibly 'undefined'`, `TS2488 Type 'Vector3                                                                                                                                                                                                                                                                                                                    | undefined' must have a [Symbol.iterator](<>)`from`entity.position[0]`with`noUncheckedIndexedAccess`                                                                            | partly: a snippet for reading an entity's position in a test |
| engine behaviour misunderstood (test failure after `tsc` passes) | 6          | 5          | T5 (and T2-A-1, T2-B-3): hero falls through the floor; 8 of 10 T5 runs wrote a throw-away `dbg.test.ts` (8-12 calls each); all 10 ended up with `v(x, y, 0)` instead of `v(x, y)` for sizes and positions (`TS2322 Vector<[number, number]> is not assignable to type 'Vector3'` in T5-B-1; silent fall-through at runtime in T5-A-0, whose probe printed the hero at `y = -42` then `-915`) | yes, if the tool says it: 3-component vectors, `collisions: { platform: { shape: "rectangle" } }`, `jumpable()` needs `maxJumps`, `landings` count on `land`                   |
| wrong API shape (other TS)                                       | 2          | 2          | T3 `readonly []` not assignable to `Todo[]`; T2-B-4 `Type 'number' is not assignable to type '0'`                                                                                                                                                                                                                                                                                            | partly                                                                                                                                                                         |
| lint rule                                                        | 0          | 1          | T5-B-0 `no-console`                                                                                                                                                                                                                                                                                                                                                                          | no                                                                                                                                                                             |
| version mismatch between corpus and installed package            | 0          | 0          | see below                                                                                                                                                                                                                                                                                                                                                                                    | n/a                                                                                                                                                                            |

Fix edits in T4-T5: A 43 over 11 episodes, B 21 over 12 episodes. T5 is where the loop lives (A 3.4 fix loops and 7.8 fix turns per run, B 1.8 and 3.4; the debug-probe calls come on top and are counted in verification and blocked).

**Corpus versus installed versions.** The fixtures install what `create-app 1.34.2` and `create-game 1.6.3` ask for; the corpus snapshot (`69916e2`, also the one inside `inglorious-mcp@0.1.1`) records different versions for three game packages:

| package                   | corpus  | installed in fixture |
| ------------------------- | ------- | -------------------- |
| `@inglorious/web`         | 6.34.0  | 6.34.0               |
| `@inglorious/store`       | 12.9.6  | 12.9.6               |
| `@inglorious/charts`      | 12.2.8  | 12.2.8               |
| `@inglorious/engine`      | 24.15.0 | 24.17.0              |
| `@inglorious/renderer-2d` | 22.5.0  | 22.7.0               |
| `@inglorious/utils`       | 5.11.0  | 5.13.0               |

I compared the corpus declarations with the installed `types/*.d.ts` (ignoring `import` lines, which the corpus inlines) for the modules the agents used: `engine/behaviors/physics/jumpable.js`, `clamped.js`, `controls/kinematic/modern.js`, `engine/test.js`, `renderer-2d/shapes/{text,rectangle}.js`, `utils/math/vector.js`. All are identical. So no MCP answer in these runs described an API that conflicts with the installed package, and none of the 28 failure episodes traces to version drift. The drift that exists is elsewhere: engine 24.17.0 ships `ai/movement/dynamic/{alignment,avoid-walls,cohesion,separation,steering}.js` and `behaviors/film.js` that the corpus does not know (and 18 of the 74 engine declarations I could compare differ, starting with `ai/movement`), renderer-2d ships `film.js`, `text-grid.js`, `test/canvas.js`, utils ships `data-structures/text-grid.js` and `algorithms/utility.js`. `validate-imports` and `get-api` would call those "unknown subpath" even though they exist locally. That is a latent risk, not a cost seen here. (The `get-api` output does print the corpus commit but not the version it describes, so the agent cannot tell.)

## Question 4. Why was `validate-imports` never called?

0 calls in 25 B runs. What the agent sees: the server instructions (slim) say "Call validate-imports once, on the final file, to catch invented packages, subpaths and exports", and the tool description says "Call once on the file you'll keep, not on every draft." Reasons it did not pay off, from the streams:

- **The agents verified anyway, and `tsc` is stricter.** 22 of 25 B runs ran `tsc`/tests/build at least once (mean 2.7 verification calls per run), and in the 3 that did not, the hidden check still passed. A mistyped import or export becomes `TS2307`/`TS2305` in the first `pnpm typecheck`, which the agent runs for free in a command it needs anyway (`pnpm typecheck 2>&1 | tail; pnpm test | tail; pnpm build | tail`, one call).
- **There was nothing for it to find.** Zero of the 28 failure episodes were an import path or export problem. In 50 runs the agent never invented a package, a subpath or an export.
- **Its input is expensive.** The tool takes `code` (the whole source) as an argument, so the agent has to re-emit each file it wrote, one call per file (T4 writes 7-12 files, T5 9-10). The agent has just written those files with Write, and re-typing them costs output tokens and seconds for each file; running `tsc` costs one call.
- **It has a false-positive trap for TypeScript.** `bench/README.md` records that the validator reports valid `import type { GameConfig } from "@inglorious/engine"` lines as errors (the bench strips type-only imports before calling it). TypeScript projects are mostly type imports.
- **It runs after the work, not before.** Agents verify when they finish writing, in the same step as tests, and the instruction places `validate-imports` at that same point, where the compiler already competes with it.

## Question 5. What fraction of wall time is MCP server startup and tool listing in B?

Small. `wall_ms - duration_ms` (process start and shutdown outside the session) is 1.41 s on average in B (1.28-1.56 s) against 0.98 s in A (0.85-1.15 s). The difference, 0.43 s per run, matches `startup_timing.phases.mcp_prewait_ms` in the init event (about 400-430 ms in B, 2 ms in A; `mcp_connect_ms` is 3 ms in both). That is 0.5% of the mean B wall time (85 s): 0.7% on T1-T3 and 0.4% on T4-T5. Each MCP call takes 0.0-0.2 s on the server side. There is no separate timestamp for listing the tools; their cost shows up as extra cache-creation tokens (B +355 on T1-T3 and +1,656 on T4-T5, about 1-3% of the cache tokens). So start-up is not why B is slower on T1-T3.

## Question 6. Opportunities, ranked by estimated turns saved on T4/T5

| #   | change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | evidence                                                                                                                                                                                                                                                                                                                                 | est. saving per run                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | **Behaviour notes and gotchas in `get-api` and `search`** (new field, one or two lines per module: "positions and sizes are `Vector3`, `v(x, y, 0)`"; "`jumpable` needs a `platform` collision group and counts `maxJumps`"; "`withRealtime`: `create` must run first, it initialises `realtime.pending`"; "declare as `Omit<ChartType, keyof RealtimeHandlers> & RealtimeHandlers`"). Could be generated from the JSDoc plus a hand-written list per module.                                                                   | T5: 8 of 10 runs wrote a debug probe test (8-12 calls); all 10 contain `v(x, y, 0)` edits; T5 fix turns A 7.8, B 3.4. T4: 2 of 5 B runs and 2 of 5 A runs had a `types/` declaration or event-type episode, plus the `streamPush` crash                                                                                                  | T5: 4-6 turns and 25-35 s. T4: 1-2 turns and 5-10 s                                                             |
| 2   | **Stop the blocked Bash calls** (instruction line in the server text: "write files with the file-write tool; heredocs, `sed -i` and piped `grep`/`head` can be refused", or loosen the bench allowlist). Not an MCP-tool change, but the largest single loss and it affects B only if the instructions say so.                                                                                                                                                                                                                  | 150 blocked calls, 3 per run, about 975 s (22% of the 4,440 s total wall). 70 are heredoc writes (`Contains brace with quote character (expansion obfuscation)`), each about 11 s of the model writing a whole file that is then written again with Write; 29 are `sed -i`, 25 piped `grep`/`head`, the rest `cd` or variable expansions | T4: 2 turns and 15 s. T5: 5-6 turns and 30-40 s. (Same in A, so it does not change A versus B unless B is told) |
| 3   | **Index API symbols in `search`** (every export name and its JSDoc first sentence from the `.d.ts` files, returning `module path + signature`, optionally the `get-api` text for the top hit).                                                                                                                                                                                                                                                                                                                                  | `search "jumpable"` returns `No hits`; T5-B runs used 6.8 `node_modules` turns (22 s) after searching; the skills never mention `jumpable`                                                                                                                                                                                               | T5: 4-5 turns and 15-18 s. T4: 0-1 (the charts hits were found). T2: about 1                                    |
| 4   | **Make `get-api` complete enough that nobody re-reads the source**: follow `export ... from` into other packages (the `web/test` stub), add a short "behaviour" excerpt for decorators (the body of `withRealtime`, `jumpable`, `clamped` trimmed to the handlers), print the installed-vs-corpus version, and say so in the instructions: "answer is the full public contract; do not read node_modules". Also put the call before the first `cat` of the dependency (12 of 25 B runs read first, 4 of those never called it). | 13 of 21 B runs read `node_modules` after an MCP call: T4 B 5/5 (3.2 turns, 7.6 s), T5 B 4/4 (6.8 turns, 22 s), T2 B 2/3, T1-B-4 `store/types/test.d.ts`                                                                                                                                                                                 | T4: about 2 turns and 6 s. T5: about 2 turns and 7 s. T1: about 1                                               |
| 5   | **Typing recipe in `get-api`/`get-example` for a TS app or game**: for a type that is built with a decorator or a factory, print the line to add to the project's `types/index.d.ts` (`AppEntity`, `AppState`, `AppEvents`, `EventsOf<...>`), or a `get-example` of a minimal TS project with the same shape. Overlaps with 1.                                                                                                                                                                                                  | T4: `Target signature provides too few arguments` (T4-A-2, T4-B-0), `Property 'id' is missing` and `'api' implicitly has an 'any' type` (T4-B-3), `EventType` (T4-A-4); T5 `HeroType` (T5-B-3)                                                                                                                                           | T4: 1-2 turns and 8-15 s (each such episode costs one extra verification round plus the edits)                  |

What not to spend time on: `validate-imports` (change nothing, or let it take a file path and stop it flagging `import type`; it would save zero turns today because no run had an import error), and the 0.43 s start-up.

Note on expectations: even all five together do not reach zero, because the floor in this benchmark is writing (8-13 turns), verification (about 20% of time) and the blocked calls. A realistic target is about 4-5 fewer turns and 25-35 s on T4 combined with T5, per run, plus whatever the blocked calls give back.
