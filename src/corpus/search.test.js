import { describe, expect, it } from "vitest"

import { loadCorpus } from "./load.js"
import { searchCorpus } from "./search.js"

const TOP_THREE = 3
const MANY_HITS = 4

describe("searchCorpus", () => {
  it("puts the store API reference in the top 3 for createStore", () => {
    const paths = pathsOf(searchCorpus("createStore", "all", MANY_HITS)).slice(
      0,
      TOP_THREE,
    )
    expect(paths).toContain("docs/store/docs/api/reference.md")
  })

  it("puts the web router page first for router", () => {
    const [first] = pathsOf(searchCorpus("router", "all", MANY_HITS))
    expect(first).toBe("docs/web/docs/featured/router.md")
  })

  it("narrows to a scope and a package", () => {
    const text = searchCorpus("store", "examples", MANY_HITS, "@inglorious/web")
    for (const line of text
      .split("\n")
      .filter((item) => /^\d+\. /.test(item))) {
      expect(line).toMatch(/^\d+\. \[example\] .*\(web\)/)
    }
  })

  it("says so when nothing matches", () => {
    expect(searchCorpus("zzqxjwv", "docs", MANY_HITS)).toMatch(/No hits/)
  })

  it("records the Forge snapshot it was built from", () => {
    const { forge } = loadCorpus()
    expect(forge.sha).toMatch(/^[0-9a-f]{40}$/)
    expect(forge.ref).toBeTruthy()
    expect(Number.isNaN(Date.parse(forge.date))).toBe(false)
    expect(forge.versions["@inglorious/web"]).toMatch(/^\d+\.\d+\.\d+/)
  })

  it("is built from a Forge release", () => {
    const corpus = loadCorpus()
    expect(corpus.docs.length).toBeGreaterThan(0)
    expect(corpus.skills.map((skill) => skill.name)).toContain("forge")
  })
})

function pathsOf(text) {
  return [...text.matchAll(/^\s+path: (.+)$/gm)].map((match) => match[1])
}

describe("searching the API", () => {
  it("ranks an exact symbol name first and names the get-api call", () => {
    const text = searchCorpus("jumpable", "all", MANY_HITS)
    const [first] = text.split(/\n\n/).slice(1)
    expect(first).toMatch(
      /^1\. \[api\] jumpable \(function; @inglorious\/engine\/behaviors\/physics\/jumpable\.js\)/,
    )
    expect(first).toMatch(
      /get-api \{"specs":\["@inglorious\/engine\/behaviors\/physics\/jumpable\.js"\],"names":\["jumpable"\]\}/,
    )
  })

  it("ranks the exact name first in every scope that has symbols", () => {
    for (const name of ["withRealtime", "createStore", "createMockApi"]) {
      for (const scope of ["all", "api"]) {
        expect(searchCorpus(name, scope, MANY_HITS)).toMatch(
          new RegExp(String.raw`1\. \[api\] ${name} \(`),
        )
      }
    }
  })

  it("finds an event name, and says which symbol notifies it", () => {
    for (const event of ["land", "spriteAnimationEnd"]) {
      const text = searchCorpus(event, "all", MANY_HITS)
      expect(text).toMatch(
        new RegExp(
          String.raw`1\. \[api\] ${event} \(event, notified by \w+; @inglorious/engine/`,
        ),
      )
    }
  })

  it("finds a symbol by what its JSDoc says", () => {
    const text = searchCorpus(
      "stands on platform collision group",
      "api",
      MANY_HITS,
    )
    expect(text).toMatch(/\[api\] jumpable/)
  })

  it("keeps the api scope to symbols, and the other scopes free of them", () => {
    const api = searchCorpus("chart realtime", "api", MANY_HITS)
    expect(
      api.match(/^\d+\. \[(\w+)\]/gm).every((line) => line.includes("[api]")),
    ).toBe(true)
    expect(searchCorpus("jumpable", "docs", MANY_HITS)).not.toMatch(/\[api\]/)
  })

  it("lets a doc page titled by the word still come first for its lowercase name", () => {
    const [first] = pathsOf(searchCorpus("router", "all", MANY_HITS))
    expect(first).toBe("docs/web/docs/featured/router.md")
  })

  it("indexes the symbols of the corpus, with their members and events", () => {
    const { symbols } = loadCorpus()
    const jumpable = symbols.find((symbol) => symbol.name === "jumpable")
    expect(jumpable.members).toEqual(["create", "jump", "update"])
    expect(jumpable.events).toContain("land")
    expect(
      symbols.some(
        (symbol) =>
          symbol.kind === "event" && symbol.name === "spriteAnimationEnd",
      ),
    ).toBe(true)
  })
})
