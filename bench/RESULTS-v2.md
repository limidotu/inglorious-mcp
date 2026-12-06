# Skills vs. skills + slim MCP: results, v2 (seven tasks, harness v2)

Question: does adding `inglorious-mcp` in slim mode make a coding agent faster or cheaper than Forge's Agent Skills alone, without hurting correctness? Method in [README.md](README.md); first round in [RESULTS.md](RESULTS.md) (harness v1, T1-T5). Raw streams in `results/full-v2/streams/`, one row per run in `results/full-v2/results.jsonl`.

## Summary

- **Correctness: B was never worse.** 69 of 70 runs passed all three hidden checks (build, validate-imports, behavior spec). The one failure is T6, config A, rep 2: the agent built the category picker so that the Combobox did not hold the selected value and did not filter the grid (behavior check failed, build and imports passed). B passed 35/35.
- **Speed, tokens, API-price estimate: it depends on the class, and the classes disagree.** Mean of per-task median changes, B vs A:

  | class                                           | wall | turns | API-price estimate |
  | ----------------------------------------------- | ---- | ----- | ------------------ |
  | T1-T3, skills-covered                           | +11% | -5%   | +4%                |
  | T4-T5, beyond the skills (seen while designing) | +21% | +6%   | +24%               |
  | T6-T7, held out (unseen)                        | -26% | -20%  | -19%               |

  B was clearly faster and cheaper on the held-out tasks (T6: wall -23%, estimate -18%; T7: -28% and -20%; the A and B ranges barely overlap on both). B was slower and dearer on T5 (+42% wall, +35% estimate, with a very wide B range of 83-273 s) and on T2 (+23% wall, +29% estimate), and flat elsewhere. The held-out result does not agree with the T4-T5 result, so this round does not support one statement such as "B wins beyond the skills". With 5 runs per cell and gaps this uneven, T5 and T2 are plausibly noise, and T6 and T7 are the two cells where B's advantage is large relative to the spread.

- **Config A also changed between rounds.** A's T5 median fell from 184 s (v1) to 132 s (v2), and B's rose from 160 s to 187 s. A-versus-B comparisons are valid within a round only; the size of the A shift is a rough measure of how much of these deltas is run-to-run variation.
- **MCP usage was moderate.** B called MCP tools in 27 of 35 runs, 59 calls: 19 `search`, 30 `get-api`, 10 `get-example`, 0 `validate-imports`. By class: T1-T3 13 calls in 10/15 runs, T4-T5 20 calls in 8/10 runs, T6-T7 26 calls in 9/10 runs.
- **Where the held-out gain came from.** In T6-T7, B's runs spent fewer turns on reading `node_modules` (about 5.2 per run vs 8.1 for A), fewer on verification and fix loops, and fewer overall (27.9 vs 35.4 turns per run). That is consistent with the MCP examples and signatures replacing source reading, but this analysis is observational, not a controlled ablation.

## Setup

- Model `claude-sonnet-5-5`, Claude Code 2.1.335, `claude -p`, `--setting-sources project`, `--strict-mcp-config`, `--permission-mode acceptEdits`, the same allowlist in both configs, 80 turns and 15 minutes per run. Same prompt, same fixture, fresh copy per run, dependencies installed before the clock.
- A: empty MCP config. B: `inglorious-mcp --slim` from this repo's checkout (`--mcp local`), HEAD `f9ec3b8` (`dirty: false`, in `results/full-v2/run-info.json`); `src/` and `data/` are unchanged since `6718512` and did not change during the run. In B, the server's working directory is the run's project, and `get-api` output shows "(installed)" versions.
- Ordering: sequential, configs interleaved per task, first config alternating per repetition. 5 reps, T1-T7, both configs: 70 runs, 114 minutes of agent wall time.
- Classes: T1-T3 skills-covered (todo list, ship + score, RTK migration); T4-T5 beyond the skills, seen while designing the harness (live `@inglorious/charts` chart; platformer with `jumpable` and `modernVelocity`); T6-T7 held out, written before any result existed and not edited afterwards (T6: stock grid on `@inglorious/ui` data grid + Combobox; T7: `atFps` beacon, `Sprite.play` walker, `spriteAnimationEnd` counter). No check or spec was changed in this round.
- Fixtures: create-app 1.34.2 (+ `@reduxjs/toolkit`, `@inglorious/charts` 12.2.8, `@inglorious/ui` 9.22.2) and create-game 1.6.3 (see `fixtures.json`).

