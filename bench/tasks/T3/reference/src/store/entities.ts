import type { AppState } from "#types"

import { legacyEntities } from "./legacy"

export const entities: AppState = {
  message1: {
    type: "Message",
    who: "world",
  },
  message2: {
    type: "Message",
    who: "wide",
  },
  message3: {
    type: "Message",
    who: "web",
  },
  ...legacyEntities,
}
