import type { Handler, Render } from "@inglorious/engine"
import type { TextEntity } from "@inglorious/renderer-2d/shapes/text.js"

export interface TallyEntity extends TextEntity {
  points: number
  value: string
}

export type TallyType = {
  render: Render<TallyEntity>
  pickup: Handler<TallyEntity, number | undefined>
}
