import { BRANCH, MAX_BYTES, MAX_CHARS, POOL, REPO, SITE, STARTERS, type StarterId } from "./config.js"
import { assertRepoPath, assertSize, fetchOptional, fetchText, getTree, githubBlobUrl, mapPool, rawUrl, type BlobEntry } from "./net.js"

interface Skill {
	name: string
	description: string
	files: string[]
}

interface PackageMeta {
	folder: string
	name: string
	version: string
	description: string
	license: string
	homepage: string
	bins: string[]
	exports: string[]
	readme: string
}

type DocKind = "pages" | "stories" | "all"
type SearchScope = "all" | "skills" | "docs"

let skillCache: { at: number, skills: Skill[] } | null = null
let skillFlight: Promise<Skill[]> | null = null
let baseCache: { sha: string, bases: Map<string, string> } | null = null
let baseFlight: { sha: string, job: Promise<Map<string, string>> } | null = null
let packageCache: { sha: string, packages: PackageMeta[] } | null = null
let packageFlight: { sha: string, job: Promise<PackageMeta[]> } | null = null

function cap(path: string, body: string): string {
	if (body.length <= MAX_CHARS) return body
	return `${body.slice(0, MAX_CHARS)}\n\n[truncated ${body.length} characters at ${MAX_CHARS}. Path: ${path}]`
}

function pageStem(rel: string): string {
	return rel.replace(/\.(md|mdx|html)$/i, "")
}

function isTextPath(path: string): boolean {
	const name = path.slice(path.lastIndexOf("/") + 1)
	if (name === "README" || name === "LICENSE" || name === ".gitignore") return true
	const dot = name.lastIndexOf(".")
	if (dot <= 0) return false
	const ext = name.slice(dot).toLowerCase()
	return ext === ".md" || ext === ".mdx" || ext === ".js" || ext === ".mjs" || ext === ".cjs" || ext === ".ts" || ext === ".tsx" || ext === ".jsx" || ext === ".json" || ext === ".html" || ext === ".css" || ext === ".txt" || ext === ".ijs" || ext === ".its" || ext === ".vue" || ext === ".toml" || ext === ".yml" || ext === ".yaml"
}

function skillNameOk(name: string): boolean {
	return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)
}

export async function loadSkills(): Promise<Skill[]> {
	const now = Date.now()
	if (skillCache && now - skillCache.at < 10 * 60 * 1000) return skillCache.skills
	if (skillFlight) return skillFlight
	skillFlight = loadSkillIndex(now).finally(() => { skillFlight = null })
	return skillFlight
}

async function loadSkillIndex(now: number): Promise<Skill[]> {
	const site = await fetchOptional(`${SITE}/.well-known/agent-skills/index.json`)
	const raw = site ?? await fetchOptional(rawUrl("docs/forge/.well-known/agent-skills/index.json"))
	if (!raw) throw new Error("Skill index is missing on inglorious.dev and on GitHub")
	const data: unknown = JSON.parse(raw)
	if (!data || typeof data !== "object" || !("skills" in data) || !Array.isArray((data as { skills: unknown }).skills)) throw new Error("Skill index has no skills array")
	const skills: Skill[] = []
	for (const item of (data as { skills: unknown[] }).skills) {
		if (!item || typeof item !== "object") throw new Error("Skill index entry is not an object")
		const row = item as { name?: unknown, description?: unknown, files?: unknown }
		if (typeof row.name !== "string" || !skillNameOk(row.name)) throw new Error(`Bad skill name ${String(row.name)}`)
		if (typeof row.description !== "string") throw new Error(`Skill ${row.name} has no description`)
		if (!Array.isArray(row.files) || row.files.some((file) => typeof file !== "string")) throw new Error(`Skill ${row.name} has no files list`)
		skills.push({ name: row.name, description: row.description, files: row.files as string[] })
	}
	skillCache = { at: now, skills }
	return skills
}

