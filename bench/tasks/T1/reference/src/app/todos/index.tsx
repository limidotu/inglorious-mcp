import type { TodoFilter, TodoItem, TodosType } from "#types"

export function visibleItems(items: TodoItem[], filter: TodoFilter) {
  if (filter === "active") return items.filter((item) => !item.done)
  if (filter === "done") return items.filter((item) => item.done)
  return items
}

export const Todos: TodosType = {
  add(entity, text) {
    const trimmed = text.trim()
    if (!trimmed) return
    entity.items.push({ id: crypto.randomUUID(), text: trimmed, done: false })
  },

  toggle(entity, id) {
    const item = entity.items.find((item) => item.id === id)
    if (item) item.done = !item.done
  },

  filterSet(entity, filter) {
    entity.filter = filter
  },

  render(entity, api) {
    const add = () => {
      const input = document.getElementById("todo-text") as HTMLInputElement
      api.notify(`#${entity.id}:add`, input.value)
      input.value = ""
    }
    return (
      <section>
        <input id="todo-text" type="text" />
        <button onClick={add}>Add</button>
        <div>
          {(["all", "active", "done"] as const).map((filter) => (
            <button onClick={() => api.notify(`#${entity.id}:filterSet`, filter)}>
              {filter === "all" ? "All" : filter === "active" ? "Active" : "Done"}
            </button>
          ))}
        </div>
        <ul>
          {visibleItems(entity.items, entity.filter).map((item) => (
            <li>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => api.notify(`#${entity.id}:toggle`, item.id)}
              />
              {item.text}
            </li>
          ))}
        </ul>
      </section>
    )
  },
}
