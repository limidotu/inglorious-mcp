import { findPackage, loadCorpus } from "./corpus.js"
import type { CorpusPackage } from "./corpus.js"

interface ImportRef { spec: string, names: string[], kind: string, line: number }

function levenshtein(a: string, b: string): number {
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

function closest(name: string, candidates: string[]): string[] {
	return candidates
		.map((c) => ({ c, d: c.toLowerCase() === name.toLowerCase() ? 0 : levenshtein(name.toLowerCase(), c.toLowerCase()) }))
		.filter((x) => x.d <= Math.max(3, Math.floor(name.length / 2)))
		.sort((a, b) => a.d - b.d).slice(0, 3).map((x) => x.c)
}

function namesFromClause(clause: string): string[] {
	const out: string[] = []
	const brace = clause.match(/\{([\s\S]*?)\}/)
	if (brace) {
		for (const part of brace[1]!.split(",")) {
			const t = part.trim().replace(/^type\s+/, "")
			const m = t.match(/^([\w$]+)(?:\s+as\s+[\w$]+)?$/) ?? t.match(/^([\w$]+)\s*:/) // `a: alias` in require destructuring
			if (m) out.push(m[1]!)
		}
	}
	const rest = clause.replace(/\{[\s\S]*?\}/, "").replace(/\*\s*as\s+[\w$]+/, "")
	if (/^\s*[\w$]+\s*(,|$)/.test(rest) && !/^\s*type\s*$/.test(rest.split(",")[0] ?? "")) out.push("default")
	return out
}

function extract(code: string): ImportRef[] {
	const refs: ImportRef[] = []
	const lineOf = (i: number) => code.slice(0, i).split("\n").length
	const SPEC = String.raw`["'](@inglorious\/[^"']+)["']`
	for (const m of code.matchAll(new RegExp(String.raw`\b(import|export)\s+(?:type\s+)?([^;"'\`]*?)\s*from\s*${SPEC}`, "g"))) {
		const clause = m[2]!.trim()
		const names = namesFromClause(clause)
		refs.push({ spec: m[3]!, names, kind: /\*\s*as/.test(clause) ? "namespace" : "named", line: lineOf(m.index ?? 0) })
	}
	for (const m of code.matchAll(new RegExp(String.raw`\bimport\s*${SPEC}`, "g"))) refs.push({ spec: m[1]!, names: [], kind: "side-effect", line: lineOf(m.index ?? 0) })
	for (const m of code.matchAll(new RegExp(String.raw`(?:(?:const|let|var)\s+(\{[^}]*\}|[\w$]+)\s*=\s*)?(?:await\s+)?(require|import)\s*\(\s*${SPEC}\s*\)`, "g"))) {
		const target = m[1]
		refs.push({ spec: m[3]!, names: target?.startsWith("{") ? namesFromClause(target) : [], kind: m[2] === "require" ? "require" : "dynamic import", line: lineOf(m.index ?? 0) })
	}
	return refs
}

function splitSpec(spec: string): { pkg: string, sub: string } {
	const parts = spec.slice("@inglorious/".length).split("/")
	return { pkg: parts[0] ?? "", sub: parts.length > 1 ? "./" + parts.slice(1).join("/") : "." }
}

const label = (pkg: CorpusPackage, sub: string) => pkg.npm + (sub === "." ? "" : sub.slice(1))

export function validateImportsText(code: string, filename?: string): string {
	const c = loadCorpus()
	if (!c) throw new Error("data/corpus.json is missing. Run `npm run sync` in the MCP folder to enable validate-imports.")
	const refs = extract(code)
	const head = `validate-imports${filename ? ` for ${filename}` : ""}`
	if (refs.length === 0) return `${head}\nNo @inglorious imports or require calls found.`
	let ok = 0, bad = 0, warn = 0
	const out: string[] = [head]
	for (const ref of refs) {
		const { pkg: pkgName, sub } = splitSpec(ref.spec)
		const where = `line ${ref.line}`
		const pkg = findPackage(c, pkgName)
		if (!pkg) {
			bad += 1
			const near = closest(pkgName, c.packages.map((p) => p.name))
			out.push(`❌ ${ref.spec} (${where}): unknown package.${near.length ? ` Did you mean ${near.map((n) => "@inglorious/" + n).join(", ")}?` : ""} Known: ${c.packages.map((p) => p.name).join(", ")}`)
			continue
		}
		if (pkg.cli) {
			bad += 1
			out.push(`❌ ${ref.spec} (${where}): ${pkg.npm} is a CLI (run \`pnpm create ${pkg.npm}\`), not an importable module`.replace(`pnpm create ${pkg.npm}`, `pnpm create @inglorious/${pkg.name.replace(/^create-/, "")}`))
			continue
		}
		const assetHit = (pkg.assets ?? []).some((a) => a === sub || (a.includes("*") && new RegExp("^" + a.split("*").map((x) => x.replace(/[.+?^${}()|[]\]/g, "\$&")).join(".+") + "$").test(sub)))
		if (assetHit) { ok += 1; out.push(`✅ ${label(pkg, sub)} (${where}): asset subpath (css/json/image) resolves`); continue }
		const subKey = Object.keys(pkg.exports).find((k) => k === sub || k.replace(/\.js$/, "") === sub)
		const patterns = (pkg.wildcards ?? []).map((w) => `${pkg.npm}${w.replace(/^\./, "").replace(/\*(\.js)?$/, "<path under src>$1")}`)
		if (!subKey) {
			const keys = Object.keys(pkg.exports)
			if (sub === "." && pkg.noRootEntry) {
				bad += 1
				const preferred = /^\.\/(core\/engine|behaviors\/(game|fps)|collision\/detection|behaviors\/input\/controls)\.js$/
				const common = keys.filter((k) => k.endsWith(".js")).sort((x, y) => Number(preferred.test(y)) - Number(preferred.test(x))).slice(0, 5).map((k) => label(pkg, k))
				out.push(`❌ ${ref.spec} (${where}): ${pkg.npm} has no root entry; import from a subpath like ${pkg.npm}/core/engine.js${common.length ? `. Examples: ${common.join(", ")}` : ""}${patterns.length ? `. Valid pattern: ${patterns.join(" or ")}` : ""}`.replace("/core/engine.js", keys.includes("./core/engine.js") ? "/core/engine.js" : common[0] ? common[0].slice(pkg.npm.length) : "/<path>"))
				continue
			}
			if (keys.length === 0) { warn += 1; out.push(`⚠️ ${ref.spec} (${where}): no export data for ${pkg.npm}, cannot verify.`); continue }
			bad += 1
			const valid = keys.map((k) => label(pkg, k))
			const q = sub.toLowerCase()
			const ranked = valid.map((v, i) => ({ v, d: levenshtein(q, (keys[i] ?? "").toLowerCase()) })).sort((a, b) => a.d - b.d).map((x) => x.v)
			const nearest = ranked.slice(0, 5)
			const more = ranked.length - nearest.length
			const prefixes = (pkg.wildcards ?? []).map((w) => pkg.npm + w.replace(/^\./, "").replace(/\*.*$/, ""))
			const examples = ranked.filter((v) => !nearest.includes(v) && v.endsWith(".js") && prefixes.some((p) => v.startsWith(p))).slice(0, 3)
			const parts = [`Valid subpaths: ${nearest.join(", ")}${more > 0 ? `, ${more} more` : ""}`]
			if (patterns.length) parts.push(`Valid pattern: ${patterns.join(" or ")}${examples.length ? `. Existing files, e.g.: ${examples.join(", ")}` : ""}`)
			out.push(`❌ ${ref.spec} (${where}): unknown subpath "${sub}". ${parts.join(". ")}`)
			continue
		}
		const have = pkg.exports[subKey] ?? []
		const haveTypes = pkg.typeExports?.[subKey] ?? []
		const spec = label(pkg, subKey)
		const partial = pkg.unknownSubpaths.includes(subKey)
		const named = ref.names.filter((n) => n !== "default")
		if (ref.names.includes("default") && !have.includes("default") && have.length > 0 && !partial && !haveTypes.includes("default")) {
			bad += 1
			out.push(`❌ ${spec} (${where}): no default export. Use named imports: ${have.slice(0, 12).join(", ")}`)
			continue
		}
		if (named.length === 0) {
			ok += 1
			out.push(`✅ ${spec} (${where}): ${ref.kind === "namespace" ? "namespace import" : "module"} resolves${have.length ? `. Exports: ${have.slice(0, 15).join(", ")}${have.length > 15 ? ", ..." : ""}` : ""}`)
			continue
		}
		for (const n of named) {
			if (have.includes(n)) { ok += 1; out.push(`✅ ${n} from ${spec} (${where})`); continue }
			if (haveTypes.includes(n)) { ok += 1; out.push(`✅ ${n} from ${spec} (${where}) (type)`); continue }
			if (partial) { warn += 1; out.push(`⚠️ ${n} from ${spec} (${where}): not found in parsed exports (may exist); export data for this entry is incomplete.`); continue }
			bad += 1
			const near = closest(n, have)
			const elsewhere = Object.entries(pkg.exports).filter(([k, v]) => k !== subKey && v.includes(n)).map(([k]) => label(pkg, k))
			const other = c.packages.filter((p) => p.name !== pkg.name && Object.values(p.exports).some((v) => v.includes(n))).map((p) => p.npm)
			const hints = [
				near.length ? `Closest: ${near.join(", ")}.` : "",
				elsewhere.length ? `Exported by ${elsewhere.join(", ")}.` : "",
				other.length ? `Also exported by ${other.slice(0, 3).join(", ")}.` : "",
			].filter(Boolean).join(" ")
			out.push(`❌ ${n} from ${spec} (${where}): unknown export. ${hints || `${spec} exports: ${have.slice(0, 15).join(", ")}`}`)
		}
	}
	out.push("", `Summary: ${ok} ok, ${bad} error(s), ${warn} unverifiable.${bad ? " Fix the errors above." : ""} Call search (for example search "<name>" with package filter) to find the correct API.`)
	return out.join("\n")
}
