import "./vite-env"

import type {
  BaseEntity,
  EntitiesState,
  EntityType,
  EventsOf,
} from "@inglorious/store"
import type { Api, TemplateResult } from "@inglorious/web"

export interface MessageEntity extends BaseEntity {
  type: "Message"
  who: string
  isUpperCase?: boolean
}

export type TodoFilter = "all" | "active" | "done"

export type TodoItem = { id: string; text: string; done: boolean }

export interface TodosEntity extends BaseEntity {
  type: "Todos"
  items: TodoItem[]
  filter: TodoFilter
}

export type AppEntity = MessageEntity | TodosEntity

export interface AppState extends EntitiesState<AppEntity> {
  message1: MessageEntity
  message2: MessageEntity
  message3: MessageEntity
  todos: TodosEntity
}

// The events the types below answer, so that `notify` checks them.
export type AppEvents = EventsOf<MessageType | TodosType>

export type AppApi = Api<AppEntity, AppState, AppEvents>

export type MessageType = {
  click: (entity: MessageEntity) => void
  render: (entity: MessageEntity, api: AppApi) => TemplateResult
}

export type TodosType = {
  add: (entity: TodosEntity, text: string) => void
  toggle: (entity: TodosEntity, id: string) => void
  filterSet: (entity: TodosEntity, filter: TodoFilter) => void
  render: (entity: TodosEntity, api: AppApi) => TemplateResult
}

export type AppType<TEntity extends AppEntity> = EntityType<TEntity, AppApi>
