// Prints the top 3 search hits for a set of probe queries (offline index, no server).
import { searchCorpus } from "../src/corpus.ts"
for (const q of ["router", "async events", "form validation", "createStore", "withMotion", "collision", "Router"]) {
	const out = searchCorpus(q, "all", 3) ?? "no corpus"
	const top = out.split("\n").filter((l) => /^\d+\. \[/.test(l)).map((l) => l.replace(/ score .*/, ""))
	console.log(`${q}:\n  ${top.join("\n  ")}`)
}
