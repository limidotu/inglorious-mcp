import { createStore } from "@inglorious/store"
import { Combobox } from "@inglorious/ui/combobox"
import { getEditCount, getRows, getTotalRows } from "@inglorious/ui/data-grid"
import { describe, expect, it } from "vitest"

import { StockGrid } from "@/app/stock"
import { entities } from "@/store/entities"

const CATEGORIES = ["tools", "toys", "books"]
const QTYS = [4, 25, 12, 8, 30, 2, 15, 9, 40, 11, 6, 18, 3, 50]
const ROWS = QTYS.map((qty, i) => ({
  sku: `Z-${String(i + 1).padStart(2, "0")}`,
  name: `Thing ${i + 1}`,
  category: CATEGORIES[i % 3],
  qty,
  price: (i + 1) * 3,
}))

function makeStore() {
  const all = structuredClone(entities) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  all.stock.rows = structuredClone(ROWS)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createStore<any, any, any>({
    types: { StockGrid, Combobox },
    entities: { stock: all.stock, categoryFilter: all.categoryFilter },
  })
}

type S = ReturnType<typeof makeStore>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const stock = (s: S) => (s.getState() as any).stock
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const picker = (s: S) => (s.getState() as any).categoryFilter
const shown = (s: S) => getRows(stock(s)).map((r) => r.sku)

describe("hidden: stock grid", () => {
  it("has the named entities, types and columns", () => {
    const e = entities as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(e.stock.type).toBe("StockGrid")
    expect(e.categoryFilter.type).toBe("Combobox")
    expect(e.stock.rows.length).toBeGreaterThanOrEqual(12)
    expect(e.stock.rows.some((r: { qty: number }) => r.qty < 10)).toBe(true)
    const ids = e.stock.columns.map((c: { id: string }) => c.id)
    expect(ids).toEqual(["sku", "name", "category", "qty", "price"])
    expect(e.stock.pagination.pageSize).toBe(5)
    expect(e.stock.rowId).toBe("sku")
  })

  it("pages five rows at a time and sorts", () => {
    const s = makeStore()
    expect(getTotalRows(stock(s))).toBe(ROWS.length)
    expect(shown(s)).toHaveLength(5)
    s.notify("#stock:pageNext")
    expect(shown(s)[0]).toBe("Z-06")
    s.notify("#stock:sortChange", "qty")
    expect(stock(s).pagination.page).toBe(0)
    const qtys = getRows(stock(s)).map((r) => r.qty)
    expect(qtys).toEqual([2, 3, 4, 6, 8])
  })

  it("restock records edits and leaves the rows alone until saved", () => {
    const s = makeStore()
    const low = ROWS.filter((r) => r.qty < 10)
    s.notify("#stock:restock")
    expect(getEditCount(stock(s))).toBe(low.length)
    expect(stock(s).rows.map((r: { qty: number }) => r.qty)).toEqual(QTYS)
    s.notify("#stock:editsReset")
    expect(getEditCount(stock(s))).toBe(0)
    s.notify("#stock:restock")
    s.notify("#stock:editsSave")
    expect(getEditCount(stock(s))).toBe(0)
    const qtysAfter = stock(s).rows.map((r: { qty: number }) => r.qty)
    expect(qtysAfter).toEqual(QTYS.map((q) => (q < 10 ? 10 : q)))
  })

  it("filters to one category from the picker and goes back to page 0", () => {
    const s = makeStore()
    s.notify("#stock:pageNext")
    expect(stock(s).pagination.page).toBe(1)
    s.notify("#categoryFilter:optionSelect", "toys")
    expect(picker(s).selectedValue).toBe("toys")
    expect(stock(s).pagination.page).toBe(0)
    const toys = ROWS.filter((r) => r.category === "toys")
    expect(getTotalRows(stock(s))).toBe(toys.length)
    expect(getRows(stock(s)).every((r) => r.category === "toys")).toBe(true)
  })

  it("shows every category again when the picker is cleared", () => {
    const s = makeStore()
    s.notify("#categoryFilter:optionSelect", "books")
    expect(getTotalRows(stock(s))).toBeLessThan(ROWS.length)
    s.notify("#categoryFilter:clear")
    expect(getTotalRows(stock(s))).toBe(ROWS.length)
  })

  it("answers categoryChange directly, empty meaning all", () => {
    const s = makeStore()
    s.notify("#stock:categoryChange", { value: "tools" })
    expect(getRows(stock(s)).every((r) => r.category === "tools")).toBe(true)
    s.notify("#stock:categoryChange", { value: "" })
    expect(getTotalRows(stock(s))).toBe(ROWS.length)
  })
})
