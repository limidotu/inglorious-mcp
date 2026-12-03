import { findExample, loadCorpus } from "./corpus.js"
import type { CorpusExample } from "./corpus.js"

const MAX_BYTES = 40_000

function needCorpus() {
	const c = loadCorpus()
	if (!c) throw new Error("data/corpus.json is missing. Run `npm run sync` in the MCP folder, or use read-file with examples/<category>/<name>/... instead.")
	return c
}

function oneLine(ex: CorpusExample): string {
	const para = ex.readme.replace(/^---[\s\S]*?---\s*/, "").replace(/^#.*$/gm, "").replace(/^\s*[!\[<].*$/gm, "")
		.split(/\r?\n\s*\r?\n/).map((p) => p.replace(/\s+/g, " ").trim()).find((p) => p.length > 15)
	return (para ?? `Example using ${ex.packages.map((p) => "@inglorious/" + p).join(", ")}`).slice(0, 160)
}

export function listExamplesText(pkg?: string): string {
	const c = needCorpus()
	const want = pkg?.trim().toLowerCase().replace(/^@inglorious\//, "")
	const list = c.examples.filter((e) => !want || e.packages.some((p) => p.toLowerCase() === want))
	if (list.length === 0) return `No examples use ${pkg}. Known packages in examples: ${[...new Set(c.examples.flatMap((e) => e.packages))].sort().join(", ")}.`
	const lines = list.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
		.map((e) => `- ${e.name} [${e.category}] uses ${e.packages.map((p) => "@inglorious/" + p).join(", ") || "(none)"}\n  ${oneLine(e)}\n  ${e.url}`)
	return `${list.length} example(s)${want ? ` using @inglorious/${want}` : ""}. Call get-example with a name.\n\n${lines.join("\n")}`
}

function lev(a: string, b: string): number {
	const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
	for (let i = 1; i <= a.length; i += 1) {
		let diag = prev[0] ?? 0
		prev[0] = i
		for (let j = 1; j <= b.length; j += 1) {
			const up = prev[j] ?? 0
			prev[j] = Math.min(up + 1, (prev[j - 1] ?? 0) + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
			diag = up
		}
	}
	return prev[b.length] ?? 0
}

export function getExampleText(name: string): string {
	const c = needCorpus()
	const ex = findExample(c, name)
	if (!ex) {
		const q = name.toLowerCase().replace(/^.*\//, "")
		const near = c.examples.map((e) => ({ n: e.name, d: lev(q, e.name.toLowerCase()) })).sort((a, b) => a.d - b.d).slice(0, 5).map((x) => x.n)
		throw new Error(`No example named "${name}". Closest: ${near.join(", ")}. Call list-examples for all names.`)
	}
	const head = [`# Example: ${ex.name} [${ex.category}]`, `url: ${ex.url}`, `packages: ${ex.packages.map((p) => "@inglorious/" + p).join(", ") || "(none)"}`, "", "## File tree", ...ex.files.map((f) => `- ${f.path}`)].join("\n")
	const out: string[] = []
	let used = head.length
	let skipped = 0
	const add = (title: string, body: string): void => {
		const block = `\n\n## ${title}\n${body}`
		if (used + block.length > MAX_BYTES) { skipped += 1; return }
		out.push(block)
		used += block.length
	}
	if (ex.readme) add("README.md", ex.readme.trim())
	const rest = ex.files.filter((f) => f.path !== "README.md" && f.path !== "package.json" && !/^CHANGELOG|^LICENSE/.test(f.path))
		.sort((a, b) => (a.path.startsWith("src/") ? 0 : 1) - (b.path.startsWith("src/") ? 0 : 1))
	const pj = ex.files.find((f) => f.path === "package.json")
	if (pj) add("package.json", pj.content.trim())
	for (const f of rest) add(f.path, f.content.trim())
	if (skipped > 0) out.push(`\n\n(${skipped} file(s) omitted to stay under 40 KB. Use read-file with ${ex.path}/<file>.)`)
	return head + out.join("")
}