export async function readSkill(name: string, file = "SKILL.md"): Promise<string> {
	const key = name.trim().toLowerCase()
	if (!skillNameOk(key)) throw new Error(`Rejected skill name ${name}`)
	if (!/^[A-Za-z0-9._-]+$/.test(file)) throw new Error(`Rejected skill file ${file}`)
	const skills = await loadSkills()
	const skill = skills.find((item) => item.name === key)
	if (!skill) throw new Error(`Unknown skill ${key}. Call list-skills.`)
	if (!skill.files.includes(file)) throw new Error(`Skill ${key} has no file ${file}`)
	const urls = [`${SITE}/.well-known/agent-skills/${key}/${file}`, rawUrl(`docs/forge/.well-known/agent-skills/${key}/${file}`)]
	for (const url of urls) {
		const body = await fetchOptional(url)
		if (body) return body
	}
	throw new Error(`Skill ${key} file ${file} is missing on inglorious.dev and on GitHub`)
}

async function vitepressBases(sha: string, blobs: Map<string, BlobEntry>): Promise<Map<string, string>> {
	if (baseCache && baseCache.sha === sha) return baseCache.bases
	if (baseFlight && baseFlight.sha === sha) return baseFlight.job
	const job = readVitepressBases(sha, blobs)
	baseFlight = { sha, job }
	try {
		return await job
	} finally {
		if (baseFlight?.job === job) baseFlight = null
	}
}

async function readVitepressBases(sha: string, blobs: Map<string, BlobEntry>): Promise<Map<string, string>> {
	const sites: string[] = []
	for (const path of blobs.keys()) {
		const match = /^docs\/([^/]+)\/docs\/\.vitepress\/config\.ts$/.exec(path)
		const site = match?.[1]
		if (site) sites.push(site)
	}
	const pairs = await mapPool(sites, POOL, async (site) => {
		const body = await fetchText(rawUrl(`docs/${site}/docs/.vitepress/config.ts`))
		const found = /base:\s*["']([^"']+)["']/.exec(body)
		return [site, found?.[1] ?? `/${site}/`] as const
	})
	const bases = new Map(pairs)
	baseCache = { sha, bases }
	return bases
}

function sitePage(base: string, rest: string): string {
	const root = base.endsWith("/") ? base : `${base}/`
	if (rest === "index") return `${SITE}${root}`
	if (rest.endsWith("/index")) return `${SITE}${root}${rest.slice(0, -"/index".length)}/`
	return `${SITE}${root}${rest}.html`
}

export async function linksFor(path: string): Promise<{ site: string | null, github: string }> {
	const github = githubBlobUrl(path)
	const tree = await getTree()
	const bases = await vitepressBases(tree.sha, tree.blobs)
	const page = /^docs\/([^/]+)\/docs\/(.+)\.mdx?$/.exec(path)
	const siteName = page?.[1]
	const rest = page?.[2]
	const base = siteName ? bases.get(siteName) : undefined
	if (siteName && rest && base) return { site: sitePage(base, rest), github }
	if (path.startsWith("docs/forge/") && path.endsWith(".html")) {
		let rest = path.slice("docs/forge/".length, -".html".length)
		if (rest === "index") return { site: `${SITE}/`, github }
		if (rest.endsWith("/index")) rest = rest.slice(0, -"/index".length)
		return { site: `${SITE}/${rest}`, github }
	}
	const skill = /^docs\/forge\/\.well-known\/agent-skills\/([^/]+)\/SKILL\.md$/.exec(path)
	if (skill?.[1]) return { site: `${SITE}/.well-known/agent-skills/${skill[1]}/SKILL.md`, github }
	if (path.startsWith("docs/engine/")) return { site: `${SITE}/engine/`, github }
	if (path.startsWith("packages/ui/")) return { site: `${SITE}/ui/`, github }
	return { site: null, github }
}

