# COMPARISON

## Run 1

Same prompt on 3 Dec 2026. Same starter. The prompt was: Add a second ball that speeds up every time it hits a paddle.

The MCP copy is `D:\school\hackathon\inglorious-e2e\demo-game`. The skills-only copy is `demo-game-skills`. Both started from the coin game that `create-game` wrote.

The skills-only agent was told not to call the Inglorious MCP. The tools were still listed in that session. Its transcript has no `user-inglorious` call.

## With the MCP

[Add a second ball](b38135a2-a288-45d3-8456-2a5298b4f0f0) called 9 Inglorious tools: `list-skills`, `read-skill` twice, `search` three times, `list-examples`, `get-example` for `pong`, and `validate-imports` once.

`pnpm test` ran 3 times. The last run passed. 10 tests, 0 failures.

Invented imports in the finished file: 0. `validate-imports` reported 15 ok, 0 errors. It did not catch a bad name. The agent checked `collidesWith` and `bounce` before the tests, and both names are real.

The second ball speeds up by 1.12 on each new paddle hit. The paddles move on their own toward that ball.

## Skills only

[Skills-only second ball](5ae9cc14-87b7-4e0d-9cd5-2d5e22993cd5) called 0 Inglorious tools. It read the local skill files and the installed packages.

`pnpm test` ran 2 times. The first run failed because a vector write assigned a `const`. The second run passed. 6 tests, 0 failures.

Invented imports in the finished file: 0. New imports are `@inglorious/renderer-2d/shapes/rectangle.js` and `@inglorious/utils/vector.js`. It also uses `findCollision` from `@inglorious/engine/collision/detection.js`. The module loaded, so those names exist in the installed packages.

The second ball adds 50 to its speed on a downward paddle hit. The paddle stays still.

## Honest result

Skills only were enough to make the tests pass. The agent did not need the MCP to avoid a bad import. It checked the package source on disk.

The MCP run also passed. The extra tool calls pointed it at the pong example and checked the import list before the tests. That check did not find an error, because the names were already real.

## Run 2

Empty folders on 3 Dec 2026. The prompt was: Create an Inglorious Web app with routing, a login form with validation, and a chart page using @inglorious/charts.

The MCP folder started empty except for `.cursor/mcp.json`. The skills-only folder had only the 23 skills from `pnpm dlx skills add https://inglorious.dev`. No app and no `node_modules`. The skills-only agent was told not to call the MCP. Its transcript has no `user-inglorious` call. I did not rerun the game prompt.

### With the MCP

[MCP web app from empty](6d8b3eab-6ca4-4a76-8af1-454bc0b6112e) called 55 Inglorious tools. That includes `list-skills`, six `read-skill` calls, eight `search` calls, two `get-example` calls (`web-charts` and `web-router`), `list-examples`, `list-packages`, `read-package`, many `read-file` and `read-doc` calls, and `validate-imports` three times.

`pnpm test` ran 3 times. I re-ran it after the agent stopped. 13 tests passed. The agent also reported `pnpm build` passed. I did not re-run the build.

The first `validate-imports` call rejected 4 names: `getFieldValue`, `getFieldError`, and `isFieldTouched` from `@inglorious/web/form`, and `setRoutes` from `@inglorious/web/router`. The tool said the form entry exports only `Form`, and the closest router name is `Router`.

The finished app still imports `getFieldError`, `getFieldValue`, and `setRoutes`. The tests load those modules, so those three names exist in the installed packages. The tool's rejection of them is a false report. The agent did drop `isFieldTouched`. I did not find that name in the finished `src` tree.

### Skills only

[Skills-only web app](43e847a9-42b0-4105-8533-903ea70e4baa) called 0 Inglorious tools. It ran `pnpm create @inglorious/app@latest --help`, then `pnpm create` with template, JSX, UI, and routing flags, then `pnpm add @inglorious/charts`. It ran test twice and build twice. I re-ran the tests. 14 tests passed. I did not re-run the build.

Invented imports in the finished file: 0. The skill text does not name chart `data`, `hasTooltip`, `ariaLabel`, or the `validate` shape. The agent found those names in the installed package after `create-app` and `pnpm add`. The tests load the modules.

