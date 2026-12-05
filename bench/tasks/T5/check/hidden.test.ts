import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, it } from "vitest"

import platformer from "@/platformer.ts"

type Pos = [number, number, number]

describe("hidden: platformer", () => {
  let game: ReturnType<typeof createGame>
  const pos = () => game.entity("hero").position as Pos
  const count = () => game.entity("landings").count as number

  beforeEach(() => {
    game = createGame({
      ...platformer,
      entities: structuredClone(platformer.entities),
    })
    game.advance(0.5)
  })

  it("has the named entities and types", () => {
    expect(game.entity("game").type).toBe("Game")
    expect(game.entity("ground").type).toBe("Platform")
    expect(game.entity("hero").type).toBe("Hero")
    expect(game.entity("landings").type).toBe("Landings")
    expect(game.entity("landings").count).toBeGreaterThanOrEqual(0)
  })

  it("stands on the floor", () => {
    expect(Math.abs(pos()[1] - 56)).toBeLessThan(1)
    expect(Math.abs(pos()[0] - 400)).toBeLessThan(1)
  })

  it("runs at about 200 units per second, both ways", () => {
    const [x0] = pos()
    game.hold("ArrowRight", 62)
    const dx = pos()[0] - x0
    expect(dx).toBeGreaterThan(170)
    expect(dx).toBeLessThan(215)
    const [x1] = pos()
    game.hold("ArrowLeft", 62)
    expect(x1 - pos()[0]).toBeGreaterThan(170)
    expect(x1 - pos()[0]).toBeLessThan(215)
    expect(Math.abs(pos()[1] - 56)).toBeLessThan(1)
  })

  it("jumps about 100 units high and lands back on the floor", () => {
    const y0 = pos()[1]
    let peak = y0
    game.notify("keyboardKeyDown", "Space").step(1).notify("keyboardKeyUp", "Space")
    for (let i = 0; i < 200; i++) {
      game.step()
      peak = Math.max(peak, pos()[1])
    }
    expect(peak - y0).toBeGreaterThan(85)
    expect(peak - y0).toBeLessThan(115)
    expect(Math.abs(pos()[1] - y0)).toBeLessThan(1)
  })

  it("can jump twice in the air, but not three times", () => {
    const y0 = pos()[1]
    const press = () => {
      game.notify("keyboardKeyDown", "Space").step(1).notify("keyboardKeyUp", "Space").step(1)
    }
    press()
    game.step(15)
    press()
    let peak = y0
    for (let i = 0; i < 150; i++) {
      game.step()
      peak = Math.max(peak, pos()[1])
    }
    expect(peak - y0).toBeGreaterThan(130)

  })

  it("ignores a third press in the air", () => {
    const press = () => {
      game.notify("keyboardKeyDown", "Space").step(1).notify("keyboardKeyUp", "Space").step(1)
    }
    press()
    game.step(15)
    press()
    game.step(10)
    const vyBefore = game.entity("hero").vy as number
    press()
    expect(vyBefore).toBeGreaterThan(0)
    expect(game.entity("hero").vy as number).toBeLessThan(vyBefore)
  })

  it("counts one more landing each time it lands", () => {
    const c0 = count()
    game.notify("keyboardKeyDown", "Space").step(1).notify("keyboardKeyUp", "Space")
    game.advance(2)
    expect(count()).toBe(c0 + 1)
    game.notify("keyboardKeyDown", "Space").step(1).notify("keyboardKeyUp", "Space")
    game.advance(2)
    expect(count()).toBe(c0 + 2)
    expect(game.entity("landings").value).toBe(`Landings: ${c0 + 2}`)
  })
})