function hintFromInput(input: string): { exact: string } | { rel: string } {
	const text = input.trim()
	if (!text) throw new Error("Empty ref")
	if (!/^https?:\/\//i.test(text)) return { rel: text.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "") }
	const url = new URL(text)
	const host = url.hostname.toLowerCase()
	if (host === "inglorious.dev" || host === "www.inglorious.dev") {
		const path = decodeURIComponent(url.pathname).replace(/\/+$/, "") || "/"
		if (path === "/" || path === "/index.html") return { exact: "docs/forge/index.html" }
		if (path.startsWith("/.well-known/")) return { exact: `docs/forge${path}` }
		if (path.startsWith("/new/")) {
			const page = path.endsWith(".html") ? path : `${path}/index.html`
			return { exact: `docs/forge${page}` }
		}
		return { rel: path.replace(/^\/+/, "") }
	}
	if (host === "github.com") {
		const prefix = `/${REPO}/blob/${BRANCH}/`
		if (!url.pathname.startsWith(prefix)) throw new Error("GitHub URL is outside IngloriousCoderz/inglorious-forge")
		return { exact: decodeURIComponent(url.pathname.slice(prefix.length)) }
	}
	if (host === "raw.githubusercontent.com") {
		const prefix = `/${REPO}/${BRANCH}/`
		if (!url.pathname.startsWith(prefix)) throw new Error("Raw URL is outside IngloriousCoderz/inglorious-forge")
		return { exact: decodeURIComponent(url.pathname.slice(prefix.length)) }
	}
	throw new Error("Only inglorious.dev and the Forge GitHub repo are allowed")
}

function candidatePaths(rel: string, sites: ReadonlyMap<string, string>): string[] {
	const stem = pageStem(rel)
	const out: string[] = []
	const add = (path: string) => { if (!out.includes(path)) out.push(path) }
	add(rel)
	if (stem !== rel) add(stem)
	add(`${stem}.md`)
	add(`${stem}.mdx`)
	add(`${stem}.html`)
	const slash = stem.indexOf("/")
	const head = slash === -1 ? stem : stem.slice(0, slash)
	const rest = slash === -1 ? "index" : stem.slice(slash + 1)
	if (head && sites.has(head)) {
		const root = `docs/${head}/docs/${rest || "index"}`
		add(`${root}.md`)
		add(`${root}.mdx`)
		add(`${root}/index.md`)
	}
	add(`docs/${stem}.md`)
	add(`docs/${stem}.mdx`)
	if (slash === -1 && stem) add(`packages/${stem}/README.md`)
	if (stem === "philosophy") add("docs/philosophy.md")
	if (stem === "forge") add("docs/forge/index.html")
	if (slash === -1 && skillNameOk(stem)) add(`docs/forge/.well-known/agent-skills/${stem}/SKILL.md`)
	return out
}

export async function resolveRef(ref: string): Promise<string> {
	const hint = hintFromInput(ref)
	const tree = await getTree()
	if ("exact" in hint) {
		const path = assertRepoPath(hint.exact)
		if (!tree.blobs.has(path)) throw new Error(`No file ${path}`)
		return path
	}
	const rel = hint.rel
	if (!rel) throw new Error("Empty ref")
	if (rel.split("/").some((part) => part === "" || part === "." || part === "..")) throw new Error(`Rejected path ${ref}`)
	const bases = await vitepressBases(tree.sha, tree.blobs)
	for (const candidate of candidatePaths(rel, bases)) {
		if (tree.blobs.has(candidate)) return assertRepoPath(candidate)
	}
	const stem = pageStem(rel)
	const base = stem.split("/").pop() ?? stem
	const names = base.endsWith(".md") || base.endsWith(".mdx") || base.endsWith(".html") ? [base] : [`${base}.md`, `${base}.mdx`]
	const hits = [...tree.blobs.keys()].filter((path) => names.some((name) => path.endsWith(`/${name}`))).sort()
	if (hits.length === 1) {
		const only = hits[0]
		if (!only) throw new Error(`No file for ${ref}`)
		return assertRepoPath(only)
	}
	if (hits.length === 0) throw new Error(`No file for ${ref}`)
	throw new Error(`Ref matches ${hits.length} files. Pass one full path.\n${hits.slice(0, 15).map((path) => `- ${path}`).join("\n")}`)
}

async function readBlob(path: string): Promise<string> {
	const clean = assertRepoPath(path)
	const tree = await getTree()
	const entry = tree.blobs.get(clean)
	if (!entry) throw new Error(`No file ${clean}`)
	if (!isTextPath(clean)) throw new Error(`${clean} is not a text file this server reads`)
	assertSize(entry)
	return cap(clean, await fetchText(rawUrl(clean)))
}

function block(path: string, site: string | null, github: string, body: string): string {
	return `repo: ${path}\nsite: ${site ?? "-"}\ngithub: ${github}\n\n${body}`
}

export async function listSkillsText(): Promise<string> {
	const skills = await loadSkills()
	const lines = skills.map((skill) => `${skill.name}\n${skill.description}\n${SITE}/.well-known/agent-skills/${skill.name}/SKILL.md`)
	return `${skills.length} skills\n\n${lines.join("\n\n")}`
}

export async function readSkillText(name: string): Promise<string> {
	const key = name.trim().toLowerCase()
	const body = await readSkill(key)
	const repo = `docs/forge/.well-known/agent-skills/${key}/SKILL.md`
	return block(repo, `${SITE}/.well-known/agent-skills/${key}/SKILL.md`, githubBlobUrl(repo), body)
}

function isPage(path: string): boolean {
	if (path.includes("/.vitepress/") || path.includes("/.well-known/") || path.includes("/node_modules/")) return false
	if (path.startsWith("docs/forge/") && path.endsWith(".html")) return true
	if (path.startsWith("docs/") && (path.endsWith(".md") || path.endsWith(".mdx"))) return true
	if (path.startsWith("packages/ui/") && (path.endsWith(".mdx") || path.endsWith("/README.md"))) return true
	return false
}

function isStory(path: string): boolean {
	return (path.startsWith("docs/engine/") || path.startsWith("packages/ui/")) && path.includes(".stories.")
}

function underSite(path: string, site: string): boolean {
	if (site === "ui") return path.startsWith("packages/ui/")
	if (site === "engine") return path.startsWith("docs/engine/") || path.startsWith("packages/engine/")
	return path.startsWith(`docs/${site}/`) || path.startsWith(`packages/${site}/`)
}

function projectRoots(prefix: string, blobs: Map<string, BlobEntry>): string[] {
	const roots = new Set<string>()
	const head = `${prefix}/`
	for (const path of blobs.keys()) {
		if (!path.startsWith(head)) continue
		if (path.endsWith("/package.json") || path.endsWith("/README.md")) roots.add(path.slice(0, path.lastIndexOf("/")))
	}
	return [...roots].sort()
}

export async function listDocsText(site: string | undefined, kind: DocKind): Promise<string> {
	const tree = await getTree()
	const area = site?.trim().toLowerCase() || undefined
	if (area === "examples" || area === "stackblitz") {
		const roots = projectRoots(area, tree.blobs)
		return `${roots.length} ${area} projects\n${roots.join("\n")}`
	}
	const paths = [...tree.blobs.keys()].filter((path) => {
		const kindOk = kind === "all" ? isPage(path) || isStory(path) : kind === "stories" ? isStory(path) : isPage(path)
		return kindOk && (area ? underSite(path, area) : true)
	}).sort()
	if (paths.length === 0) throw new Error(`No docs for site ${area ?? "(all)"} kind ${kind}`)
	const lines = await mapPool(paths, POOL, async (path) => {
		const links = await linksFor(path)
		return `${path} | ${links.site ?? "-"} | ${links.github}`
	})
	return `${paths.length} files\n${lines.join("\n")}`
}

export async function readDocText(ref: string): Promise<string> {
	const path = await resolveRef(ref)
	const links = await linksFor(path)
	const note = path === "packages/engine/README.md" ? "\n\nStorybook source is under docs/engine/. Call list-docs with site engine." : path === "packages/ui/README.md" ? "\n\nStorybook source is under packages/ui/. The catalog is https://inglorious.dev/ui/. Call list-docs with site ui." : ""
	return block(path, links.site, links.github, `${await readBlob(path)}${note}`)
}

export async function readFileText(path: string): Promise<string> {
	const clean = assertRepoPath(path)
	const links = await linksFor(clean)
	return block(clean, links.site, links.github, await readBlob(clean))
}

function scoreText(text: string, query: string): number {
	const hay = text.toLowerCase()
	const needle = query.toLowerCase().trim()
	if (needle.length < 2) return 0
	if (hay === needle) return 100
	let count = 0
	let at = 0
	while (count < 20) {
		const next = hay.indexOf(needle, at)
		if (next < 0) break
		count += 1
		at = next + needle.length
	}
	if (count > 0) return 10 + count
	const words = needle.split(/\s+/).filter((word) => word.length > 1)
	if (words.length > 1 && words.every((word) => hay.includes(word))) return 4
	return 0
}

function excerpt(text: string, query: string): string {
	const hay = text.toLowerCase()
	const needle = query.toLowerCase().trim()
	let at = hay.indexOf(needle)
	if (at < 0) {
		const word = needle.split(/\s+/).find((part) => part.length > 1) ?? needle
		at = hay.indexOf(word)
	}
	if (at < 0) at = 0
	const start = Math.max(0, at - 120)
	const end = Math.min(text.length, at + needle.length + 220)
	return text.slice(start, end).replace(/\s+/g, " ").trim()
}

interface Hit {
	label: string
	url: string
	score: number
	excerpt: string
}

async function searchSkills(query: string): Promise<Hit[]> {
	const skills = await loadSkills()
	const bodies = await mapPool(skills, POOL, async (skill) => ({ skill, body: await readSkill(skill.name) }))
	const hits: Hit[] = []
	for (const { skill, body } of bodies) {
		const score = scoreText(skill.name, query) + scoreText(skill.description, query) + scoreText(body, query)
		if (score === 0) continue
		hits.push({ label: `skill ${skill.name}`, url: `${SITE}/.well-known/agent-skills/${skill.name}/SKILL.md`, score, excerpt: excerpt(`${skill.description}\n${body}`, query) })
	}
	return hits
}

async function searchDocs(query: string): Promise<Hit[]> {
	const tree = await getTree()
	const paths = [...tree.blobs.keys()].filter((path) => {
		if (path.includes("/.vitepress/") || path.includes("/.well-known/") || path.includes("/node_modules/")) return false
		if (path.startsWith("docs/") && (path.endsWith(".md") || path.endsWith(".mdx"))) return true
		if (/^packages\/[^/]+\/README\.md$/.test(path)) return true
		if (path.startsWith("packages/ui/") && path.endsWith(".mdx")) return true
		return false
	})
	const found = await mapPool(paths, POOL, async (path) => {
		const entry = tree.blobs.get(path)
		if (!entry || entry.size > MAX_BYTES) return null
		const body = await fetchText(rawUrl(path))
		const score = scoreText(path, query) * 2 + scoreText(body, query)
		if (score === 0) return null
		const links = await linksFor(path)
		return { label: path, url: links.site ?? links.github, score, excerpt: excerpt(body, query) } satisfies Hit
	})
	return found.filter((hit): hit is Hit => hit !== null)
}

export async function searchText(query: string, scope: SearchScope, limit: number): Promise<string> {
	const needle = query.trim()
	if (needle.length < 2) throw new Error("Query must be at least 2 characters")
	const groups = await Promise.all([scope === "docs" ? Promise.resolve([]) : searchSkills(needle), scope === "skills" ? Promise.resolve([]) : searchDocs(needle)])
	const hits = groups.flat().sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit)
	if (hits.length === 0) return `No hits for ${needle}`
	const lines = hits.map((hit, index) => `${index + 1}. ${hit.label} (${hit.score})\n${hit.url}\n${hit.excerpt}`)
	return `${hits.length} hits\n\n${lines.join("\n\n")}`
}

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null
	return value as Record<string, unknown>
}

