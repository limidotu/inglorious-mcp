import { createStore } from "@inglorious/store"
import { describe, expect, it } from "vitest"

import { Counter, legacyEntities, Todos } from "@/store/legacy"

function makeStore() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createStore<any, any, any>({
    types: { Counter, Todos },
    entities: structuredClone(legacyEntities),
  })
}

type S = ReturnType<typeof makeStore>
const counter = (s: S) => (s.getState() as any).counter.value as number
const items = (s: S) =>
  (s.getState() as any).todos.items as {
    id: number
    text: string
    done: boolean
  }[]

describe("hidden: ported counter", () => {
  it("starts at zero with the right entity types", () => {
    const s = makeStore()
    expect((s.getState() as any).counter.type).toBe("Counter")
    expect((s.getState() as any).todos.type).toBe("Todos")
    expect(counter(s)).toBe(0)
  })

  it("increments, decrements, incrementBy and reset", () => {
    const s = makeStore()
    s.notify("#counter:increment")
    s.notify("#counter:increment")
    expect(counter(s)).toBe(2)
    s.notify("#counter:incrementBy", 5)
    expect(counter(s)).toBe(7)
    s.notify("#counter:decrement")
    expect(counter(s)).toBe(6)
    s.notify("#counter:reset")
    expect(counter(s)).toBe(0)
  })

  it("never goes below zero", () => {
    const s = makeStore()
    s.notify("#counter:decrement")
    s.notify("#counter:decrement")
    expect(counter(s)).toBe(0)
    s.notify("#counter:incrementBy", 1)
    s.notify("#counter:decrement")
    s.notify("#counter:decrement")
    expect(counter(s)).toBe(0)
  })
})

describe("hidden: ported todos", () => {
  it("adds trimmed todos with sequential ids and ignores blanks", () => {
    const s = makeStore()
    s.notify("#todos:addTodo", "  one ")
    s.notify("#todos:addTodo", "   ")
    s.notify("#todos:addTodo", "")
    s.notify("#todos:addTodo", "two")
    expect(items(s)).toEqual([
      { id: 1, text: "one", done: false },
      { id: 2, text: "two", done: false },
    ])
    expect((s.getState() as any).todos.nextId).toBe(3)
  })

  it("does not reuse ids after removal", () => {
    const s = makeStore()
    s.notify("#todos:addTodo", "a")
    s.notify("#todos:addTodo", "b")
    s.notify("#todos:removeTodo", 2)
    s.notify("#todos:addTodo", "c")
    expect(items(s).map((t) => t.id)).toEqual([1, 3])
  })

  it("toggles, ignoring unknown ids", () => {
    const s = makeStore()
    s.notify("#todos:addTodo", "a")
    s.notify("#todos:toggleTodo", 1)
    expect(items(s)[0].done).toBe(true)
    s.notify("#todos:toggleTodo", 99)
    expect(items(s)[0].done).toBe(true)
    s.notify("#todos:toggleTodo", 1)
    expect(items(s)[0].done).toBe(false)
  })

  it("removes and clears done", () => {
    const s = makeStore()
    for (const t of ["a", "b", "c"]) s.notify("#todos:addTodo", t)
    s.notify("#todos:toggleTodo", 1)
    s.notify("#todos:toggleTodo", 3)
    s.notify("#todos:clearDone")
    expect(items(s).map((t) => t.text)).toEqual(["b"])
    s.notify("#todos:removeTodo", 2)
    expect(items(s)).toEqual([])
  })
})
