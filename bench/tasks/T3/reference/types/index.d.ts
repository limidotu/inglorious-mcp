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

export interface CounterEntity extends BaseEntity {
  type: "Counter"
  value: number
}

export type LegacyTodo = { id: number; text: string; done: boolean }

export interface TodosEntity extends BaseEntity {
  type: "Todos"
  items: LegacyTodo[]
  nextId: number
}

export type AppEntity = MessageEntity | CounterEntity | TodosEntity

export interface AppState extends EntitiesState<AppEntity> {
  message1: MessageEntity
  message2: MessageEntity
  message3: MessageEntity
  counter: CounterEntity
  todos: TodosEntity
}

// The events the types below answer, so that `notify` checks them.
export type AppEvents = EventsOf<MessageType | CounterType | TodosType>

export type AppApi = Api<AppEntity, AppState, AppEvents>

export type MessageType = {
  click: (entity: MessageEntity) => void
  render: (entity: MessageEntity, api: AppApi) => TemplateResult
}

export type CounterType = {
  increment: (entity: CounterEntity) => void
  decrement: (entity: CounterEntity) => void
  incrementBy: (entity: CounterEntity, amount: number) => void
  reset: (entity: CounterEntity) => void
}

export type TodosType = {
  addTodo: (entity: TodosEntity, text: string) => void
  toggleTodo: (entity: TodosEntity, id: number) => void
  removeTodo: (entity: TodosEntity, id: number) => void
  clearDone: (entity: TodosEntity) => void
}

export type AppType<TEntity extends AppEntity> = EntityType<TEntity, AppApi>
