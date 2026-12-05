import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, it } from "vitest"

import arcade from "@/arcade.ts"

type Pos = [number, number, number]

describe("hidden: arcade", () => {
  let game: ReturnType<typeof createGame>
  const pos = () => game.entity("ship").position as Pos

  beforeEach(() => {
    game = createGame({ ...arcade, entities: structuredClone(arcade.entities) })
  })

  it("has the named entities and types", () => {
    expect(game.entity("game").type).toBe("Game")
    expect(game.entity("ship").type).toBe("Ship")
    expect(game.entity("ship").maxSpeed).toBe(200)
    expect(game.entity("tally").type).toBe("Tally")
    expect(game.entity("tally").points).toBe(0)
    const [x, , z] = pos()
    expect(Math.abs(x - 400)).toBeLessThan(1)
    expect(Math.abs(z - 300)).toBeLessThan(1)
  })

  it("moves about 200 units per second right and left", () => {
    const [x0] = pos()
    game.hold("ArrowRight", 62)
    const dx = pos()[0] - x0
    expect(dx).toBeGreaterThan(180)
    expect(dx).toBeLessThan(215)
    const [x1] = pos()
    game.hold("ArrowLeft", 62)
    const back = x1 - pos()[0]
    expect(back).toBeGreaterThan(180)
    expect(back).toBeLessThan(215)
  })

  it("moves on the depth axis with up and down, in opposite directions", () => {
    const z0 = pos()[2]
    game.hold("ArrowUp", 31)
    const up = pos()[2] - z0
    const z1 = pos()[2]
    game.hold("ArrowDown", 31)
    const down = pos()[2] - z1
    expect(Math.abs(up)).toBeGreaterThan(80)
    expect(Math.abs(up)).toBeLessThan(110)
    expect(Math.sign(up)).toBe(-Math.sign(down))
  })

  it("ignores other keys", () => {
    const before = [...pos()]
    game.hold("KeyD", 30)
    game.hold("Space", 30)
    expect(pos()).toEqual(before)
  })

  it("stays inside 800 x 600 whichever way it is pushed", () => {
    for (const key of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) {
      game.hold(key, 400)
      const [x, , z] = pos()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(800)
      expect(z).toBeGreaterThanOrEqual(0)
      expect(z).toBeLessThanOrEqual(600)
    }
    // After holding right for a long time it is at the right edge, not past it.
    game.hold("ArrowRight", 400)
    expect(pos()[0]).toBeGreaterThan(700)
    expect(pos()[0]).toBeLessThanOrEqual(800)
  })

  it("counts pickups", () => {
    game.notify("pickup")
    game.step()
    expect(game.entity("tally").points).toBe(1)
    game.notify("pickup", 5)
    game.step()
    expect(game.entity("tally").points).toBe(6)
    expect(game.entity("tally").value).toBe("Score: 6")
  })
})
