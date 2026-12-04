import { bestDoc, findPackage, loadCorpus } from "./corpus.js"
import type { Corpus, CorpusPackage } from "./corpus.js"

const SPEC_MAX = 12_000
const TOTAL_MAX = 40_000

interface Chunk { name: string, text: string }

const DECL = /^(?:export\s+)?(?:declare\s+)?(?:default\s+)?(?:abstract\s+)?(?:async\s+)?(?:interface|type|function\*?|const|let|var|class|enum|namespace)\s+([\w$]+)/

// Splits a .d.ts into top-level declarations; a leading JSDoc/comment block stays with its declaration.
function splitDecls(dts: string): Chunk[] {
	const lines = dts.split("\n")
	const starts: { at: number, name: string }[] = []
	let commentFrom = -1, inBlock = false
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i]!
		if (inBlock) { if (line.includes("*/")) inBlock = false; continue }
		if (/^\/\/ ---- /.test(line)) { starts.push({ at: i, name: "" }); commentFrom = -1; continue }
		if (/^\/\*/.test(line) || /^\/\//.test(line)) {
			if (commentFrom < 0) commentFrom = i
			if (/^\/\*/.test(line) && !line.includes("*/")) inBlock = true
			continue
		}
		if (line.trim() === "") { if (commentFrom >= 0 && /^\/\//.test(lines[commentFrom]!)) commentFrom = -1; continue }
		const m = line.match(DECL)
		if (m) { starts.push({ at: commentFrom >= 0 ? commentFrom : i, name: m[1]! }); commentFrom = -1; continue }
		if (/^(import|export)\b/.test(line)) { starts.push({ at: commentFrom >= 0 ? commentFrom : i, name: "" }); commentFrom = -1 }
	}
	const out: Chunk[] = []
	if (starts.length === 0 || starts[0]!.at > 0) out.push({ name: "", text: lines.slice(0, starts[0]?.at ?? lines.length).join("\n").trim() })
	starts.forEach((s, k) => out.push({ name: s.name, text: lines.slice(s.at, starts[k + 1]?.at ?? lines.length).join("\n").trim() }))
	return out.filter((c) => c.text)
}

function pickDecls(dts: string, names: string[]): { text: string, missing: string[], available: string[] } {
	const chunks = splitDecls(dts)
	const named = chunks.filter((c) => c.name)
	const byName = new Map<string, Chunk[]>()
	for (const c of named) byName.set(c.name, [...(byName.get(c.name) ?? []), c])
	const wanted = new Set<string>(), missing: string[] = []
	for (const n of names) {
		const hit = byName.has(n) ? n : [...byName.keys()].find((k) => k.toLowerCase() === n.toLowerCase())
		if (hit) wanted.add(hit); else missing.push(n)
	}
	// Pull in referenced local declarations (identifier scan, transitive).
	const queue = [...wanted]
	while (queue.length) {
		const n = queue.shift()!
		const body = (byName.get(n) ?? []).map((c) => c.text).join("\n")
		for (const id of new Set(body.match(/[A-Za-z_$][\w$]*/g) ?? [])) if (byName.has(id) && !wanted.has(id)) { wanted.add(id); queue.push(id) }
	}
	const text = chunks.filter((c) => c.name && wanted.has(c.name)).map((c) => c.text).join("\n\n")
	return { text, missing, available: [...byName.keys()] }
}

function fitChunks(text: string, budget: number): { text: string, omitted: number } {
	if (text.length <= budget) return { text, omitted: 0 }
	const parts = text.split(/\n\n(?=\S)/)
	let used = 0, kept = 0
	const out: string[] = []
	for (const p of parts) {
		if (used + p.length + 2 > budget) { if (out.length === 0) { out.push(p.slice(0, budget)); kept += 1 } break }
		out.push(p); used += p.length + 2; kept += 1
	}
	return { text: out.join("\n\n"), omitted: parts.length - kept }
}

function resolveSub(pkg: CorpusPackage, sub: string): { key: string, note?: string } | null {
	const keys = Object.keys(pkg.exports)
	const norm = (k: string) => k.replace(/\.js$/, "")
	const want = sub === "" ? "." : `./${sub}`
	const direct = keys.find((k) => k === want) ?? keys.find((k) => norm(k) === norm(want))
	if (direct) return { key: direct }
	// Alias: ui/controls/input -> ./input (group folder not part of the export key).
	const last = want.split("/").pop()!
	const loose = keys.filter((k) => k !== "." && norm(k).split("/").pop() === norm(last) && (norm(k) === `./${norm(last)}` || norm(want).endsWith(norm(k).slice(1))))
	if (loose.length === 1) return { key: loose[0]!, note: `resolved ${pkg.npm}/${sub} to ${pkg.npm}${loose[0]!.slice(1)}` }
	const tail = keys.filter((k) => k !== "." && norm(k).split("/").pop() === norm(last))
	if (tail.length === 1) return { key: tail[0]!, note: `resolved ${pkg.npm}/${sub} to ${pkg.npm}${tail[0]!.slice(1)}` }
	return null
}

