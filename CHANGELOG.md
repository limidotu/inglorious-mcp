# Changelog

## Unreleased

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
