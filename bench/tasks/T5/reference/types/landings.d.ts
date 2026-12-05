import type { Handler, Render } from "@inglorious/engine"
import type { TextEntity } from "@inglorious/renderer-2d/shapes/text.js"

export interface LandingsEntity extends TextEntity {
  count: number
  value: string
}

export type LandingsType = {
  render: Render<LandingsEntity>
  land: Handler<LandingsEntity>
}
