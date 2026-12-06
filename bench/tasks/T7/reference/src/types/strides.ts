import { renderText } from "@inglorious/renderer-2d/shapes/text.js"

import type { StridesType } from "#types"

const Strides: StridesType = {
  render: renderText,

  spriteAnimationEnd(entity, { animation }) {
    if (animation !== "walk") return
    entity.count++
    entity.value = `Strides: ${entity.count}`
  },
}

export default Strides
