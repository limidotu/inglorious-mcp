# DEMO

Two minutes. Say the lines. Run the calls. The results are from a live stdio session on 3 Dec 2026. The index is commit `fb01fb6`.

## 0:00 Scaffold the game

```bash
pnpm create @inglorious/game my-game --template=ijs --skills
```

Say: This command starts an IngloriousScript game and copies six skills into the project: forge, forge-best-practices, store, utils, engine, and engine-best-practices.

## 0:20 Ask for a feature

Tell the agent: Add a score in the corner, the way pong does.

Say: Let it read the installed skills first.

## 0:40 The skills stop short

Open the engine skill. It shows a sound named `paddleHit`. It does not include `src/types/score.ijs`.

Say: The skill routes the task. The score type is not in the skill.

## 0:55 Search, then open the example

Call `search` with query `paddle`, package `engine`, and limit 3.

The first hit is the pong example, score 13.2, path `examples/games/pong`.

Call `get-example` with name `pong`.

Show these files:

- `src/types/score.ijs`
- `src/types/text.ijs`
- `src/game.ijs`

Say: Copy the score from this example. Do not invent a component.

## 1:25 Validate the new paddle file

The agent writes `src/types/paddle.ijs` with a root import:

```js
import { createGame } from "@inglorious/engine"
```

Call `validate-imports` on that file.

The result is an error. `@inglorious/engine` has no root entry. Import from a subpath such as `@inglorious/engine/core/engine.js`. The examples are `@inglorious/engine/behaviors/fps.js`, `@inglorious/engine/behaviors/game.js`, `@inglorious/engine/behaviors/input/controls.js`, `@inglorious/engine/collision/detection.js`, and `@inglorious/engine/core/engine.js`.

Summary: 0 ok, 1 error.

The agent replaces that line with the import pong uses:

```js
import { findCollision } from "@inglorious/engine/collision/detection.js"
```

Call `validate-imports` again.

`findCollision` from `@inglorious/engine/collision/detection.js` is ok.

Summary: 1 ok, 0 errors.

Say: Skills tell the agent where to look. `search` and `get-example` supply the pong paddle. `validate-imports` stops the root import and keeps the real one.

## What the live run did

On 3 Dec 2026 the same prompt was given to two agents. See `RUN-LOG.md` and `COMPARISON.md`.

The agent with the MCP called `validate-imports` once. It did not invent an import. The check returned 15 ok and 0 errors, including `collidesWith` and `bounce`.

The agent with skills only also shipped real imports. Its first `pnpm test` failed on a `const` assignment, not on a missing export. The second run passed.

Use the `createGame` line above when you need to show a catch. The live agents did not make that mistake on their own.