### Harness v2 (what changed from v1)

Harness v1 blocked common shell file-writing patterns, which cost both configs turns. v2 allows `cat`, `tee`, `printf`, `echo`, `sed`, `cp`, `mv`, `touch`, `rm`, `mkdir`, `grep`, `head`, `tail`, `wc`, `sort`, `find`, `diff`, `ls`, `cd`, `python` in addition to `pnpm`, `node`, `npx`, applied identically to A and B; no `bypassPermissions`. The allowlist is not a sandbox. The harness version and the allowlist are recorded in `run-info.json`. Because the harness changed, **only A-vs-B within a version is apples to apples**; v1 and v2 numbers are not directly comparable, for A or B.

Blocked calls dropped but did not vanish: 187 denials over 70 runs (A 99, B 88, 2.7 per run). Almost all come from Claude Code's built-in safety checks, which an allowlist cannot lift: heredoc writes containing a brace and a quote ("expansion obfuscation", 84 calls, about 1,066 s of tool-loop time summed over runs), multiple-operation commands needing approval (`sed -i`, pipes to `grep`/`head`, 79 calls), variable checks and paths outside the working directory. They hit both configs about equally.

## Results

The "API-price estimate ($)" column is Claude Code's `total_cost_usd`: what the run would cost at API prices. The runs used a Claude Pro subscription, so nothing was billed per run.

Cells are median (min-max) over 5 runs.

| task | config | n   | pass | wall (s)            | total tokens                  | output tokens          | API-price estimate ($) | turns      | tool calls | MCP calls |
| ---- | ------ | --- | ---- | ------------------- | ----------------------------- | ---------------------- | ---------------------- | ---------- | ---------- | --------- |
| T1   | A      | 5   | 5/5  | 55.5 (53.0-77.5)    | 189,939 (147,752-291,256)     | 7,762 (6,897-9,538)    | 0.201 (0.157-0.219)    | 18 (11-22) | 16 (9-20)  | 0 (0-0)   |
| T1   | B      | 5   | 5/5  | 57.6 (49.6-69.6)    | 157,712 (150,998-244,450)     | 7,954 (7,646-8,504)    | 0.175 (0.163-0.196)    | 15 (13-18) | 14 (12-17) | 1 (0-1)   |
| T2   | A      | 5   | 5/5  | 59.8 (56.0-69.3)    | 248,186 (219,351-353,245)     | 8,090 (7,033-8,546)    | 0.236 (0.204-0.241)    | 19 (17-21) | 16 (15-19) | 0 (0-0)   |
| T2   | B      | 5   | 5/5  | 73.5 (60.0-77.9)    | 391,422 (232,005-422,228)     | 8,765 (7,502-9,711)    | 0.303 (0.200-0.321)    | 18 (15-18) | 17 (14-17) | 1 (0-2)   |
| T3   | A      | 5   | 5/5  | 54.9 (52.3-69.6)    | 199,510 (188,861-306,809)     | 8,323 (7,091-8,532)    | 0.195 (0.191-0.211)    | 18 (17-20) | 16 (14-18) | 0 (0-0)   |
| T3   | B      | 5   | 5/5  | 58.9 (49.3-67.1)    | 230,104 (158,318-270,498)     | 7,978 (6,829-9,284)    | 0.190 (0.162-0.211)    | 19 (16-23) | 17 (14-22) | 1 (0-2)   |
| T4   | A      | 5   | 5/5  | 86.2 (65.9-108.1)   | 448,715 (327,409-617,410)     | 9,142 (7,524-10,849)   | 0.279 (0.245-0.354)    | 28 (26-33) | 26 (23-30) | 0 (0-0)   |
| T4   | B      | 5   | 5/5  | 86.5 (74.5-96.6)    | 537,886 (411,727-808,899)     | 9,228 (8,037-9,887)    | 0.313 (0.274-0.370)    | 25 (24-32) | 24 (23-31) | 3 (2-4)   |
| T5   | A      | 5   | 5/5  | 131.5 (129.4-203.6) | 822,171 (624,484-1,546,774)   | 16,038 (13,888-21,939) | 0.415 (0.401-0.601)    | 34 (30-52) | 32 (27-50) | 0 (0-0)   |
| T5   | B      | 5   | 5/5  | 186.5 (82.6-272.7)  | 1,338,232 (470,690-1,994,527) | 19,377 (10,344-28,900) | 0.560 (0.300-0.772)    | 42 (23-69) | 40 (21-67) | 1 (0-3)   |
| T6   | A      | 5   | 4/5  | 136.5 (118.8-252.6) | 1,072,825 (888,329-1,514,125) | 14,914 (13,797-16,957) | 0.505 (0.450-0.573)    | 33 (30-44) | 31 (28-42) | 0 (0-0)   |
| T6   | B      | 5   | 5/5  | 104.6 (87.4-114.2)  | 750,960 (622,095-1,065,136)   | 12,516 (10,925-16,675) | 0.415 (0.372-0.516)    | 28 (20-36) | 26 (19-34) | 3 (3-5)   |
| T7   | A      | 5   | 5/5  | 129.6 (124.0-171.4) | 789,476 (690,048-1,172,084)   | 14,192 (12,497-14,795) | 0.395 (0.363-0.447)    | 35 (31-40) | 33 (29-38) | 0 (0-0)   |
| T7   | B      | 5   | 5/5  | 92.9 (69.4-148.2)   | 512,469 (383,296-964,549)     | 11,455 (9,381-14,903)  | 0.316 (0.301-0.431)    | 26 (22-41) | 24 (20-39) | 2 (0-3)   |

