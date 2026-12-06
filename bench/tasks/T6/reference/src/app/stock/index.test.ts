import { createStore } from "@inglorious/store"
import { getEditCount, getRows } from "@inglorious/ui/data-grid"
import { describe, expect, it } from "vitest"

import { entities } from "@/store/entities"

import { StockGrid } from "."

function makeStore() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createStore<any, any, any>({
    types: { StockGrid },
    entities: { stock: structuredClone(entities.stock) },
  })
}

describe("StockGrid", () => {
  it("records restock edits without touching the rows", () => {
    const store = makeStore()
    store.notify("#stock:restock")
    const stock = store.getState().stock
    expect(getEditCount(stock)).toBeGreaterThan(0)
    expect(stock.rows.some((row: { qty: number }) => row.qty < 10)).toBe(true)
  })

  it("filters by category", () => {
    const store = makeStore()
    store.notify("#stock:categoryChange", { value: "toys" })
    const rows = getRows(store.getState().stock)
    expect(rows.every((row) => row.category === "toys")).toBe(true)
  })
})
