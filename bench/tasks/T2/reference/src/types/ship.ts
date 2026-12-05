import { modernControls } from "@inglorious/engine/behaviors/controls/kinematic/modern.js"
import { clamped } from "@inglorious/engine/behaviors/physics/clamped.js"
import { renderRectangle } from "@inglorious/renderer-2d/shapes/rectangle.js"

import type { ShipType } from "#types"

const Ship: ShipType = {
  render: renderRectangle,
}

export default [Ship, modernControls(), clamped()]
