import type { Render } from "@inglorious/engine"
import type { RectangleEntity } from "@inglorious/renderer-2d/shapes/rectangle.js"

export type PlatformEntity = RectangleEntity

export type PlatformType = {
  render: Render<PlatformEntity>
}
