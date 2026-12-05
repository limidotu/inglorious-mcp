import { createSlice, type PayloadAction } from "@reduxjs/toolkit"

export type Todo = { id: number; text: string; done: boolean }

export const counterSlice = createSlice({
  name: "counter",
  initialState: { value: 0 },
  reducers: {
    increment(state) {
      state.value += 1
    },
    decrement(state) {
      // The counter never goes below zero.
      state.value = Math.max(0, state.value - 1)
    },
    incrementBy(state, action: PayloadAction<number>) {
      state.value += action.payload
    },
    reset(state) {
      state.value = 0
    },
  },
})

export const todosSlice = createSlice({
  name: "todos",
  initialState: { items: [] as Todo[], nextId: 1 },
  reducers: {
    addTodo(state, action: PayloadAction<string>) {
      const text = action.payload.trim()
      if (!text) return
      state.items.push({ id: state.nextId, text, done: false })
      state.nextId += 1
    },
    toggleTodo(state, action: PayloadAction<number>) {
      const todo = state.items.find((item) => item.id === action.payload)
      if (todo) todo.done = !todo.done
    },
    removeTodo(state, action: PayloadAction<number>) {
      state.items = state.items.filter((item) => item.id !== action.payload)
    },
    clearDone(state) {
      state.items = state.items.filter((item) => !item.done)
    },
  },
})

export const { increment, decrement, incrementBy, reset } = counterSlice.actions
export const { addTodo, toggleTodo, removeTodo, clearDone } = todosSlice.actions
