import { McpServer, ResourceNotFoundError, ResourceTemplate } from "@modelcontextprotocol/server"
import type { CallToolResult } from "@modelcontextprotocol/server"
import { serveStdio } from "@modelcontextprotocol/server/stdio"
import * as z from "zod/v4"
import { listDocResources, listDocsText, listPackagesText, listSkillResources, listSkillsText, loadSkills, pathFromDocToken, readDocText, readFileText, readPackageText, readSkill, readSkillText, scaffoldText, searchText } from "./forge.js"
import { getTree } from "./net.js"
import { searchCorpus } from "./corpus.js"
import { getExampleText, listExamplesText } from "./examples.js"
import { createCommandText } from "./command.js"
import { validateImportsText } from "./validate.js"
import { getApiText } from "./api.js"

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }
const INSTRUCTIONS = "Inglorious Forge lives at https://inglorious.dev. Skills tell the agent where to look; this MCP lets it look, and checks its work. State is plain entities. Types are plain objects of event handlers and a render. Recommended workflow (keep MCP calls few): (1) read-skill forge; it names which skills to read, so read only those. (2) Starting a project: call create-command, and never run the create CLI without the full flags because it prompts and hangs. (3) Building a feature: search once, then get-example on the top matching example and copy its patterns. (3b) For exact signatures, call get-api with all the imports you need in ONE call. (4) Use read-doc only for a specific known gap; avoid read-file on package source or .d.ts files. (5) Call validate-imports once, on the final file, to catch invented packages, subpaths and exports. search is an instant offline index of every doc page, skill, README and example. read-doc and read-file return MIT source from github.com/IngloriousCoderz/inglorious-forge. Agent skills come from https://inglorious.dev/.well-known/agent-skills/. scaffold returns the StackBlitz demo. create-command returns the exact non-interactive create command (omitting flags makes the CLI prompt and hang). Flags are in the create-app and create-game skills."

function one(value: string | string[] | undefined, label: string): string {
	if (typeof value === "string" && value.length > 0) return value
	const first = Array.isArray(value) ? value[0] : undefined
	if (typeof first === "string" && first.length > 0) return first
	throw new Error(`Missing ${label}`)
}

async function guard(run: () => Promise<string>): Promise<CallToolResult> {
	try { // A thrown fetch error must become a tool error. A crash here breaks the stdio stream.
		return { content: [{ type: "text", text: await run() }] }
	} catch (error) {
		const text = error instanceof Error ? error.message : String(error)
		return { content: [{ type: "text", text }], isError: true }
	}
}

