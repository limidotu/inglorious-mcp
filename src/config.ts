export const SITE = "https://inglorious.dev" // Published docs and agent skills.
export const REPO = "IngloriousCoderz/inglorious-forge"
export const BRANCH = "main"
export const USER_AGENT = "inglorious-mcp/1.0"
export const TREE_TTL_MS = 10 * 60 * 1000
export const MAX_CHARS = 100_000
export const MAX_BYTES = 400_000
export const POOL = 8

export const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`
export const API = `https://api.github.com/repos/${REPO}`

// Commands are the ones in the create-app and create-game skills. file is the StackBlitz entry from the repo README.
export const STARTERS = {
	app: { command: "pnpm create @inglorious/app", file: "src/app/message/index.js", open: `${SITE}/new/app` },
	"app-ts": { command: "pnpm create @inglorious/app", file: "src/app/message/index.ts", open: `${SITE}/new/app-ts` },
	game: { command: "pnpm create @inglorious/game", file: "src/game.ijs", open: `${SITE}/new/game` },
	"game-ts": { command: "pnpm create @inglorious/game", file: "src/game.its", open: `${SITE}/new/game-ts` },
} as const

export type StarterId = keyof typeof STARTERS