function exportKeys(value: unknown): string[] {
	if (typeof value === "string") return ["."]
	const record = asRecord(value)
	return record ? Object.keys(record) : []
}

function binNames(value: unknown): string[] {
	if (typeof value === "string") return [value]
	const record = asRecord(value)
	return record ? Object.keys(record) : []
}

async function loadPackages(): Promise<PackageMeta[]> {
	const tree = await getTree()
	if (packageCache && packageCache.sha === tree.sha) return packageCache.packages
	if (packageFlight && packageFlight.sha === tree.sha) return packageFlight.job
	const job = readPackages(tree.sha, tree.blobs)
	packageFlight = { sha: tree.sha, job }
	try {
		return await job
	} finally {
		if (packageFlight?.job === job) packageFlight = null
	}
}

async function readPackages(sha: string, blobs: Map<string, BlobEntry>): Promise<PackageMeta[]> {
	const manifests = [...blobs.keys()].filter((path) => /^packages\/[^/]+\/package\.json$/.test(path)).sort()
	const packages = await mapPool(manifests, POOL, async (path) => {
		const entry = blobs.get(path)
		if (!entry) throw new Error(`Missing ${path}`)
		assertSize(entry)
		const data: unknown = JSON.parse(await fetchText(rawUrl(path)))
		const record = asRecord(data)
		if (!record || typeof record.name !== "string") throw new Error(`${path} has no name`)
		const folder = path.split("/")[1] ?? ""
		const readmePath = `packages/${folder}/README.md`
		const readmeEntry = blobs.get(readmePath)
		const readme = readmeEntry ? cap(readmePath, await fetchText(rawUrl(readmePath))) : ""
		return {
			folder,
			name: record.name,
			version: typeof record.version === "string" ? record.version : "",
			description: typeof record.description === "string" ? record.description : "",
			license: typeof record.license === "string" ? record.license : "",
			homepage: typeof record.homepage === "string" ? record.homepage : "",
			bins: binNames(record.bin),
			exports: exportKeys(record.exports),
			readme,
		}
	})
	packageCache = { sha, packages }
	return packages
}

