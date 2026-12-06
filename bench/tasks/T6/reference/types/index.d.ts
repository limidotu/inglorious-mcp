import "./vite-env"

import type {
  BaseEntity,
  EntitiesState,
  EntityType,
  EventsOf,
} from "@inglorious/store"
import type { ComboboxProps, ComboboxType } from "@inglorious/ui/combobox"
import type { DataGridProps, DataGridType } from "@inglorious/ui/data-grid"
import type { Api, TemplateResult } from "@inglorious/web"

export interface MessageEntity extends BaseEntity {
  type: "Message"
  who: string
  isUpperCase?: boolean
}

export interface StockRow {
  sku: string
  name: string
  category: "tools" | "toys" | "books"
  qty: number
  price: number
}

export type StockEntity = DataGridProps<StockRow> &
  BaseEntity & { type: "StockGrid" }

export type CategoryFilterEntity = ComboboxProps &
  BaseEntity & { type: "Combobox" }

export type AppEntity = MessageEntity | StockEntity | CategoryFilterEntity

export interface AppState extends EntitiesState<AppEntity> {
  message1: MessageEntity
  message2: MessageEntity
  message3: MessageEntity
  stock: StockEntity
  categoryFilter: CategoryFilterEntity
}

// The events the types below answer, so that `notify` checks them.
export type AppEvents = EventsOf<MessageType | StockType | ComboboxType>

export type AppApi = Api<AppEntity, AppState, AppEvents>

export type MessageType = {
  click: (entity: MessageEntity) => void
  render: (entity: MessageEntity, api: AppApi) => TemplateResult
}

export type StockType = DataGridType & {
  restock: (entity: StockEntity) => void
  categoryChange: (
    entity: StockEntity,
    payload: { value: string | null },
  ) => void
}

export type AppType<TEntity extends AppEntity> = EntityType<TEntity, AppApi>