B vs A, change in median (negative = B is cheaper or faster)

| task          | pass A | pass B | wall (s) | total tokens | output tokens | API-price estimate ($) | turns | tool calls | MCP calls |
| ------------- | ------ | ------ | -------- | ------------ | ------------- | ---------------------- | ----- | ---------- | --------- |
| T1            | 5/5    | 5/5    | +4%      | -17%         | +2%           | -13%                   | -17%  | -13%       | n/a       |
| T2            | 5/5    | 5/5    | +23%     | +58%         | +8%           | +29%                   | -5%   | +6%        | n/a       |
| T3            | 5/5    | 5/5    | +7%      | +15%         | -4%           | -2%                    | +6%   | +6%        | n/a       |
| T4            | 5/5    | 5/5    | +0%      | +20%         | +1%           | +12%                   | -11%  | -8%        | n/a       |
| T5            | 5/5    | 5/5    | +42%     | +63%         | +21%          | +35%                   | +24%  | +25%       | n/a       |
| T6            | 4/5    | 5/5    | -23%     | -30%         | -16%          | -18%                   | -15%  | -16%       | n/a       |
| T7            | 5/5    | 5/5    | -28%     | -35%         | -19%          | -20%                   | -26%  | -27%       | n/a       |
| mean of tasks |        |        | +4%      | +11%         | -1%           | +3%                    | -6%   | -4%        | n/a       |

By class: mean of the per-task median changes, B vs A

| class                           | wall (s) | total tokens | output tokens | API-price estimate ($) | turns | tool calls |
| ------------------------------- | -------- | ------------ | ------------- | ---------------------- | ----- | ---------- |
| skills-covered (T1-T3)          | +11%     | +19%         | +2%           | +4%                    | -5%   | 0%         |
| beyond the skills, seen (T4-T5) | +21%     | +41%         | +11%          | +24%                   | +6%   | +9%        |
| held out, unseen (T6-T7)        | -26%     | -33%         | -18%          | -19%                   | -20%  | -22%       |

Totals: 70 runs, 114 minutes of agent wall time, API-price estimate $22.74 (A $11.48, B $11.26; about $0.32 a run).

## Per class: what the agents did

Mean per run, from `node bench/analyze.mjs bench/results/full-v2`.

| class | config | turns | wall (s) | node_modules discovery reads of `@inglorious/*` (turns) | MCP calls | runs using the Skill tool | blocked calls |
| ----- | ------ | ----- | -------- | ------------------------------------------------------- | --------- | ------------------------- | ------------- |
| T1-T3 | A      | 18.2  | 57.8     | 1.2                                                     | 0         | 15/15                     | 1.6           |
| T1-T3 | B      | 17.3  | 60.1     | 1.1                                                     | 0.9       | 2/15                      | 1.3           |
| T4-T5 | A      | 33.6  | 119.3    | 7.6                                                     | 0         | 10/10                     | 3.5           |
| T4-T5 | B      | 33.9  | 125.5    | 5.5                                                     | 2.0       | 4/10                      | 3.9           |
| T6-T7 | A      | 35.4  | 142.7    | 8.1                                                     | 0         | 10/10                     | 4.0           |
| T6-T7 | B      | 27.9  | 97.4     | 5.2                                                     | 2.6       | 7/10                      | 3.0           |

