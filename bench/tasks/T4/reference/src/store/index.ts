import { createStore } from "@inglorious/store"

import { LiveLine } from "@/app/latency"
import { Message } from "@/app/message"
import type { AppEntity, AppEvents, AppState } from "#types"

import { entities } from "./entities"
import { middlewares } from "./middlewares"

export const store = createStore<AppEntity, AppState, AppEvents>({
  types: { Message, LiveLine },
  entities,
  middlewares,
})
