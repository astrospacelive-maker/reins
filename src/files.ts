import { promises as fs, realpathSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve, sep, basename } from "node:path";
import { HOME } from "./db.js";

/**
 * Workspace file access for Studio. Every path is resolved inside the workspace
 * root; symlinks that point outside, "..", absolute paths and Reins' own secret
 * folder are refused.
 */

const MAX_READ = 5 * 1024 * 1024;
const SKIP = new Set(["node_modules", ".git", "dist", "build", ".next", "__pycache__", ".venv", "venv", ".reins"]);

export class Workspace {
  readonly root: string;
  private readonly realRoot: string;

  constructor(root: string) {
    this.root = resolve(root);
    this.realRoot = realpathSync(this.root);
  }

  /** Resolves a workspace-relative path; throws if it would escape the root. */
  resolve(rel: string): string {
    if (typeof rel !== "string" || rel.includes("\0")) throw new Error("Bad path");
    const abs = resolve(this.root, rel.replace(/^[/\\]+/, ""));
    this.assertInside(abs);
    // Follow symlinks of the deepest existing ancestor.
    let probe = abs;
    while (!existsSync(probe) && dirname(probe) !== probe) probe = dirname(probe);
    this.assertInside(realpathSync(probe));
    const reinsHome = resolve(HOME);
    if (abs === reinsHome || abs.startsWith(reinsHome + sep)) throw new Error("Access to Reins secrets is not allowed");
    return abs;
  }

  private assertInside(p: string): void {
    const base = p === this.root || p.startsWith(this.root + sep) || p === this.realRoot || p.startsWith(this.realRoot + sep);
    if (!base) throw new Error("Path is outside the workspace");
  }

  rel(abs: string): string {
    return relative(this.root, abs).split(sep).join("/");
  }

  async list(rel = ""): Promise<{ name: string; path: string; dir: boolean }[]> {
    const abs = this.resolve(rel);
    const entries = await fs.readdir(abs, { withFileTypes: true });
    return entries
      .filter((e) => !(e.isDirectory() && SKIP.has(e.name)))
      .map((e) => ({ name: e.name, path: this.rel(join(abs, e.name)), dir: e.isDirectory() }))
      .sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
  }

  async read(rel: string): Promise<{ path: string; content: string; binary: boolean }> {
    const abs = this.resolve(rel);
    const st = await fs.stat(abs);
    if (st.size > MAX_READ) throw new Error("File too large to open (over 5 MB)");
    const buf = await fs.readFile(abs);
    const binary = buf.subarray(0, 8000).includes(0);
    return { path: this.rel(abs), content: binary ? "" : buf.toString("utf8"), binary };
  }

  async write(rel: string, content: string): Promise<void> {
    if (typeof content !== "string") throw new Error("Content must be text");
    const abs = this.resolve(rel);
    await fs.mkdir(dirname(abs), { recursive: true });
    await fs.writeFile(abs, content, "utf8");
  }

  async mkdir(rel: string): Promise<void> {
    await fs.mkdir(this.resolve(rel), { recursive: true });
  }

  async rename(from: string, to: string): Promise<void> {
    await fs.rename(this.resolve(from), this.resolve(to));
  }

  async remove(rel: string): Promise<void> {
    const abs = this.resolve(rel);
    if (abs === this.root) throw new Error("Refusing to delete the workspace root");
    await fs.rm(abs, { recursive: true, force: false });
  }

  /** Plain-text search across the workspace (case-insensitive), capped. */
  async search(query: string, limit = 200): Promise<{ path: string; line: number; text: string }[]> {
    const q = query.toLowerCase();
    if (q.length < 2) return [];
    const out: { path: string; line: number; text: string }[] = [];
    const walk = async (dir: string): Promise<void> => {
      if (out.length >= limit) return;
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (out.length >= limit) return;
        const p = join(dir, e.name);
        if (e.isDirectory()) {
          if (!SKIP.has(e.name)) await walk(p);
        } else if (e.isFile()) {
          const st = await fs.stat(p).catch(() => null);
          if (!st || st.size > 1024 * 1024) continue;
          const buf = await fs.readFile(p).catch(() => null);
          if (!buf || buf.subarray(0, 8000).includes(0)) continue;
          const lines = buf.toString("utf8").split(/\r?\n/);
          for (let i = 0; i < lines.length && out.length < limit; i++) {
            if (lines[i].toLowerCase().includes(q)) out.push({ path: this.rel(p), line: i + 1, text: lines[i].trim().slice(0, 200) });
          }
        }
      }
    };
    await walk(this.root);
    return out;
  }

  /** Every file path in the workspace (for quick open), capped. */
  async allFiles(limit = 5000): Promise<string[]> {
    const out: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      if (out.length >= limit) return;
      const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        if (out.length >= limit) return;
        const p = join(dir, e.name);
        if (e.isDirectory()) {
          if (!SKIP.has(e.name)) await walk(p);
        } else if (e.isFile()) out.push(this.rel(p));
      }
    };
    await walk(this.root);
    return out;
  }

  get name(): string {
    return basename(this.root);
  }
}