function packageLine(pkg: PackageMeta): string {
	return `${pkg.name} | ${pkg.folder} | ${pkg.version} | ${pkg.license}\n${pkg.description}\nhomepage: ${pkg.homepage || "-"}\nbin: ${pkg.bins.join(", ") || "-"}\nexports: ${pkg.exports.join(", ") || "-"}`
}

export async function listPackagesText(): Promise<string> {
	const packages = await loadPackages()
	return `${packages.length} packages\n\n${packages.map(packageLine).join("\n\n")}`
}

export async function readPackageText(name: string): Promise<string> {
	const needle = name.trim().replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "")
	const packages = await loadPackages()
	const pkg = packages.find((item) => item.name === needle || item.folder === needle || item.name === `@inglorious/${needle}` || needle === `packages/${item.folder}`)
	if (!pkg) throw new Error(`Unknown package ${name}`)
	return `${packageLine(pkg)}\n\n${pkg.readme || "(no README)"}`
}

function keepStarter(path: string, root: string): boolean {
	if (!path.startsWith(root) || !isTextPath(path)) return false
	const rel = path.slice(root.length)
	return !rel.startsWith(".agents/") && !rel.startsWith(".claude/") && !rel.startsWith(".bolt/") && !rel.includes("/node_modules/")
}

