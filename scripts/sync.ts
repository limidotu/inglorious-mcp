/**
 * Builds data/corpus.json from the inglorious-forge GitHub repo (2 API calls, rest via raw.githubusercontent.com).
 * Run: npm run sync
 */
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type DocKind = "doc" | "skill" | "readme" | "example";
interface CorpusDoc { id: string; kind: DocKind; package: string; title: string; description: string; path: string; url: string; content: string }
interface Example { name: string; category: string; path: string; url: string; readme: string; packages: string[]; files: { path: string; content: string }[] }
interface ApiEntry { dts?: string; js?: string }
interface PackageInfo { api: Record<string, ApiEntry>; exports: Record<string, string[]>; assets: string[]; typeExports: Record<string, string[]>; unknown: boolean; unknownSubpaths: string[]; wildcards: string[]; noRootEntry: boolean; cli: boolean; name: string; npm: string; version: string; description: string; peerDependencies: Record<string, string>; dependencies: Record<string, string>; readme: string; docsUrl: string | null; skill: string | null }
interface SkillIndexEntry { name: string; description: string }

const REPO = "IngloriousCoderz/inglorious-forge";
const BRANCH = "main";
const SITE = "https://inglorious.dev";
const DOC_SITES = ["store", "web", "ssx", "charts", "motion", "create-app"];
const TEXT_EXT = /\.(m?[jt]sx?|ijs|its|vue|css|html|json|md)$/;
const EXAMPLE_SKIP = /(^|\/)(node_modules|dist|public|assets|\.vscode)\/|package-lock|pnpm-lock|\.d\.ts$|tsconfig/;
const EXAMPLE_MAX_BYTES = 60_000;

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "..", "data", "corpus.json");

const headers: Record<string, string> = { "User-Agent": "inglorious-mcp-sync" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function api<T>(path: string): Promise<T> {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { headers });
  if (!r.ok) throw new Error(`GitHub API ${path}: ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

let commit = BRANCH;
async function raw(path: string): Promise<string> {
  const url = `https://raw.githubusercontent.com/${REPO}/${commit}/${path.split("/").map(encodeURIComponent).join("/")}`;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { "User-Agent": "inglorious-mcp-sync" } });
    if (r.ok) return r.text();
    if (r.status === 404) throw new Error(`404 ${path}`);
    await new Promise((res) => setTimeout(res, 500 * (i + 1)));
  }
  throw new Error(`failed ${path}`);
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx]!); } }));
  return out;
}

