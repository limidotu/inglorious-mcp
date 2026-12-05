import { createStore } from "@inglorious/store"

import { Message } from "@/app/message"
import { Todos } from "@/app/todos"
import type { AppEntity, AppEvents, AppState } from "#types"

import { entities } from "./entities"
import { middlewares } from "./middlewares"

export const store = createStore<AppEntity, AppState, AppEvents>({
  types: { Message, Todos },
  entities,
  middlewares,
})
