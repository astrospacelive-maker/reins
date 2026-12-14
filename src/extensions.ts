// Reins extensions: small web apps that run in a sandboxed frame inside the studio.
// They never get the session, the API or the disk directly. Everything goes through
// a message bridge in the page, which only allows what the user granted.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { HOME } from "./db.js";
import { PKG_ROOT } from "./skills.js";
import { scanFiles, summary, type ScanReport } from "./scanner.js";

export const BUILTIN_EXT_DIR = join(PKG_ROOT, "extensions");
export const USER_EXT_DIR = join(HOME, "extensions");
const STATE_FILE = join(HOME, "extensions.json");

/** What an extension may ask for. Anything else in a manifest is rejected. */
export const PERMISSIONS: Record<string, string> = {
  "editor.read": "Read the file open in the editor and your selection",
  "editor.write": "Change the text in the editor (you still save it yourself)",
  "workspace.read": "Read files in this workspace",
  "ai.compose": "Put text into the AI composer (you still press Send)",
};

export interface ExtManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  main: string;
  icon?: string;
  permissions: string[];
  commands: { id: string; title: string }[];
}
export interface ExtInfo extends ExtManifest {
  builtin: boolean;
  enabled: boolean;
  granted: string[];
  readme: string;
  scan?: ScanReport;
}

const ALLOWED_FILES = new Set([".html", ".js", ".css", ".json", ".md", ".svg", ".png", ".txt", ".woff2"]);
const MAX_FILES = 200;
const MAX_FILE = 2_000_000;
const MAX_TOTAL = 10_000_000;

/** Validates a manifest; throws a message a person can act on. */
export function parseManifest(raw: unknown): ExtManifest {
  if (!raw || typeof raw !== "object") throw new Error("reins-extension.json must be a JSON object");
  const m = raw as Record<string, unknown>;
  const str = (k: string, max: number, required = true) => {
    const v = m[k];
    if (v === undefined && !required) return undefined;
    if (typeof v !== "string" || !v.trim() || v.length > max) throw new Error(`"${k}" must be text up to ${max} characters`);
    return v.trim();
  };
  const id = str("id", 40)!;
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) throw new Error('"id": 2-40 characters, a-z 0-9 and -');
  const main = str("main", 200)!;
  if (!/^[\w./-]+\.html$/.test(main) || main.includes("..")) throw new Error('"main" must be a relative .html path');
  const icon = str("icon", 200, false);
  if (icon && (!/^[\w./-]+\.(svg|png)$/.test(icon) || icon.includes(".."))) throw new Error('"icon" must be a relative .svg or .png path');
  const perms = Array.isArray(m.permissions) ? m.permissions.map(String) : [];
  for (const p of perms) if (!(p in PERMISSIONS)) throw new Error(`Unknown permission "${p}". Allowed: ${Object.keys(PERMISSIONS).join(", ")}`);
  const commands = Array.isArray(m.commands) ? m.commands : [];
  if (commands.length > 20) throw new Error("At most 20 commands");
  return {
    id,
    name: str("name", 60)!,
    version: str("version", 20)!,
    description: str("description", 300)!,
    author: str("author", 80) ?? "",
    main,
    icon,
    permissions: [...new Set(perms)],
    commands: commands.map((c) => {
      const cid = String((c as Record<string, unknown>)?.id ?? "");
      const title = String((c as Record<string, unknown>)?.title ?? "");
      if (!/^[a-z0-9-]{1,40}$/.test(cid) || !title || title.length > 60) throw new Error("Each command needs an id (a-z 0-9 -) and a title");
      return { id: cid, title };
    }),
  };
}

type State = Record<string, { enabled: boolean; granted: string[]; scan?: ScanReport }>;
const readState = (): State => {
  try {
    return JSON.parse(readFileSync(STATE_FILE, "utf8")) as State;
  } catch {
    return {};
  }
};
const writeState = (s: State) => writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), { mode: 0o600 });

/** Folder of an extension: a user copy wins over a built-in one with the same id. */
export function extDir(id: string): { dir: string; builtin: boolean } | null {
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) return null;
  const user = join(USER_EXT_DIR, id);
  if (existsSync(join(user, "reins-extension.json"))) return { dir: user, builtin: false };
  const b = join(BUILTIN_EXT_DIR, id);
  if (existsSync(join(b, "reins-extension.json"))) return { dir: b, builtin: true };
  return null;
}

