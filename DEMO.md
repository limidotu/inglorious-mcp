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

The agent writes a name that does not exist:

```js
import { fluxPaddle } from "@inglorious/engine/collision/detection.js"
```

Call `validate-imports`.

The result is an error. `fluxPaddle` is an unknown export. That file exports `collidesWith`, `collisionGroupOf`, `findCollision`, and `findCollisions`.

Say: The command avoids the hang. The example supplies the feature. The check stops a made-up name.

## Timed rehearsal

The rehearsal used a fresh server on 3 Dec 2026.

The CLI prompt was still open at 12 seconds. The folder stayed empty.

`create-command` returned in 10 ms. The command line matches the block above.

`search` returned in 225 ms. The first hit is still pong, score 13.2, path `examples/games/pong`.

`get-example` returned in 3 ms. The payload is 24 KB. It still contains `src/types/ball.ijs` and `src/types/paddle.ijs`.

`validate-imports` returned in 3 ms. The error still names `collidesWith`, `collisionGroupOf`, `findCollision`, and `findCollisions`.
