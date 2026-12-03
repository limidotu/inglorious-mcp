# TODO

- [x] Map inglorious.dev and the Forge monorepo
- [x] Add the stdio MCP server
- [x] Point Cursor at `npx tsx src/index.ts`
- [x] Run `npm install`
- [x] Run `npm run check`
- [ ] Reload the `inglorious` MCP server in the Cursor panel. This chat still reports `Server "inglorious" not found`. The stdio command in `.cursor/mcp.json` answered every tool on 3 Dec 2026.
- [x] Call `list-skills`, then `read-skill` with `forge`. Result: 23 skills. The forge skill loads.
- [x] Call `read-doc` with `web/guide/getting-started`. Result: `docs/web/docs/guide/getting-started.md`.
- [x] Call `search` with `createStore`. Result: offline index, commit `fb01fb6`, 3 hits. Top hit is the react-store skill.
- [x] Call `scaffold` with `app`. Result: `pnpm create @inglorious/app` and the StackBlitz demo files.
- [x] Call `search` with `paddle` and package `engine`. Top hit is `examples/games/pong`.
- [x] Call `get-example` with `pong`. Result includes `src/types/paddle.ijs`.
- [x] Call `validate-imports`. `useStore` from `@inglorious/web` fails. `html` and `mount` pass.