function frontmatter(md: string): { meta: Record<string, string>; body: string } {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: md };
  const meta: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = line.match(/^(\w[\w-]*):\s*(.*)$/);
    if (kv) meta[kv[1]!] = kv[2]!.replace(/^["']|["']$/g, "");
  }
  return { meta, body: md.slice(m[0].length) };
}
const firstHeading = (md: string) => md.match(/^#\s+(.+)$/m)?.[1]?.trim();
function firstParagraph(md: string): string {
  const body = frontmatter(md).body.replace(/^#.*$/gm, "").replace(/^\s*[!\[<].*$/gm, "");
  return (body.split(/\r?\n\s*\r?\n/).map((p) => p.trim()).find((p) => p.length > 20) ?? "").slice(0, 300);
}
const blob = (p: string) => `https://github.com/${REPO}/blob/${BRANCH}/${p}`;
const tree = (p: string) => `https://github.com/${REPO}/tree/${BRANCH}/${p}`;
function docUrl(path: string): string {
  const m = path.match(/^docs\/([^/]+)\/docs\/(.+)\.md$/);
  if (!m) return blob(path);
  const [, site, rest] = m;
  return rest === "index" ? `${SITE}/${site}/` : `${SITE}/${site}/${rest}.html`;
}

// ---- export extraction (for validate-imports) ----
function pickCondition(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) { for (const x of v) { const r = pickCondition(x); if (r) return r; } return null; }
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of ["import", "default", "module", "node", "require"]) if (k in o) { const r = pickCondition(o[k]); if (r) return r; }
    for (const k of Object.keys(o)) if (k !== "types") { const r = pickCondition(o[k]); if (r) return r; }
  }
  return null;
}
// Replaces any comment with a space; leaves string/template contents intact.
function stripComments(s: string): string {
  let out = "";
  for (let i = 0; i < s.length;) {
    const c = s[i]!, n = s[i + 1];
    if (c === "/" && n === "/") { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") { const e = s.indexOf("*/", i + 2); i = e < 0 ? s.length : e + 2; out += " "; continue; }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < s.length && s[j] !== c) { if (s[j] === "\\") j++; j++; }
      out += s.slice(i, j + 1); i = j + 1; continue;
    }
    out += c; i++;
  }
  return out;
}
function joinPath(base: string, rel: string): string {
  const out = base.split("/").slice(0, -1);
  for (const seg of rel.split("/")) { if (seg === "." || seg === "") continue; if (seg === "..") out.pop(); else out.push(seg); }
  return out.join("/");
}
function candidates(p: string): string[] {
  const noExt = p.replace(/\.d\.ts$|\.(m?js|jsx|ts|tsx|mts)$/, "");
  const exts = [".js", ".ts", ".jsx", ".tsx", ".mjs", ".ijs", ".its", ".d.ts"];
  return [p, ...exts.map((e) => noExt + e), ...exts.map((e) => `${p}/index${e}`)];
}
// index of the bracket closing the opener at text[i]; strings are skipped. -1 if unbalanced.
function matchClose(t: string, i: number): number {
  let depth = 0;
  for (let j = i; j < t.length; j++) {
    const c = t[j]!;
    if (c === '"' || c === "'" || c === "`") { j++; while (j < t.length && t[j] !== c) { if (t[j] === "\\") j++; j++; } continue; }
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") { depth--; if (depth === 0) return j; }
  }
  return -1;
}
function splitTop(s: string): string[] {
  const parts: string[] = []; let depth = 0, start = 0;
  for (let j = 0; j < s.length; j++) {
    const c = s[j]!;
    if (c === '"' || c === "'" || c === "`") { j++; while (j < s.length && s[j] !== c) { if (s[j] === "\\") j++; j++; } continue; }
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") depth--;
    else if (c === "," && depth === 0) { parts.push(s.slice(start, j)); start = j + 1; }
  }
  parts.push(s.slice(start));
  return parts;
}
// Binding names of a destructuring pattern (or plain identifier). false if it can't be fully resolved.
function patternNames(p: string, out: string[]): boolean {
  p = p.trim();
  if (/^[\w$]+$/.test(p)) { out.push(p); return true; }
  const open = p[0];
  if (open !== "{" && open !== "[") return false;
  const close = matchClose(p, 0);
  if (close < 0) return false;
  for (const raw of splitTop(p.slice(1, close))) {
    let el = raw.trim().replace(/^\.\.\./, "").trim();
    if (!el) continue;
    if (open === "{") {
      const m = el.match(/^(?:[\w$]+|"[^"]*"|'[^']*')\s*:\s*([\s\S]*)$/);
      if (m) el = m[1]!.trim();
      else if (el[0] === "[") return false; // computed key
    }
    if (el[0] === "{" || el[0] === "[") { const c = matchClose(el, 0); if (c < 0 || !patternNames(el.slice(0, c + 1), out)) return false; }
    else { const m = el.match(/^[\w$]+/); if (!m) return false; out.push(m[0]); }
  }
  return true;
}
// Scans a variable initializer to the end of its statement; returns the end index and any extra declarator names.
function scanDeclarators(t: string, from: number, out: string[]): { end: number; ok: boolean } {
  let depth = 0, ok = true, j = from;
  for (; j < t.length; j++) {
    const c = t[j]!;
    if (c === '"' || c === "'" || c === "`") { j++; while (j < t.length && t[j] !== c) { if (t[j] === "\\") j++; j++; } continue; }
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") { if (depth === 0) break; depth--; }
    else if (depth === 0 && c === ";") break;
    else if (depth === 0 && c === ",") {
      const m = t.slice(j + 1).match(/^\s*(?:([\w$]+)\s*(?:=|:|,|;|$|\n)|(?=[{[]))/);
      if (m?.[1]) out.push(m[1]);
      else if (/^\s*[{[]/.test(t.slice(j + 1))) {
        const s = j + 1 + (t.slice(j + 1).match(/^\s*/)![0].length), e = matchClose(t, s);
        if (e < 0 || !patternNames(t.slice(s, e + 1), out)) ok = false;
      }
    } else if (depth === 0 && c === "\n") {
      const before = t.slice(from, j).trimEnd().slice(-1), after = t.slice(j + 1).match(/^\s*(\S)/)?.[1] ?? "";
      if (!/[=,+\-*/&|?:<>(]/.test(before) && !/[.?:+\-*/&|<>=,]/.test(after)) break;
    }
  }
  return { end: j, ok };
}
type ExportScan = { names: Set<string>; types: Set<string>; ok: boolean; found: boolean };
async function parseExports(file: string, paths: Set<string>, depth: number, seen: Set<string>): Promise<ExportScan> {
  const res: ExportScan = { names: new Set(), types: new Set(), ok: true, found: false };
  if (depth > 6 || seen.has(file)) return res;
  seen.add(file);
  const real = candidates(file).find((c) => paths.has(c));
  if (!real) { res.ok = false; return res; }
  let text: string;
  try { text = stripComments(await raw(real)); } catch { res.ok = false; return res; }
  res.found = true;
  const add = (n: string, isType: boolean) => (isType ? res.types : res.names).add(n);
  for (const m of text.matchAll(/(?<![\w$.])export(?![\w$])/g)) {
    const pos = m.index! + m[0].length;
    let rest = text.slice(pos).replace(/^\s+/, "");
    const at = text.length - rest.length;
    let typeOnly = false;
    const tm = rest.match(/^type\s*(?=[{*])/);
    if (tm) { typeOnly = true; rest = rest.slice(tm[0].length); }
    if (/^default(?![\w$])/.test(rest)) { res.names.add("default"); continue; }
    if (rest[0] === "*") {
      const ns = rest.match(/^\*\s*as\s+([\w$]+)\s+from\s*["']/);
      if (ns) { add(ns[1]!, typeOnly); continue; }
      const sm = rest.match(/^\*\s*from\s*["']([^"']+)["']/);
      if (!sm) { res.ok = false; continue; }
      if (!sm[1]!.startsWith(".")) { res.ok = false; continue; }
      const sub = await parseExports(joinPath(real, sm[1]!), paths, depth + 1, seen);
      for (const n of sub.names) if (n !== "default") add(n, typeOnly);
      for (const n of sub.types) res.types.add(n);
      if (!sub.ok) res.ok = false;
      continue;
    }
    if (rest[0] === "{") {
      const close = matchClose(rest, 0);
      if (close < 0) { res.ok = false; continue; }
      for (const item of splitTop(rest.slice(1, close))) {
        let t = item.trim(); if (!t) continue;
        let itemType = typeOnly;
        if (/^type\s+(?!as\b)/.test(t)) { itemType = true; t = t.replace(/^type\s+/, ""); }
        const im = t.match(/^(?:[\w$]+|"[^"]*"|'[^']*')(?:\s+as\s+([\w$]+|"[^"]*"|'[^']*'))?$/);
        if (!im) { res.ok = false; continue; }
        const exported = im[1] ?? t;
        add(exported.replace(/^["']|["']$/g, ""), itemType);
      }
      continue;
    }
    const dm = rest.match(/^(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(const\s+enum|enum|function\s*\*?|class|interface|type|namespace|module)\s*\*?\s*([\w$]+)/);
    if (dm) { add(dm[2]!, dm[1] === "interface" || dm[1] === "type"); continue; }
    const vm = rest.match(/^(?:declare\s+)?(?:const|let|var)\s+/);
    if (vm) {
      const s = at + vm[0].length;
      let target: string, after: number;
      if (text[s] === "{" || text[s] === "[") {
        const e = matchClose(text, s);
        if (e < 0) { res.ok = false; continue; }
        target = text.slice(s, e + 1); after = e + 1;
      } else {
        const im = text.slice(s).match(/^[\w$]+/);
        if (!im) { res.ok = false; continue; }
        target = im[0]; after = s + im[0].length;
      }
      const found: string[] = [];
      if (!patternNames(target, found)) res.ok = false;
      const sc = scanDeclarators(text, after, found);
      if (!sc.ok) res.ok = false;
      for (const n of found) res.names.add(n);
      continue;
    }
    res.ok = false; // export = ..., export import ..., etc.
  }
  return res;
}
function pickTypes(v: unknown): string | null {
  if (Array.isArray(v)) { for (const x of v) { const r = pickTypes(x); if (r) return r; } return null; }
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.types === "string") return o.types;
    for (const k of Object.keys(o)) { const r = pickTypes(o[k]); if (r) return r; }
  }
  return null;
}
const SRC_FILE = /\.(m?js|ts|ijs)$/;
const isTestPath = (p: string) => /\.d\.ts$/.test(p) || /\.(test|spec)\./.test(p) || /(^|\/)(__tests__|__mocks__|tests?)\//.test(p);

// ---- API text (get-api): inlined .d.ts and JS signature fallback ----
const API_DTS_MAX = 30_000, API_JS_MAX = 6_000;
const rawCache = new Map<string, Promise<string>>();
const rawC = (p: string) => { let r = rawCache.get(p); if (!r) { r = raw(p); rawCache.set(p, r); } return r; };
const REL_FROM = /^[ \t]*(?:import|export)\s+(?:type\s+)?(?:[\w$*{}\s,]*?\s+from\s+)?["'](\.{1,2}\/[^"']+)["'];?[ \t]*$/gm;
// Inlines local ./x .d.ts imports and re-exports (depth <= 3, deduped).
async function inlineDts(file: string, paths: Set<string>, depth: number, seen: Set<string>): Promise<string | null> {
  const real = candidates(file).find((c) => paths.has(c) && /\.d\.ts$/.test(c));
  if (!real || seen.has(real)) return null;
  seen.add(real);
  const text = (await rawC(real)).replace(/^\/\/# sourceMappingURL=.*$/gm, "").trim();
  const extra: string[] = [];
  const targets: string[] = [];
  const body = text.replace(REL_FROM, (_m, rel: string) => { targets.push(rel); return ""; });
  if (depth < 3) for (const rel of targets) { const t = await inlineDts(joinPath(real, rel), paths, depth + 1, seen); if (t) extra.push("// ---- " + joinPath(real, rel).replace(/^packages\/[^/]+\//, "") + "\n" + t); }
  return [body.replace(/\n{3,}/g, "\n\n").trim(), ...extra].filter(Boolean).join("\n\n");
}
// Exported function/const/class signatures with their JSDoc, from an entry source (follows relative re-exports 2 levels).
async function jsSignatures(file: string, paths: Set<string>, depth: number, seen: Set<string>): Promise<string[]> {
  const real = candidates(file).find((c) => paths.has(c) && SRC_FILE.test(c) && !/\.d\.ts$/.test(c));
  if (!real || seen.has(real) || depth > 2) return [];
  seen.add(real);
  const text = await rawC(real);
  const out: string[] = [];
  for (const m of text.matchAll(/^export\s+(?:async\s+)?(function\*?|const|let|class)\s+([\w$]+)/gm)) {
    const before = text.slice(0, m.index).trimEnd();
    let doc = "";
    if (before.endsWith("*/")) { const st = before.lastIndexOf("/**"); if (st >= 0) doc = before.slice(st).replace(/\n\s*\*/g, "\n *").slice(0, 700); }
    let sig: string;
    const at = m.index! + m[0].length;
    if (m[1]!.startsWith("function")) {
      const po = text.indexOf("(", at);
      const pc = po < 0 ? -1 : matchClose(text, po);
      sig = pc < 0 ? m[0] : m[0] + text.slice(po, pc + 1).replace(/\s+/g, " ");
    } else if (m[1] === "class") sig = m[0];
    else {
      const line = text.slice(m.index, m.index! + 400);
      const arrow = line.match(/^[^\n]*?=>/);
      sig = (arrow?.[0] ?? line.split("\n")[0]!).replace(/\s+/g, " ").slice(0, 160);
    }
    out.push((doc ? doc + "\n" : "") + sig);
  }
  if (depth < 2) for (const m of text.matchAll(/^export\s+(?:\*|\{[^}]*\})\s*from\s*["'](\.{1,2}\/[^"']+)["']/gm)) out.push(...await jsSignatures(joinPath(real, m[1]!), paths, depth + 1, seen));
  return out;
}
async function apiEntry(dtsFile: string | null, jsFile: string | null, paths: Set<string>): Promise<ApiEntry | null> {
  const e: ApiEntry = {};
  try {
    if (dtsFile) { const d = await inlineDts(dtsFile, paths, 0, new Set()); if (d) e.dts = d.slice(0, API_DTS_MAX); }
    if (!e.dts && jsFile) { const sigs = await jsSignatures(jsFile, paths, 0, new Set()); if (sigs.length) e.js = sigs.join("\n\n").slice(0, API_JS_MAX); }
  } catch {}
  return e.dts || e.js ? e : null;
}
type PkgExports = { api: Record<string, ApiEntry>;  exports: Record<string, string[]>; assets: string[]; typeExports: Record<string, string[]>; unknown: boolean; unknownSubpaths: string[]; wildcards: string[]; noRootEntry: boolean };
async function packageExports(name: string, pj: { exports?: unknown; main?: string; module?: string }, allPaths: string[]): Promise<PkgExports> {
  const paths = new Set(allPaths);
  const base = `packages/${name}`;
  let map: Record<string, unknown> = {};
  if (typeof pj.exports === "string" || Array.isArray(pj.exports)) map = { ".": pj.exports };
  else if (pj.exports && typeof pj.exports === "object") {
    const keys = Object.keys(pj.exports);
    map = keys.some((k) => k.startsWith(".")) ? (pj.exports as Record<string, unknown>) : { ".": pj.exports };
  } else if (pj.module || pj.main) map = { ".": pj.module ?? pj.main };
  const out: Record<string, string[]> = {};
  const typeOut: Record<string, string[]> = {};
  const assets: string[] = []; // non-JS subpaths (css, json, images); importable but have no names
  const unknownSubpaths: string[] = [];
  const wildcards: string[] = [];
  let noRootEntry = false;
  const cache = new Map<string, ExportScan>();
  const api: Record<string, ApiEntry> = {};
  const parseCached = async (file: string) => { let r = cache.get(file); if (!r) { r = await parseExports(file, paths, 0, new Set()); cache.set(file, r); } return r; };
  for (const [sub, target] of Object.entries(map)) {
    if (sub === "./package.json") continue;
    const entry = pickCondition(target);
    if (sub === "." && !entry) { noRootEntry = true; continue; }
    if (entry && /\.(css|json|svg|png|woff2?|ttf|webp|jpe?g|gif|ico)$/.test(entry)) { assets.push(sub); continue; }
    if (!entry) continue;
    if (sub.includes("*")) {
      if (!entry.includes("*")) continue;
      const [kPre, kSuf] = sub.split("*") as [string, string];
      const [tPre, tSuf] = entry.replace(/^\.\//, "").split("*") as [string, string];
      wildcards.push(sub);
      const pre = `${base}/${tPre}`;
      for (const p of allPaths) {
        if (!p.startsWith(pre) || !p.endsWith(tSuf) || !SRC_FILE.test(p) || isTestPath(p)) continue;
        const star = p.slice(pre.length, p.length - tSuf.length);
        if (!star) continue;
        const res = await parseCached(p);
        const names = [...res.names].sort();
        const concrete = kPre + star + kSuf;
        const forms = [concrete];
        if (kSuf === "") forms.push(concrete.replace(/\.(m?js|ts|ijs)$/, ""));
        const wTypes = pickTypes(target);
        const wDts = wTypes && wTypes.includes("*") ? `${base}/${wTypes.replace(/^\.\//, "").replace("*", star)}` : null;
        const wEntry = await apiEntry(wDts, p, paths);
        for (const f of forms) {
          if (f === "." || out[f]) continue;
          if (wEntry) api[f] = wEntry;
          out[f] = names;
          typeOut[f] = [...res.types].filter((t) => !res.names.has(t)).sort();
          if (!res.ok) unknownSubpaths.push(f);
        }
      }
      continue;
    }
    const rel = entry.replace(/^\.\//, "");
    const tries = [`${base}/${rel}`];
    if (rel.startsWith("dist/")) tries.push(`${base}/src/${rel.slice(5)}`, `${base}/src/${rel.slice(5).replace(/\.d\.ts$/, ".ts")}`);
    let js: ExportScan | null = null;
    for (const t of tries) { const r = await parseExports(t, paths, 0, new Set()); if (r.found && (r.ok || r.names.size || r.types.size)) { js = r; break; } }
    // Type declarations (types condition) usually list names the JS parser cannot see (e.g. destructured exports).
    const typesEntry = pickTypes(target);
    let dts: ExportScan | null = null;
    if (typesEntry) {
      const tr = typesEntry.replace(/^\.\//, "");
      const dtsTries = [`${base}/${tr}`];
      if (tr.startsWith("dist/")) dtsTries.push(`${base}/src/${tr.slice(5)}`);
      for (const t of dtsTries) { const r = await parseExports(t, paths, 0, new Set()); if (r.found) { dts = r; break; } }
    }
    {
      let jsReal: string | null = null;
      for (const t of tries) { const r = candidates(t).find((c) => paths.has(c) && SRC_FILE.test(c)); if (r) { jsReal = r; break; } }
      let dtsReal: string | null = null;
      if (typesEntry) { const tr = typesEntry.replace(/^\.\//, ""); dtsReal = [`${base}/${tr}`, ...(tr.startsWith("dist/") ? [`${base}/src/${tr.slice(5)}`] : [])].find((t) => paths.has(t)) ?? null; }
      const ae = await apiEntry(dtsReal, jsReal, paths);
      if (ae) api[sub] = ae;
    }
    const names = new Set([...(js?.names ?? []), ...(dts?.names ?? [])]);
    const types = new Set([...(js?.types ?? []), ...(dts?.types ?? [])]);
    const complete = js ? js.ok : !!dts?.ok;
    if (!complete) unknownSubpaths.push(sub);
    out[sub] = [...names].sort();
    typeOut[sub] = [...types].filter((t) => !names.has(t)).sort();
  }
  return { api, exports: out, assets, typeExports: typeOut, unknown: unknownSubpaths.length > 0, unknownSubpaths, wildcards, noRootEntry };
}

async function main() {
  commit = (await api<{ sha: string }>(`/commits/${BRANCH}`)).sha;
  const t = await api<{ tree: { path: string; type: string; size?: number }[]; truncated: boolean }>(`/git/trees/${commit}?recursive=1`);
  const files = t.tree.filter((x) => x.type === "blob");
  const paths = files.map((f) => f.path);

  const docPaths = paths.filter((p) => DOC_SITES.some((s) => p.startsWith(`docs/${s}/docs/`)) && p.endsWith(".md"));
  docPaths.push("docs/philosophy.md");

  const skillsIndex = (await (await fetch(`${SITE}/.well-known/agent-skills/index.json`)).json()) as { skills: SkillIndexEntry[] };
  const skills = skillsIndex.skills.map(({ name, description }) => ({ name, description }));
  const skillDir = "docs/forge/.well-known/agent-skills";
  const skillPaths = paths.filter((p) => p.startsWith(skillDir + "/") && p.endsWith(".md") && !p.endsWith("README.md"));
  const pkgNames = [...new Set(paths.filter((p) => /^packages\/[^/]+\/package\.json$/.test(p)).map((p) => p.split("/")[1]!))];

  const docs: CorpusDoc[] = [];
  await pool(docPaths, 16, async (path) => {
    const md = await raw(path);
    const { meta, body } = frontmatter(md);
    const site = path.split("/")[1] === "philosophy.md" ? "forge" : path.split("/")[1]!;
    docs.push({ id: path, kind: "doc", package: site, title: meta.title || firstHeading(body) || path, description: meta.description || firstParagraph(md), path, url: docUrl(path), content: body.trim() });
  });
  await pool(skillPaths, 16, async (path) => {
    const md = await raw(path);
    const { meta, body } = frontmatter(md);
    const rel = path.slice(skillDir.length + 1);
    const name = rel.split("/")[0]!;
    docs.push({ id: path, kind: "skill", package: name, title: rel.endsWith("/SKILL.md") ? `Skill: ${name}` : `Skill: ${name} / ${rel.split("/").slice(1).join("/")}`, description: meta.description || skills.find((s) => s.name === name)?.description || "", path, url: `${SITE}/.well-known/agent-skills/${rel}`, content: body.trim() });
  });

  const packages: PackageInfo[] = [];
  await pool(pkgNames, 12, async (name) => {
    const pj = JSON.parse(await raw(`packages/${name}/package.json`));
    const readme = paths.includes(`packages/${name}/README.md`) ? await raw(`packages/${name}/README.md`) : "";
    const docsUrl = [...DOC_SITES, "engine", "ui"].includes(name) ? `${SITE}/${name}/` : null;
    const { api, exports: exp, assets, typeExports, unknown, unknownSubpaths, wildcards, noRootEntry } = await packageExports(name, pj, paths);
    packages.push({ api, exports: exp, assets, typeExports, unknown, unknownSubpaths, wildcards, noRootEntry, cli: Object.keys(exp).length === 0 && (!!pj.bin || !(pj.exports || pj.main || pj.module)), name, npm: pj.name, version: pj.version, description: pj.description ?? firstParagraph(readme), peerDependencies: pj.peerDependencies ?? {}, dependencies: pj.dependencies ?? {}, readme, docsUrl, skill: skills.find((s) => s.name === name)?.name ?? null });
    if (readme) docs.push({ id: `packages/${name}/README.md`, kind: "readme", package: name, title: `${pj.name} README`, description: pj.description ?? "", path: `packages/${name}/README.md`, url: blob(`packages/${name}/README.md`), content: readme });
  });

  const exRoots = [...new Set(paths.filter((p) => /^examples\/(apps|games)\/[^/]+\/package\.json$/.test(p)).map((p) => p.split("/").slice(0, 3).join("/")))];
  exRoots.push("examples/ijs", "examples/its"); // game starters
  const sizes = new Map(files.map((f) => [f.path, f.size ?? 0]));
  const examples: Example[] = await pool(exRoots, 4, async (root) => {
    const [, cat, nm] = root.split("/") as [string, string, string | undefined];
    const category = nm ? cat : "games";
    const name = nm ?? cat;
    const own = paths.filter((p) => p.startsWith(root + "/") && TEXT_EXT.test(p) && !EXAMPLE_SKIP.test(p.slice(root.length + 1)))
      .sort((a, b) => (a.includes("/src/") ? 0 : 1) - (b.includes("/src/") ? 0 : 1));
    const picked: string[] = []; let total = 0;
    for (const p of own) { const s = sizes.get(p) ?? 0; if (s > 20_000 || total + s > EXAMPLE_MAX_BYTES) continue; picked.push(p); total += s; }
    const contents = await pool(picked, 8, (p) => raw(p).catch(() => ""));
    const exFiles = picked.map((p, i) => ({ path: p.slice(root.length + 1), content: contents[i]! }));
    const readme = exFiles.find((f) => f.path === "README.md")?.content ?? "";
    let pkgs: string[] = [];
    try { const pj = JSON.parse(exFiles.find((f) => f.path === "package.json")?.content ?? "{}"); pkgs = Object.keys({ ...pj.dependencies, ...pj.devDependencies }).filter((d) => d.startsWith("@inglorious/")).map((d) => d.slice(12)); } catch {}
    return { name, category, path: root, url: tree(root), readme, packages: pkgs, files: exFiles };
  });
  for (const ex of examples) {
    docs.push({ id: ex.path, kind: "example", package: ex.packages.find((p) => p !== "store") ?? ex.packages[0] ?? "examples", title: `Example: ${ex.name}`,
      description: firstParagraph(ex.readme) || `Example using ${ex.packages.map((p) => "@inglorious/" + p).join(", ")}`, path: ex.path, url: ex.url,
      content: [ex.readme, ...ex.files.filter((f) => f.path.includes("src/")).map((f) => `// ${f.path}\n${f.content}`)].join("\n\n") });
  }
  docs.sort((a, b) => a.id.localeCompare(b.id));
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify({ syncedAt: new Date().toISOString(), commit, docs, examples, packages, skills }));
}
main().catch((e) => { console.error(e); process.exit(1); });