### Honest result

Skills plus the create CLI were enough. The tests passed without the MCP. The agent had to install a project before it could read package source.

The MCP run also passed. It used many more tool calls. `validate-imports` flagged four names. Three of those names are real and remain in the app that passed its tests. That check is not a reliable count of invented APIs for `@inglorious/web/form` or `setRoutes`.

### After the export-parser fix

Sonnet re-synced the corpus so destructuring exports and `.d.ts` names are included. I sent every `@inglorious` import from `run2-mcp/src` to a fresh `validate-imports` call.

`getFieldError`, `getFieldValue`, and `setRoutes` now pass. The summary is 0 errors and 0 unverifiable. The earlier rejections of those names were false. `isFieldTouched` is still absent from the finished source, so this re-check does not cover it.

## Run 3

Same empty-folder prompt as Run 2, after the tool descriptions were tuned. Folder `D:\school\hackathon\inglorious-e2e\run3-mcp`. MCP only. The server description for `search` now says to open a matching example with `get-example` before any `read-file`.

[Run 3 web app with MCP](68f9d46a-46aa-42d1-b244-3b7f94402e1a) made 59 Inglorious calls. Run 2 made 55.

| Tool | Run 2 | Run 3 |
| --- | --- | --- |
| `read-file` | 24 | 32 |
| `search` | 11 | 8 |
| `read-skill` | 8 | 7 |
| `read-doc` | 3 | 4 |
| `validate-imports` | 3 | 1 |
| `get-example` | 2 | 1 |
| `create-command` | 0 | 2 |
| `read-package` | 1 | 2 |
| `list-skills` | 1 | 0 |
| `list-examples` | 1 | 1 |
| `list-packages` | 1 | 0 |
| `list-docs` | 0 | 1 |

`pnpm test` was in the shell log 3 times, and `pnpm build` twice. I re-ran the tests. 8 passed. I re-ran the build. It passed.

`validate-imports` ran once, on a draft named `run3-mcp-imports.ts`. Replayed on the current server, that draft is 17 ok, 0 errors, 0 unverifiable. `getFieldError` and `getFieldValue` pass. The finished `src` and `types/index.d.ts` imports are 54 ok, 0 errors, 0 unverifiable.

The total did not fall. `read-file` rose by 8. `search` fell by 3 and `validate-imports` fell from 3 to 1. `get-example` was used once, not before the `read-file` calls.

## Run 4

Same empty-folder prompt, after `get-api` was added. Folder `D:\school\hackathon\inglorious-e2e\run4-mcp`. MCP only. The live `get-api` description says to use it instead of `read-file` on package source or `.d.ts` files.

[Run 4 web app with MCP](15b8b21f-f8b7-4eec-b4a4-3d092f7a6969) made 23 Inglorious calls. Run 2 made 55. Run 3 made 59.

| Tool | Run 2 | Run 3 | Run 4 |
| --- | --- | --- | --- |
| `read-file` | 24 | 32 | 0 |
| `get-api` | 0 | 0 | 5 |
| `search` | 11 | 8 | 2 |
| `read-skill` | 8 | 7 | 8 |
| `read-doc` | 3 | 4 | 1 |
| `validate-imports` | 3 | 1 | 1 |
| `get-example` | 2 | 1 | 2 |
| `create-command` | 0 | 2 | 2 |
| `read-package` | 1 | 2 | 2 |
| `list-skills` | 1 | 0 | 0 |
| `list-examples` | 1 | 1 | 0 |
| `list-packages` | 1 | 0 | 0 |
| `list-docs` | 0 | 1 | 0 |

The shell log has one `pnpm build` and several `pnpm test` commands. I re-ran the tests. 11 passed. I re-ran the build. It passed.

`read-file` was 0. The 5 `get-api` calls asked for `@inglorious/web/form`, `@inglorious/charts`, `@inglorious/web/router`, `@inglorious/ui/controls/input`, `@inglorious/ui/button`, `@inglorious/web/test`, and `@inglorious/store/test`. `validate-imports` ran once, on a draft. I did not replay that call.
