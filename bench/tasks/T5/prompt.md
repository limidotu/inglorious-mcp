Add a small platformer scene to this project, as its own config in `src/platformer.ts` (a default export of the same kind as `src/game.ts`). Leave `src/game.ts` and the existing types alone, apart from adding your new type declarations. Requirements:

- A game entity with the id `game` (type `Game`, size 800 x 600, as in `src/game.ts`).
- A floor: entity id `ground`, type `Platform` (default export of `src/types/platform.ts`), a rectangle 800 wide and 40 tall whose top edge is at y = 40 (the game is y-up, so its centre is at `v(400, 20)`).
- A hero: entity id `hero`, type `Hero` (default export of `src/types/hero.ts`), a 32 x 32 rectangle standing on the floor at x = 400. Left and right arrows run it at 200 units per second. Space makes it jump to a height of 100 units, and it can jump twice before it has to land again (a double jump). It falls back under gravity and lands on the floor, and it can stand on anything else that is a `Platform`.
- A landing counter: entity id `landings`, type `Landings` (default export of `src/types/landings.ts`), with a numeric `count` field starting at 0. It goes up by one every time the hero lands.
- Declare the entity and handler types in `types/` (new files, exported from `types/index.d.ts`) so that `pnpm typecheck` passes, and `pnpm build` passes too.
- Add a test in `test/` for the hero and the counter, and make sure `pnpm test` passes.