- **node_modules reads:** B reads `node_modules` about 30% less in the two harder classes (5.5 vs 7.6 turns; 5.2 vs 8.1) and not at all less on T1-T3, where the skills already cover the task. Reads of other packages were zero in both configs. B did not stop reading: in T4 and T6, after the first MCP call, every B run still read `node_modules` or skills afterwards (5/5 each), because `get-api` gives signatures but the agent often also wanted the implementation.
- **MCP calls by tool, per class (B):** T1-T3 13 calls, T4-T5 20, T6-T7 26. T6 was the heaviest user (3.6 turns per run on MCP calls: `search`, `get-example`, then 2-3 `get-api`); T5 the lightest (1.0). `validate-imports` was never called in any run (0 of 35). Mean tool time per MCP call is 0.0-0.2 s.
- **Skill tool:** A invoked `Skill` in all 35 runs; B in 13 of 35. So B often swaps the skill read for MCP calls rather than adding to it.
- **Blocked calls:** per run, A 2.8 and B 2.5 (187 in all); the shapes are listed above and are the same in both configs.
- **Failures on the way to a pass:** runs with at least one failed verification before the end: A 18/35, B 20/35. Most episodes are the agent's own strict-TypeScript test code, not Forge API mistakes; wrong import paths or non-existent exports account for 1 episode in B and none in A.

## v1 to v2, config B

B's per-task medians, v1 (harness v1, source `eee8438`) vs v2 (harness v2, source `f9ec3b8`):

| task | wall v1 -> v2 (s) | API-price estimate v1 -> v2 | turns v1 -> v2 |
| ---- | ----------------- | --------------------------- | -------------- |
| T1   | 56.2 -> 57.6      | 0.174 -> 0.175              | 16 -> 15       |
| T2   | 57.4 -> 73.5      | 0.250 -> 0.303              | 16 -> 18       |
| T3   | 56.4 -> 58.9      | 0.200 -> 0.190              | 19 -> 19       |
| T4   | 81.9 -> 86.5      | 0.297 -> 0.313              | 24 -> 25       |
| T5   | 159.8 -> 186.5    | 0.517 -> 0.560              | 44 -> 42       |

B did not improve under the more permissive harness; it was flat to slightly slower. Config A on the same tasks was flat to faster (T5 wall 184 -> 132 s, estimate 0.586 -> 0.415, turns 46 -> 34), which is why A-vs-B deltas on T4-T5 moved from B ahead in v1 (wall -16%, -13%) to B behind in v2 (+0%, +42%). The v2 allowlist helped A on T5 more than B, or the difference is run-to-run variance; this experiment cannot separate the two.

## Caveats

- **n = 5 per cell.** Ranges overlap on most tasks; the held-out gains (T6, T7) are the clearest, T5's regression in B is driven by a few long runs (wall range 83-273 s, turns 23-69).
- **One model, one harness, one machine, one subscription.** Claude Pro, `claude-sonnet-5-5`. Wall time includes API latency that varies with load. The API-price estimate is not a bill.
- **Harness changed between rounds** (see above), so v1 and v2 are not directly comparable. The v2 built-in safety-check denials remain and cost both configs time.
- **Usage-limit event.** The run stopped once, at T7 config A rep 0, with an `api_error`; that run was recorded in `harness-errors.jsonl`, excluded from the results, and re-run after the limit reset (`--resume`) at the same HEAD, with `src/` and `data/` unchanged. 12 runs were done before the stop, 58 after. No other harness errors.
- **User-level skills and plugins** (design, slides, code-review, ship-local, and so on) appear in `init.skills` in both configs, since the harness sets `--setting-sources project` but the CLI still lists user-level ones; this is symmetric between A and B. The Forge skills are in the project in both.
- **Held-out tasks** were written before the results, but they were written by the same people who wrote the MCP and the tasks they already knew. They are held out from tuning, not from authorship.
- **Observational attribution.** The class tables describe what agents did; they do not prove that MCP calls caused the differences.