export async function scaffoldText(id: StarterId): Promise<string> {
	const starter = STARTERS[id]
	const tree = await getTree()
	const root = `stackblitz/${id}/`
	const paths = [...tree.blobs.keys()].filter((path) => keepStarter(path, root)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
	if (paths.length === 0) throw new Error(`No starter files for ${id}`)
	const files = await mapPool(paths, POOL, async (path) => {
		const entry = tree.blobs.get(path)
		if (!entry) throw new Error(`Missing ${path}`)
		assertSize(entry)
		return `===== ${path.slice(root.length)} =====\n${cap(path, await fetchText(rawUrl(path)))}`
	})
	const page = `https://stackblitz.com/github/${REPO}/tree/${BRANCH}/stackblitz/${id}?file=${starter.file}`
	return [`starter: ${id}`, `command: ${starter.command}`, `browser: ${starter.open}`, `stackblitz: ${page}`, "This is the browser demo. create-app and create-game write a different project. Call read-skill create-app or create-game for flags.", "", ...files].join("\n")
}

function rank(path: string): number {
	if (path.endsWith("/README.md")) return 0
	if (path.endsWith("/package.json")) return 1
	if (path.includes("/src/")) return 2
	return 3
}

export async function listSkillResources(): Promise<{ uri: string, name: string, description: string }[]> {
	const skills = await loadSkills()
	return skills.map((skill) => ({ uri: `inglorious://skill/${skill.name}`, name: skill.name, description: skill.description }))
}

export async function listDocResources(): Promise<{ uri: string, name: string }[]> {
	const tree = await getTree()
	return [...tree.blobs.keys()].filter(isPage).sort().map((path) => ({ uri: `inglorious://doc/${path.replaceAll("/", "~")}`, name: path }))
}

export function pathFromDocToken(token: string): string {
	if (token.includes("/")) throw new Error("Doc token must use ~ for slashes")
	return assertRepoPath(token.replaceAll("~", "/"))
}
