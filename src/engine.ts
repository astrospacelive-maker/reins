// The Reins Studio engine: the open-source VS Code workbench (VSCodium "reh-web" build, MIT),
// downloaded once, verified by SHA-256, branded as Reins Studio and run on a private port.
// The browser never talks to it directly: Reins proxies it behind 2FA and adds the token itself.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { copyFileSync, cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { HOME } from "./db.js";
import { PKG_ROOT } from "./skills.js";

/** Pinned engine release. Bump deliberately, after testing. */
export const ENGINE_VERSION = process.env.REINS_ENGINE_VERSION ?? "1.143.17232";
const ENGINE_ROOT = join(HOME, "engine");
export const BASE_PATH = "/code";

export function enginePlatform(): string {
  const arch = process.arch === "arm64" ? "arm64" : process.arch === "x64" ? "x64" : "";
  const os = process.platform === "win32" ? "win32" : process.platform === "darwin" ? "darwin" : process.platform === "linux" ? "linux" : "";
  if (!arch || !os || (os === "win32" && arch !== "x64")) throw new Error(`Reins Studio has no engine build for ${process.platform}-${process.arch}`);
  return `${os}-${arch}`;
}

export const engineDir = () => join(ENGINE_ROOT, `${ENGINE_VERSION}-${enginePlatform()}`);
export const engineInstalled = () => existsSync(join(engineDir(), ".reins-ready"));

function assetUrl(suffix = "") {
  const name = `vscodium-reh-web-${enginePlatform()}-${ENGINE_VERSION}.tar.gz${suffix}`;
  return `https://github.com/VSCodium/vscodium/releases/download/${ENGINE_VERSION}/${name}`;
}

/** The system tar: on Windows the built-in bsdtar, not a tar from Git that misreads C: paths. */
function systemTar(): string {
  if (process.platform === "win32") {
    const t = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
    if (!existsSync(t)) throw new Error("tar.exe not found (Windows 10 1803 or newer is required)");
    return t;
  }
  return "tar";
}

/** Downloads, verifies, extracts and brands the engine. Idempotent. */
export async function installEngine(log: (s: string) => void = () => {}): Promise<string> {
  const dir = engineDir();
  if (engineInstalled()) return dir;
  mkdirSync(ENGINE_ROOT, { recursive: true });
  log(`Downloading the Reins Studio engine ${ENGINE_VERSION} (${enginePlatform()}, about 90 MB) ...`);
  const shaText = await (await fetchOk(assetUrl(".sha256"))).text();
  const expected = shaText.trim().split(/\s+/)[0].toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(expected)) throw new Error("Could not read the engine checksum");
  const tgz = join(ENGINE_ROOT, `download-${process.pid}.tar.gz`);
  const res = await fetchOk(assetUrl());
  const hash = createHash("sha256");
  let got = 0;
  const total = Number(res.headers.get("content-length") || 0);
  let lastPct = -10;
  const body = Readable.fromWeb(res.body as import("node:stream/web").ReadableStream<Uint8Array>);
  body.on("data", (c: Buffer) => {
    hash.update(c);
    got += c.length;
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct >= lastPct + 10) (lastPct = pct), log(`  ${pct}%`);
  });
  await pipeline(body, createWriteStream(tgz));
  const actual = hash.digest("hex");
  if (actual !== expected) {
    rmSync(tgz, { force: true });
    throw new Error(`Engine checksum mismatch (expected ${expected}, got ${actual}). Nothing was installed.`);
  }
  log("Checksum verified. Extracting ...");
  const tmp = `${dir}.tmp-${process.pid}`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const r = spawnSync(systemTar(), ["-xzf", tgz, "-C", tmp], { stdio: "pipe" });
  rmSync(tgz, { force: true });
  if (r.status !== 0) {
    rmSync(tmp, { recursive: true, force: true });
    throw new Error(`Extracting the engine failed: ${r.stderr?.toString().slice(0, 300)}`);
  }
  brandEngine(tmp);
  writeFileSync(join(tmp, ".reins-ready"), `${ENGINE_VERSION}\n`);
  rmSync(dir, { recursive: true, force: true });
  renameSync(tmp, dir);
  log("Engine ready.");
  return dir;
}

