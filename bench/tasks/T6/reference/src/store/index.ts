import { createStore } from "@inglorious/store"
import { Combobox } from "@inglorious/ui/combobox"

import { Message } from "@/app/message"
import { StockGrid } from "@/app/stock"
import type { AppEntity, AppEvents, AppState } from "#types"

import { entities } from "./entities"
import { middlewares } from "./middlewares"

export const store = createStore<AppEntity, AppState, AppEvents>({
  types: { Message, StockGrid, Combobox },
  entities,
  middlewares,
})
