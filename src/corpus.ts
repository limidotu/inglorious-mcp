import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import MiniSearch from "minisearch"

export type DocKind = "doc" | "skill" | "readme" | "example"
export type CorpusScope = "all" | "skills" | "docs" | "examples"

export interface CorpusDoc { id: string, kind: DocKind, package: string, title: string, description: string, path: string, url: string, content: string }
export interface CorpusExample { name: string, category: string, path: string, url: string, readme: string, packages: string[], files: { path: string, content: string }[] }
export interface CorpusApi { dts?: string, js?: string }
export interface CorpusPackage {
	api?: Record<string, CorpusApi>
	name: string
	npm: string
	version: string
	description: string
	exports: Record<string, string[]>
	typeExports?: Record<string, string[]>
	assets?: string[]
	unknown: boolean
	unknownSubpaths: string[]
	wildcards?: string[]
	noRootEntry?: boolean
	cli?: boolean
	docsUrl: string | null
	skill: string | null
}
export interface Corpus { syncedAt: string, commit: string, docs: CorpusDoc[], examples: CorpusExample[], packages: CorpusPackage[], skills: { name: string, description: string }[] }

export const CORPUS_PATH = fileURLToPath(new URL("../data/corpus.json", import.meta.url))

const KIND_BOOST: Record<string, number> = { doc: 1.2, skill: 1.3, readme: 1, example: 0.7 }

let corpus: Corpus | null | undefined
let index: MiniSearch | undefined
const byId = new Map<string, CorpusDoc>()

// null when data/corpus.json is missing or unreadable. Run `npm run sync` to create it.
export function loadCorpus(): Corpus | null {
	if (corpus !== undefined) return corpus
	try {
		corpus = existsSync(CORPUS_PATH) ? JSON.parse(readFileSync(CORPUS_PATH, "utf8")) as Corpus : null
	} catch (error) {
		console.error("corpus.json unreadable:", error instanceof Error ? error.message : error)
		corpus = null
	}
	return corpus
}

function tokenize(text: string): string[] {
	return text.replace(/([a-z])([A-Z])/g, "$1 $2").split(/[\s\-_.,;:!?/\\()[\]{}<>"'`|=+*&^%$#@~]+/).filter(Boolean)
}

function getIndex(c: Corpus): MiniSearch {
	if (index) return index
	index = new MiniSearch({
		fields: ["title", "description", "path", "content"],
		storeFields: ["kind"],
		tokenize,
		searchOptions: { boost: { title: 4, description: 2, path: 2, content: 1 }, prefix: true, fuzzy: 0.15 },
	})
	index.addAll(c.docs)
	for (const doc of c.docs) byId.set(doc.id, doc)
	return index
}

function snippet(content: string, terms: string[]): string {
	const lower = content.toLowerCase()
	let at = -1
	for (const term of terms) {
		const i = lower.indexOf(term.toLowerCase())
		if (i >= 0 && (at < 0 || i < at)) at = i
	}
	const start = Math.max(0, at < 0 ? 0 : at - 100)
	const text = content.slice(start, start + 320).replace(/\s+/g, " ").trim()
	return `${start > 0 ? "..." : ""}${text}${start + 320 < content.length ? "..." : ""}`
}

// Packages whose exports list contains a query term: exact case first, then case-insensitive.
function exporterPackages(c: Corpus, terms: string[]): Set<string> {
	const out = new Set<string>()
	for (const mode of ["exact", "loose"] as const) {
		for (const term of terms) {
			for (const p of c.packages) {
				const names = Object.values(p.exports).flat()
				if (names.some((n) => mode === "exact" ? n === term : n.toLowerCase() === term.toLowerCase())) out.add(p.name)
			}
		}
		if (out.size > 0) break
	}
	return out
}

export function searchCorpus(query: string, scope: CorpusScope, limit: number, pkg?: string): string | null {
	const c = loadCorpus()
	if (!c) return null
	const wantPkg = pkg?.trim().toLowerCase().replace(/^@inglorious\//, "")
	const kinds: DocKind[] = scope === "skills" ? ["skill"] : scope === "docs" ? ["doc", "readme"] : scope === "examples" ? ["example"] : ["doc", "skill", "readme", "example"]
	const mini = getIndex(c)
	const terms = query.split(/[\s,]+/).filter(Boolean)
	const exporters = exporterPackages(c, terms)
	const lowTerms = terms.map((t) => t.toLowerCase())
	const hits = mini.search(query, {
		filter: (r) => kinds.includes(r.kind as DocKind) && (!wantPkg || byId.get(String(r.id))?.package.toLowerCase() === wantPkg),
		boostDocument: (id, _term, stored) => {
			let boost = KIND_BOOST[String(stored?.kind)] ?? 1
			const d = byId.get(String(id))
			if (!d) return boost
			if (d.kind !== "example" && exporters.has(d.package)) {
				boost *= 2
				if (d.kind === "doc" && /(^|\/)(api|reference)(\/|\.|$)/i.test(d.path)) boost *= 2
			}
			if (d.kind === "doc" || d.kind === "readme") {
				const hay = `${d.title} ${d.path}`.toLowerCase()
				if (lowTerms.some((t) => t.length > 2 && hay.includes(t))) boost *= 1.25
			}
			return boost
		},
	}).slice(0, limit)
	const head = `Offline index, synced ${c.syncedAt.slice(0, 10)} from commit ${c.commit.slice(0, 7)}.`
	if (hits.length === 0) return `${head}\nNo hits for "${query}" (scope ${scope}${wantPkg ? `, package ${wantPkg}` : ""}). Try another word, a symbol name, or list-docs.`
	const lines = hits.map((h, i) => {
		const d = byId.get(String(h.id))
		if (!d) return ""
		return [`${i + 1}. [${d.kind}] ${d.title} (${d.package}) score ${h.score.toFixed(1)}`, `   path: ${d.path}`, `   url: ${d.url}`, `   ${snippet(d.content, h.queryTerms)}`].join("\n")
	})
	return `${head}\n${hits.length} hit(s) for "${query}". Use read-doc, read-skill, or get-example to open one.\n\n${lines.join("\n\n")}`
}

// Best matching doc/readme page for a query, restricted to one package.
export function bestDoc(query: string, pkg: string): CorpusDoc | undefined {
	const c = loadCorpus()
	if (!c) return undefined
	const mini = getIndex(c)
	const hit = mini.search(query, { filter: (r) => ["doc", "readme"].includes(String(r.kind)) && byId.get(String(r.id))?.package.toLowerCase() === pkg.toLowerCase() })[0]
	return hit ? byId.get(String(hit.id)) : undefined
}

export function findPackage(c: Corpus, ref: string): CorpusPackage | undefined {
	const key = ref.trim().toLowerCase().replace(/^@inglorious\//, "")
	return c.packages.find((p) => p.name.toLowerCase() === key || p.npm.toLowerCase() === ref.trim().toLowerCase())
}

export function findExample(c: Corpus, ref: string): CorpusExample | undefined {
	const key = ref.trim().toLowerCase().replace(/^examples\//, "")
	return c.examples.find((e) => e.name.toLowerCase() === key || `${e.category}/${e.name}`.toLowerCase() === key)
}