async function fetchOk(url: string): Promise<Response> {
  const r = await fetch(url, { redirect: "follow", headers: { "User-Agent": "reins-engine-installer" }, signal: AbortSignal.timeout(15 * 60_000) });
  if (!r.ok || !r.body) throw new Error(`Download failed (${r.status}) for ${url}`);
  return r;
}

/** Names, icons, telemetry off, and the Reins glass layer. Safe to run again. */
export function brandEngine(dir: string): void {
  const pj = join(dir, "product.json");
  const p = JSON.parse(readFileSync(pj, "utf8")) as Record<string, unknown>;
  Object.assign(p, {
    nameShort: "Reins Studio",
    nameLong: "Reins Studio",
    enableTelemetry: false,
    showTelemetryOptOut: false,
  });
  // Keep everything local: webviews from this server (not a Microsoft CDN), no voice service,
  // no self-update (Reins pins and verifies the engine version itself).
  for (const k of ["aiConfig", "webviewContentExternalBaseUrlTemplate", "voiceWsUrl", "updateUrl"]) delete p[k];
  // Emptied, not deleted: the server iterates over these lists and crashes when one is missing.
  for (const k of ["builtInExtensionsEnabledWithAutoUpdates", "sessionsWindowAllowedExtensions"]) p[k] = [];
  writeFileSync(pj, JSON.stringify(p, null, 2));

  const brand = join(PKG_ROOT, "dashboard", "brand");
  const res = join(dir, "resources", "server");
  if (existsSync(res)) {
    for (const [from, to] of [["icon-192.png", "code-192.png"], ["icon-512.png", "code-512.png"], ["favicon.png", "favicon.ico"]]) {
      if (existsSync(join(brand, from))) copyFileSync(join(brand, from), join(res, to));
    }
    const man = join(res, "manifest.json");
    if (existsSync(man)) {
      const m = JSON.parse(readFileSync(man, "utf8")) as Record<string, unknown>;
      Object.assign(m, { name: "Reins Studio", short_name: "Reins" });
      writeFileSync(man, JSON.stringify(m, null, 2));
    }
  }

  // The Reins mark instead of the VSCodium one: the title bar and Welcome tab icon, and the
  // watermark of an empty editor (a quiet outline, like the original letterpress).
  const fav = join(brand, "favicon.png");
  if (existsSync(fav)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/png;base64,${readFileSync(fav).toString("base64")}"/></svg>`;
    for (const rel of [["out", "media"], ["out", "vs", "workbench", "browser", "media"]]) {
      if (existsSync(join(dir, ...rel, "code-icon.svg"))) writeFileSync(join(dir, ...rel, "code-icon.svg"), svg);
    }
  }
  const mark = (color: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 20V5.5A1.5 1.5 0 0 1 8.5 4H13a4.5 4.5 0 0 1 0 9H7"/><path d="M12 13l5 7"/><circle cx="12.5" cy="8.5" r="1.4"/></svg>`;
  for (const rel of [["out", "media"], ["out", "vs", "workbench", "browser", "parts", "editor", "media"]]) {
    for (const [name, color] of [["letterpress-dark.svg", "#ffffff1f"], ["letterpress-light.svg", "#0000001a"], ["letterpress-hcDark.svg", "#ffffff99"], ["letterpress-hcLight.svg", "#00000099"]]) {
      if (existsSync(join(dir, ...rel, name))) writeFileSync(join(dir, ...rel, name), mark(color));
    }
  }

  patchWebviewHost(dir);

  // The Reins extension ships as a built-in: assistant panel, supervisor, skills, themes, guide.
  const ext = join(PKG_ROOT, "studio", "extension");
  if (existsSync(join(ext, "package.json"))) cpSync(ext, join(dir, "extensions", "reins-studio"), { recursive: true, force: true });

  const wbDir = join(dir, "out", "vs", "code", "browser", "workbench");
  const html = join(wbDir, "workbench.html");
  // Glass look, and the Reins bar: internet speed, Socials and your profile in the title bar.
  for (const f of ["reins-glass.css", "reins-bar.css", "reins-bar.js"]) {
    const from = join(PKG_ROOT, "studio", f);
    if (existsSync(from)) copyFileSync(from, join(wbDir, f));
  }
  // The Reins mark under new names, and the workbench's own icon rules pointed at them: a browser
  // that kept the old VSCodium files (the engine allows a year) never sees them again.
  const media = join(dir, "out", "media");
  const icons: Record<string, string> = { "code-icon.svg": "reins-mark.svg" };
  for (const v of ["dark", "light", "hcDark", "hcLight"]) icons[`letterpress-${v}.svg`] = `reins-letterpress-${v}.svg`;
  for (const [from, to] of Object.entries(icons)) if (existsSync(join(media, from))) copyFileSync(join(media, from), join(wbDir, to));
  const wbCss = join(wbDir, "workbench.css");
  if (existsSync(wbCss)) {
    const rules: string[] = [];
    const re = /([^{}]+)\{[^{}]*url\(["']?[./]*media\/(code-icon\.svg|letterpress-[A-Za-z]+\.svg)["']?\)[^{}]*\}/g;
    for (const m of readFileSync(wbCss, "utf8").matchAll(re)) rules.push(`${m[1].trim()}{background-image:url("${icons[m[2]]}")}`);
    rules.push(".monaco-workbench .part.titlebar>.titlebar-container>.titlebar-left>.window-appicon:not(.codicon){background-size:20px}");
    writeFileSync(join(wbDir, "reins-brand.css"), `/* Generated by Reins: the Reins mark wherever the workbench shows its logo. */\n${rules.join("\n")}\n`);
  }
  // Links carry the Reins look's id, so a changed look is a new address the browser has not kept.
  const v = brandId();
  const base = "{{WORKBENCH_WEB_BASE_URL}}/out/vs/code/browser/workbench";
  let h = readFileSync(html, "utf8")
    .replace(/[ \t]*<link rel="stylesheet" href="[^"]*\/reins-[a-z]+\.css[^"]*">\r?\n?/g, "")
    .replace(/[ \t]*<script defer src="[^"]*\/reins-bar\.js[^"]*"><\/script>\r?\n?/g, "");
  h = h.replace(
    /(<link rel="stylesheet" href="\{\{WORKBENCH_WEB_BASE_URL\}\}\/out\/vs\/code\/browser\/workbench\/workbench\.css">)/,
    `$1\n\t\t<link rel="stylesheet" href="${base}/reins-glass.css?v=${v}">\n\t\t<link rel="stylesheet" href="${base}/reins-brand.css?v=${v}">`,
  );
  h = h.replace("</head>", `\t<link rel="stylesheet" href="${base}/reins-bar.css?v=${v}">\n\t\t<script defer src="${base}/reins-bar.js?v=${v}"></script>\n\t</head>`);
  h = h.replace(/<meta name="apple-mobile-web-app-title" content="Code">/, '<meta name="apple-mobile-web-app-title" content="Reins">');
  writeFileSync(html, h);
}

let brandMemo = "";
/**
 * Changes whenever Reins changes what it puts into the engine (look, bar, icons). The engine
 * lets browsers keep its files for a year, so the page links them as ?v=<this>: a new address.
 */
export function brandId(): string {
  if (brandMemo) return brandMemo;
  const h = createHash("sha256").update("brand-4");
  for (const f of [join(PKG_ROOT, "package.json"), join(PKG_ROOT, "studio", "reins-glass.css"), join(PKG_ROOT, "studio", "reins-bar.css"), join(PKG_ROOT, "studio", "reins-bar.js"), join(PKG_ROOT, "dashboard", "brand", "favicon.png")]) {
    if (existsSync(f)) h.update(readFileSync(f));
  }
  return (brandMemo = h.digest("hex").slice(0, 16));
}

/** Engine files Reins rewrites: browsers must ask again instead of keeping them for a year. */
export const BRANDED_FILE = /\/static\/out\/(media\/|vs\/code\/browser\/workbench\/(reins-|workbench\.html)|vs\/workbench\/browser\/media\/code-icon|vs\/workbench\/browser\/parts\/editor\/media\/letterpress)/;

export const WEBVIEW_PRE = ["out", "vs", "workbench", "contrib", "webview", "browser", "pre"];
const WEBVIEW_MARK = "/* reins: loopback webview host */";

/**
 * Webviews (the Reins assistant, Markdown preview, the tour) normally load from a Microsoft CDN
 * on a per-webview subdomain. Reins serves them itself from the other loopback name instead
 * (localhost when you use 127.0.0.1, and back): a separate origin with no Reins session. The
 * page checks its host name, so it learns to accept those two; the CSP hash follows the script.
 */
export function patchWebviewHost(dir: string): void {
  const file = join(dir, ...WEBVIEW_PRE, "index.html");
  if (!existsSync(file)) return;
  const html = readFileSync(file, "utf8").replace(/\r\n/g, "\n"); // browsers hash the script with LF
  if (html.includes(WEBVIEW_MARK)) return;
  const check = "if (hostname === parentOriginHash || hostname.startsWith(parentOriginHash + '.')) {";
  const m = html.match(/<script async type="module">([\s\S]*?)<\/script>/);
  if (!m || !m[1].includes(check)) return;
  const hash = (s: string) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`;
  const script = m[1].replace(check, `if (hostname === parentOriginHash || hostname.startsWith(parentOriginHash + '.') || ((hostname === 'localhost' || hostname === '127.0.0.1') && location.pathname.startsWith('/reins-webview/'))) { ${WEBVIEW_MARK}`);
  const out = html.replace(m[1], () => script).replace(hash(m[1]), hash(script));
  writeFileSync(file, out);
}

const freePort = () =>
  new Promise<number>((res, rej) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const a = s.address();
      s.close(() => (a && typeof a === "object" ? res(a.port) : rej(new Error("no port"))));
    });
  });

export interface Engine {
  port: number;
  token: string;
  /** Where the engine is installed (its static files). */
  dir: string;
  child: ChildProcess;
  stop(): void;
}

/** Starts the engine on a private loopback port with a random connection token. */
export async function startEngine(workspace: string, log: (s: string) => void = () => {}, reinsUrl = "http://127.0.0.1:7777"): Promise<Engine> {
  const dir = await installEngine(log);
  brandEngine(dir); // picks up a newer glass stylesheet after a Reins update
  const port = await freePort();
  const token = randomBytes(32).toString("hex");
  const data = join(HOME, "studio");
  mkdirSync(join(data, "server"), { recursive: true });
  const tokenFile = join(data, "connection-token");
  writeFileSync(tokenFile, token, { mode: 0o600 });
  const node = join(dir, process.platform === "win32" ? "node.exe" : "node");
  const args = [
    join(dir, "out", "server-main.js"),
    "--host", "127.0.0.1",
    "--port", String(port),
    "--connection-token-file", tokenFile,
    "--server-base-path", BASE_PATH,
    "--server-data-dir", join(data, "server"),
    "--user-data-dir", join(data, "user"),
    "--extensions-dir", join(data, "extensions"),
    "--default-folder", workspace,
    "--accept-server-license-terms",
    "--disable-telemetry",
    // The folder is the user's own project, opened by them: Restricted Mode would switch off
    // the Reins extension and most of the editor.
    "--disable-workspace-trust",
  ];
  const child = spawn(node, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, VSCODE_CLI: "", ELECTRON_RUN_AS_NODE: "", REINS_URL: reinsUrl, REINS_HOME: HOME } });
  let tail = ""; // the engine's last words, shown if it fails to start
  const keep = (d: Buffer) => {
    tail = (tail + d.toString()).slice(-1500);
    if (process.env.REINS_DEBUG) log(d.toString().trim());
  };
  child.stdout?.on("data", keep);
  child.stderr?.on("data", keep);
  const stop = () => {
    if (!child.killed) child.kill();
  };
  process.once("exit", stop);
  // Wait until it answers.
  const t0 = Date.now();
  while (Date.now() - t0 < 60_000) {
    if (child.exitCode !== null) {
      await new Promise((r) => setTimeout(r, 200)); // let the last output arrive
      const why = tail.trim().split(/\r?\n/).filter(Boolean).slice(-8).join("\n  ");
      throw new Error(`The engine exited with code ${child.exitCode}${why ? `:\n  ${why}` : ""}`);
    }
    try {
      const r = await fetch(`http://127.0.0.1:${port}${BASE_PATH}/`, { headers: { Cookie: `vscode-tkn=${token}` }, redirect: "manual", signal: AbortSignal.timeout(2000) });
      if (r.status < 500) {
        log(`Engine running (private port ${port}).`);
        return { port, token, dir, child, stop };
      }
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  stop();
  throw new Error("The engine did not start within 60 seconds");
}