function createServer(): McpServer {
	const server = new McpServer({ name: "inglorious", version: "1.0.0" }, { instructions: INSTRUCTIONS })

	server.registerTool("list-skills", {
		title: "List Forge skills",
		description: "List the agent skills published at https://inglorious.dev/.well-known/agent-skills/. Usually unnecessary: read-skill forge routes you to the skills you need.",
		annotations: READ,
	}, async () => guard(() => listSkillsText()))

	server.registerTool("read-skill", {
		title: "Read a Forge skill",
		description: "Read one published skill, such as forge, web, store, ui, create-app, or engine. Start with forge; then read only the skills it routes you to.",
		inputSchema: z.object({ name: z.string().describe("Skill name, for example web or create-app") }),
		annotations: READ,
	}, async ({ name }) => guard(() => readSkillText(name)))

	server.registerTool("list-docs", {
		title: "List Forge docs",
		description: "List doc files for a site. Sites: web, store, charts, motion, ssx, create-app, engine, ui, forge, examples, stackblitz. Omit site to list every doc page.",
		inputSchema: z.object({
			site: z.string().min(1).optional().describe("Doc site or examples or stackblitz"),
			kind: z.enum(["pages", "stories", "all"]).optional().describe("pages (default), stories, or all. pages is markdown and homepage HTML. stories is Storybook source."),
		}),
		annotations: READ,
	}, async ({ site, kind }) => guard(() => listDocsText(site, kind ?? "pages")))

	server.registerTool("read-doc", {
		title: "Read a Forge doc",
		description: "Read one doc by repo path, site path, inglorious.dev URL, or GitHub URL. Example: web/guide/getting-started or https://inglorious.dev/store/api/reference.html. A bare site name such as web returns that site index. A package with no doc site, such as utils, returns its README.",
		inputSchema: z.object({ ref: z.string().describe("Path or URL of the page") }),
		annotations: READ,
	}, async ({ ref }) => guard(() => readDocText(ref)))

	server.registerTool("search", {
		title: "Search Forge docs, skills and examples",
		description: "Search skill text, doc pages, package READMEs and examples. Uses an offline index (instant, with snippets, path and url). If data/corpus.json is missing it falls back to a live download that can take about a minute. Run npm run sync to build the index. If an example matches, open it with get-example before any read-file.",
		inputSchema: z.object({
			query: z.string().min(2).describe("Words or a symbol, such as createStore or withMotion"),
			scope: z.enum(["all", "skills", "docs", "examples"]).optional().describe("all (default), skills, docs, or examples"),
			limit: z.number().int().min(1).max(20).optional().describe("Maximum hits. Default 8."),
			package: z.string().optional().describe("Only hits for one package or doc site, such as web, store, or engine"),
		}),
		annotations: READ,
	}, async ({ query, scope, limit, package: pkg }) => guard(async () => {
		const offline = searchCorpus(query, scope ?? "all", limit ?? 8, pkg)
		if (offline !== null) return offline
		if (scope === "examples") throw new Error("Example search needs data/corpus.json. Run npm run sync.")
		return searchText(query, scope === "skills" ? "skills" : scope === "docs" ? "docs" : "all", limit ?? 8)
	}))

	server.registerTool("list-examples", {
		title: "List Forge examples",
		description: "List the example projects (apps and games) with the @inglorious packages each one uses and a one-line description. Optionally filter by package, such as engine, web, or store.",
		inputSchema: z.object({ package: z.string().optional().describe("Only examples that use this package, for example engine or @inglorious/web") }),
		annotations: READ,
	}, async ({ package: pkg }) => guard(async () => listExamplesText(pkg)))

	server.registerTool("get-example", {
		title: "Get one example project",
		description: "Preferred way to see working code: returns the whole example in one call. Contents: README, file tree and file contents (capped near 40 KB). Names come from list-examples, such as pong, web-router, or react-todomvc.",
		inputSchema: z.object({ name: z.string().describe("Example name, for example pong or games/pong") }),
		annotations: READ,
	}, async ({ name }) => guard(async () => getExampleText(name)))

	server.registerTool("get-api", {
		title: "Get the API of @inglorious imports",
		description: "Exact API of an @inglorious/* import (exports, type signatures, props, event payloads) in one call. Use this instead of read-file on package source or .d.ts files.",
		inputSchema: z.object({
			specs: z.array(z.string()).min(1).max(8).describe("Import specifiers, for example @inglorious/web/form, @inglorious/ui/controls/input, @inglorious/store"),
			names: z.array(z.string()).optional().describe("Optional export or type names to focus on; returns only those declarations and the types they use"),
		}),
		annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
	}, async ({ specs, names }) => guard(async () => getApiText(specs, names ?? [])))

	server.registerTool("validate-imports", {
		title: "Validate @inglorious imports",
		description: "Call once on the file you'll keep, not on every draft. Checks every import or require of @inglorious/<pkg>[/<subpath>] against the real package exports. Reports unknown packages, unknown subpaths (with the valid ones), and unknown named exports (with closest names and the subpath that exports them). Catches hallucinated APIs.",
		inputSchema: z.object({
			code: z.string().describe("Source code to check"),
			filename: z.string().optional().describe("Optional file name, only used in the report"),
		}),
		annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
	}, async ({ code, filename }) => guard(async () => validateImportsText(code, filename)))

	server.registerTool("list-packages", {
		title: "List @inglorious packages",
		description: "List every package in the monorepo with its npm name, version, homepage, bin, and export keys.",
		annotations: READ,
	}, async () => guard(() => listPackagesText()))

	server.registerTool("read-package", {
		title: "Read one @inglorious package",
		description: "Read one package manifest summary and its README. Accepts the npm name, the folder, or @inglorious/<folder>.",
		inputSchema: z.object({ name: z.string().describe("Package name or folder, for example @inglorious/web or store") }),
		annotations: READ,
	}, async ({ name }) => guard(() => readPackageText(name)))

	server.registerTool("read-file", {
		title: "Read a Forge repo file",
		description: "Avoid for package APIs; use get-api. For one known path only; not a substitute for get-example or read-doc. Reads one text file from IngloriousCoderz/inglorious-forge by its repo path. Example: packages/store/src/index.js or examples/apps/web-todomvc/README.md.",
		inputSchema: z.object({ path: z.string().describe("Path inside the repo, with no leading slash") }),
		annotations: READ,
	}, async ({ path }) => guard(() => readFileText(path)))

	server.registerTool("scaffold", {
		title: "Read a StackBlitz starter",
		description: "Return the published browser starter for app, app-ts, game, or game-ts. This is the StackBlitz demo, not the create-app output. Call read-skill create-app or create-game for project flags.",
		inputSchema: z.object({ template: z.enum(["app", "app-ts", "game", "game-ts"]).describe("Starter id") }),
		annotations: READ,
	}, async ({ template }) => guard(() => scaffoldText(template)))

	server.registerTool("create-command", {
		title: "Build a non-interactive create command",
		description: "Return the exact `pnpm create @inglorious/app|game` command with EVERY prompt answered by a flag (each boolean is --x or --no-x), one line per flag, and a warning. Run it as written: omitting flags makes the CLI prompt and hang coding agents. Flags come from the create-app options doc and the create-app / create-game skills.",
		inputSchema: z.object({
			kind: z.enum(["app", "game"]),
			name: z.string().describe("Project folder name, for example my-app"),
			template: z.string().optional().describe("app: minimal|js|ts|ssx-js|ssx-ts (default ts). game: ijs|its|js|ts|minimal (default ijs)"),
			syntax: z.enum(["lit-html", "jsx", "vue"]).optional().describe("App only. Default lit-html"),
			ui: z.boolean().optional().describe("App js/ts only. Default true"),
			theme: z.enum(["inglorious", "material-ui", "material-3", "bootstrap", "ios-18", "ios-26"]).optional().describe("App with UI. Default inglorious"),
			mobile: z.boolean().optional().describe("Capacitor. Default false"),
			routing: z.boolean().optional().describe("App only. Default true"),
			transitions: z.boolean().optional().describe("App only, needs routing and UI. Default true"),
			icons: z.array(z.enum(["material", "fontawesome", "lucide"])).optional().describe("App with UI. Default material"),
			i18n: z.boolean().optional(),
			languages: z.array(z.string()).optional().describe("For example [\"en\",\"it\"]; the first is the default"),
			analytics: z.boolean().optional(),
			auth: z.boolean().optional(),
			authMethods: z.array(z.enum(["password", "code"])).optional(),
			push: z.boolean().optional().describe("App only. Turns PWA on"),
			pwa: z.boolean().optional().describe("Default false"),
			ci: z.boolean().optional().describe("App only, needs mobile. Default false"),
			skills: z.boolean().optional().describe("Default true; not for minimal"),
			appId: z.string().optional().describe("Reverse-domain id such as com.example.myapp; used with mobile"),
			appName: z.string().optional().describe("Display name, for example \"My App\""),
		}),
		annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
	}, async (input) => guard(async () => createCommandText(input)))

	server.registerResource("skill", new ResourceTemplate("inglorious://skill/{name}", {
		list: async () => ({ resources: await listSkillResources() }),
		complete: { name: async (value) => (await loadSkills()).map((skill) => skill.name).filter((name) => name.startsWith(value.trim().toLowerCase())) },
	}), { title: "Forge skill", description: "One published agent skill", mimeType: "text/markdown" }, async (uri, variables) => {
		const name = one(variables.name, "skill name")
		const skills = await loadSkills()
		if (!skills.some((skill) => skill.name === name)) throw new ResourceNotFoundError(uri.href)
		return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: await readSkill(name) }] }
	})

	server.registerResource("doc", new ResourceTemplate("inglorious://doc/{path}", {
		list: async () => ({ resources: (await listDocResources()).map((item) => ({ uri: item.uri, name: item.name, mimeType: "text/markdown" })) }),
	}), { title: "Forge doc", description: "One doc file. Slashes in the repo path are ~ in the URI.", mimeType: "text/markdown" }, async (uri, variables) => {
		const path = pathFromDocToken(one(variables.path, "doc path"))
		const tree = await getTree()
		if (!tree.blobs.has(path)) throw new ResourceNotFoundError(uri.href)
		return { contents: [{ uri: uri.href, mimeType: "text/plain", text: await readFileText(path) }] }
	})

	server.registerPrompt("use-forge", {
		title: "Forge skill map",
		description: "Load the forge skill. It routes a goal to the other skills.",
	}, async () => ({
		description: "Forge skill map",
		messages: [{ role: "user" as const, content: { type: "text" as const, text: await readSkill("forge") } }],
	}))

	server.registerPrompt("write-inglorious", {
		title: "Write Inglorious code",
		description: "Ask for Forge code and name the skills to read first.",
		argsSchema: z.object({
			task: z.string().describe("What to build or change"),
			surface: z.enum(["app", "game", "site", "store"]).optional().describe("Which surface the task uses"),
		}),
	}, ({ task, surface }) => ({
		description: "Write Inglorious code",
		messages: [{
			role: "user" as const,
			content: {
				type: "text" as const,
				text: [`Write this with Inglorious Forge.`, `Task: ${task}`, `Surface: ${surface ?? "app"}`, "Call read-skill for forge and forge-best-practices, then the skills the forge skill names for this surface.", "Call read-doc or search when you need a page.", "Use entity data, type handlers, and notify. Do not invent APIs."].join("\n"),
			},
		}],
	}))

	return server
}

void serveStdio(createServer)
console.error("inglorious-mcp listening on stdio")
