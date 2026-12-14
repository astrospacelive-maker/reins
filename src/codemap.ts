// Code map: a compact table of contents of a project, so an AI reads the map first and then only
// the lines it needs, instead of opening file after file. The idea follows ponytail's "lean context":
// give the model structure, not bulk. Symbols are found with plain patterns, no parser needed.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { countTokens } from "./tokens.js";

const SKIP = new Set(["node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", "coverage", "__pycache__", ".venv", "venv", "env", "target", "vendor", ".reins", ".idea", ".vscode", "bin", "obj"]);
const MAX_FILES = 3000;
const MAX_BYTES = 800_000;

type Lang = "js" | "py" | "go" | "rs" | "java" | "cs" | "rb" | "php" | "c" | "swift" | "md" | "css" | "sql" | "sh";
const LANG: Record<string, Lang> = {
  ".ts": "js", ".tsx": "js", ".js": "js", ".jsx": "js", ".mjs": "js", ".cjs": "js", ".vue": "js", ".svelte": "js",
  ".py": "py", ".go": "go", ".rs": "rs", ".java": "java", ".kt": "java", ".scala": "java", ".cs": "cs", ".rb": "rb", ".php": "php",
  ".c": "c", ".h": "c", ".cpp": "c", ".hpp": "c", ".cc": "c", ".swift": "swift", ".dart": "java",
  ".md": "md", ".css": "css", ".scss": "css", ".sql": "sql", ".sh": "sh", ".ps1": "sh",
};

