// Builds a fully non-interactive create command. Flags come from docs/create-app/docs/reference/options.md
// and the create-app / create-game skills in data/corpus.json. Nothing is invented.
export type CreateInput = {
	kind: "app" | "game"
	name: string
	template?: string
	syntax?: string
	ui?: boolean
	theme?: string
	mobile?: boolean
	routing?: boolean
	transitions?: boolean
	icons?: string[]
	i18n?: boolean
	languages?: string[]
	analytics?: boolean
	auth?: boolean
	authMethods?: string[]
	push?: boolean
	pwa?: boolean
	ci?: boolean
	skills?: boolean
	appId?: string
	appName?: string
}

export const APP_TEMPLATES = ["minimal", "js", "ts", "ssx-js", "ssx-ts"]
export const GAME_TEMPLATES = ["ijs", "its", "js", "ts", "minimal"]

type Flag = [flag: string, why: string]

function bool(list: Flag[], name: string, value: boolean, yes: string, no: string): void {
	list.push([value ? `--${name}` : `--no-${name}`, value ? yes : no])
}

function appFlags(i: CreateInput, notes: string[]): Flag[] {
	const template = i.template ?? "ts"
	if (!APP_TEMPLATES.includes(template)) throw new Error(`Unknown app template ${template}. Use ${APP_TEMPLATES.join(", ")}`)
	const f: Flag[] = [[`--template=${template}`, "Project template"]]
	f.push([`--syntax=${i.syntax ?? "lit-html"}`, "Rendering syntax (lit-html, jsx or vue)"])
	if (i.appName) f.push([`--app-name=${quote(i.appName)}`, "Name people see (app bar, title, PWA manifest)"])
	const vite = template === "js" || template === "ts"
	if (vite) {
		const ui = i.ui ?? true
		const mobile = i.mobile ?? false
		const routing = i.routing ?? true
		const push = i.push ?? false
		const pwa = push ? true : i.pwa ?? false
		if (push && i.pwa === false) notes.push("push turns PWA on, so --pwa was used instead of --no-pwa.")
		bool(f, "ui", ui, "Inglorious UI, app bar, toasts", "No Inglorious UI")
		if (ui) f.push([`--theme=${i.theme ?? "inglorious"}`, "Theme stylesheet (needs UI)"])
		else if (i.theme) notes.push("--theme left out: it needs --ui.")
		bool(f, "mobile", mobile, "Capacitor, tab bar and safe areas", "Web only")
		if (mobile) f.push([`--app-id=${i.appId ?? defaultAppId(i.name)}`, "Reverse-domain id the stores know; fixed after the first release"])
		else if (i.appId) notes.push("--app-id left out: it needs --mobile.")
		bool(f, "ci", mobile && (i.ci ?? false), "GitHub Actions store release workflow (needs --mobile)", "No release workflow")
		if (i.ci && !mobile) notes.push("--ci forced off: it needs --mobile.")
		bool(f, "routing", routing, "Router, home and about page", "No router")
		const transitions = routing && ui && (i.transitions ?? true)
		bool(f, "transitions", transitions, "View transitions between pages", "No page transitions (needs routing and UI)")
		if (ui) f.push([`--icons=${(i.icons?.length ? i.icons : ["material"]).join(",")}`, "Iconify icon packs (needs UI)"])
		const i18n = i.i18n ?? Boolean(i.languages?.length)
		bool(f, "i18n", i18n, "Translations", "No translations")
		if (i18n) f.push([`--languages=${(i.languages?.length ? i.languages : ["en"]).join(",")}`, "Languages; the first is the default"])
		else if (i.languages?.length) notes.push("--languages left out: i18n is off.")
		bool(f, "analytics", i.analytics ?? false, "Firebase analytics with consent prompt", "No analytics")
		const auth = i.auth ?? false
		bool(f, "auth", auth, "Supabase Auth sign-in", "No sign-in")
		if (auth) f.push([`--auth-methods=${(i.authMethods?.length ? i.authMethods : ["password"]).join(",")}`, "Sign-in methods (password, code)"])
		bool(f, "push", push, "Push through Firebase and Supabase; enables PWA", "No push notifications")
		bool(f, "pwa", pwa, "Installable PWA", "No PWA")
	} else {
		const used = ["ui", "theme", "mobile", "routing", "transitions", "icons", "i18n", "languages", "analytics", "auth", "authMethods", "push", "pwa", "ci", "appId"].filter((k) => (i as Record<string, unknown>)[k] !== undefined)
		notes.push(`App feature flags apply to the js and ts templates only. Left out for ${template}${used.length ? ` (ignored: ${used.join(", ")})` : ""}.`)
	}
	if (template === "minimal") {
		if (i.skills) notes.push("--skills left out: it applies to every template but minimal.")
		notes.push("Not confirmed in the docs whether minimal asks about --syntax. If the CLI still prompts, drop it.")
	} else bool(f, "skills", i.skills ?? true, "Install Forge agent skills", "No agent skills")
	return f
}

