import { renderText } from "@inglorious/renderer-2d/shapes/text.js"

import type { LandingsType } from "#types"

const Landings: LandingsType = {
  render: renderText,

  land(entity) {
    entity.count += 1
    entity.value = `Landings: ${entity.count}`
  },
}

export default Landings
