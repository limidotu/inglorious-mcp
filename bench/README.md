# Skills vs. skills + MCP benchmark

Question: does adding `inglorious-mcp` (slim mode) make a coding agent faster or cheaper than Inglorious Forge's Agent Skills alone, on repeated runs, without hurting correctness?

## Method

Two configs, same prompt, same model (`claude-sonnet-5-5`), same tools, same fixture:

- **A, skills only.** `--strict-mcp-config` with an empty MCP config.
- **B, skills + slim MCP.** `--strict-mcp-config` with `node <bench-tools>/node_modules/inglorious-mcp/src/cli.js --slim`. The package (0.1.1) is installed from npm into a tools folder, so server startup is not "download time" (it is still part of the session, as it is for a real user).

Everything else is identical: `claude -p --output-format stream-json --verbose --setting-sources project --permission-mode acceptEdits --max-turns 80`, built-in tools limited to `Read,Edit,Write,Glob,Grep,Bash,Skill`, an `--allowedTools` allowlist (`Bash(pnpm *)`, `Bash(node *)`, `Bash(npx *)`, `Bash(ls *)`, `mcp__inglorious__*`, plus the file tools). No `--dangerously-skip-permissions`, no bypassPermissions. A run is killed after 15 minutes.

The prompts never mention MCP, skills or docs. Each states the file, type and entity names a hidden check targets.

### Tasks

| id  | fixture                     | task                                                                                                                                        |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | app (`create-app`, ts, jsx) | Todo list: add, toggle, filter all/active/done, with `@inglorious/web` and the store.                                                       |
| T2  | game (`create-game`, ts)    | A `Ship` moved by the arrow keys at 200 units/s, clamped to an 800x600 area, plus a `Tally` score counter, in a new `src/arcade.ts` config. |
| T3  | app + `@reduxjs/toolkit`    | Port a provided Redux Toolkit counter + todos slice (`src/legacy/slice.ts`) to Forge store types with identical behavior.                   |

T4 and T5 go beyond the skills (T4: a live `@inglorious/charts` chart with the realtime decorator, T5: a platformer with the engine's `jumpable` and `modernVelocity`).

**T6 and T7 are held out.** They were written on 2026-12-05, before any of the MCP improvements that followed the full run, and have never been run (not through `claude`, not as a pilot, and no MCP output was looked at while writing them). They exist as an unbiased test of those improvements, so do not tune the MCP to them and do not edit them after seeing a result. `setup.mjs` adds `@inglorious/ui` to the app fixture for T6.

| id  | fixture                                | task                                                                                                                                                                                                                                                  |
| --- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T6  | app + `@inglorious/ui` (9.22.2)        | A stock table: a `StockGrid` on the ui data grid (paging, sorting, a category filter, restock as unsaved cell edits), a ui `Combobox` that drives its filter through the combobox's change event, and the ui stylesheets. No skill covers `@inglorious/ui`. |
| T7  | game                                   | An animation scene: a `Beacon` updating 5 times a second with `atFps`, a `Walker` animated with `Sprite.play` (a ticker), and a `Strides` counter driven by the `spriteAnimationEnd` event. These APIs appear in the engine's `.d.ts` files only. |

### Hidden checks

Run after the agent finishes; the agent never sees them (the spec is copied into the run directory only afterwards, then deleted):

1. **build**: typecheck (`tsc -p tsconfig.app.json` for the app, `pnpm typecheck` for the game) and `pnpm build`.
2. **imports**: `validateImportsText` (the MCP's own validator, called from node) finds 0 errors in the files the agent changed. Type-only imports are stripped first: the validator checks runtime exports and reports valid `import type` lines (for example `GameConfig` from `@inglorious/engine`) as errors.
3. **behavior**: `tasks/<id>/check/hidden.test.ts` (vitest) drives the store / engine and asserts behavior.

A run passes only if all three pass. `tasks/<id>/reference/` holds a reference solution (never copied into run dirs). `node bench/verify-checks.mjs` proves every check fails on the untouched fixture and passes on the reference.

### Metrics

From the stream-json `result` event: `duration_ms`, `duration_api_ms`, `num_turns`, `total_cost_usd`, `usage` (input, cache creation, cache read, output tokens). Our own wall clock around the process, tool calls by name (so MCP usage is countable), and skill evidence (`init.skills`, `Skill` calls, reads of `.claude/skills`). Raw stream per run in `streams/*.jsonl`, one summary row per run in `results.jsonl`.

### Ordering

Sequential. Configs are interleaved per task (T1-A, T1-B, T2-A, ...) and the first config alternates every repetition, so API latency drift cancels out. Each run gets a fresh copy of the fixture with dependencies installed (`pnpm install --offline`) before the clock starts.

## Fixtures and where the skills live

`create-app`/`create-game` with `--skills` write the skills to `.agents/skills/<name>/SKILL.md` and symlink them into `.claude/skills/` (absolute symlinks, which break when the project is copied). `setup.mjs` replaces the links with real copies of the same folders, in both fixtures, so Claude Code loads them from `.claude/skills/` in both configs. `fixtures.json` records the create-package and library versions.

Known fixture patch: published `@inglorious/create-game@1.6.3` imports `@inglorious/renderer-2d/text.js`, which the published renderer-2d (22.7.0) does not have (it is `shapes/text.js`). Unpatched, the pristine template fails its own tests and typecheck. `setup.mjs` fixes the import in two files.

## Running

```
export BENCH_ROOT=<dir outside the repo>
node bench/setup.mjs               # once: installs inglorious-mcp, scaffolds fixtures
node bench/verify-checks.mjs       # optional: prove the checks
CLAUDE_BIN=<path to claude> node bench/run.mjs --reps 1 --tasks T1,T2,T3 --out bench/results/pilot
node bench/summarize.mjs bench/results/pilot
```

`claude` must be logged in (or have an API key in the environment). Run directories are `<BENCH_ROOT>/bench-runs/<run-id>/<task>-<config>-<rep>/`.

## Caveats

- `--setting-sources project` keeps user settings out, but user-level `CLAUDE.md`/memory may still load. It is the same in both configs.
- The corpus the MCP serves is a snapshot of a newer Forge than some npm packages (see the `text.js` note); the benchmark measures that as shipped.
- Small `--reps` give wide ranges; read medians with the min-max, not as significance tests.

## Pilot (reps 1)

`bench/results/pilot/` holds the pilot: 6 runs, config B using the local build (`--mcp local`, repo commit c6dd631, which fixes validate-imports for type-only imports; npm 0.1.1 still has that bug). The commit is recorded in `run-info.json`. `--mcp npm` (default) uses the published package from the tools folder, for the full run once 0.1.2 is out. A rate-limit, usage-limit or auth error in the stream is recorded as `harness_error` and stops the batch.
