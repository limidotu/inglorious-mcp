import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { getApiText } from "../tools/api.js"
import { validateImportsText } from "../tools/validate.js"
import { makeEmptyProject, makeProject } from "./fixture-project.js"
import { exportedNames, resolveExport } from "./modules.js"
import { resolveEntry, Workspace } from "./sources.js"

let project
let empty

beforeAll(() => {
  project = makeProject({
    "src/app.js": [
      'import { greet, missing } from "@inglorious/alpha"',
      'import { onlyInstalled } from "@inglorious/web/form"',
      "greet(missing, onlyInstalled)",
      "",
    ].join("\n"),
    "src/bad.js": 'import { nope } from "@inglorious/alpha/nowhere"\n',
  })
  empty = makeEmptyProject()
})

afterAll(() => {
  project.cleanup()
  empty.cleanup()
})

const corpusOnly = { corpus: { packages: [], sources: {} } }

describe("re-export chains", () => {
  it("follows a name through another package to its real declaration", () => {
    const ws = new Workspace(corpusOnly.corpus, project.dir)
    const alpha = ws.source("alpha")
    const entry = resolveEntry(alpha, "")
    const found = resolveExport(ws, alpha, entry.types, "greet")
    expect(found.kind).toBe("decl")
    expect(found.source.npm).toBe("@inglorious/beta")
    expect(found.file).toBe("types/inner.d.ts")
    expect(found.hops.length).toBeGreaterThan(0)
  })

  it("follows `export { a as b } from` and star re-exports, and survives a cycle", () => {
    const ws = new Workspace(corpusOnly.corpus, project.dir)
    const beta = ws.source("beta")
    const entry = resolveEntry(beta, "")
    expect(resolveExport(ws, beta, entry.types, "renamed").name).toBe("source")
    expect(resolveExport(ws, beta, entry.types, "greet").file).toBe(
      "types/inner.d.ts",
    )
    expect(resolveExport(ws, beta, entry.types, "nothing")).toBeNull()
    expect([...exportedNames(ws, beta, entry.types).keys()].sort()).toEqual([
      "GreetOptions",
      "greet",
      "renamed",
      "source",
    ])
  })

  it("resolves a wildcard subpath of the exports map", () => {
    const ws = new Workspace(corpusOnly.corpus, project.dir)
    const entry = resolveEntry(ws.source("beta"), "deep/long.js")
    expect(entry).toMatchObject({
      key: "./deep/*.js",
      types: "types/deep/long.d.ts",
      js: "src/deep/long.js",
    })
  })

  it("shows the real declaration and where it lives in get-api", () => {
    const text = getApiText(["@inglorious/alpha"], ["greet"], {
      projectDir: project.dir,
    })
    expect(text).toMatch(
      /### greet \(function\) in @inglorious\/beta 2\.0\.0 \(installed\) types\/inner\.d\.ts/,
    )
    expect(text).toMatch(
      /real declaration: @inglorious\/beta\/types\/inner\.d\.ts/,
    )
    expect(text).toMatch(/Greets by name\./)
    expect(text).toMatch(/return `hello \$\{name\}`/)
  })

  it("resolves the re-export stub of a real package to the real declaration", () => {
    const text = getApiText(["@inglorious/web/test"], ["createMockApi"], {
      projectDir: empty.dir,
    })
    expect(text).toMatch(/### createMockApi \(function\) in @inglorious\/store/)
    expect(text).toMatch(/export function createMockApi/)
    expect(text).toMatch(/implementation \(@inglorious\/store\/src\/test\.js/)
  })
})

describe("installed or corpus", () => {
  it("answers from the installed package and says its version", () => {
    const text = getApiText(["@inglorious/web/form"], [], {
      projectDir: project.dir,
    })
    expect(text).toMatch(/@inglorious\/web 99\.1\.0 \(installed\)/)
    expect(text).toMatch(/onlyInstalled/)
    expect(text).toMatch(/Installed 99\.1\.0, corpus snapshot \d+\.\d+\.\d+/)
  })

  it("falls back to the corpus snapshot, labelled with its version", () => {
    const text = getApiText(["@inglorious/web/form"], [], {
      projectDir: empty.dir,
    })
    expect(text).toMatch(/@inglorious\/web \d+\.\d+\.\d+ \(corpus snapshot\)/)
    expect(text).toMatch(/getFieldValue/)
    expect(text).not.toMatch(/\(installed\)/)
  })

  it("uses the installed copy for some packages and the corpus for the rest", () => {
    const text = getApiText(["@inglorious/web/form", "@inglorious/store"], [], {
      projectDir: project.dir,
    })
    expect(text).toMatch(/## @inglorious\/web\/form {2}\(@inglorious\/web 99/)
    expect(text).toMatch(
      /## @inglorious\/store {2}\(@inglorious\/store \S+ \(corpus snapshot\)/,
    )
  })

  it("reads the project's own directory by default", () => {
    expect(getApiText(["@inglorious/web/form"])).toMatch(/corpus snapshot/)
  })
})

describe("detail and caps", () => {
  const jumpable = "@inglorious/engine/behaviors/physics/jumpable.js"

  it("returns signatures only for brief, and more for full", () => {
    const options = { projectDir: empty.dir }
    const brief = getApiText([jumpable], ["jumpable"], {
      ...options,
      detail: "brief",
    })
    const full = getApiText([jumpable], ["jumpable"], options)
    expect(brief).toMatch(/export function jumpable/)
    expect(brief).not.toMatch(/implementation \(|usage:|types it uses/)
    expect(full).toMatch(/implementation \(/)
    expect(full).toMatch(/notifies: land/)
    expect(full.length).toBeGreaterThan(brief.length)
  })

  it("shows at most about 25 lines of implementation", () => {
    const text = getApiText(["@inglorious/beta/deep/long.js"], ["long"], {
      projectDir: project.dir,
    })
    const block = /implementation \([^\n]*\n```js\n([\s\S]*?)\n```/.exec(
      text,
    )[1]
    const shown = block.split("\n").filter((line) => !line.includes("// ..."))
    expect(shown.length).toBeLessThanOrEqual(25)
    expect(text).toMatch(/lines left out/)
    expect(text).toMatch(/notifies: done/)
  })

  it("gives at most 2 usages of 12 lines and 2 doc paragraphs per symbol", () => {
    const text = getApiText(["@inglorious/store"], ["createStore"], {
      projectDir: empty.dir,
    })
    const usage =
      /\nusage:\n([\s\S]*?)(?=\ndocs:|\n### |\ndoc:|$)/.exec(text)?.[1] ?? ""
    const blocks = [...usage.matchAll(/```js\n([\s\S]*?)\n```/g)]
    expect(blocks.length).toBeGreaterThan(0)
    expect(blocks.length).toBeLessThanOrEqual(2)
    for (const block of blocks)
      expect(block[1].split("\n").length).toBeLessThanOrEqual(12)
    const docs = /\ndocs:\n((?:- .*\n?)*)/.exec(text)?.[1] ?? ""
    expect(docs.split("\n").filter(Boolean).length).toBeLessThanOrEqual(2)
  })

  it("keeps the whole answer bounded and says what was cut", () => {
    const text = getApiText(
      [
        "@inglorious/store",
        "@inglorious/engine",
        "@inglorious/utils/vector.js",
        "@inglorious/ui/controls/input",
      ],
      [],
      { projectDir: empty.dir },
    )
    expect(text.length).toBeLessThanOrEqual(60_000)
    expect(text).toMatch(/\[cut: |\[details/)
  })
})

describe("validate-imports with files", () => {
  it("checks a file against the installed exports", () => {
    const text = validateImportsText(undefined, undefined, {
      files: ["src/app.js"],
      projectDir: project.dir,
    })
    expect(text).toMatch(/validate-imports for src\/app\.js/)
    expect(text).toMatch(/✅ greet from @inglorious\/alpha/)
    expect(text).toMatch(/❌ missing from @inglorious\/alpha/)
    expect(text).toMatch(/✅ onlyInstalled from @inglorious\/web\/form/)
    expect(text).toMatch(
      /Checked against installed: .*@inglorious\/alpha 1\.0\.0/,
    )
  })

  it("takes several files and reports unreadable and outside paths", () => {
    const text = validateImportsText(undefined, undefined, {
      files: ["src/bad.js", "src/none.js", "../outside.js"],
      projectDir: project.dir,
    })
    expect(text).toMatch(/unknown subpath "\.\/nowhere"/)
    expect(text).toMatch(/❌ src\/none\.js: cannot read/)
    expect(text).toMatch(/❌ \.\.\/outside\.js: outside the project/)
  })

  it("still checks pasted code, against the corpus when nothing is installed", () => {
    const text = validateImportsText(
      'import { getFieldValue } from "@inglorious/web/form"',
      undefined,
      { projectDir: empty.dir },
    )
    expect(text).toMatch(/✅ getFieldValue/)
    expect(text).not.toMatch(/Checked against installed/)
  })
})
