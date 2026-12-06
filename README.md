# inglorious-mcp

An [MCP](https://modelcontextprotocol.io) server that gives coding agents [Inglorious Forge](https://inglorious.dev): it searches the docs, hands over working example code and exact APIs, writes non-interactive create commands, and checks the imports an agent wrote against the real packages. It runs over stdio and works offline, from a corpus of Forge that ships inside the package.

A community tool for [Inglorious Forge](https://inglorious.dev), not affiliated with or maintained by Inglorious Coderz.

## Why

The [agent skills](https://inglorious.dev/.well-known/agent-skills/) tell an agent where to look. This server lets it look, and checks its work:

- **Search.** One call over every doc page, skill, package README and example, with snippets, paths and URLs.
- **Working code.** `get-example` returns a whole example project in one call, so the agent copies patterns that run instead of guessing them.
- **Exact APIs, version-exact.** `get-api` reads the `@inglorious/*` packages installed in the project's `node_modules` (the server's working directory, or `projectDir`) and falls back to the corpus snapshot; each answer says which, with the version. It follows re-exports (`export * from`, `export { a as b } from`, across packages) to the real declaration, and returns the JSDoc, an implementation excerpt (about 25 lines) and up to two real usages and two doc paragraphs per symbol, so one call replaces reading `node_modules`. `detail: "brief"` returns the signatures only. A package with no `.d.ts` gets the signatures and JSDoc of its source, down to the methods of a class and the handlers of a type.
- **Create commands.** `create-command` returns the full `pnpm create @inglorious/app|game` command with every choice set by a flag, so the project matches what was asked for instead of the CLI's defaults, and older CLI versions that still prompt don't stop to ask.
- **Validation.** `validate-imports` catches invented packages, subpaths and named exports in pasted code or in files (`files: [...]`), against the installed exports where there are any, and says what exists instead.

## Install

Needs Node 22.12 or newer. Every client runs the same command, `pnpm dlx inglorious-mcp`. npm works too: `npx -y inglorious-mcp`.

### Claude Code

```sh
claude mcp add inglorious -- pnpm dlx inglorious-mcp
```

### Cursor

In `.cursor/mcp.json`, or `~/.cursor/mcp.json` for every project:

```json
{
  "mcpServers": {
    "inglorious": {
      "command": "pnpm",
      "args": ["dlx", "inglorious-mcp"]
    }
  }
}
```

### Codex

```sh
codex mcp add inglorious -- pnpm dlx inglorious-mcp
```

Or by hand, in `~/.codex/config.toml` (or `.codex/config.toml` in a trusted project):

```toml
[mcp_servers.inglorious]
command = "pnpm"
args = ["dlx", "inglorious-mcp"]
```

### OpenCode

```sh
opencode mcp add inglorious -- pnpm dlx inglorious-mcp
```

That writes to the project's `opencode.json`, or to your global config with `--global`. By hand:

```json
{
  "mcp": {
    "servers": {
      "inglorious": {
        "type": "local",
        "command": ["pnpm", "dlx", "inglorious-mcp"]
      }
    }
  }
}
```

### Hermes Agent

```sh
hermes mcp add inglorious --command pnpm --args dlx inglorious-mcp
```

Or by hand, in `~/.hermes/config.yaml`:

```yaml
mcp_servers:
  inglorious:
    command: "pnpm"
    args: ["dlx", "inglorious-mcp"]
```

`hermes mcp test inglorious` checks that it connects.

### VS Code

For GitHub Copilot in agent mode, run **MCP: Add Server** from the Command Palette, choose a stdio server, and give it the command `pnpm dlx inglorious-mcp` with the name `inglorious`. On macOS or Linux, the CLI does the same:

```sh
code --add-mcp '{"name":"inglorious","command":"pnpm","args":["dlx","inglorious-mcp"]}'
```

### Slim mode

Slim mode registers only the four tools marked below, with no resources and no prompts, to keep the agent's context small. Add `--slim` after `inglorious-mcp` in any command or `args` above:

```sh
claude mcp add inglorious -- pnpm dlx inglorious-mcp --slim
```

Setting `INGLORIOUS_MCP_TOOLS=slim` does the same, and so does `createServer({ slim: true })` from code.

## Tools

The tools marked "slim" are the ones slim mode keeps.

| Tool               | Slim | What it does                                                                                                                     |
| ------------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------- |
| `search`           | yes  | Searches skills, docs, READMEs, examples and API symbols (names, methods, events, JSDoc); an `api` hit names the `get-api` call. |
| `get-example`      | yes  | Returns one example: README, file tree and sources.                                                                              |
| `get-api`          | yes  | Returns the installed version's declarations, JSDoc, an implementation excerpt and real usage for `@inglorious/*` imports.       |
| `validate-imports` | yes  | Checks the `@inglorious/*` imports of pasted code or of files, against the installed exports.                                    |
| `list-skills`      |      | Lists the published agent skills.                                                                                                |
| `read-skill`       |      | Reads one skill. Start with `forge`, which routes to the others.                                                                 |
| `list-docs`        |      | Lists the doc files of a site (`web`, `store`, `engine`, `ui`, ...), `examples` or `stackblitz`.                                 |
| `read-doc`         |      | Reads one doc by repo path, site path, inglorious.dev URL or GitHub URL.                                                         |
| `list-examples`    |      | Lists the example projects and the packages each one uses.                                                                       |
| `list-packages`    |      | Lists every package with its version, bin and export keys.                                                                       |
| `read-package`     |      | Reads a package summary and its README.                                                                                          |
| `read-file`        |      | Reads one repo file: from the corpus, or live from GitHub for source it does not hold.                                           |
| `scaffold`         |      | Returns the StackBlitz starter for `app`, `app-ts`, `game` or `game-ts`.                                                         |
| `create-command`   |      | Builds the non-interactive create command for an app or a game.                                                                  |

### Resources

Clients that attach context instead of calling tools can read the same corpus as MCP resources. Both templates list their resources and complete their variables.

| URI                         | What it holds                                                                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `inglorious://skill/{name}` | One published skill, as markdown, such as `inglorious://skill/forge`.                                                                        |
| `inglorious://doc/{path}`   | One doc page or package README, by repo path with each `/` written as `~`, such as `inglorious://doc/docs~store~docs~advanced~migration.md`. |

### Prompts

| Prompt               | Arguments                                                     | What it does                                                                        |
| -------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `use-forge`          |                                                               | Loads the `forge` skill, which routes a goal to the other skills.                   |
| `write-inglorious`   | `task`, optional `surface` (`app`, `game`, `site` or `store`) | Asks for Forge code and names the skills to read first.                             |
| `migrate-from-redux` | optional `focus`                                              | Loads the store migration guide and the `store` skill, then asks for the migration. |

## How fresh it is

The corpus (`data/corpus.json`) is a snapshot of one Forge commit, taken when this package was built: by default the latest Forge release, meaning the commit carrying the most recent `@inglorious/*` tags. The file records the Forge ref, commit sha, commit date and the version of every `@inglorious/*` package at that commit.

The server tells the agent which snapshot it serves: the server instructions, `list-packages`, `search` and `get-api` all print the ref, the short sha and the date. Forge releases often, so a snapshot can be a few days behind the packages on npm. When in doubt, check the printed date.

To rebuild from a checkout of this repository:

```sh
pnpm install
pnpm build:corpus                       # the latest Forge release
pnpm build:corpus -- --ref <sha>        # a tag, branch or commit sha
pnpm build:corpus -- --forge <path>     # an existing Forge checkout
```

A release is downloaded from `codeload.github.com` and read from a temporary folder, which is removed afterwards. Set `GITHUB_TOKEN` to lift the anonymous GitHub API rate limit. `read-file` falls back to GitHub, pinned to the snapshot commit, for a path the corpus does not hold, such as package source. Set `INGLORIOUS_MCP_OFFLINE=1` to turn that off.

## Evidence

This server grew out of a hackathon. The runs are recorded in [docs/hackathon/COMPARISON.md](docs/hackathon/COMPARISON.md); here are the honest numbers.

- Skills alone often work. In two tasks (a second ball in a game, and a web app with routing, a validated login form and a chart page), an agent with only the Forge skills passed its own tests without calling this server.
- What changed with `get-api`: the same web-app prompt was run three times with the server. The first run made 55 calls, 24 of them `read-file`. The second made 59, 32 of them `read-file`. After `get-api` was added, the third made 23 calls, 0 of them `read-file`.
- Each prompt was run once per setup, so this is a signal, not a benchmark. The early `validate-imports` also rejected three real names; that parser bug is fixed.

## Use it from code

```js
import { createServer } from "inglorious-mcp"

const server = createServer() // or createServer({ slim: true })
```

`createServer()` returns an `McpServer` to connect to any transport.

## Development

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm test     # builds the corpus first if data/corpus.json is missing
```

## License

MIT. The bundled corpus is generated from Inglorious Forge, which is MIT licensed, Copyright (c) Inglorious Coderz Srl.
