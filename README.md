# Inglorious MCP

Stdio MCP server for [Inglorious Forge](https://inglorious.dev/).

The server reads the agent skills at `https://inglorious.dev/.well-known/agent-skills/` and the MIT files in `IngloriousCoderz/inglorious-forge`. Call `list-skills`, then `read-skill`, before you write Forge code.

**Skills tell the agent where to look; this MCP lets it look, and checks its work.**

## Install

1. Open a shell in this folder.
2. Run `npm install`. Allow about 1 minute.
3. Run `npm run sync` (optional, the repo ships `data/corpus.json`). It rebuilds the offline corpus from GitHub: all doc pages, skills, READMEs, 35 examples, and the export list of every package. It needs 2 GitHub API calls and about a minute. Set `GITHUB_TOKEN` if the API rate-limits you.
4. Cursor loads `.cursor/mcp.json` after you reload MCP servers. The server name is `inglorious`.
5. Claude Code: `claude mcp add inglorious -- npx tsx "<abs path>/src/index.ts"` (use the absolute path of this folder).
6. Check it: `npm run check` (types) and `npm run smoke` (starts the server and calls the main tools).

Start it by hand with `npx tsx src/index.ts`. The process reads stdin. Log lines go to stderr.

Set `GITHUB_TOKEN` on the MCP server only if the GitHub tree request returns HTTP 403. File reads do not use the token.

## Tools

| Tool | Use |
| --- | --- |
| `list-skills` | Skill names from the live index |
| `read-skill` | One `SKILL.md` |
| `list-docs` | Pages for `web`, `store`, `charts`, `motion`, `ssx`, `create-app`, `engine`, `ui`, `forge`, `examples`, or `stackblitz` |
| `read-doc` | One page by path or by `inglorious.dev` URL |
| `search` | Instant offline search over skills, docs, READMEs and examples. Returns snippet, path, url. Optional `package` filter and `examples` scope. Falls back to a live download if `data/corpus.json` is missing |
| `list-examples` | The example apps and games, the `@inglorious` packages each uses, one-line description. Optional `package` filter |
| `get-example` | One example in full: README, file tree, file contents (capped near 40 KB) |
| `validate-imports` | Call after writing any `@inglorious` code. Checks each `import` or `require` against the real package exports: unknown package, unknown subpath, unknown export (with closest names) |
| `list-packages` | The 28 package manifests |
| `read-package` | One manifest summary and its README |
| `read-file` | One text file in the monorepo |
| `scaffold` | The StackBlitz starter for `app`, `app-ts`, `game`, or `game-ts` |

`scaffold` returns the browser demo. `create-app` and `create-game` write a different project. Flags are in the `create-app` and `create-game` skills.

A bare site name such as `web` returns that site index. A package with no doc site, such as `utils`, returns its README.

## Why an MCP and not just Agent Skills

Skills are a static snapshot, installed by `pnpm create @inglorious/app --skills` or `create-game`. They route the agent to the right package, but they cannot:

- search all 124 doc pages and 35 examples (a skill is a few pages of text),
- stay fresh (the snapshot is whatever was current at install time; `npm run sync` refreshes this server),
- verify code. `validate-imports` checks every `@inglorious/...` import against the package's real exports, so a hallucinated `useStore` or `@inglorious/web/nope` is caught before the user runs it.

The MCP serves the same skills (`list-skills`, `read-skill`), then adds search, working examples, and a check.

## Layout

- `src/index.ts` registers the tools, two resources, and two prompts.
- `src/forge.ts` resolves paths and builds each answer.
- `src/net.ts` fetches GitHub and inglorious.dev. It caches file text for the life of the process. It refreshes the git tree every 10 minutes.
- `src/corpus.ts` loads `data/corpus.json` and builds the MiniSearch index. `src/examples.ts` and `src/validate.ts` build the answers for the example tools and `validate-imports`.
- `scripts/sync.ts` builds `data/corpus.json`. `scripts/smoke.mjs` is the end to end test.
- `src/config.ts` holds the site, the repo, and the starter commands.

Resources use `inglorious://skill/{name}` and `inglorious://doc/{path}`. In a doc URI, `~` stands for `/`.

## Sources

Skills come from `https://inglorious.dev/.well-known/agent-skills/`. If that index is down, the server reads `docs/forge/.well-known/agent-skills/` on GitHub.

Doc pages for web, store, charts, motion, ssx, and create-app live in `docs/<site>/docs/`. The public URL is `https://inglorious.dev` plus the VitePress `base` from that site's config, then the page and `.html`. Engine stories live under `docs/engine/`. UI stories live under `packages/ui/`. The homepage file is `docs/forge/index.html`.

Browser starters are `stackblitz/app`, `stackblitz/app-ts`, `stackblitz/game`, and `stackblitz/game-ts`. The create commands in the skills are `pnpm create @inglorious/app` and `pnpm create @inglorious/game`.

`read-doc` and `read-file` accept only paths that are in the git tree. A path that contains `..` is rejected.

A check on 3 Dec 2026 read 23 skills, 28 packages, and mapped `https://inglorious.dev/web/guide/getting-started.html` to `docs/web/docs/guide/getting-started.md`.

## Limits

1. `/ui/` and `/engine/` are Storybook apps. The server returns source files. It does not build Storybook ids.
2. `scaffold` is the StackBlitz demo. It is not the `create-app` output.
3. `search` reads the snapshot in `data/corpus.json`. It is as old as the last `npm run sync`. Without that file, the first `search` downloads the doc set live (about 1 minute).
4. `validate-imports` reads exports with regexes from each package entry source. Entries it cannot parse fully (for example re-exports from outside the repo) are reported as unverifiable, not as errors. It checks names, not signatures.
