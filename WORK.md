# WORK

## Decision

One stdio server. Skills come from `https://inglorious.dev/.well-known/agent-skills/`. Docs and packages come from the git tree of `IngloriousCoderz/inglorious-forge` on `main`, then from raw file URLs. VitePress `base` is read from each `docs/<site>/docs/.vitepress/config.ts`.

No offline snapshot. No second SDK. The published skills are the routing layer. The repo files are the pages.

## Map

- 28 packages under `packages/*/package.json`.
- VitePress sites: web, store, charts, motion, ssx, create-app. Public URL is `https://inglorious.dev/<base><page>.html`.
- Engine docs are Storybook under `docs/engine/`. UI docs are Storybook under `packages/ui/`.
- Homepage HTML is `docs/forge/index.html`. Browser starters are `docs/forge/new/<id>/index.html` and `stackblitz/<id>/`.
- `pnpm create @inglorious/app` and `pnpm create @inglorious/game` are the commands in the create skills.

## Status

Source is `src/index.ts`, `src/forge.ts`, `src/net.ts`, `src/config.ts`. Cursor config is `.cursor/mcp.json`. `npm run check` passes. A live read returned 23 skills, 28 packages, and `docs/web/docs/guide/getting-started.md` for the getting-started URL.