function load(dir: string, builtin: boolean, state: State): ExtInfo | null {
  try {
    const man = parseManifest(JSON.parse(readFileSync(join(dir, "reins-extension.json"), "utf8")));
    const st = state[man.id] ?? { enabled: false, granted: [] };
    const readmePath = join(dir, "README.md");
    return {
      ...man,
      builtin,
      enabled: st.enabled,
      // A grant never covers a permission the manifest added later.
      granted: st.granted.filter((p) => man.permissions.includes(p)),
      readme: existsSync(readmePath) ? readFileSync(readmePath, "utf8").slice(0, 50_000) : "",
      scan: st.scan,
    };
  } catch {
    return null;
  }
}

export function listExtensions(): ExtInfo[] {
  mkdirSync(USER_EXT_DIR, { recursive: true });
  const state = readState();
  const out = new Map<string, ExtInfo>();
  for (const [root, builtin] of [[BUILTIN_EXT_DIR, true], [USER_EXT_DIR, false]] as const) {
    if (!existsSync(root)) continue;
    for (const name of readdirSync(root)) {
      const e = load(join(root, name), builtin, state);
      if (e && e.id === name) out.set(e.id, e);
    }
  }
  return [...out.values()].sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name));
}

/** Enabling needs every requested permission to be granted explicitly. */
export function enableExtension(id: string, grant: string[]): ExtInfo {
  const e = listExtensions().find((x) => x.id === id);
  if (!e) throw new Error("Extension not found");
  const missing = e.permissions.filter((p) => !grant.includes(p));
  if (missing.length) throw new Error(`Grant these permissions to enable it: ${missing.join(", ")}`);
  const s = readState();
  s[id] = { ...s[id], enabled: true, granted: [...e.permissions] };
  writeState(s);
  return { ...e, enabled: true, granted: [...e.permissions] };
}

export function disableExtension(id: string): void {
  const s = readState();
  s[id] = { ...s[id], enabled: false, granted: [] };
  writeState(s);
}

export function uninstallExtension(id: string): void {
  const d = extDir(id);
  if (!d) throw new Error("Extension not found");
  if (d.builtin) throw new Error("Built-in extensions can be disabled, not removed");
  rmSync(d.dir, { recursive: true, force: true });
  const s = readState();
  delete s[id];
  writeState(s);
}

/** Checks a set of files before anything is written to disk. */
function checkFiles(files: { path: string; size: number }[]) {
  if (files.length > MAX_FILES) throw new Error(`Too many files (max ${MAX_FILES})`);
  let total = 0;
  for (const f of files) {
    if (f.path.split(/[\\/]/).some((s) => s === ".." || s === "") || f.path.startsWith("/")) throw new Error(`Bad path: ${f.path}`);
    if (!ALLOWED_FILES.has(extname(f.path).toLowerCase())) throw new Error(`File type not allowed: ${f.path}`);
    if (f.size > MAX_FILE) throw new Error(`File too large: ${f.path}`);
    total += f.size;
  }
  if (total > MAX_TOTAL) throw new Error("Extension too large (max 10 MB)");
}

const TEXT_FILES = new Set([".html", ".js", ".css", ".json", ".md", ".svg", ".txt"]);
/** Every text file is scanned before install; a high-risk finding stops it. */
function scanOrRefuse(texts: { path: string; text: string }[]): ScanReport {
  const r = scanFiles(texts.filter((t) => TEXT_FILES.has(extname(t.path).toLowerCase())));
  if (r.verdict === "block") throw Object.assign(new Error(`Refused by the Reins safety scan. ${summary(r)}`), { scan: r });
  return r;
}
function saveScan(id: string, scan: ScanReport) {
  const s = readState();
  s[id] = { enabled: false, granted: [], scan };
  writeState(s);
}

/** Installs from a folder on this computer. Installed extensions start disabled. */
export function installFromFolder(src: string): ExtInfo {
  const root = resolve(src);
  const manPath = join(root, "reins-extension.json");
  if (!existsSync(manPath)) throw new Error("No reins-extension.json in that folder");
  const man = parseManifest(JSON.parse(readFileSync(manPath, "utf8")));
  const files: { path: string; size: number }[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      if (n.startsWith(".") || n === "node_modules") continue;
      const a = join(d, n);
      const st = statSync(a);
      if (st.isDirectory()) walk(a);
      else files.push({ path: relative(root, a).split(sep).join("/"), size: st.size });
      if (files.length > MAX_FILES) throw new Error(`Too many files (max ${MAX_FILES})`);
    }
  };
  walk(root);
  checkFiles(files);
  const scan = scanOrRefuse(files.map((f) => ({ path: f.path, text: TEXT_FILES.has(extname(f.path).toLowerCase()) ? readFileSync(join(root, f.path), "utf8") : "" })));
  const dest = join(USER_EXT_DIR, man.id);
  rmSync(dest, { recursive: true, force: true });
  for (const f of files) {
    const to = join(dest, f.path);
    mkdirSync(dirname(to), { recursive: true });
    cpSync(join(root, f.path), to);
  }
  saveScan(man.id, scan);
  return listExtensions().find((x) => x.id === man.id)!;
}

