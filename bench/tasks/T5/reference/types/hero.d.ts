import type { Render } from "@inglorious/engine"
import type { JumpableEntity } from "@inglorious/engine/behaviors/physics/jumpable.js"
import type { RectangleEntity } from "@inglorious/renderer-2d/shapes/rectangle.js"

export interface HeroEntity extends RectangleEntity, JumpableEntity {}

export type HeroType = {
  render: Render<HeroEntity>
}
