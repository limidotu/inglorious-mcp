import type { Render, UpdateHandler } from "@inglorious/engine"
import type { AtFpsEntity } from "@inglorious/engine/behaviors/at-fps.js"
import type { CircleEntity } from "@inglorious/renderer-2d/shapes/circle.js"

export interface BeaconEntity extends CircleEntity, AtFpsEntity {
  flashes: number
  isLit: boolean
}

export type BeaconType = {
  render: Render<BeaconEntity>
  update: UpdateHandler<BeaconEntity>
}