/** https://github.com/owner/repo[/tree/ref/sub/dir] */
export function parseGithubUrl(url: string): { owner: string; repo: string; ref: string; sub: string } {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.hostname !== "github.com") throw new Error("Use a https://github.com/... address");
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length < 2) throw new Error("Address must name an owner and a repository");
  const [owner, repo] = [parts[0], parts[1].replace(/\.git$/, "")];
  if (![owner, repo].every((x) => /^[\w.-]{1,100}$/.test(x))) throw new Error("Bad owner or repository name");
  let ref = "HEAD", sub = "";
  if (parts[2] === "tree" && parts[3]) {
    ref = parts[3];
    sub = parts.slice(4).join("/");
  }
  if (!/^[\w./-]{1,100}$/.test(ref) || ref.includes("..") || sub.includes("..")) throw new Error("Bad branch or folder");
  return { owner, repo, ref, sub };
}

async function getLimited(url: string, max: number, accept = "*/*"): Promise<Buffer> {
  const r = await fetch(url, { headers: { Accept: accept, "User-Agent": "reins-extension-installer" }, redirect: "follow", signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${new URL(url).pathname}`);
  const len = Number(r.headers.get("content-length") || 0);
  if (len > max) throw new Error("Download too large");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > max) throw new Error("Download too large");
  return buf;
}

/** Installs from a public GitHub repository (or a folder inside it). Starts disabled. */
export async function installFromGithub(url: string): Promise<ExtInfo> {
  const { owner, repo, ref, sub } = parseGithubUrl(url);
  const tree = JSON.parse(
    (await getLimited(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`, 5_000_000, "application/vnd.github+json")).toString("utf8"),
  ) as { tree?: { path: string; type: string; size?: number }[]; truncated?: boolean };
  if (!tree.tree) throw new Error("Could not read that repository");
  const prefix = sub ? `${sub}/` : "";
  const files = tree.tree
    .filter((t) => t.type === "blob" && t.path.startsWith(prefix))
    .map((t) => ({ path: t.path.slice(prefix.length), size: t.size ?? 0 }))
    .filter((f) => !f.path.split("/").some((s) => s.startsWith(".")) && ALLOWED_FILES.has(extname(f.path).toLowerCase()));
  if (!files.some((f) => f.path === "reins-extension.json")) throw new Error(`No reins-extension.json in ${sub || "the repository root"}`);
  checkFiles(files);
  const raw = (p: string) => `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(ref)}/${(prefix + p).split("/").map(encodeURIComponent).join("/")}`;
  const man = parseManifest(JSON.parse((await getLimited(raw("reins-extension.json"), 100_000)).toString("utf8")));
  const blobs: [string, Buffer][] = [];
  for (const f of files) blobs.push([f.path, await getLimited(raw(f.path), MAX_FILE)]);
  checkFiles(blobs.map(([path, b]) => ({ path, size: b.length })));
  const scan = scanOrRefuse(blobs.map(([path, b]) => ({ path, text: b.toString("utf8") })));
  const dest = join(USER_EXT_DIR, man.id);
  rmSync(dest, { recursive: true, force: true });
  for (const [p, b] of blobs) {
    const to = join(dest, p);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, b);
  }
  saveScan(man.id, scan);
  return listExtensions().find((x) => x.id === man.id)!;
}

/** Resolves a file of an extension for serving; null when outside its folder. */
export function extFile(id: string, rel: string): string | null {
  const d = extDir(id);
  if (!d) return null;
  const abs = resolve(d.dir, rel);
  if (!abs.startsWith(d.dir + sep)) return null;
  if (!ALLOWED_FILES.has(extname(abs).toLowerCase())) return null;
  return existsSync(abs) && statSync(abs).isFile() ? abs : null;
}

/** Headers for extension files: an opaque-origin sandbox with no network access.
 * The frame's origin is "null", so 'self' would not match: name the server explicitly. */
export function extCsp(host: string): string {
  const self = /^(127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/.test(host) ? `http://${host}` : "'none'";
  return [
    "sandbox allow-scripts allow-forms allow-modals",
    "default-src 'none'",
    `script-src ${self} 'unsafe-inline'`,
    `style-src ${self} 'unsafe-inline'`,
    `img-src ${self} data: blob:`,
    `font-src ${self} data:`,
    "connect-src 'none'",
    "frame-ancestors 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}
