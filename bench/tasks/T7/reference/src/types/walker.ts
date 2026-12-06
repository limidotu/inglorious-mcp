import { Sprite } from "@inglorious/engine/animation/sprite.js"
import { renderRectangle } from "@inglorious/renderer-2d/shapes/rectangle.js"
import { v } from "@inglorious/utils/v.js"

import type { WalkerType } from "#types"

const Walker: WalkerType = {
  render: renderRectangle,

  update(entity, dt, api) {
    const [x, y, z] = entity.position!
    const isWalking = x < entity.destination

    if (isWalking)
      entity.position = v(
        Math.min(x + entity.speed * dt, entity.destination),
        y,
        z,
      )

    Sprite.play(isWalking ? "walk" : "idle", {
      entity,
      dt,
      notify: api.notify,
    })
  },
}

export default Walker
