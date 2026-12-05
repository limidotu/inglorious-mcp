# Skills vs. skills + slim MCP: results

Question: does adding `inglorious-mcp` in slim mode make a coding agent faster or cheaper than Forge's Agent Skills alone, without hurting correctness? Method in [README.md](README.md); raw streams in `results/full/streams/`, one row per run in `results/full/results.jsonl`.

## Summary

- **Correctness: no difference.** All 50 runs (5 per task per config) passed all three hidden checks (build, validate-imports, behavior spec).
- **Speed, tokens, cost: no reliable difference.** Medians for B are mostly a little lower than A (mean of per-task median changes: wall -7%, total tokens -5%, API-price estimate -4%, turns -14%), but the per-task changes run from -26% to +6% in both directions, and the ranges of A and B overlap on every task. With 5 runs per cell, treat this as "not distinguishable from noise", not as a win. The largest gaps are on the two tasks beyond the skills' coverage in wall time (T4 -16%, T5 -13%) and turns (T4 -25%); the T1-T3 class is flat (wall -2%, tokens -7%, cost -3%).
- **MCP usage was light.** Config B called MCP tools in 21 of 25 runs, 36 calls in total (17 `search`, 17 `get-api`, 2 `get-example`, 0 `validate-imports`), typically 1-2 per run.
- **B read the skills less.** The agent invoked the `Skill` tool in all 25 config-A runs, but in only 8 of 25 config-B runs (T1 0/5, T4 0/5, T3 1/5, T2 2/5, T5 5/5), where it used `search` and `get-api` instead. So B is not "skills plus MCP" in behavior; it often swaps one for the other.

## Setup

