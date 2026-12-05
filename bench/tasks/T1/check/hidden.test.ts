import { createStore } from "@inglorious/store"
import { describe, expect, it } from "vitest"

import { Todos, visibleItems } from "@/app/todos"
import { entities } from "@/store/entities"

import { Message } from "@/app/message"

function makeStore() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createStore<any, any, any>({
    types: { Message, Todos },
    entities: structuredClone(entities),
  })
}

const todos = (store: ReturnType<typeof makeStore>) =>
  (store.getState() as any).todos as {
    items: { id: string; text: string; done: boolean }[]
    filter: string
  }

describe("hidden: todos behavior through the store", () => {
  it("registers a todos entity with the right initial state", () => {
    const state = todos(makeStore())
    expect(state.items).toEqual([])
    expect(state.filter).toBe("all")
    expect((makeStore().getState() as any).todos.type).toBe("Todos")
  })

  it("adds trimmed items in order, with unique ids", () => {
    const store = makeStore()
    store.notify("#todos:add", "  Buy milk ")
    store.notify("#todos:add", "Walk dog")
    const { items } = todos(store)
    expect(items.map((i) => i.text)).toEqual(["Buy milk", "Walk dog"])
    expect(items.every((i) => i.done === false)).toBe(true)
    expect(new Set(items.map((i) => i.id)).size).toBe(2)
    expect(typeof items[0].id).toBe("string")
  })

  it("ignores blank text", () => {
    const store = makeStore()
    store.notify("#todos:add", "")
    store.notify("#todos:add", "   ")
    expect(todos(store).items).toEqual([])
  })

  it("toggles an item and ignores unknown ids", () => {
    const store = makeStore()
    store.notify("#todos:add", "a")
    store.notify("#todos:add", "b")
    const [a, b] = todos(store).items
    store.notify("#todos:toggle", a.id)
    expect(todos(store).items.map((i) => i.done)).toEqual([true, false])
    store.notify("#todos:toggle", "nope")
    expect(todos(store).items.map((i) => i.done)).toEqual([true, false])
    store.notify("#todos:toggle", a.id)
    store.notify("#todos:toggle", b.id)
    expect(todos(store).items.map((i) => i.done)).toEqual([false, true])
  })

  it("sets the filter", () => {
    const store = makeStore()
    store.notify("#todos:filterSet", "done")
    expect(todos(store).filter).toBe("done")
    store.notify("#todos:filterSet", "active")
    expect(todos(store).filter).toBe("active")
  })

  it("visibleItems filters by done state", () => {
    const items = [
      { id: "1", text: "a", done: true },
      { id: "2", text: "b", done: false },
      { id: "3", text: "c", done: true },
    ]
    expect(visibleItems(items, "all").map((i) => i.id)).toEqual(["1", "2", "3"])
    expect(visibleItems(items, "active").map((i) => i.id)).toEqual(["2"])
    expect(visibleItems(items, "done").map((i) => i.id)).toEqual(["1", "3"])
  })
})
