# RUN-LOG

Live run on 3 Dec 2026. The game is outside this repo at `D:\school\hackathon\inglorious-e2e\demo-game`.

## Scaffold

The exact command `pnpm create @inglorious/game demo-game --template=ijs --skills` stopped at the prompt "Make it installable and playable offline? (PWA)". A second try answered that prompt and then stopped at "Ship it to app stores?".

The tree that the agent edited was created with the same command plus `--no-pwa --no-mobile`. That run installed 6 skills: engine, engine-best-practices, forge, forge-best-practices, store, and utils. Then `pnpm install` completed.

The starter is a coin game in `src/game.ijs`. It has no ball and no paddle.

## Prompt

Add a second ball that speeds up every time it hits a paddle.

The agent was not told which MCP tools to call. [Add a second ball](b38135a2-a288-45d3-8456-2a5298b4f0f0) chose these Inglorious tools, in order:

1. `list-skills`
2. `read-skill` for `engine`
3. `read-skill` for `engine-best-practices`
4. `search` with query `paddle ball speed`, package `engine`, scope `examples`
5. `list-examples`
6. `get-example` for `pong`
7. `search` with query `findCollision bounce velocity`, package `engine`, scope `docs`
8. `search` with query `bounce velocity behavior`, package `engine`
9. `validate-imports` on the new `src/game.ijs` imports

It also read the local skill file `forge-best-practices` and the installed package source.

## Result

`pnpm test` was run 3 times. The last run passed. 10 tests, 0 failures.

Changed files: `src/game.ijs` and `test/game.test.js`.

`ball2` starts at speed 220. Each new paddle hit multiplies that speed by 1.12. A wall does not change the speed. A new round restores the start speed. The other ball keeps a fixed speed.

## validate-imports

The check ran once, before the tests. It accepted every name in the new import block. Summary: 15 ok, 0 errors, 0 unverifiable.

Names it accepted include `collidesWith` from `@inglorious/engine/collision/detection.js` and `bounce` from `@inglorious/engine/physics/bounds.js`. It did not catch a bad import. The agent did not send a root import such as `createGame` from `@inglorious/engine`.
