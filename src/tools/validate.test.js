import { describe, expect, it } from "vitest"

import { loadCorpus } from "../corpus/load.js"
import { validateImportsText } from "./validate.js"

const SOURCE_FILE = /\.(m?[jt]sx?|ijs|its|vue)$/

describe("validateImportsText", () => {
  it("accepts every @inglorious import of every example", () => {
    const failures = []
    let checked = 0
    for (const example of loadCorpus().examples) {
      for (const file of example.files) {
        if (
          !SOURCE_FILE.test(file.path) ||
          !file.content.includes("@inglorious/")
        )
          continue
        const label = `${example.name}/${file.path}`
        const lines = validateImportsText(file.content, label).split("\n")
        checked++
        failures.push(
          ...lines
            .filter((line) => line.startsWith("❌"))
            .map((line) => `${label}: ${line}`),
        )
      }
    }
    expect(checked).toBeGreaterThan(0)
    expect(failures).toEqual([])
  })

  it("rejects useStore from the web root", () => {
    expect(
      validateImportsText(`import { useStore } from "@inglorious/web"`),
    ).toMatch(/❌ useStore/)
  })

  it("rejects createGame from the engine root, which has none", () => {
    expect(
      validateImportsText(`import { createGame } from "@inglorious/engine"`),
    ).toMatch(/❌ @inglorious\/engine.*no root entry/)
  })

  it("accepts getFieldValue from web/form", () => {
    expect(
      validateImportsText(
        `import { getFieldValue } from "@inglorious/web/form"`,
      ),
    ).toMatch(/✅ getFieldValue/)
  })

  it("accepts setRoutes from web/router", () => {
    expect(
      validateImportsText(`import { setRoutes } from "@inglorious/web/router"`),
    ).toMatch(/✅ setRoutes/)
  })

  it("rejects the CLI packages, which cannot be imported", () => {
    const text = validateImportsText(
      `import { x } from "@inglorious/create-app"\nimport "@inglorious/create-game"`,
    )
    expect(text).toMatch(
      /❌ @inglorious\/create-app.*pnpm create @inglorious\/app/,
    )
    expect(text).toMatch(
      /❌ @inglorious\/create-game.*pnpm create @inglorious\/game/,
    )
  })

  it("reports unknown subpaths and checks require calls", () => {
    const text = validateImportsText(
      [
        `import { Router } from "@inglorious/web/nope"`,
        `const { createSelector } = require("@inglorious/store")`,
      ].join("\n"),
    )
    expect(text).toMatch(/unknown subpath/)
    expect(text).toMatch(/createSelector from @inglorious\/store/)
  })

  it("says so when there is nothing to check", () => {
    expect(validateImportsText("const a = 1")).toMatch(/No @inglorious imports/)
  })
})

describe("validateImportsText with type-only imports", () => {
  const errors = (code) =>
    validateImportsText(code)
      .split("\n")
      .filter((line) => line.startsWith("❌"))

  it("accepts `import type` of a real type export", () => {
    expect(errors(`import type { Api } from "@inglorious/web"`)).toEqual([])
  })

  it("rejects an invented type name and lists what exists", () => {
    const [line] = errors(`import type { Nope } from "@inglorious/web"`)
    expect(line).toMatch(/❌ Nope from @inglorious\/web.*unknown export/)
    expect(line).toMatch(/html/)
  })

  it("accepts inline type specifiers next to values", () => {
    expect(errors(`import { type Api, html } from "@inglorious/web"`)).toEqual(
      [],
    )
    expect(
      errors(`import { type Nope, html } from "@inglorious/web"`),
    ).toHaveLength(1)
  })

  it("accepts default and namespace type imports", () => {
    expect(
      errors(`import type base from "@inglorious/eslint-config/base"`),
    ).toEqual([])
    expect(errors(`import type * as Web from "@inglorious/web"`)).toEqual([])
    expect(errors(`import type Web from "@inglorious/web"`)).toHaveLength(1)
  })

  it("checks type re-exports", () => {
    expect(errors(`export type { Api } from "@inglorious/web"`)).toEqual([])
    expect(errors(`export { type Api, html } from "@inglorious/web"`)).toEqual(
      [],
    )
    expect(errors(`export type { Nope } from "@inglorious/web"`)).toHaveLength(
      1,
    )
  })

  it("handles multi-line forms", () => {
    const lines = (...parts) => parts.join("\n")
    expect(
      errors(
        lines(
          `import type {`,
          `  Api,`,
          `  MountOptions,`,
          `} from "@inglorious/web"`,
        ),
      ),
    ).toEqual([])
    expect(
      errors(
        lines(
          `import {`,
          `  type Api,`,
          `  type Nope,`,
          `  html,`,
          `} from "@inglorious/web"`,
        ),
      ),
    ).toHaveLength(1)
    expect(
      errors(
        lines(`export {`, `  type Api,`, `  html,`, `} from "@inglorious/web"`),
      ),
    ).toEqual([])
  })

  it("reads types from the .d.ts of wildcard and types-only entries", () => {
    const code = [
      `import type { Render } from "@inglorious/engine"`,
      `import type { RectangleEntity } from "@inglorious/renderer-2d/shapes/rectangle.js"`,
      `import type { Vector3 } from "@inglorious/utils/vector.js"`,
    ].join("\n")
    expect(errors(code)).toEqual([])
    expect(
      errors(`import type { Nope } from "@inglorious/engine"`),
    ).toHaveLength(1)
  })

  it("still rejects value imports from a types-only entry", () => {
    expect(errors(`import { Render } from "@inglorious/engine"`)).toHaveLength(
      1,
    )
    expect(
      errors(`import { type Render, nope } from "@inglorious/engine"`),
    ).toHaveLength(1)
  })

  it("keeps a type name in a value position as it was", () => {
    expect(
      validateImportsText(`import { Api } from "@inglorious/web"`),
    ).toMatch(/✅ Api from @inglorious\/web.*\(type\)/)
  })
})
