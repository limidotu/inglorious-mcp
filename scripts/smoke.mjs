// Smoke test: spawns the server over stdio and calls the main tools.
import { Client } from "@modelcontextprotocol/client"
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))
const client = new Client({ name: "smoke", version: "1.0.0" })
const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", "src/index.ts"], cwd: root, stderr: "ignore" })
await client.connect(transport)

const text = (r) => r.content.map((c) => c.text ?? "").join("\n")
const head = (s, n) => s.split("\n").slice(0, n).join("\n")
async function call(name, args, lines = 12) {
	const t0 = Date.now()
	const r = await client.callTool({ name, arguments: args })
	console.log(`\n=== ${name} ${JSON.stringify(args).slice(0, 90)} (${Date.now() - t0} ms)${r.isError ? " ERROR" : ""}`)
	console.log(head(text(r), lines))
	return text(r)
}

const tools = await client.listTools()
console.log("tools:", tools.tools.map((t) => t.name).join(", "))
{
	const game = await call("create-command", { kind: "game", name: "demo-game", template: "ijs" }, 8)
	const cmd = game.split("\n").find((l) => l.startsWith("pnpm create"))
	if (!/ --no-pwa --no-mobile /.test(`${cmd} `) || !/ --skills$/.test(cmd) || !/WARNING/.test(game)) { await client.close(); console.error("\nSMOKE FAILED (create-command game)"); process.exit(1) }
	const app = await call("create-command", { kind: "app", name: "walka", template: "ts", mobile: true, syntax: "jsx", languages: ["en", "it"] }, 8)
	const acmd = app.split("\n").find((l) => l.startsWith("pnpm create"))
	for (const re of [/@inglorious\/app walka /, /--template=ts/, /--mobile/, /--app-id=com\.walka\.app/, /--i18n --languages=en,it/, /--no-push --no-pwa/, /--no-analytics/, /--skills$/]) if (!re.test(acmd)) { await client.close(); console.error("\nSMOKE FAILED (create-command app)", re); process.exit(1) }
}
await call("search", { query: "router", limit: 4 })
await call("search", { query: "createStore", limit: 4 })
await call("list-examples", { package: "engine" }, 20)
await call("get-example", { name: "pong" }, 25)
{
	const specs = ["@inglorious/web/form", "@inglorious/charts"]
	const api = await call("get-api", { specs }, 8)
	const full = await call("get-api", { specs: ["@inglorious/web/form"] }, 1)
	const focused = await call("get-api", { specs: ["@inglorious/web/form"], names: ["Form"] }, 1)
	if (!/getFieldValue/.test(api) || !/Chart/.test(api) || focused.length >= full.length || api.length > 40_500) { await client.close(); console.error("SMOKE FAILED (get-api)", api.length, full.length, focused.length); process.exit(1) }
	console.log(`get-api sizes: both specs ${api.length}, form ${full.length}, form+names ${focused.length}`)
}
{
	const r = await client.callTool({ name: "get-example", arguments: { name: "pogn" } })
	if (!r.isError || !/Closest: .*pong/.test(text(r))) { await client.close(); console.error("\nSMOKE FAILED (get-example unknown):", text(r)); process.exit(1) }
	const cli = await call("validate-imports", { code: `import { x } from "@inglorious/create-app"\nimport "@inglorious/create-game"` })
	if (!/❌ @inglorious\/create-app \(line 1\).*is a CLI \(run `pnpm create @inglorious\/app`\), not an importable module/.test(cli) || !/❌ @inglorious\/create-game.*pnpm create @inglorious\/game/.test(cli)) { await client.close(); console.error("\nSMOKE FAILED (CLI package)"); process.exit(1) }
}
const out = await call("validate-imports", {
	filename: "demo.js",
	code: `import { createStore } from "@inglorious/store"
import { useStore } from "@inglorious/web"
import { Router } from "@inglorious/web/nope"
import { Router as R2 } from "@inglorious/web/router"
const { createSelector } = require("@inglorious/store")`,
}, 40)
const expect = [/✅ createStore/, /❌ useStore/, /unknown subpath/, /✅ Router from @inglorious\/web\/router/]
const eng = await call("validate-imports", {
	filename: "pong.ijs",
	code: `import { Engine } from "@inglorious/engine/core/engine"
import { modernControls } from "@inglorious/engine/behaviors/controls/kinematic/modern"
import { fps } from "@inglorious/engine/behaviors/fps"
import { findCollision } from "@inglorious/engine/collision/detection"
import { clamped } from "@inglorious/engine/behaviors/physics/clamped"
import { createMovementEventHandlers } from "@inglorious/engine/behaviors/controls/event-handlers.js"
import { createGame } from "@inglorious/engine"`,
}, 40)
const engExpect = [/✅ Engine from @inglorious\/engine\/core\/engine/, /✅ fps from @inglorious\/engine\/behaviors\/fps/, /✅ findCollision/, /✅ clamped/, /✅ modernControls/, /✅ createMovementEventHandlers/, /❌ @inglorious\/engine \(line 7\): .*no root entry; import from a subpath/]
const engMiss = engExpect.filter((re) => !re.test(eng))
if (engMiss.length) { await client.close(); console.error("\nSMOKE FAILED (engine), missing:", engMiss.join(" ")); process.exit(1) }
const miss = expect.filter((re) => !re.test(out))
await client.close()
if (miss.length) { console.error("\nSMOKE FAILED, missing:", miss.join(" ")); process.exit(1) }
console.log("\nSMOKE OK")
