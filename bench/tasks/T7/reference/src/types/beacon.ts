import { atFps } from "@inglorious/engine/behaviors/at-fps.js"
import { renderCircle } from "@inglorious/renderer-2d/shapes/circle.js"

import type { BeaconType } from "#types"

const FLASHES_PER_SECOND = 5

const Beacon: BeaconType = {
  render: renderCircle,

  update(entity) {
    entity.flashes++
    entity.isLit = !entity.isLit
  },
}

export default [Beacon, atFps(FLASHES_PER_SECOND)]
