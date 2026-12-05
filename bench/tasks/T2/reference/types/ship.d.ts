import type { Render } from "@inglorious/engine"
import type { RectangleEntity } from "@inglorious/renderer-2d/shapes/rectangle.js"
import type { Vector3 } from "@inglorious/utils/vector.js"

export interface ShipEntity extends RectangleEntity {
  position: Vector3
  maxSpeed: number
}

export type ShipType = {
  render: Render<ShipEntity>
}
