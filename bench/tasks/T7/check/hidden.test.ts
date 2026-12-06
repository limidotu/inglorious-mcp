import { createGame } from "@inglorious/engine/test.js"
import { beforeEach, describe, expect, it } from "vitest"

import animated from "@/animated.ts"

type Pos = [number, number, number]
type Sprite = { state: string; value: number }

describe("hidden: animation scene", () => {
  let game: ReturnType<typeof createGame>
  const walker = () => game.entity("walker")
  const pos = () => walker().position as Pos
  const sprite = () => walker().sprite as Sprite
  const strides = () => game.entity("strides").count as number
  const flashes = () => game.entity("beacon").flashes as number

  beforeEach(() => {
    game = createGame({
      ...animated,
      entities: structuredClone(animated.entities),
    })
  })

  it("has the named entities and types", () => {
    expect(game.entity("game").type).toBe("Game")
    expect(game.entity("beacon").type).toBe("Beacon")
    expect(game.entity("walker").type).toBe("Walker")
    expect(game.entity("strides").type).toBe("Strides")
    expect(game.entity("strides").count).toBe(0)
    expect(game.entity("beacon").flashes).toBe(0)
    expect(game.entity("beacon").isLit).toBe(false)
  })

  it("the beacon flashes about five times a second, not every frame", () => {
    game.advance(2)
    expect(flashes()).toBeGreaterThanOrEqual(8)
    expect(flashes()).toBeLessThanOrEqual(10)
  })

  it("the beacon flips its light on each flash", () => {
    game.advance(2)
    expect(game.entity("beacon").isLit).toBe(flashes() % 2 === 1)
  })

  it("the walker walks right at 60 units per second", () => {
    const [x0, y0] = pos()
    game.advance(1)
    const dx = pos()[0] - x0
    expect(dx).toBeGreaterThan(54)
    expect(dx).toBeLessThan(66)
    expect(pos()[1]).toBe(y0)
  })

  it("the walker plays walk while walking, then idle once stopped at x = 400", () => {
    game.advance(1)
    expect(sprite().state).toBe("walk")
    expect([0, 1, 2, 3]).toContain(sprite().value)
    game.advance(5)
    expect(Math.abs(pos()[0] - 400)).toBeLessThan(1)
    expect(sprite().state).toBe("idle")
    const x = pos()[0]
    game.advance(2)
    expect(pos()[0]).toBe(x)
    expect(sprite().state).toBe("idle")
  })

  it("the walk animation cycles through four frames about every 0.45 seconds", () => {
    const seen = new Set<number>()
    for (let i = 0; i < 150; i++) {
      game.step()
      seen.add(sprite().value)
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3])
  })

  it("counts a stride per completed walk cycle", () => {
    game.advance(2)
    expect(strides()).toBeGreaterThanOrEqual(3)
    expect(strides()).toBeLessThanOrEqual(5)
  })

  it("stops counting strides once idle", () => {
    game.advance(6)
    const n = strides()
    expect(n).toBeGreaterThanOrEqual(8)
    expect(n).toBeLessThanOrEqual(13)
    game.advance(3)
    expect(strides()).toBe(n)
  })
})
