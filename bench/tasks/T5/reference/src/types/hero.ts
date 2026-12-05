import { modernVelocity } from "@inglorious/engine/behaviors/controls/kinematic/modern.js"
import { jumpable } from "@inglorious/engine/behaviors/physics/jumpable.js"
import { renderRectangle } from "@inglorious/renderer-2d/shapes/rectangle.js"

import type { HeroType } from "#types"

const Hero: HeroType = {
  render: renderRectangle,
}

export default [Hero, modernVelocity(), jumpable()]
