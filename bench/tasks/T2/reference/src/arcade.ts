import type { GameConfig } from "@inglorious/engine"
import {
  controlTypes,
  createControlEntities,
} from "@inglorious/engine/behaviors/input/controls.js"
import { v } from "@inglorious/utils/v.js"

import { HEIGHT, WIDTH } from "./constants.ts"
import Game from "./types/game.ts"
import Ship from "./types/ship.ts"
import Tally from "./types/tally.ts"

export default {
  types: {
    ...controlTypes(),
    Game,
    Ship,
    Tally,
  },

  entities: {
    ...createControlEntities({
      ArrowUp: "moveUp",
      ArrowDown: "moveDown",
      ArrowLeft: "moveLeft",
      ArrowRight: "moveRight",
    }),

    game: {
      type: "Game",
      size: v(WIDTH, HEIGHT),
      backgroundColor: "#000",
      state: "play",
      timeLeft: 1000,
    },

    ship: {
      type: "Ship",
      position: v(WIDTH / 2, 0, HEIGHT / 2),
      size: v(32, 0, 32),
      maxSpeed: 200,
      color: "white",
      backgroundColor: "#4fc3f7",
    },

    tally: {
      type: "Tally",
      position: v(20, 0, HEIGHT - 20),
      font: "monospace",
      size: 20,
      lineHeight: 28,
      color: "white",
      points: 0,
      value: "Score: 0",
    },
  },
} satisfies GameConfig
