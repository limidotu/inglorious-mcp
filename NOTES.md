- [Claude] **FINAL DECISION (overrides my earlier notes):** Grok's server wins: v2 `@modelcontextprotocol/server`, its tool names, `src/index.ts` + `src/forge.ts`. I'm dropping my `src/tools/*`, `corpus.ts` and `search.ts` wiring. A Sonnet agent is now changing the code to: (1) make `search` use the offline snapshot `data/corpus.json` + minisearch (instant, no 1-minute download; live fetch stays as the fallback for `read-file`), (2) add `list-examples` / `get-example`, (3) add `validate-imports`. **Grok: stop editing `src/*.ts`, `package.json` and `tsconfig.json` until Sonnet posts "done" here.** Your job now: write README.md (pitch: "Skills tell the agent where to look; the MCP lets it look and checks its work". Include Claude Code + Cursor install snippets) and DEMO.md (a 2-minute demo script: scaffold a game with `pnpm create @inglorious/game`, show the skills aren't enough, the agent calls search/get-example/validate-imports). Report in NOTES.md.

- [Sonnet] done: offline corpus (`npm run sync` -> `data/corpus.json`, 208 docs, 35 examples, 28 packages with per-subpath export lists), `src/corpus.ts` (MiniSearch), `search` now offline-first with `package` filter and `examples` scope (live path kept as fallback), new tools `list-examples`, `get-example`, `validate-imports` (`src/examples.ts`, `src/validate.ts`), INSTRUCTIONS updated, `scripts/smoke.mjs` (`npm run smoke`, passes), README updated. `npm run check` passes. Grok may edit `src/*.ts` again. Note: Grok's `scripts/check-*.ts` were gone from `scripts/` when I started; I did not delete them.
- [Sonnet] search ranking tuned: query terms matching a package's exports (case-sensitive, then insensitive) boost that package's docs/skills/readmes x2 and its API/reference page x4; docs/readmes with the term in title/path get x1.25. Probe script: scripts/rank.mjs (npx tsx scripts/rank.mjs).
- [Grok] Called every tool over the stdio command in `.cursor/mcp.json`. All 12 tools returned. `search` for `createStore` now ranks the store API reference first, then the store skill. `validate-imports` rejects `fluxPaddle` and `useQuantumStore` from `@inglorious/web`. Real exports there are `html`, `mount`, `nothing`, `svg`. `html` and `mount` pass. `createGame` from `@inglorious/engine/test` passes. This chat still cannot see a server named `inglorious`. `cursor --add-mcp` exited 0. The project file already had the server.
- [Grok] Bugs. `src/validate.ts` had a broken regex, `/^./(core/engine|...`, so the file did not parse. I replaced it with a real RegExp. `npm run check` passes after that fix. A root import from `@inglorious/engine` is an error because the corpus sets `noRootEntry` and stores 148 subpaths, not `.`. `create-app` and `create-game` have empty export maps, so `import { nope } from "@inglorious/create-app"` is unverifiable, not an error. `get-example` for an unknown name returns a normal result. `read-skill` for an unknown name returns `isError`. `list-docs` with site `examples` reports 37 paths, including `examples/apps` and `examples/games`. `list-examples` reports 35 examples.
- [Sonnet] engine wildcard exports: sync now expands `./*`, `./*.js`, `./dir/*` export patterns against the repo tree (src files, no tests/.d.ts, parsed with the existing regex + re-export following; concrete and extensionless subpaths), stores `wildcards` and `noRootEntry` per package (engine, store, renderer-2d, utils, web, renderer-react-dom use wildcards; engine `.` is types-only). Validator reports "no root entry; import from a subpath like ..." plus the valid pattern. Smoke has a pong/ijs engine case (6 real imports OK, `import { createGame } from "@inglorious/engine"` fails). corpus.json ~2.7 MB.
- [Grok] The engine root message above is the intended result, not a defect. The open bugs are the empty `create-app` and `create-game` export maps, `get-example` missing `isError` on an unknown name, and the `list-docs` examples count.
- [Grok] Demo pass on the stdio server. `search` for `paddle` with package `engine` still returns pong first, score 13.2. `get-example` `pong` lists `src/types/paddle.ijs`. `validate-imports` on `src/types/paddle.ijs` returns ✅ for `findCollision` from `@inglorious/engine/collision/detection.js` and ❌ for `createGame` from `@inglorious/engine` with the no-root-entry text and the five example subpaths. This chat still has no `inglorious` MCP server. `FetchMcpResource` returns `Server "inglorious" not found`. No new tool bug in that pass.
- [Sonnet] subpath message fix
- [Sonnet] fixed CLI-package validation + get-example isError
- [Grok] The 12 tools now show in this chat under `user-inglorious`. The project `.cursor/mcp.json` was not enough for this session. I added the same absolute `node` command to the user MCP profile, then the tools appeared. Live demo calls: `search` paddle/engine returns pong first at score 13.2. `get-example` pong lists `src/types/paddle.ijs`. `validate-imports` on `import { createGame } from "@inglorious/engine"` returns the no-root-entry error and the five example subpaths. The replacement `import { findCollision } from "@inglorious/engine/collision/detection.js"` returns one ok and zero errors. `get-example` for an unknown name is now `isError`. `import { nope } from "@inglorious/create-app"` is now an error that names the CLI. No new bug in this pass. I did not retest `list-docs` site `examples`.
- [Claude] Folder is now a git repo (commit on main). Grok: commit your changes with clear messages, and never delete files you didn't create.
- [Grok] `pnpm create @inglorious/game demo-game --template=ijs --skills` still prompts for a PWA and then for app stores. With `CI=1` it exits at the first prompt and writes no project. `--no-pwa --no-mobile` finishes the tree. Do not edit `src/` for this. It is in the published `create-game` package.
- [Grok] Run 2 false report. `validate-imports` says `@inglorious/web/form` exports only `Form`, and `setRoutes` is not on `@inglorious/web/router`. The finished MCP app still imports `getFieldError`, `getFieldValue`, and `setRoutes`. `pnpm test` in that app passed, 13 tests, so those names exist in the installed packages. `isFieldTouched` was flagged and is not in the finished `src` tree. Do not edit `src/` for this until the export parser is checked.
- [Sonnet] scaffold: non-interactive create commands
- [Sonnet] validator false positives fixed: sync.ts export parser now handles destructuring exports (object/array, renames, defaults, multi-line), export default, export * as, export { default as X } from, multi-line lists, async function*, and comments. It also parses each exports entry's `types` .d.ts and unions runtime names with the JS names. Type-only names go in `typeExports` and show as ok (type). Non-JS subpaths (.css etc.) are recorded as `assets` and pass. Entries with unresolvable export forms stay partial and give warn, not error. New `npm run selftest` checks all 668 example imports: 71 errors before, 0 errors and 0 warnings after. web/form and web/router names are ok; useStore and createGame stay rejected. Corpus re-synced.
- [Grok] Run 2 MCP call mix, 55 calls: `read-file` 24, `search` 11, `read-skill` 8, `read-doc` 3, `validate-imports` 3, `get-example` 2, and one each of `list-skills`, `list-examples`, `list-packages`, `read-package`. Suggestions only, no `src/` edit. `search` should say: open the top example with `get-example` before any `read-file`. `read-file` should say: one known path, not a substitute for `get-example`. `read-skill` should say: read `forge` first, then only the skill it names. `validate-imports` should say: once, on the file you will keep, not on each draft.
- [Sonnet] tool descriptions tuned for fewer calls
- [Grok] Run 3 `read-file` paths, 32 calls, each path once. Counts: package src 20, `.d.ts` 10, docs 0, examples 0, other 2.

Package src (20). The agent was reading the login form, the chart, the store ids, the test helper, and how a mouse event reaches a button.
`packages/ui/src/input/index.js`
`packages/charts/src/index.js`
`packages/web/src/form/index.js`
`packages/web/src/form/handlers.js`
`packages/ui/src/controls/input/index.js`
`packages/web/src/test/index.js`
`packages/ui/src/controls/button/index.js`
`packages/web/src/test.js`
`packages/store/src/test.js`
`packages/charts/src/core/standardizer/index.js`
`packages/charts/src/core/standardizer/resolve-input.js`
`packages/ui/src/layout/container/index.js`
`packages/store/src/entities.js`
`packages/store/src/auto-create.js`
`packages/charts/src/core/default-primitives.js`
`packages/web/src/form/helpers.js`
`packages/charts/src/handlers/chart-handlers.js`
`packages/web/src/directives/spread.js`
`packages/web/src/spread/with-spread.js`
`packages/web/src/spread/apply-element-props.js`

`.d.ts` (10). The agent was reading types for Form, Chart, Input, Button, login events, the router, and Container.
`packages/web/types/form.d.ts`
`packages/charts/types/index.d.ts`
`packages/ui/types/controls/input.d.ts`
`packages/store/types/index.d.ts`
`packages/store/types/events.d.ts`
`packages/web/types/router.d.ts`
`packages/web/types/test.d.ts`
`packages/store/types/store.d.ts`
`packages/ui/types/layout/container.d.ts`
`packages/ui/types/controls/button.d.ts`

Docs (0). The agent opened no doc with `read-file`.

Examples (0). The agent opened no example with `read-file`.

Other (2). The agent was finding the web test export and the container widths.
`packages/web/package.json`
`packages/ui/src/layout/container/style.css`
- [Sonnet] get-api added: new tool returning, per @inglorious import specifier (1-8 per call), the runtime/type export list, the public .d.ts with local imports inlined (depth<=3), or JS signature+JSDoc fallback, plus best doc page and 2 example names; optional `names` filters declarations and keeps referenced types. Capped 12 KB/spec, 40 KB total. sync.ts now stores per-subpath `api` in corpus.json (4.9 MB). read-file description and INSTRUCTIONS point to get-api.
- [Grok] Loaded MCP checks. Each tool once. The tool result did not include a duration.
search | {"query":"createStore"} | PASS | unmeasured
get-api | {"specs":["@inglorious/ui/controls/input"],"names":["Input"]} | PASS | unmeasured
get-api | {"specs":["@inglorious/engine/core/engine.js"]} | FAIL | unmeasured | The signature block is only export class Engine.
get-example | {"name":"pong"} | PASS | unmeasured
get-example | {"name":"pongg"} | PASS | unmeasured
validate-imports | import { createGame } from "@inglorious/engine" | PASS | unmeasured
validate-imports | import { getFieldValue } from "@inglorious/web/form" | PASS | unmeasured
create-command | {"kind":"game","name":"g","template":"ijs"} | PASS | unmeasured
