# DEMO

Two minutes. Say the lines. The commands below are from a live call on 3 Dec 2026.

## 0:00 The CLI hangs

Say: An agent that only has the CLI runs this.

```bash
pnpm create @inglorious/game demo-game --template=ijs --skills
```

The CLI still asks "Make it installable and playable offline?" Then it asks about app stores. The agent cannot answer. With `CI=1` the process exits and writes no project.

## 0:35 The MCP command does not prompt

Call `create-command` with kind `game`, name `demo-game`, template `ijs`, `pwa` false, `mobile` false, and `skills` true.

Read the command it returns:

```bash
pnpm create @inglorious/game demo-game --template=ijs --no-pwa --no-mobile --skills
```

Say: Run it as written. Drop a flag and the CLI asks again.

## 1:05 A real example beats a guess

Ask: Add a second ball that speeds up every time it hits a paddle.

Call `search` with query `paddle` and package `engine`.

The first hit is pong, score 13.2, path `examples/games/pong`.

Call `get-example` with name `pong`.

Show `src/types/ball.ijs` and `src/types/paddle.ijs`.

Say: Copy the hit from this file. Do not invent a bounce function.

## 1:35 The guardrail, briefly

The agent writes:

```js
import { createGame } from "@inglorious/engine"
```

Call `validate-imports`. The result is an error. `@inglorious/engine` has no root entry. The examples start with `@inglorious/engine/core/engine.js`.

The agent replaces it with the import from pong:

```js
import { findCollision } from "@inglorious/engine/collision/detection.js"
```

Call `validate-imports` again. `findCollision` is ok.

Say: The command avoids the hang. The example supplies the feature. The check stops a root import.

On the empty-folder web run, that check also flagged `getFieldError` and `setRoutes`. Those names stayed in an app whose tests passed. Treat a form or router rejection as a lead, then read the installed package.