function links(c: Corpus, pkg: CorpusPackage, spec: string, key: string, names: string[]): string[] {
	const out: string[] = []
	const sub = key === "." ? "" : key.slice(2).replace(/\.js$/, "")
	const q = [...names, ...(sub ? sub.split("/") : []), pkg.name, "api"].join(" ")
	const doc = bestDoc(q, pkg.name)
	if (doc) out.push(`doc: ${doc.title} - read-doc ${doc.url}`)
	const esc = spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
	const re = new RegExp(`["']${esc}(?:\\.js)?["']`)
	const ex = c.examples.filter((e) => e.files.some((f) => re.test(f.content)))
		.sort((a, b) => a.files.reduce((n, f) => n + f.content.length, 0) - b.files.reduce((n, f) => n + f.content.length, 0)).slice(0, 2)
	if (ex.length) out.push(`examples importing it: ${ex.map((e) => e.name).join(", ")} (get-example)`)
	return out
}

function oneSpec(c: Corpus, spec: string, names: string[], budget: number): string {
	const m = spec.trim().match(/^(@inglorious\/)?([^/\s]+)(?:\/(.+))?$/)
	if (!m) return `## ${spec}\nNot an import specifier. Use "@inglorious/<pkg>[/<subpath>]".`
	const pkg = findPackage(c, m[2]!)
	if (!pkg) return `## ${spec}\nUnknown package "${m[2]}". Known: ${c.packages.filter((p) => Object.keys(p.exports).length).map((p) => p.name).join(", ")}.`
	const sub = (m[3] ?? "").replace(/\.js$/, "")
	const res = resolveSub(pkg, sub)
	if (!res) {
		const keys = Object.keys(pkg.exports).filter((k) => k !== ".")
		return `## ${spec}\nUnknown subpath. ${pkg.npm} has ${pkg.exports["."] ? "a root entry and " : ""}subpaths: ${keys.slice(0, 40).map((k) => k.slice(2).replace(/\.js$/, "")).join(", ")}${keys.length > 40 ? `, ${keys.length - 40} more` : ""}.`
	}
	const key = res.key
	const label = key === "." ? pkg.npm : `${pkg.npm}${key.slice(1)}`
	const out: string[] = [`## ${label}${res.note ? `  (${res.note})` : ""}`]
	const rt = pkg.exports[key] ?? [], ty = pkg.typeExports?.[key] ?? []
	const list = (xs: string[]) => xs.length > 80 ? `${xs.slice(0, 80).join(", ")}, ... ${xs.length - 80} more` : xs.join(", ")
	out.push(`runtime exports: ${rt.length ? list(rt) : "(none found)"}`)
	if (ty.length) out.push(`type-only exports: ${list(ty)}`)
	const extra = links(c, pkg, label, key, names)
	const api = pkg.api?.[key]
	let body = "", kind = "", note = ""
	if (api?.dts) {
		kind = "TypeScript declarations (public .d.ts, local imports inlined)"
		if (names.length) {
			const r = pickDecls(api.dts, names)
			body = r.text
			if (r.missing.length) note = `Not found as top-level declarations: ${r.missing.join(", ")}. Declared names: ${r.available.slice(0, 60).join(", ")}${r.available.length > 60 ? ", ..." : ""}.`
			if (!body) body = api.dts
		} else body = api.dts
	} else if (api?.js) {
		kind = "No .d.ts; exported signatures with JSDoc from the JS source"
		body = api.js
		if (names.length) {
			const parts = api.js.split(/\n\n(?=\S)/).filter((p) => names.some((n) => new RegExp(`(?<![\\w$])${n.replace(/[$]/g, "\\$&")}(?![\\w$])`).test(p.split("\n").pop() ?? "")))
			if (parts.length) body = parts.join("\n\n")
			else note = `None of ${names.join(", ")} found in the signatures; showing all.`
		}
	} else note = "No type declarations or signatures stored for this entry. Use read-doc / get-example."
	const fixed = out.join("\n").length + extra.join("\n").length + note.length + 400
	const fit = body ? fitChunks(body, Math.max(1500, budget - fixed)) : { text: "", omitted: 0 }
	if (fit.text) out.push(`${kind}:`, "```ts", fit.text, "```")
	if (fit.omitted) out.push(`[truncated: ${fit.omitted} more declaration(s) omitted. Pass names (for example ["${(pkg.exports[key] ?? [])[0] ?? "Name"}"]) to get just those and the types they use.]`)
	if (note) out.push(note)
	out.push(...extra)
	return out.join("\n")
}

export function getApiText(specs: string[], names: string[] = []): string {
	const c = loadCorpus()
	if (!c) throw new Error("data/corpus.json is missing. Run `npm run sync` in the MCP folder.")
	const per = Math.min(SPEC_MAX, Math.floor(TOTAL_MAX / Math.max(1, specs.length)))
	const parts = specs.map((s) => oneSpec(c, s, names, per))
	let text = parts.join("\n\n")
	if (text.length > TOTAL_MAX) text = `${text.slice(0, TOTAL_MAX)}\n[truncated at ${TOTAL_MAX} chars. Pass names to focus, or fewer specs.]`
	return `API from the offline corpus (commit ${c.commit.slice(0, 7)}).${names.length ? ` Focused on: ${names.join(", ")}.` : ""}\n\n${text}`
}