- Model `claude-sonnet-5-5`, Claude Code 2.1.335, `claude -p`, `--setting-sources project`, `--strict-mcp-config`, the same tool allowlist in both configs, 80 turns and 15 minutes per run. Same prompt, same fixture, fresh copy per run, dependencies installed before the clock.
- A: empty MCP config. B: `inglorious-mcp --slim` from this repo's checkout (`--mcp local`), source commit `eee8438` (recorded in `results/full/run-info-part1.json` and `run-info.json`). `src/` and `data/` did not change during the run; the resume only touched `bench/`.json` (`c6dd631`'s `src/`and`data/`, unchanged for the whole run; later commits only touched `bench/` and a test).
- Ordering: sequential, configs interleaved per task, first config alternating per repetition.
- Tasks: T1-T3 are skills-covered (todo list, ship + score, RTK migration); T4-T5 go beyond the skills (live `@inglorious/charts` chart with the realtime decorator; platformer with the engine's `jumpable` and `modernVelocity`). See README for why they were chosen.
- Fixtures: create-app 1.34.2 and create-game 1.6.3 (published versions, see `fixtures.json`).

## Results

The "API-price estimate ($)" column is Claude Code's `total_cost_usd`: what the run would cost at API prices. The runs used a Claude Pro subscription, so nothing was billed per run.

Cells are median (min-max) over 5 runs.

| task | config | n   | pass | wall (s)            | total tokens                  | output tokens          | API-price estimate ($) | turns      | tool calls | MCP calls |
| ---- | ------ | --- | ---- | ------------------- | ----------------------------- | ---------------------- | ---------------------- | ---------- | ---------- | --------- |
| T1   | A      | 5   | 5/5  | 54.6 (50.7-78.6)    | 202,643 (171,536-361,613)     | 7,722 (6,711-9,291)    | 0.202 (0.166-0.242)    | 18 (17-22) | 16 (14-20) | 0 (0-0)   |
| T1   | B      | 5   | 5/5  | 56.2 (51.2-68.4)    | 192,741 (171,697-252,902)     | 7,830 (7,368-8,748)    | 0.174 (0.170-0.194)    | 16 (15-20) | 15 (14-19) | 1 (1-2)   |
| T2   | A      | 5   | 5/5  | 61.5 (52.6-79.9)    | 332,380 (197,504-416,246)     | 8,273 (7,052-9,759)    | 0.243 (0.203-0.268)    | 21 (15-22) | 19 (13-20) | 0 (0-0)   |
| T2   | B      | 5   | 5/5  | 57.4 (51.7-152.4)   | 261,998 (238,098-1,069,452)   | 7,563 (7,147-16,740)   | 0.250 (0.211-0.454)    | 16 (14-38) | 14 (13-37) | 1 (0-1)   |
| T3   | A      | 5   | 5/5  | 56.9 (55.7-76.2)    | 223,854 (195,789-280,583)     | 7,787 (7,432-8,718)    | 0.197 (0.193-0.212)    | 20 (16-21) | 18 (14-19) | 0 (0-0)   |
| T3   | B      | 5   | 5/5  | 56.4 (37.4-65.8)    | 237,679 (112,406-282,121)     | 7,886 (5,327-8,967)    | 0.200 (0.152-0.223)    | 19 (15-24) | 18 (14-23) | 2 (0-2)   |
| T4   | A      | 5   | 5/5  | 97.3 (88.7-110.7)   | 455,353 (383,703-875,224)     | 10,353 (9,649-12,447)  | 0.298 (0.276-0.365)    | 32 (26-41) | 30 (23-39) | 0 (0-0)   |
| T4   | B      | 5   | 5/5  | 81.9 (56.2-96.6)    | 447,148 (355,590-534,582)     | 9,279 (7,478-11,524)   | 0.297 (0.241-0.352)    | 24 (20-31) | 23 (19-30) | 2 (2-6)   |
| T5   | A      | 5   | 5/5  | 184.4 (118.1-217.6) | 1,242,315 (727,534-1,537,116) | 20,408 (14,056-25,184) | 0.586 (0.381-0.639)    | 46 (31-61) | 43 (29-57) | 0 (0-0)   |
| T5   | B      | 5   | 5/5  | 159.8 (133.6-179.7) | 1,231,902 (748,366-1,400,490) | 18,339 (16,905-20,857) | 0.517 (0.452-0.618)    | 44 (30-50) | 42 (28-48) | 1 (0-2)   |

B vs A, change in median (negative = B is cheaper or faster)

| task          | pass A | pass B | wall (s) | total tokens | output tokens | API-price estimate ($) | turns | tool calls | MCP calls |
| ------------- | ------ | ------ | -------- | ------------ | ------------- | ---------------------- | ----- | ---------- | --------- |
| T1            | 5/5    | 5/5    | +3%      | -5%          | +1%           | -14%                   | -11%  | -6%        | n/a       |
| T2            | 5/5    | 5/5    | -7%      | -21%         | -9%           | +3%                    | -24%  | -26%       | n/a       |
| T3            | 5/5    | 5/5    | -1%      | +6%          | +1%           | +2%                    | -5%   | 0%         | n/a       |
| T4            | 5/5    | 5/5    | -16%     | -2%          | -10%          | -0%                    | -25%  | -23%       | n/a       |
| T5            | 5/5    | 5/5    | -13%     | -1%          | -10%          | -12%                   | -4%   | -2%        | n/a       |
| mean of tasks |        |        | -7%      | -5%          | -5%           | -4%                    | -14%  | -12%       | n/a       |

By class: mean of the per-task median changes, B vs A

| class                     | wall (s) | total tokens | output tokens | API-price estimate ($) | turns | tool calls | MCP calls |
| ------------------------- | -------- | ------------ | ------------- | ---------------------- | ----- | ---------- | --------- |
| skills-covered (T1-T3)    | -2%      | -7%          | -2%           | -3%                    | -13%  | -11%       | n/a       |
| beyond the skills (T4-T5) | -15%     | -1%          | -10%          | -6%                    | -15%  | -13%       | n/a       |

Config B called MCP tools in 21/25 runs (36 calls).

Totals: 50 runs, 74 minutes of agent wall time, API-price estimate $14.94 for the full set (about $0.30 a run).

## Caveats

- **n = 5 per cell.** Min-max ranges overlap everywhere. No significance test was run, and none of the B-vs-A differences should be read as established.
- **Local build.** B used this checkout of the server, not the published 0.1.1, because 0.1.1 has a validate-imports bug with type-only imports (fixed here). A published 0.1.2 may behave differently.
- **Subscription, not API.** All runs were on a Claude Pro subscription. The cost column is an estimate at API prices. Latency under a subscription may differ from the API.
- **One model.** Sonnet 5.5 only; stronger or weaker models may use the tools differently.
- **Session startup.** B starts an MCP server process per run; its startup time is inside wall time (not measured separately). Runs are short (1-3 minutes), so fixed costs weigh more than they would on long tasks.
- **Tool use is a choice.** The agent was free to use the MCP or not. B did not call `validate-imports` at all, so the checker half of the MCP was unused; the effect measured is mostly "search and get-api instead of reading skills".
- **Skills visible in both configs.** User-level skills and plugins also appear in `init.skills` (31 entries: the 7 project skills plus the account-level ones), in both configs; this is symmetric. User-level CLAUDE.md or memory may also load; also symmetric.
- **Tasks are ours.** Hidden checks test behavior we chose; T5 requires a specific API subtlety (the velocity-only `modernVelocity`; `modernControls` moves the hero at twice the speed with `jumpable`). Task authors know the corpus.
- **Harness events.** The 5-hour usage limit was hit once (run T2-A-3); that run is recorded in `results/full/harness-errors.jsonl` and was re-run after the reset, never counted as a task result. During T4/T5 smoke testing, one T5 check asserted text that the prompt never specified; it was removed and the smoke run re-scored (smoke results are in `results/smoke`, the earlier pilot in `results/pilot`, neither in the table above).
