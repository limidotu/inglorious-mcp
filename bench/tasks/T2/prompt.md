Add a small second game to this project, as its own config in `src/arcade.ts` (a default export of the same kind as `src/game.ts`). Leave `src/game.ts` and the existing types alone, apart from adding your new type declarations. Requirements:

- A game entity with the id `game` (type `Game`, size 800 x 600, as in `src/game.ts`).
- A ship: entity id `ship`, type `Ship` (default export of `src/types/ship.ts`), `maxSpeed: 200` (units per second), starting at the centre of the play area. It is moved by the four arrow keys only and clamped so it never leaves the 800 x 600 play area. It is drawn as a rectangle.
- A score counter: entity id `tally`, type `Tally` (default export of `src/types/tally.ts`), with a numeric `points` field starting at 0 and a text `value` that reads `Score: <points>`. It reacts to a global `pickup` event: its payload is the number of points to add, and without a payload it adds 1. It is drawn as text in the bottom-left corner.
- Declare the entity and handler types in `types/` (new files, exported from `types/index.d.ts`) so that `pnpm typecheck` passes, and `pnpm build` passes too.
- Add a test in `test/` for the ship and the tally, and make sure `pnpm test` passes.
