import { describe, expect, it } from "vitest"

import { excerptOf } from "./excerpt.js"
import { importsOf, snippetOf, usageIndex } from "./usage.js"

const BODY = Array.from({ length: 80 }, (_, at) => `    work${at}()`).join("\n")

describe("excerptOf", () => {
  it("returns a short declaration whole", () => {
    const code = "export function a() {\n  return 1\n}"
    expect(excerptOf(code, 25)).toMatchObject({ text: code, elided: 0 })
  })

  it("keeps the outline of a long one within the line budget", () => {
    const code = `export function make() {\n  return {\n    first() {\n${BODY}\n    },\n    second() {\n      done()\n    },\n  }\n}`
    const { text, elided } = excerptOf(code, 25)
    const shown = text.split("\n").filter((line) => !line.includes("// ..."))
    expect(shown.length).toBeLessThanOrEqual(25)
    expect(elided).toBeGreaterThan(50)
    expect(text).toMatch(/second\(\) \{/)
    expect(text.startsWith("export function make() {")).toBe(true)
  })
})

describe("usage snippets", () => {
  const code = [
    'import { thing, other as renamed } from "@inglorious/x"',
    "",
    "const store = createStore({",
    "  types: {",
    "    Foo: [thing, renamed],",
    "  },",
    "})",
    ...Array.from({ length: 30 }, (_, at) => `store.step${at}()`),
  ].join("\n")

  it("reads named imports, with their local names", () => {
    expect(importsOf(code).imports).toEqual([
      { name: "thing", local: "thing", from: "@inglorious/x" },
      { name: "other", local: "renamed", from: "@inglorious/x" },
    ])
  })

  it("cuts a snippet to 12 lines from the first use, not the import", () => {
    const { imports, spans } = importsOf(code)
    const snippet = snippetOf(code, imports[0].local, spans)
    expect(snippet.code.split("\n").length).toBeLessThanOrEqual(12)
    expect(snippet.code).toMatch(/Foo: \[thing, renamed\]/)
    expect(snippet.code).not.toMatch(/^import/)
  })

  it("keeps a few uses per name, from different files", () => {
    const files = ["a", "b", "c", "d", "e"].map((name) => ({
      path: `${name}.js`,
      text: code,
    }))
    const index = usageIndex(files, (from) => from.startsWith("@inglorious/"))
    expect(index.thing.length).toBeLessThanOrEqual(3)
    expect(new Set(index.thing.map((use) => use.path)).size).toBe(
      index.thing.length,
    )
  })
})
