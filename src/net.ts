import { API, BRANCH, MAX_BYTES, REPO, TREE_TTL_MS, USER_AGENT } from "./config.js"

export interface BlobEntry {
	path: string
	size: number
}

export interface TreeSnapshot {
	sha: string
	blobs: Map<string, BlobEntry>
}

const textCache = new Map<string, string>()
const textFlight = new Map<string, Promise<string>>()
let treeCache: { at: number, sha: string, blobs: Map<string, BlobEntry> } | null = null
let treeFlight: Promise<TreeSnapshot> | null = null

function headers(url: string): Record<string, string> {
	const out: Record<string, string> = { "User-Agent": USER_AGENT, Accept: "application/vnd.github+json, text/plain;q=0.9, application/json;q=0.8" }
	const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN // Tree API only. Never print this.
	if (token && url.startsWith("https://api.github.com/")) out.Authorization = `Bearer ${token}`
	return out
}

export function rawUrl(path: string): string {
	return `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${path.split("/").map(encodeURIComponent).join("/")}`
}

export function githubBlobUrl(path: string): string {
	return `https://github.com/${REPO}/blob/${BRANCH}/${path.split("/").map(encodeURIComponent).join("/")}`
}

export async function mapPool<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const out: R[] = new Array(items.length)
	let next = 0
	const workers = Math.max(1, Math.min(limit, items.length || 1))
	async function worker(): Promise<void> {
		for (;;) {
			const index = next
			next += 1
			if (index >= items.length) return
			const item = items[index]
			if (item === undefined) throw new Error(`Pool index ${index} is empty`)
			out[index] = await fn(item)
		}
	}
	if (items.length === 0) return out
	await Promise.all(Array.from({ length: workers }, () => worker()))
	return out
}

async function request(url: string): Promise<{ status: number, body: string }> {
	let last = ""
	for (let attempt = 0; attempt < 2; attempt += 1) {
		const res = await fetch(url, { headers: headers(url) })
		const body = await res.text()
		if (res.ok || (res.status !== 429 && res.status < 500)) return { status: res.status, body }
		last = `HTTP ${res.status} for ${url}: ${body.slice(0, 240)}`
		await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
	}
	throw new Error(last || `Request failed for ${url}`)
}

export async function fetchText(url: string): Promise<string> {
	const hit = textCache.get(url)
	if (hit !== undefined) return hit
	const pending = textFlight.get(url)
	if (pending) return pending
	const job = request(url).then(({ status, body }) => {
		if (status < 200 || status >= 300) throw new Error(`HTTP ${status} for ${url}: ${body.slice(0, 240)}`)
		textCache.set(url, body)
		return body
	}).finally(() => { textFlight.delete(url) })
	textFlight.set(url, job)
	return job
}

// null means the URL is missing or returned HTML. A 429/5xx still throws inside request.
export async function fetchOptional(url: string): Promise<string | null> {
	const hit = textCache.get(url)
	if (hit !== undefined) return hit
	const { status, body } = await request(url)
	if (status === 404 || status === 410) return null
	if (status < 200 || status >= 300) throw new Error(`HTTP ${status} for ${url}: ${body.slice(0, 240)}`)
	if (body.trimStart().startsWith("<")) return null
	textCache.set(url, body)
	return body
}

async function loadTree(): Promise<TreeSnapshot> {
	const url = `${API}/git/trees/${BRANCH}?recursive=1`
	const { status, body } = await request(url)
	if (status < 200 || status >= 300) {
		if (treeCache) {
			console.error(`inglorious-mcp: tree refresh failed (HTTP ${status}). Using the cached tree.`)
			treeCache = { at: Date.now(), sha: treeCache.sha, blobs: treeCache.blobs }
			return { sha: treeCache.sha, blobs: treeCache.blobs }
		}
		throw new Error(`HTTP ${status} for ${url}: ${body.slice(0, 240)}`)
	}
	const data: unknown = JSON.parse(body)
	if (!data || typeof data !== "object") throw new Error("GitHub tree response is not an object")
	const record = data as { sha?: unknown, truncated?: unknown, tree?: unknown }
	if (record.truncated === true) throw new Error("GitHub tree response is truncated")
	if (typeof record.sha !== "string" || !Array.isArray(record.tree)) throw new Error("GitHub tree response has no sha or tree")
	const blobs = new Map<string, BlobEntry>()
	for (const entry of record.tree) {
		if (!entry || typeof entry !== "object") continue
		const item = entry as { path?: unknown, type?: unknown, size?: unknown }
		if (item.type !== "blob" || typeof item.path !== "string") continue
		blobs.set(item.path, { path: item.path, size: typeof item.size === "number" ? item.size : 0 })
	}
	if (treeCache && treeCache.sha !== record.sha) textCache.clear()
	treeCache = { at: Date.now(), sha: record.sha, blobs }
	return { sha: record.sha, blobs }
}

export async function getTree(): Promise<TreeSnapshot> {
	if (treeCache && Date.now() - treeCache.at < TREE_TTL_MS) return { sha: treeCache.sha, blobs: treeCache.blobs }
	if (treeFlight) return treeFlight
	treeFlight = loadTree().finally(() => { treeFlight = null })
	return treeFlight
}

export function assertRepoPath(path: string): string {
	const clean = path.replace(/\\/g, "/")
	if (clean.length === 0 || clean.length > 400 || clean.startsWith("/") || clean.endsWith("/")) throw new Error(`Rejected path ${path}`)
	const parts = clean.split("/")
	if (parts.some((part) => part === "" || part === "." || part === "..")) throw new Error(`Rejected path ${path}`)
	if (!/^[A-Za-z0-9._/-]+$/.test(clean)) throw new Error(`Rejected path ${path}`)
	return clean
}

export function assertSize(entry: BlobEntry): void {
	if (entry.size > MAX_BYTES) throw new Error(`${entry.path} is ${entry.size} bytes. The cap is ${MAX_BYTES}.`)
}
