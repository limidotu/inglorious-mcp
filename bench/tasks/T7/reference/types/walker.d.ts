import type { Render, UpdateHandler } from "@inglorious/engine"
import type { SpriteEntity } from "@inglorious/engine/animation/sprite.js"
import type { RectangleEntity } from "@inglorious/renderer-2d/shapes/rectangle.js"

export interface WalkerEntity extends RectangleEntity, SpriteEntity {
  speed: number
  destination: number
}

export type WalkerType = {
  render: Render<WalkerEntity>
  update: UpdateHandler<WalkerEntity>
}
