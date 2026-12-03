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
interface PackageInfo { exports: Record<string, string[]>; unknown: boolean; unknownSubpaths: string[]; wildcards: string[]; noRootEntry: boolean; cli: boolean; name: string; npm: string; version: string; description: string; peerDependencies: Record<string, string>; dependencies: Record<string, string>; readme: string; docsUrl: string | null; skill: string | null }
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
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
function joinPath(base: string, rel: string): string {
  const out = base.split("/").slice(0, -1);
  for (const seg of rel.split("/")) { if (seg === "." || seg === "") continue; if (seg === "..") out.pop(); else out.push(seg); }
  return out.join("/");
}
function candidates(p: string): string[] {
  const noExt = p.replace(/\.(m?js|jsx|ts|tsx)$/, "");
  const exts = [".js", ".ts", ".jsx", ".tsx", ".mjs", ".ijs"];
  return [p, ...exts.map((e) => noExt + e), ...exts.map((e) => `${p}/index${e}`)];
}
async function parseExports(file: string, paths: Set<string>, depth: number, seen: Set<string>): Promise<{ names: Set<string>; ok: boolean }> {
  const names = new Set<string>();
  if (depth > 4 || seen.has(file)) return { names, ok: true };
  seen.add(file);
  const real = candidates(file).find((c) => paths.has(c));
  if (!real) return { names, ok: false };
  let text: string;
  try { text = stripComments(await raw(real)); } catch { return { names, ok: false }; }
  let ok = true;
  const listNames = (body: string) => {
    for (const part of body.split(",")) {
      const t = part.trim().replace(/^type\s+/, "");
      if (!t) continue;
      const m = t.match(/^(?:[\w$]+\s+as\s+)?([\w$]+)$/);
      if (m) names.add(m[1]!);
    }
  };
  for (const m of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) listNames(m[1]!);
  for (const m of text.matchAll(/export\s+(?:declare\s+)?(?:const|let|var|function\*?|class|async\s+function\*?|interface|type|enum)\s+([\w$]+)/g)) names.add(m[1]!);
  if (/export\s+default\b/.test(text)) names.add("default");
  for (const m of text.matchAll(/export\s*\*\s*as\s+([\w$]+)\s+from/g)) names.add(m[1]!);
  for (const m of text.matchAll(/export\s*\*\s*from\s*["']([^"']+)["']/g)) {
    const spec = m[1]!;
    if (!spec.startsWith(".")) { ok = false; continue; }
    const sub = await parseExports(joinPath(real, spec), paths, depth + 1, seen);
    for (const n of sub.names) if (n !== "default") names.add(n);
    if (!sub.ok) ok = false;
  }
  return { names, ok };
}
const SRC_FILE = /\.(m?js|ts|ijs)$/;
const isTestPath = (p: string) => /\.d\.ts$/.test(p) || /\.(test|spec)\./.test(p) || /(^|\/)(__tests__|__mocks__|tests?)\//.test(p);
type PkgExports = { exports: Record<string, string[]>; unknown: boolean; unknownSubpaths: string[]; wildcards: string[]; noRootEntry: boolean };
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
  const unknownSubpaths: string[] = [];
  const wildcards: string[] = [];
  let noRootEntry = false;
  const cache = new Map<string, { names: Set<string>; ok: boolean }>();
  const parseCached = async (file: string) => { let r = cache.get(file); if (!r) { r = await parseExports(file, paths, 0, new Set()); cache.set(file, r); } return r; };
  for (const [sub, target] of Object.entries(map)) {
    if (sub === "./package.json") continue;
    const entry = pickCondition(target);
    if (sub === "." && !entry) { noRootEntry = true; continue; }
    if (!entry || /\.(css|json|svg|png)$/.test(entry)) continue;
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
        for (const f of forms) {
          if (f === "." || out[f]) continue;
          out[f] = names;
          if (!res.ok) unknownSubpaths.push(f);
        }
      }
      continue;
    }
    const rel = entry.replace(/^\.\//, "");
    const tries = [`${base}/${rel}`];
    if (rel.startsWith("dist/")) tries.push(`${base}/src/${rel.slice(5)}`, `${base}/src/${rel.slice(5).replace(/\.d\.ts$/, ".ts")}`);
    let res: { names: Set<string>; ok: boolean } | null = null;
    for (const t of tries) { const r = await parseExports(t, paths, 0, new Set()); if (r.ok || r.names.size) { res = r; break; } }
    if (!res || !res.ok) unknownSubpaths.push(sub);
    out[sub] = res ? [...res.names].sort() : [];
  }
  return { exports: out, unknown: unknownSubpaths.length > 0, unknownSubpaths, wildcards, noRootEntry };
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
    const { exports: exp, unknown, unknownSubpaths, wildcards, noRootEntry } = await packageExports(name, pj, paths);
    packages.push({ exports: exp, unknown, unknownSubpaths, wildcards, noRootEntry, cli: Object.keys(exp).length === 0 && (!!pj.bin || !(pj.exports || pj.main || pj.module)), name, npm: pj.name, version: pj.version, description: pj.description ?? firstParagraph(readme), peerDependencies: pj.peerDependencies ?? {}, dependencies: pj.dependencies ?? {}, readme, docsUrl, skill: skills.find((s) => s.name === name)?.name ?? null });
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

