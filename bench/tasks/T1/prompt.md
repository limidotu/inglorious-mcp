Add a todo list to this app, shown on the home page below the existing greeting. Requirements:

- A new entity type `Todos`, a named export of `src/app/todos/index.tsx`.
- Register one entity with the id `todos` and type `Todos` in `src/store/entities.ts` (initial state: `items: []`, `filter: "all"`), and register the type in `src/store/index.ts`.
- An item is `{ id: string, text: string, done: boolean }`. `entity.items` holds them in insertion order; `entity.filter` is `"all" | "active" | "done"`.
- Handlers, named exactly like this:
  - `add(entity, text)`: trims `text` and appends a new item with `done: false` and a unique `id`. Blank or whitespace-only text is ignored.
  - `toggle(entity, id)`: flips `done` on the item with that id; an unknown id changes nothing.
  - `filterSet(entity, filter)`: sets `entity.filter`.
- `src/app/todos/index.tsx` also exports a pure function `visibleItems(items, filter)` that returns the items matching the filter (`"all"` returns everything, `"active"` the not-done ones, `"done"` the done ones).
- `render` shows a text input with an Add button, three filter buttons (All, Active, Done) and the visible items, each with a checkbox that toggles it. Use `@inglorious/web` and the store; no other state library.
- Add the new type to the TypeScript declarations in `types/index.d.ts` (entity, `AppEntity`, `AppState`, `AppEvents`, type) so that `pnpm exec tsc -p tsconfig.app.json` and `pnpm build` pass.
- Add a unit test next to the component, and make sure `pnpm test` passes.
