# Changelog

## Unreleased

- `get-api` resolves every name to its real declaration: it follows `export * from`, `export { a as b } from`, cycles and other packages, so a re-export stub such as `@inglorious/web/test` answers with the declaration and implementation it forwards to, and says where it lives.
- `get-api` reads the project: if the working directory (or the nearest folder above it with a package.json, or the new `projectDir` argument) has `node_modules/@inglorious/<pkg>`, it answers from that installed version's exports map, declarations and source, labelled `@inglorious/engine 24.17.0 (installed)`; otherwise from the corpus, labelled `(corpus snapshot)`. When the two versions differ it says so. Files are read lazily and cached; with no project it works from the corpus alone.
- `get-api` adds, per symbol, its JSDoc, a short implementation excerpt (about 25 lines, outline-first), up to 2 real usages (12 lines each, with a path) and up to 2 doc paragraphs, within a per-symbol and a total size cap that names what was cut. New `detail` argument: `full` (default) or `brief` (signatures only). A spec may end in `#name`.
- `search` indexes the API (new `api` scope, also part of `all`): every exported name, type, class method, handler key and event name (found from `notify("...")` calls and JSDoc), with its JSDoc. A hit prints the exact `get-api` call, and a query that is an exact symbol name ranks it first.
- `validate-imports` accepts `files` (paths relative to the project) and `projectDir`, and checks against the installed exports when there are any.
- The server instructions and the `get-api`, `search` and `validate-imports` descriptions say that one `get-api` call replaces reading `node_modules`.
- The corpus now stores each package's declaration and source files (instead of pre-inlined declaration text), a symbol index and a usage index; it grew about 9% (4.99 MB to 5.46 MB). `scripts/corpus/package-exports.js`, `parse-exports.js`, `scan.js` and `api-text.js` moved to `src/api/`, which the server now reads at run time.
- `validate-imports` accepts type-only imports (`import type`, inline `type` specifiers) and checks their names against the .d.ts exports.
- `mcpName` and `server.json` for the official MCP Registry.

## 0.1.1

- README: install steps for Codex, OpenCode, Hermes Agent and VS Code, next to Claude Code and Cursor.
- The corpus is rebuilt from the Forge release `@inglorious/web@6.34.0` (69916e2).

## 0.1.0

First release.

- 14 tools: `list-skills`, `read-skill`, `list-docs`, `read-doc`, `search`, `list-examples`, `get-example`, `get-api`, `validate-imports`, `list-packages`, `read-package`, `read-file`, `scaffold`, `create-command`.
- Resources (`inglorious://skill/{name}`, `inglorious://doc/{path}`) and three prompts (`use-forge`, `write-inglorious`, `migrate-from-redux`).
- Slim mode (`--slim`, `INGLORIOUS_MCP_TOOLS=slim` or `createServer({ slim: true })`): only `search`, `get-example`, `get-api` and `validate-imports`, with no resources or prompts.
- `create-command` returns the full `pnpm create @inglorious/app|game` command with every choice set by a flag, so the project matches the request instead of the CLI's defaults; older CLI versions that still prompt do not stop to ask.
- The offline corpus is built from a pinned Forge release and shipped in the package. It records the Forge ref, commit, date and package versions, and the server instructions, `search`, `get-api` and `list-packages` say which snapshot they serve.
- `pnpm build:corpus` takes `--ref <tag, branch or sha>` or `--forge <checkout>`; by default it downloads the latest Forge release.
- Started as the hackathon prototype in `docs/hackathon/`, then became a package for Forge's own repo; now published as a community tool.
