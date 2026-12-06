// A throwaway project with fake @inglorious packages installed in its node_modules, for tests.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

const LONG_BODY = Array.from(
  { length: 60 },
  (_, at) => `    step${at}(entity)`,
).join("\n")

const BETA_FILES = {
  "package.json": JSON.stringify({
    name: "@inglorious/beta",
    version: "2.0.0",
    type: "module",
    exports: {
      ".": { types: "./types/index.d.ts", import: "./src/index.js" },
      "./deep/*.js": {
        types: "./types/deep/*.d.ts",
        import: "./src/deep/*.js",
      },
    },
  }),
  // The root re-exports from a sibling and from a folder, and loops back to itself.
  "types/index.d.ts": [
    'export * from "./inner.js"',
    'export { source as renamed } from "./inner.js"',
    'export * from "./loop.js"',
    "",
  ].join("\n"),
  "types/loop.d.ts": 'export * from "./index.js"\n',
  "types/inner.d.ts": [
    "/** Greets by name. */",
    "export function greet(name: string): string",
    "",
    "/** The place greetings come from. */",
    "export function source(): string",
    "",
    "/** Options for `greet`. */",
    "export interface GreetOptions {",
    "  loud?: boolean",
    "}",
    "",
  ].join("\n"),
  "src/index.js":
    'export * from "./inner.js"\nexport { source as renamed } from "./inner.js"\n',
  "src/inner.js": [
    "export function greet(name) {",
    "  return `hello ${name}`",
    "}",
    "",
    "export function source() {",
    '  return "beta"',
    "}",
    "",
  ].join("\n"),
  "types/deep/long.d.ts": [
    "/** Runs every step. Notifies `done` at the end. */",
    "export function long(): { run(entity: object): void }",
    "",
  ].join("\n"),
  "src/deep/long.js": [
    "export function long() {",
    "  return {",
    "    run(entity) {",
    LONG_BODY,
    '      api.notify("done")',
    "    },",
    "  }",
    "}",
    "",
  ].join("\n"),
  // A test the package ships: where its own usage is found.
  "src/inner.test.js": [
    'import { greet } from "./inner.js"',
    "",
    'const text = greet("world")',
    "console.log(text)",
    "",
  ].join("\n"),
}

const ALPHA_FILES = {
  "package.json": JSON.stringify({
    name: "@inglorious/alpha",
    version: "1.0.0",
    type: "module",
    exports: {
      ".": { types: "./types/index.d.ts", import: "./src/index.js" },
    },
  }),
  // Everything comes from another package, by name and by star.
  "types/index.d.ts": [
    'export { greet } from "@inglorious/beta"',
    'export * from "@inglorious/beta"',
    "",
  ].join("\n"),
  "src/index.js":
    'export { greet } from "@inglorious/beta"\nexport * from "@inglorious/beta"\n',
}

const WEB_FILES = {
  "package.json": JSON.stringify({
    name: "@inglorious/web",
    version: "99.1.0",
    type: "module",
    exports: {
      "./form": { types: "./types/form.d.ts", import: "./src/form.js" },
    },
  }),
  "types/form.d.ts":
    "/** Installed form helper. */\nexport function onlyInstalled(): void\n",
  "src/form.js": "export function onlyInstalled() {}\n",
}

/** A project folder with the fake packages installed; `cleanup()` removes it. */
export function makeProject(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "inglorious-mcp-test-"))
  const put = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  for (const [name, set] of [
    ["alpha", ALPHA_FILES],
    ["beta", BETA_FILES],
    ["web", WEB_FILES],
  ]) {
    for (const [path, text] of Object.entries(set))
      put(`node_modules/@inglorious/${name}/${path}`, text)
  }
  put("package.json", JSON.stringify({ name: "fixture-project" }))
  for (const [path, text] of Object.entries(files)) put(path, text)
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

/** An empty folder: no package installed, so everything comes from the corpus. */
export function makeEmptyProject() {
  const dir = mkdtempSync(join(tmpdir(), "inglorious-mcp-empty-"))
  writeFileSync(join(dir, "package.json"), "{}")
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}
