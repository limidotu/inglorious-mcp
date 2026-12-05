import { createStore } from "@inglorious/store"
import { describe, expect, it } from "vitest"

import { LiveLine } from "@/app/latency"
import { Message } from "@/app/message"
import { entities } from "@/store/entities"

function makeStore() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createStore<any, any, any>({
    types: { Message, LiveLine },
    entities: structuredClone(entities),
  })
}

type S = ReturnType<typeof makeStore>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const chart = (s: S) => (s.getState() as any).latency
const push = (s: S, n: number, from = 0) => {
  for (let i = 0; i < n; i++) s.notify("#latency:streamPush", from + i + 100)
}

describe("hidden: live latency chart", () => {
  it("is a LiveLine entity named latency, with no samples", () => {
    const s = makeStore()
    expect(chart(s).type).toBe("LiveLine")
    expect(chart(s).data).toEqual([])
  })

  it("shows only the latest 20 samples while live", () => {
    const s = makeStore()
    push(s, 25)
    const c = chart(s)
    expect(c.data).toHaveLength(25)
    expect(c.brush.endIndex).toBe(24)
    expect(c.brush.endIndex - c.brush.startIndex + 1).toBe(20)
    expect(c.realtime.isPaused).toBe(false)
  })

  it("freezes on pause, holds samples back and adds them on play", () => {
    const s = makeStore()
    push(s, 25)
    s.notify("#latency:streamPause")
    expect(chart(s).realtime.isPaused).toBe(true)
    push(s, 3, 1000)
    expect(chart(s).data).toHaveLength(25)
    expect(chart(s).realtime.pending).toHaveLength(3)
    s.notify("#latency:streamPlay")
    expect(chart(s).realtime.isPaused).toBe(false)
    expect(chart(s).data).toHaveLength(28)
    expect(chart(s).realtime.pending).toHaveLength(0)
    expect(chart(s).brush.endIndex).toBe(27)
  })

  it("keeps at most 500 samples", () => {
    const s = makeStore()
    push(s, 600)
    expect(chart(s).data).toHaveLength(500)
  })
})
