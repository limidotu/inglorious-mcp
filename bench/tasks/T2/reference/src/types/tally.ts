import { renderText } from "@inglorious/renderer-2d/shapes/text.js"

import type { TallyType } from "#types"

const Tally: TallyType = {
  render: renderText,

  pickup(entity, amount = 1) {
    entity.points += amount
    entity.value = `Score: ${entity.points}`
  },
}

export default Tally
