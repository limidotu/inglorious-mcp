import type { Handler, Render } from "@inglorious/engine"
import type { TextEntity } from "@inglorious/renderer-2d/shapes/text.js"

export interface StridesEntity extends TextEntity {
  count: number
  value: string
}

export type StridesType = {
  render: Render<StridesEntity>
  spriteAnimationEnd: Handler<
    StridesEntity,
    { entityId: string; animation: string }
  >
}
