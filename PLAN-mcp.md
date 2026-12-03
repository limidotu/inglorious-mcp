# PLAN-mcp

MCP server for https://inglorious.dev/ and the MIT repo IngloriousCoderz/inglorious-forge.

## Sources

- Skills: `https://inglorious.dev/.well-known/agent-skills/index.json` and each `SKILL.md`. Fallback: `docs/forge/.well-known/agent-skills/` on GitHub.
- Docs and package files: GitHub git tree `main`, then `raw.githubusercontent.com`. VitePress sites are `docs/<site>/docs/` with `base` read from each config.
- StackBlitz demos: `stackblitz/app`, `app-ts`, `game`, `game-ts`. These are the browser starters. `create-app` and `create-game` generate a different tree. Flags stay in those skills.

## Tools

`list-skills`, `read-skill`, `list-docs`, `read-doc`, `search`, `list-packages`, `read-package`, `read-file`, `scaffold`.

All reads. No shell. No arbitrary URL. Paths must be in the tree and must not contain `..`.

## Run

`npm install`, then `npx tsx src/index.ts` on stdio. Cursor config is `.cursor/mcp.json`. Optional `GITHUB_TOKEN` for the tree API only.
