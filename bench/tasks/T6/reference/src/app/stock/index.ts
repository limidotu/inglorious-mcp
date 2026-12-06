import { DataGrid } from "@inglorious/ui/data-grid"

import type { StockType } from "#types"

const MIN_QTY = 10

export const StockGrid: StockType = {
  ...DataGrid,

  restock(entity) {
    for (const row of entity.rows) {
      if (row.qty < MIN_QTY)
        DataGrid.cellChange(entity, {
          rowId: row.sku,
          columnId: "qty",
          value: MIN_QTY,
        })
    }
  },

  categoryChange(entity, { value }) {
    DataGrid.filterChange(entity, {
      columnId: "category",
      value: value === "" ? null : value,
    })
  },
}
