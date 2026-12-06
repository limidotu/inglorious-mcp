import type { AppState } from "#types"

export const entities: AppState = {
  message1: {
    type: "Message",
    who: "world",
  },
  message2: {
    type: "Message",
    who: "wide",
  },
  message3: {
    type: "Message",
    who: "web",
  },
  stock: {
    type: "StockGrid",
    rowId: "sku",
    columns: [
      { id: "sku", title: "SKU", isSortable: true },
      { id: "name", title: "Name", isSortable: true },
      {
        id: "category",
        title: "Category",
        isSortable: true,
        isFilterable: true,
        filter: { type: "select" },
      },
      { id: "qty", title: "Qty", type: "number", isSortable: true, isEditable: true },
      { id: "price", title: "Price", type: "number", isSortable: true },
    ],
    rows: [
      {
        sku: "SKU-001",
        name: "Item 1",
        category: "tools",
        qty: 4,
        price: 5
      },
      {
        sku: "SKU-002",
        name: "Item 2",
        category: "toys",
        qty: 25,
        price: 10
      },
      {
        sku: "SKU-003",
        name: "Item 3",
        category: "books",
        qty: 12,
        price: 15
      },
      {
        sku: "SKU-004",
        name: "Item 4",
        category: "tools",
        qty: 8,
        price: 20
      },
      {
        sku: "SKU-005",
        name: "Item 5",
        category: "toys",
        qty: 30,
        price: 25
      },
      {
        sku: "SKU-006",
        name: "Item 6",
        category: "books",
        qty: 2,
        price: 30
      },
      {
        sku: "SKU-007",
        name: "Item 7",
        category: "tools",
        qty: 15,
        price: 35
      },
      {
        sku: "SKU-008",
        name: "Item 8",
        category: "toys",
        qty: 9,
        price: 40
      },
      {
        sku: "SKU-009",
        name: "Item 9",
        category: "books",
        qty: 40,
        price: 45
      },
      {
        sku: "SKU-010",
        name: "Item 10",
        category: "tools",
        qty: 11,
        price: 50
      },
      {
        sku: "SKU-011",
        name: "Item 11",
        category: "toys",
        qty: 6,
        price: 55
      },
      {
        sku: "SKU-012",
        name: "Item 12",
        category: "books",
        qty: 18,
        price: 60
      }
    ],
    sorts: [],
    filters: {},
    search: null,
    selection: [],
    isMultiSelect: false,
    pagination: { page: 0, pageSize: 5, pageSizes: [5, 10] },
  },
  categoryFilter: {
    type: "Combobox",
    placeholder: "All categories",
    options: ["tools", "toys", "books"],
    isClearable: true,
    changeEvent: "#stock:categoryChange",
  },
}
