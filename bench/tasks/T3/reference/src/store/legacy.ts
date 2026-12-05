import type { CounterType, TodosType } from "#types"

export const Counter: CounterType = {
  increment(entity) {
    entity.value += 1
  },

  decrement(entity) {
    // The counter never goes below zero.
    entity.value = Math.max(0, entity.value - 1)
  },

  incrementBy(entity, amount) {
    entity.value += amount
  },

  reset(entity) {
    entity.value = 0
  },
}

export const Todos: TodosType = {
  addTodo(entity, text) {
    const trimmed = text.trim()
    if (!trimmed) return
    entity.items.push({ id: entity.nextId, text: trimmed, done: false })
    entity.nextId += 1
  },

  toggleTodo(entity, id) {
    const todo = entity.items.find((item) => item.id === id)
    if (todo) todo.done = !todo.done
  },

  removeTodo(entity, id) {
    entity.items = entity.items.filter((item) => item.id !== id)
  },

  clearDone(entity) {
    entity.items = entity.items.filter((item) => !item.done)
  },
}

export const legacyEntities = {
  counter: { type: "Counter" as const, value: 0 },
  todos: { type: "Todos" as const, items: [], nextId: 1 },
}
