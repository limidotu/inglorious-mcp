import type { GameConfig } from "@inglorious/engine"
import { v } from "@inglorious/utils/v.js"

import { HEIGHT, WIDTH } from "./constants.ts"
import Beacon from "./types/beacon.ts"
import Game from "./types/game.ts"
import Strides from "./types/strides.ts"
import Walker from "./types/walker.ts"

export default {
  types: { Game, Beacon, Walker, Strides },

  entities: {
    game: {
      type: "Game",
      size: v(WIDTH, HEIGHT),
      backgroundColor: "#000",
      state: "play",
      timeLeft: 1000,
    },

    beacon: {
      type: "Beacon",
      position: v(100, 500, 0),
      radius: 12,
      color: "#ffeb3b",
      backgroundColor: "#ffeb3b",
      flashes: 0,
      isLit: false,
    },

    walker: {
      type: "Walker",
      position: v(100, 100, 0),
      size: v(32, 48, 0),
      backgroundColor: "#4fc3f7",
      speed: 60,
      destination: 400,
      sprite: {
        speed: 0.1,
        state: "walk",
        frames: { walk: [0, 1, 2, 3], idle: [4] },
      },
    },

    strides: {
      type: "Strides",
      position: v(20, HEIGHT - 20, 0),
      font: "monospace",
      size: 20,
      lineHeight: 28,
      color: "white",
      count: 0,
      value: "Strides: 0",
    },
  },
} satisfies GameConfig