/** [pattern, kind]; the first group is the name, an optional second group the parameters. */
const PATTERNS: Record<Lang, [RegExp, string][]> = {
  js: [
    [/^\s*export\s+default\s+(?:async\s+)?function\s*\*?\s*([\w$]*)\s*(\([^)]*\))?/, "fn"],
    [/^(?:export\s+)?(?:async\s+)?function\s*\*?\s*([\w$]+)\s*(\([^)]*\))?/, "fn"],
    [/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([\w$]+)/, "class"],
    [/^\s*(?:export\s+)?(?:interface|type|enum)\s+([\w$]+)/, "type"],
    [/^(?:export\s+)?const\s+([\w$]+)\s*(?::[^=]+)?=\s*(?:async\s+)?(\([^)]*\)|[\w$]+)\s*=>/, "fn"],
    [/^\s*export\s+(?:const|let|var)\s+([\w$]+)/, "const"],
    [/^\s{2,4}(?:public\s+|private\s+|protected\s+|static\s+|async\s+|readonly\s+)*([\w$]+)\s*(\([^)]*\))\s*(?::[^{]+)?\{\s*$/, "method"],
  ],
  py: [[/^(?:async\s+)?def\s+(\w+)\s*(\([^)]*\))?/, "fn"], [/^class\s+(\w+)/, "class"], [/^\s{4}(?:async\s+)?def\s+(\w+)\s*(\([^)]*\))?/, "method"]],
  go: [[/^func\s+(?:\([^)]*\)\s*)?(\w+)\s*(\([^)]*\))?/, "fn"], [/^type\s+(\w+)\s+(?:struct|interface)/, "type"]],
  rs: [[/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+(\w+)\s*(\([^)]*\))?/, "fn"], [/^\s*(?:pub\s+)?(?:struct|enum|trait)\s+(\w+)/, "type"], [/^impl(?:<[^>]*>)?\s+(?:[\w:]+\s+for\s+)?([\w:]+)/, "impl"]],
  java: [[/^\s*(?:public|private|protected|internal|open|data|sealed|abstract|final|static|\s)*(?:class|interface|enum|object|record)\s+(\w+)/, "class"], [/^\s+(?:public|private|protected|internal|override|suspend|static|final|\s)+[\w<>\[\],\s]*?\b(\w+)\s*(\([^)]*\))\s*(?:throws [\w, ]+)?\s*\{?\s*$/, "method"], [/^\s*fun\s+(?:[\w<>]+\.)?(\w+)\s*(\([^)]*\))?/, "fn"]],
  cs: [[/^\s*(?:public|private|protected|internal|static|sealed|abstract|partial|\s)*(?:class|interface|enum|record|struct)\s+(\w+)/, "class"], [/^\s+(?:public|private|protected|internal|static|async|override|virtual|\s)+[\w<>\[\],?\s]+\s(\w+)\s*(\([^)]*\))\s*$/, "method"]],
  rb: [[/^\s*def\s+(?:self\.)?(\w+[?!]?)/, "fn"], [/^\s*(?:class|module)\s+([\w:]+)/, "class"]],
  php: [[/^\s*(?:public|private|protected|static|\s)*function\s+(\w+)\s*(\([^)]*\))?/, "fn"], [/^\s*(?:abstract\s+|final\s+)?(?:class|interface|trait)\s+(\w+)/, "class"]],
  c: [[/^(?:static\s+|inline\s+|extern\s+)*[\w:*&<>\s]+?\b(\w+)\s*(\([^;{)]*\))\s*\{?\s*$/, "fn"], [/^\s*(?:class|struct|enum)\s+(\w+)\s*[:{]/, "type"]],
  swift: [[/^\s*(?:public\s+|private\s+|internal\s+|static\s+|override\s+)*func\s+(\w+)\s*(\([^)]*\))?/, "fn"], [/^\s*(?:public\s+|final\s+)*(?:class|struct|enum|protocol|extension)\s+(\w+)/, "type"]],
  md: [[/^(#{1,3})\s+(.+)$/, "heading"]],
  css: [[/^(@media[^{]+|:root|[.#][\w-]+(?:\s*[,>+~ ]\s*[.#\w-]+)*)\s*\{/, "rule"]],
  sql: [[/^\s*create\s+(?:or\s+replace\s+)?(?:table|view|function|procedure|index)\s+(?:if\s+not\s+exists\s+)?([\w.]+)/i, "ddl"]],
  sh: [[/^\s*(?:function\s+)?([\w-]+)\s*\(\)\s*\{/, "fn"], [/^\s*function\s+([\w-]+)/, "fn"]],
};
const IMPORT = /^\s*(?:import\s[^'"]*from\s+|import\s+|export\s[^'"]*from\s+|const\s+\w+\s*=\s*require\()\s*['"](\.{1,2}\/[^'"]+)['"]/;
const KEYWORDS = new Set(["if", "for", "while", "switch", "catch", "return", "function", "else", "do", "try", "constructor", "new", "await", "typeof"]);

export interface MapFile { path: string; lines: number; tokens: number; symbols: { name: string; kind: string; line: number }[]; uses: string[] }
export interface CodeMap { root: string; files: MapFile[]; text: string; tokensAll: number; tokensMap: number; truncated: boolean }

function walk(root: string, dir: string, out: string[]) {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const n of names.sort()) {
    if (out.length >= MAX_FILES) return;
    if (SKIP.has(n) || (n.startsWith(".") && n !== ".github")) continue;
    const abs = join(dir, n);
    let st;
    try {
      st = statSync(abs);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(root, abs, out);
    else if (LANG[extname(n).toLowerCase()] && st.size <= MAX_BYTES && !/\.min\.(js|css)$/.test(n) && !/\.d\.ts$/.test(n)) out.push(abs);
  }
}

export function mapFile(rel: string, text: string): MapFile {
  const lang = LANG[extname(rel).toLowerCase()];
  const lines = text.split(/\r?\n/);
  const symbols: MapFile["symbols"] = [];
  const uses = new Set<string>();
  const pats = PATTERNS[lang] ?? [];
  let inBlockComment = false;
  lines.forEach((line, i) => {
    if (lang !== "md" && lang !== "py") {
      if (inBlockComment) {
        if (line.includes("*/")) inBlockComment = false;
        return;
      }
      if (/^\s*\/\*/.test(line) && !line.includes("*/")) return void (inBlockComment = true);
      if (/^\s*(\/\/|\*)/.test(line)) return;
    }
    const imp = lang === "js" ? IMPORT.exec(line) : null;
    if (imp) uses.add(imp[1].replace(/\.(js|ts|mjs)$/, ""));
    for (const [re, kind] of pats) {
      const m = re.exec(line);
      if (!m) continue;
      let name = kind === "heading" ? `${m[1]} ${m[2].trim()}` : m[1];
      if (!name || KEYWORDS.has(name)) continue;
      if (m[2] && kind !== "heading") name += m[2].length > 60 ? "(…)" : m[2].replace(/\s+/g, " ");
      symbols.push({ name: name.slice(0, 100), kind, line: i + 1 });
      break;
    }
  });
  return { path: rel, lines: lines.length, tokens: countTokens(text), symbols: symbols.slice(0, 120), uses: [...uses].slice(0, 20) };
}

/** Builds the map; `query` keeps only files or symbols whose names contain every word. */
export function buildCodeMap(root: string, sub = "", query = ""): CodeMap {
  const start = join(root, sub);
  const paths: string[] = [];
  walk(root, start, paths);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  let tokensAll = 0;
  const files: MapFile[] = [];
  for (const abs of paths) {
    let text: string;
    try {
      text = readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    if (text.includes("\0")) continue;
    const f = mapFile(relative(root, abs).split(sep).join("/"), text);
    tokensAll += f.tokens;
    if (words.length) {
      const hit = (s: string) => words.every((w) => s.toLowerCase().includes(w));
      if (!hit(f.path)) {
        f.symbols = f.symbols.filter((s) => hit(s.name) || hit(`${f.path} ${s.name}`));
        if (!f.symbols.length) continue;
      }
    }
    files.push(f);
  }
  const out: string[] = [];
  let truncated = false;
  for (const f of files) {
    const head = `${f.path} (${f.lines} lines)${f.uses.length ? ` uses ${f.uses.join(", ")}` : ""}`;
    const body = f.symbols.map((s) => `${s.name}:${s.line}`).join(", ");
    out.push(body ? `${head}\n  ${body}` : head);
    if (out.join("\n").length > 60_000) {
      truncated = true;
      out.push(`… ${files.length - out.length} more files: narrow with a folder or a query`);
      break;
    }
  }
  const text = out.join("\n");
  return { root, files, text, tokensAll, tokensMap: countTokens(text), truncated };
}

/** The folder MCP tools map and read: the studio's workspace, or where the stdio server was started. */
let mapRoot = process.cwd();
export const setMapRoot = (dir: string) => void (mapRoot = dir);
export const getMapRoot = () => mapRoot;
