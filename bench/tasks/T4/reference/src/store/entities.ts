import type { AppState } from "#types"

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
  latency: {
    type: "LiveLine",
    data: [],
    width: 600,
    height: 300,
    hasGrid: true,
    hasTooltip: true,
    realtime: { visibleWindow: 20, maxHistory: 500 },
  },
}
