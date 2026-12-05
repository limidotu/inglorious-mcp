import { trigger } from "@inglorious/web/test"
import { describe, expect, it } from "vitest"

import type { TodosEntity } from "#types"

import { Todos, visibleItems } from "."

const todos: TodosEntity = {
  id: "todos",
  type: "Todos",
  items: [],
  filter: "all",
}

describe("Todos", () => {
  it("adds a trimmed item", () => {
    const { entity } = trigger(todos, Todos.add, "  milk ")

    expect(entity.items).toHaveLength(1)
    expect(entity.items[0]).toMatchObject({ text: "milk", done: false })
  })

  it("filters", () => {
    const items = [
      { id: "1", text: "a", done: true },
      { id: "2", text: "b", done: false },
    ]

    expect(visibleItems(items, "active").map((i) => i.id)).toEqual(["2"])
  })
})
