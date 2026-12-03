# COMPARISON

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
