import type { GameConfig } from "@inglorious/engine"
import {
  controlTypes,
  createControlEntities,
} from "@inglorious/engine/behaviors/input/controls.js"
import { v } from "@inglorious/utils/v.js"

import { HEIGHT, WIDTH } from "./constants.ts"
import Game from "./types/game.ts"
import Hero from "./types/hero.ts"
import Landings from "./types/landings.ts"
import Platform from "./types/platform.ts"

export default {
  types: {
    ...controlTypes(),
    Game,
    Platform,
    Hero,
    Landings,
  },

  entities: {
    ...createControlEntities({
      ArrowLeft: "moveLeft",
      ArrowRight: "moveRight",
      Space: "jump",
    }),

    game: {
      type: "Game",
      size: v(WIDTH, HEIGHT),
      backgroundColor: "#000",
      state: "play",
      timeLeft: 1000,
    },

    ground: {
      type: "Platform",
      position: v(WIDTH / 2, 20, 0),
      size: v(WIDTH, 40, 0),
      backgroundColor: "#4caf50",
      collisions: { platform: { shape: "rectangle" } },
    },

    hero: {
      type: "Hero",
      position: v(WIDTH / 2, 56, 0),
      size: v(32, 32, 0),
      maxSpeed: 200,
      maxJump: 100,
      maxLeap: 200,
      maxJumps: 2,
      backgroundColor: "#4fc3f7",
    },

    landings: {
      type: "Landings",
      position: v(20, HEIGHT - 20, 0),
      font: "monospace",
      size: 20,
      lineHeight: 28,
      color: "white",
      count: 0,
      value: "Landings: 0",
    },
  },
} satisfies GameConfig
