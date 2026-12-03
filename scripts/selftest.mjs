// Regression test for validate-imports: every @inglorious/* import in the corpus examples must validate
// without a false error, and known-bad imports must still be rejected. Run: npm run selftest
import { loadCorpus } from "../src/corpus.ts"
import { validateImportsText } from "../src/validate.ts"

// Examples that are genuinely stale upstream. Key: "<example>/<file>|<substring of the line>". Add a comment per entry.
const STALE = new Set([
	// (none)
])

const corpus = loadCorpus()
if (!corpus) { console.error("data/corpus.json missing. Run `npm run sync`."); process.exit(1) }

let files = 0, imports = 0
const errors = [], warns = []
for (const ex of corpus.examples) {
	for (const f of ex.files) {
		if (!/\.(m?[jt]sx?|ijs|its|vue)$/.test(f.path) || !f.content.includes("@inglorious/")) continue
		files += 1
		const label = `${ex.name}/${f.path}`
		const res = validateImportsText(f.content, label)
		const sum = res.match(/Summary: (\d+) ok, (\d+) error/)
		imports += sum ? Number(sum[1]) + Number(sum[2]) : 0
		for (const line of res.split("\n")) {
			const bucket = line.startsWith("❌") ? errors : line.startsWith("⚠️") ? warns : null
			if (!bucket) continue
			if ([...STALE].some((s) => { const [file, sub] = s.split("|"); return file === label && line.includes(sub) })) continue
			bucket.push(`${label}: ${line}`)
		}
	}
}
console.log(`examples: ${corpus.examples.length}, files with @inglorious imports: ${files}, checked imports: ${imports}`)
console.log(`errors: ${errors.length}, warnings: ${warns.length}`)
for (const l of errors) console.log("  ERR  " + l)
for (const l of warns) console.log("  WARN " + l)

let failed = errors.length > 0
const expect = (name, code, re) => {
	const out = validateImportsText(code)
	if (!re.test(out)) { failed = true; console.error(`ASSERT FAILED: ${name}\n${out}`) }
}
expect("getFieldValue ok", `import { getFieldValue } from "@inglorious/web/form"`, /✅ getFieldValue/)
expect("getFieldError ok", `import { getFieldError } from "@inglorious/web/form"`, /✅ getFieldError/)
expect("isFieldTouched ok", `import { isFieldTouched } from "@inglorious/web/form"`, /✅ isFieldTouched/)
expect("setRoutes ok", `import { setRoutes } from "@inglorious/web/router"`, /✅ setRoutes/)
expect("useStore rejected", `import { useStore } from "@inglorious/web"`, /❌ useStore/)
expect("createGame rejected", `import { createGame } from "@inglorious/engine"`, /❌ @inglorious\/engine/)

if (failed) { console.error("\nSELFTEST FAILED"); process.exit(1) }
console.log("\nSELFTEST OK")