function gameFlags(i: CreateInput, notes: string[]): Flag[] {
	const template = i.template ?? "ijs"
	if (!GAME_TEMPLATES.includes(template)) throw new Error(`Unknown game template ${template}. Use ${GAME_TEMPLATES.join(", ")}`)
	const f: Flag[] = [[`--template=${template}`, "Project template (ijs is IngloriousScript, the default and the recommended one)"]]
	const ignored = ["syntax", "ui", "theme", "routing", "transitions", "icons", "i18n", "languages", "analytics", "auth", "authMethods", "push", "ci"].filter((k) => (i as Record<string, unknown>)[k] !== undefined)
	notes.push(`create-game documents only --template, --app-name, --pwa, --mobile, --app-id and --skills. Left out because unconfirmed for games: ${ignored.length ? ignored.join(", ") : "syntax, ui, theme, routing, transitions, icons, i18n, analytics, auth, push, ci"}.`)
	if (template === "minimal") {
		notes.push("The minimal game template takes no flags but --template.")
		return f
	}
	if (i.appName) f.push([`--app-name=${quote(i.appName)}`, "Name people see"])
	const mobile = i.mobile ?? false
	bool(f, "pwa", i.pwa ?? false, "vite-plugin-pwa, fullscreen manifest, auto-updating service worker", "No PWA (otherwise the CLI asks about it)")
	bool(f, "mobile", mobile, "Capacitor, mobile:* scripts, Changesets", "No mobile (otherwise the CLI asks about app stores)")
	if (mobile) f.push([`--app-id=${i.appId ?? defaultAppId(i.name)}`, "Reverse-domain id the stores know"])
	else if (i.appId) notes.push("--app-id left out: it needs --mobile.")
	bool(f, "skills", i.skills ?? true, "Install Forge agent skills", "No agent skills")
	return f
}

function quote(value: string): string {
	return `"${value.replace(/["\\$`]/g, "")}"`
}

function defaultAppId(name: string): string {
	return `com.${name.toLowerCase().replace(/[^a-z0-9_]/g, "") || "my"}.app`
}

export function createCommandText(input: CreateInput): string {
	const name = input.name.trim()
	if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name)) throw new Error("name must be a plain folder name (letters, digits, . _ -)")
	const i = { ...input, name }
	const notes: string[] = []
	const flags = i.kind === "app" ? appFlags(i, notes) : gameFlags(i, notes)
	const base = `pnpm create @inglorious/${i.kind}`
	const command = [base, name, ...flags.map(([flag]) => flag)].join(" ")
	return [
		`WARNING: omit any flag below and the CLI prompts. Agents cannot answer prompts, so the command hangs (with CI=1 it exits and writes nothing). Run it exactly as written.`,
		"",
		"command:",
		command,
		"",
		"flags:",
		`${name}: project folder`,
		...flags.map(([flag, why]) => `${flag}: ${why}`),
		...(notes.length ? ["", "notes:", ...notes.map((n) => `- ${n}`)] : []),
		"",
		`Prefer npm? Use: npm create @inglorious/${i.kind}@latest -- ${[name, ...flags.map(([flag]) => flag)].join(" ")}`,
		"Flags come from the create-app options doc and the create-app / create-game skills. Call read-skill for details.",
	].join("\n")
}
