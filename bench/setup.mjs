// One-off: installs the MCP server from npm and scaffolds the two fixtures
// with the published create packages. Writes bench/fixtures.json.
//   BENCH_ROOT=<dir> node bench/setup.mjs [--force]
import { spawnSync } from "node:child_process"
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"

import { BENCH_DIR, FIXTURES_DIR, pnpm, ROOT, TOOLS_DIR } from "./lib.mjs"

const MCP_VERSION = "0.1.1"
const APP_CREATE = process.env.CREATE_APP_VERSION ?? "latest"
const GAME_CREATE = process.env.CREATE_GAME_VERSION ?? "latest"
const force = process.argv.includes("--force")

function must(label, run) {
  if (!run.ok) throw new Error(`${label} failed\n${run.out}`)
  return run
}

function sh(command, args, cwd) {
  const done = spawnSync([command, ...args].join(" "), {
    cwd,
    shell: true,
    encoding: "utf8",
  })
  return { ok: done.status === 0, out: `${done.stdout}${done.stderr}` }
}

function version(pkg) {
  return sh("npm", ["view", pkg, "version"], ROOT).out.trim()
}

// create-app/create-game link the skills into .claude/skills with absolute
// symlinks, which break when the fixture is copied. Replace them with real
// copies of .agents/skills, which is where the CLI puts the files.
function materializeSkills(dir) {
  rmSync(join(dir, ".claude", "skills"), { recursive: true, force: true })
  cpSync(join(dir, ".agents", "skills"), join(dir, ".claude", "skills"), {
    recursive: true,
  })
}

function installed(dir, name) {
  const pkg = join(dir, "node_modules", ...name.split("/"), "package.json")
  return JSON.parse(readFileSync(pkg, "utf8")).version
}

mkdirSync(ROOT, { recursive: true })

// 1. The MCP server, installed from npm (not dlx, so startup is not timed).
if (force) rmSync(TOOLS_DIR, { recursive: true, force: true })
mkdirSync(TOOLS_DIR, { recursive: true })
if (!existsSync(join(TOOLS_DIR, "package.json")))
  writeFileSync(
    join(TOOLS_DIR, "package.json"),
    '{"name":"bench-tools","private":true}\n',
  )
must(
  "install inglorious-mcp",
  sh(
    "npm",
    ["install", `inglorious-mcp@${MCP_VERSION}`, "--save-exact"],
    TOOLS_DIR,
  ),
)

// 2. The fixtures.
if (force) rmSync(FIXTURES_DIR, { recursive: true, force: true })
mkdirSync(FIXTURES_DIR, { recursive: true })
const appCreate = version(`@inglorious/create-app@${APP_CREATE}`)
const gameCreate = version(`@inglorious/create-game@${GAME_CREATE}`)
const app = join(FIXTURES_DIR, "app")
const game = join(FIXTURES_DIR, "game")

if (!existsSync(app)) {
  must(
    "create-app",
    pnpm(
      [
        "create",
        `@inglorious/app@${appCreate}`,
        "app",
        "--template=ts",
        "--syntax=jsx",
        "--no-ui",
        "--no-routing",
        "--no-mobile",
        "--no-analytics",
        "--no-push",
        "--no-pwa",
        "--no-auth",
        "--skills",
      ],
      FIXTURES_DIR,
    ),
  )
  // T3 ports a Redux Toolkit slice, so the app has the dependency.
  must("add RTK", pnpm(["add", "@reduxjs/toolkit"], app))
  // T4 draws charts, so the app has the charts package for both configs.
  must("add charts", pnpm(["add", "@inglorious/charts"], app))
  // T6 (held out) builds a table and a picker from the ui package.
  must("add ui", pnpm(["add", "@inglorious/ui"], app))
  materializeSkills(app)
}
if (!existsSync(game)) {
  must(
    "create-game",
    pnpm(
      [
        "create",
        `@inglorious/game@${gameCreate}`,
        "game",
        "--template=ts",
        "--no-pwa",
        "--no-mobile",
        "--skills",
      ],
      FIXTURES_DIR,
    ),
  )
  // The published template imports renderer-2d/text.js, which the published
  // renderer-2d does not have yet (it is shapes/text.js). Without this the
  // pristine template fails its own tests and typecheck.
  for (const file of ["src/types/score.ts", "types/score.d.ts"]) {
    const path = join(game, file)
    writeFileSync(
      path,
      readFileSync(path, "utf8").replace(
        "renderer-2d/text.js",
        "renderer-2d/shapes/text.js",
      ),
    )
  }
  materializeSkills(game)
}
for (const dir of [app, game]) must(`install ${dir}`, pnpm(["install"], dir))

const manifest = {
  builtAt: new Date().toISOString(),
  inglorious_mcp: installed(TOOLS_DIR, "inglorious-mcp"),
  create_app: appCreate,
  create_game: gameCreate,
  app: Object.fromEntries(
    [
      "@inglorious/web",
      "@inglorious/store",
      "@reduxjs/toolkit",
      "@inglorious/charts",
      "@inglorious/ui",
    ].map((n) => [n, installed(app, n)]),
  ),
  game: Object.fromEntries(
    [
      "@inglorious/engine",
      "@inglorious/renderer-2d",
      "@inglorious/store",
      "@inglorious/utils",
    ].map((n) => [n, installed(game, n)]),
  ),
  skills: {
    app: "app/.claude/skills (copy of .agents/skills)",
    game: "game/.claude/skills (copy of .agents/skills)",
  },
}
writeFileSync(
  join(BENCH_DIR, "fixtures.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
)
console.log(JSON.stringify(manifest, null, 2))
