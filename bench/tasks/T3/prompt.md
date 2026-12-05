`src/legacy/slice.ts` is a Redux Toolkit module with a counter slice and a todos slice. Port it to Inglorious Forge store types, keeping the behavior exactly the same, and leave `src/legacy/slice.ts` untouched.

- Create `src/store/legacy.ts` with the named exports `Counter` and `Todos` (entity types) and `legacyEntities`: `{ counter: { type: "Counter", ... }, todos: { type: "Todos", ... } }`, with the same initial state as the slices (entity ids `counter` and `todos`).
- Entity state keeps the slice's shape: `counter` has `value`; `todos` has `items` (`{ id: number, text: string, done: boolean }`) and `nextId`.
- Every reducer becomes an event handler with the same name and the same payload as the RTK action: `increment`, `decrement`, `incrementBy(number)` and `reset` on `Counter`; `addTodo(text)`, `toggleTodo(id)`, `removeTodo(id)` and `clearDone` on `Todos`.
- Register both types and both entities in the app store (`src/store/index.ts` and `src/store/entities.ts`), and add them to the TypeScript declarations in `types/index.d.ts` (entities, `AppEntity`, `AppState`, `AppEvents`, types) so that `pnpm exec tsc -p tsconfig.app.json` and `pnpm build` pass.
- Add a unit test for the ported handlers, and make sure `pnpm test` passes.
