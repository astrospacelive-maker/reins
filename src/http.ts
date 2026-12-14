import { createServer, request as httpRequest, type IncomingMessage, type ServerResponse } from "node:http";
import { connect } from "node:net";
import { randomUUID } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve, sep } from "node:path";
import { WebSocketServer } from "ws";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer, VERSION } from "./mcp.js";
import { scanFiles, summary as scanSummary } from "./scanner.js";
import { setMapRoot } from "./codemap.js";
import { listProviders, moveProvider, removeProvider, resetCooldowns, saveProvider, setAutoFallback, setSearchKey, sortByStrength, listModels, testProvider } from "./router.js";
import { attachChat, clearChats, deleteChat, IMAGE_TYPES, listChats, readChat } from "./chat.js";
import { getProfile, saveProfile } from "./profile.js";
import { socialCall, socialConnect, socialLeave, socialStatus, syncProfile } from "./socialclient.js";
import { speed } from "./netspeed.js";
import { platform, arch, release } from "node:os";
import {
  apiToken, createSession, endSession, hasBearer, isLocalRequest, readJson, rotateApiToken,
  securityHeaders, sessionCookie, sessionOf, twoFactorEnabled, verifyLogin,
} from "./security.js";
import { refine } from "./refine.js";
import { allSkills, getSkill, PKG_ROOT, USER_SKILLS_DIR } from "./skills.js";
import { HOME, logEvent, recentEvents } from "./db.js";
import { adminSetStatus, listTasks, startTask } from "./supervisor.js";
import { savings } from "./stats.js";
import { Workspace } from "./files.js";
import { attachTerminal, AI_CLIS, cliStatus, terminalsAvailable } from "./terminal.js";
import { connectConfigs } from "./connect.js";
import { BASE_PATH, BRANDED_FILE, WEBVIEW_PRE } from "./engine.js";
import {
  disableExtension, enableExtension, extCsp, extFile, installFromFolder, installFromGithub,
  listExtensions, PERMISSIONS, uninstallExtension,
} from "./extensions.js";

const require = createRequire(import.meta.url);
/** Folder of an installed package, even when its "exports" hide package.json. */
function pkgDir(name: string): string {
  const searchFrom = require.resolve.paths(name) ?? [];
  for (const base of searchFrom) {
    const dir = join(base, ...name.split("/"));
    if (existsSync(join(dir, "package.json"))) return dir;
  }
  return dirname(require.resolve(`${name}/package.json`));
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".map": "application/json",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

export interface ServeOptions {
  port: number;
  dir: string;
  /** The VS Code engine, once it is running (see engine.ts). */
  engine?: () => { port: number; token: string; dir?: string } | null;
  /** "starting" while the engine launches, so the studio address waits for it instead of falling back to /lite. */
  engineState?: () => "off" | "starting" | "ready" | "failed";
}

/** Shown at / while the VS Code engine starts; reloads itself until the studio is there. */
const STARTING_PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="2">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Reins Studio</title><link rel="icon" href="/brand/favicon.png">
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#16171a;color:#e8e8ea;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
@media (prefers-color-scheme:light){body{background:#f3f3f5;color:#1c1c1f}}main{display:grid;justify-items:center;gap:14px;text-align:center}
img{width:56px;height:56px;border-radius:16px}i{width:22px;height:22px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;opacity:.6;animation:s .8s linear infinite}
@keyframes s{to{transform:rotate(1turn)}}p{margin:0;opacity:.65;font-size:13px}</style></head>
<body><main><img src="/brand/icon-192.png" alt=""><b>Reins Studio is starting</b><i></i><p>This takes a few seconds. The page opens by itself.</p></main></body></html>`;

/**
 * Webviews load from the other loopback name (localhost <-> 127.0.0.1): another origin, so they
 * never carry the Reins session cookie (SameSite=Strict, host-only), yet no Microsoft CDN is needed.
 */
function webviewOrigin(host: string): string {
  const m = host.match(/^(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?$/i);
  if (!m) return "";
  const other = m[1].toLowerCase() === "localhost" ? "127.0.0.1" : "localhost";
  return `http://${other}${m[2] ? `:${m[2]}` : ""}`;
}
/** Adds the Reins webview endpoint to the workbench's configuration in its page. */
export function withWebviewEndpoint(html: string, host: string): string {
  const origin = webviewOrigin(host);
  if (!origin) return html;
  return html.replace(/(id="vscode-workbench-web-configuration" data-settings=")([^"]*)(")/, (all, a: string, val: string, b: string) => {
    try {
      const unesc = val.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
      const cfg = JSON.parse(unesc) as Record<string, unknown>;
      cfg.webviewEndpoint = `${origin}/reins-webview`;
      const esc = JSON.stringify(cfg).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return a + esc + b;
    } catch {
      return all;
    }
  });
}

const SECURITY_HEADERS = ["Content-Security-Policy", "X-Frame-Options", "Cross-Origin-Opener-Policy", "Cross-Origin-Resource-Policy", "Permissions-Policy"];
/** Upstream cookies: drop ours, add the engine token. The browser never sees the token. */
function engineCookie(raw: string | undefined, token: string): string {
  const kept = String(raw ?? "").split(/;\s*/).filter((c) => c && !/^(reins_session|vscode-tkn)=/.test(c));
  return [...kept, `vscode-tkn=${token}`].join("; ");
}

export function startHttp(opts: ServeOptions): Promise<{ url: string }> {
  const ws = new Workspace(opts.dir);
  setMapRoot(ws.root);
  const DASH = join(PKG_ROOT, "dashboard");
  const STATIC_ROOTS: Record<string, string> = {
    "/vendor/monaco/": join(pkgDir("monaco-editor"), "min"),
    "/vendor/xterm/": pkgDir("@xterm/xterm"),
    "/vendor/xterm-fit/": pkgDir("@xterm/addon-fit"),
    "/vendor/xterm-links/": pkgDir("@xterm/addon-web-links"),
    "/": DASH,
  };
  const mcpTransports = new Map<string, StreamableHTTPServerTransport>();

  const send = (res: ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body));
  };

  const serveStatic = (req: IncomingMessage, res: ServerResponse, path: string): boolean => {
    for (const [prefix, root] of Object.entries(STATIC_ROOTS)) {
      if (!path.startsWith(prefix)) continue;
      const rel = decodeURIComponent(path.slice(prefix.length)) || "index.html";
      const abs = resolve(root, rel);
      if (!(abs === root || abs.startsWith(root + sep))) return false;
      if (!existsSync(abs) || !statSync(abs).isFile()) continue;
      res.writeHead(200, { "Content-Type": MIME[extname(abs)] ?? "application/octet-stream" });
      createReadStream(abs).pipe(res);
      return true;
    }
    return false;
  };

  /** Proxies the VS Code engine, only for a signed-in session. */
  const proxyEngine = (req: IncomingMessage, res: ServerResponse) => {
    const eng = opts.engine?.();
    if (!sessionOf(req)) {
      res.writeHead(302, { Location: "/login.html" });
      return res.end();
    }
    if (!eng) return send(res, 503, { error: "Reins Studio engine is not running. Start Reins with: reins serve" });
    for (const hName of SECURITY_HEADERS) res.removeHeader(hName); // the workbench sets its own
    const headers = { ...req.headers, cookie: engineCookie(req.headers.cookie, eng.token) };
    const pathOnly = (req.url ?? "/").split("?")[0];
    const isPage = req.method === "GET" && (pathOnly === BASE_PATH || pathOnly === `${BASE_PATH}/`);
    if (isPage) headers["accept-encoding"] = "identity"; // the page is edited below
    const up = httpRequest({ host: "127.0.0.1", port: eng.port, method: req.method, path: req.url, headers }, (ur) => {
      // A framing ban still applies: nobody may embed the studio.
      if (!isPage || !String(ur.headers["content-type"] ?? "").startsWith("text/html")) {
        const fresh = BRANDED_FILE.test(pathOnly) ? { "cache-control": "no-cache" } : {};
        res.writeHead(ur.statusCode ?? 502, { ...ur.headers, ...fresh, "x-frame-options": "SAMEORIGIN" });
        return void ur.pipe(res);
      }
      const parts: Buffer[] = [];
      ur.on("data", (c: Buffer) => parts.push(c));
      ur.on("end", () => {
        const html = withWebviewEndpoint(Buffer.concat(parts).toString("utf8"), req.headers.host ?? "");
        const h: Record<string, string | string[] | undefined> = { ...ur.headers, "x-frame-options": "SAMEORIGIN", "content-length": String(Buffer.byteLength(html)) };
        const wvo = webviewOrigin(req.headers.host ?? "");
        const csp = h["content-security-policy"];
        if (wvo && typeof csp === "string") h["content-security-policy"] = csp.replace("frame-src 'self'", `frame-src 'self' ${wvo}`);
        delete h["transfer-encoding"];
        h["cache-control"] = "no-store"; // it names this Reins look's files (?v=...)
        res.writeHead(ur.statusCode ?? 200, h);
        res.end(html);
      });
    });
    up.on("error", () => (res.headersSent ? res.end() : send(res, 502, { error: "Engine unavailable" })));
    req.pipe(up);
  };

  const handleMcp = async (req: IncomingMessage, res: ServerResponse) => {
    if (!hasBearer(req)) return send(res, 401, { error: "Missing or wrong Bearer token. Run: reins token" });
    const sid = req.headers["mcp-session-id"] as string | undefined;
    const body = req.method === "POST" ? await readJson(req) : undefined;
    let transport = sid ? mcpTransports.get(sid) : undefined;
    if (!transport) {
      if (req.method !== "POST" || !isInitializeRequest(body)) {
        return send(res, 400, { jsonrpc: "2.0", error: { code: -32000, message: "No valid session" }, id: null });
      }
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => {
          mcpTransports.set(id, transport!);
        },
      });
      transport.onclose = () => {
        if (transport!.sessionId) mcpTransports.delete(transport!.sessionId);
      };
      const chatId = new URL(req.url ?? "/", "http://x").searchParams.get("chat") ?? undefined;
      await createMcpServer("mcp", chatId && /^[\w-]{36}$/.test(chatId) ? chatId : undefined).connect(transport);
    }
    await transport.handleRequest(req, res, body);
  };

  const api = async (req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> => {
    const p = url.pathname;
    const m = req.method ?? "GET";
    const q = (k: string) => url.searchParams.get(k) ?? "";

    if (p === "/api/login" && m === "POST") {
      const { code } = (await readJson(req, 1000)) as { code?: string };
      const r = verifyLogin(String(code ?? ""));
      if (!r.ok) return send(res, 401, { error: r.reason });
      res.setHeader("Set-Cookie", sessionCookie(createSession()));
      return send(res, 200, { ok: true });
    }
    if (p === "/api/status") return send(res, 200, { twoFactor: twoFactorEnabled(), signedIn: !!sessionOf(req), version: VERSION });

    const sid = sessionOf(req);
    // The Studio extension (same computer) uses the API token; the browser uses the 2FA session.
    const bearer = !sid && hasBearer(req);
    if (!sid && !bearer) return send(res, 401, { error: "Sign in required" });
    // State-changing browser requests must come from our own page (not a sandboxed frame, whose origin is "null").
    if (!bearer && m !== "GET" && (!req.headers.origin || req.headers.origin === "null")) return send(res, 403, { error: "Origin required" });

    if (p === "/api/logout" && m === "POST") {
      if (sid) endSession(sid);
      res.setHeader("Set-Cookie", sessionCookie("", true));
      return send(res, 200, { ok: true });
    }
    if (p === "/api/state") {
      return send(res, 200, {
        workspace: ws.name,
        savings: savings(),
        tasks: listTasks(30),
        events: recentEvents(60),
        terminals: terminalsAvailable(),
        clis: Object.keys(AI_CLIS),
        cliStatus: cliStatus(),
        platform: process.platform,
      });
    }
    if (p === "/api/refine" && m === "POST") {
      const { text } = (await readJson(req)) as { text?: string };
      if (!text || typeof text !== "string") return send(res, 400, { error: "text required" });
      const r = refine(text);
      logEvent({
        kind: "refine",
        source: "dashboard",
        tokensBefore: r.tokensBefore,
        tokensAfter: r.tokensAfter,
        tokensSaved: Math.max(0, r.tokensBefore - r.tokensAfter),
        detail: { lang: r.lang, domains: r.domains, clarity: r.clarity },
      });
      return send(res, 200, r);
    }
    if (p === "/api/skills" && m === "GET") return send(res, 200, allSkills());
    if (p.startsWith("/api/skills/") && m === "GET") {
      const s = getSkill(p.slice(12));
      return s ? send(res, 200, s) : send(res, 404, { error: "Not found" });
    }
    if (p === "/api/skills" && m === "POST") {
      const { id, title, summary, triggers, body } = (await readJson(req)) as Record<string, string>;
      if (!/^[a-z0-9-]{2,40}$/.test(String(id))) return send(res, 400, { error: "id: 2-40 chars, a-z 0-9 -" });
      const clean = (s: unknown) => String(s ?? "").replace(/[\r\n]+/g, " ").slice(0, 300);
      const md = `---\nid: ${id}\ntitle: ${clean(title)}\nsummary: ${clean(summary)}\ntriggers: ${clean(triggers)}\n---\n${String(body ?? "").slice(0, 50_000)}\n`;
      const scan = scanFiles([{ path: `${id}.md`, text: md }]);
      if (scan.verdict === "block") return send(res, 400, { error: `Not saved: the safety scan found a risk. ${scanSummary(scan)}`, scan });
      writeFileSync(join(USER_SKILLS_DIR, `${id}.md`), md, "utf8");
      return send(res, 200, { ok: true, scan });
    }
    if (p === "/api/providers" && m === "GET") return send(res, 200, listProviders());
    if (p === "/api/providers" && m === "POST") {
      const b = (await readJson(req)) as { action?: string; id?: string; dir?: number; key?: string; provider?: Record<string, unknown> };
      try {
        if (b.action === "remove") removeProvider(String(b.id));
        else if (b.action === "move") moveProvider(String(b.id), b.dir === -1 ? -1 : 1);
        else if (b.action === "search-key") setSearchKey(String(b.key ?? ""));
        else if (b.action === "sort") sortByStrength();
        else if (b.action === "models") return send(res, 200, { models: await listModels((b.provider ?? { id: b.id }) as never) });
        else if (b.action === "reset") resetCooldowns();
        else if (b.action === "auto-fallback") setAutoFallback((b as { on?: boolean }).on === true);
        else if (b.action === "test") return send(res, 200, await testProvider(String(b.id)));
        else saveProvider((b.provider ?? {}) as never);
      } catch (e) {
        return send(res, 400, { error: (e as Error).message });
      }
      return send(res, 200, listProviders());
    }
    if (p === "/api/scan" && m === "POST") {
      const b = (await readJson(req, 2_000_000)) as { text?: string; name?: string };
      return send(res, 200, scanFiles([{ path: String(b.name || "content.md").slice(0, 200), text: String(b.text ?? "") }]));
    }
    if (p === "/api/tasks" && m === "POST") {
      const a = (await readJson(req)) as { goal?: string; plan?: string; scope?: string[]; forbidden?: string[]; maxSteps?: number };
      if (!a.goal) return send(res, 400, { error: "goal required" });
      const t = startTask({
        goal: String(a.goal).slice(0, 2000),
        plan: String(a.plan ?? a.goal).slice(0, 4000),
        scope: Array.isArray(a.scope) ? a.scope.map(String).slice(0, 50) : [],
        forbidden: Array.isArray(a.forbidden) ? a.forbidden.map(String).slice(0, 50) : [],
        maxSteps: Number(a.maxSteps) || 25,
        source: "dashboard",
      });
      return send(res, 200, t);
    }
    const tm = p.match(/^\/api\/tasks\/([\w-]{1,32})\/(lock|unlock|finish)$/);
    if (tm && m === "POST") {
      const status = tm[2] === "lock" ? "locked" : tm[2] === "unlock" ? "active" : "done";
      const t = adminSetStatus(tm[1], status);
      return t ? send(res, 200, t) : send(res, 404, { error: "Not found" });
    }
    if (p === "/api/fs/list") return send(res, 200, await ws.list(q("path")));
    if (p === "/api/fs/read") return send(res, 200, await ws.read(q("path")));
    if (p === "/api/fs/files") return send(res, 200, await ws.allFiles());
    if (p === "/api/fs/search") return send(res, 200, await ws.search(q("q")));
    if (p.startsWith("/api/fs/") && m === "POST") {
      const b = (await readJson(req, 10_000_000)) as Record<string, string>;
      if (p === "/api/fs/write") await ws.write(b.path, b.content);
      else if (p === "/api/fs/mkdir") await ws.mkdir(b.path);
      else if (p === "/api/fs/rename") await ws.rename(b.from, b.to);
      else if (p === "/api/fs/delete") await ws.remove(b.path);
      else return send(res, 404, { error: "Not found" });
      return send(res, 200, { ok: true });
    }
    if (p === "/api/connect") {
      const port = Number(req.headers.host?.split(":")[1] ?? opts.port);
      return send(res, 200, connectConfigs(port, apiToken()));
    }
    if (p === "/api/profile" && m === "GET") return send(res, 200, getProfile());
    if (p === "/api/profile" && m === "POST") {
      try {
        const saved = saveProfile((await readJson(req, 1_000_000)) as Record<string, unknown>);
        void syncProfile();
        return send(res, 200, saved);
      } catch (e) {
        return send(res, 400, { error: (e as Error).message });
      }
    }
    // Reins Socials: the hub on this computer or the team hub; its key never reaches the browser.
    if (p === "/api/social/status" && m === "GET") return send(res, 200, { ...socialStatus(), role: getProfile().role });
    if (p === "/api/social/connect" && m === "POST") {
      try {
        return send(res, 200, await socialConnect((await readJson(req, 10_000)) as { hub?: string; code?: string }));
      } catch (e) {
        return send(res, 400, { error: (e as Error).message });
      }
    }
    if (p === "/api/social/leave" && m === "POST") return send(res, 200, socialLeave());
    if (p.startsWith("/api/social/")) {
      const sp = p.slice("/api/social".length);
      const b = m === "POST" ? ((await readJson(req, sp === "/decks" ? 22_000_000 : 1_500_000)) as Record<string, unknown>) : undefined;
      const r = await socialCall(m, sp, url.searchParams, b).catch((e: Error) => ({ status: 502, body: { error: e.message } }) as { status: number; body: unknown; raw?: Buffer; type?: string });
      if (r.raw) {
        res.writeHead(r.status, { "Content-Type": r.type ?? "application/octet-stream", "Content-Disposition": "inline", "Cache-Control": "private, max-age=60" });
        res.end(r.raw);
        return;
      }
      return send(res, r.status, r.body);
    }
    if (p === "/api/netspeed" && m === "GET") return send(res, 200, await speed({ force: q("force") === "1", full: q("full") === "1" }));
    if (p === "/api/system" && m === "GET") {
      return send(res, 200, {
        version: VERSION, os: platform(), osName: { win32: "Windows", darwin: "macOS", linux: "Linux" }[platform() as string] ?? platform(), osRelease: release(), arch: arch(),
        node: process.versions.node, workspace: ws.root, dataFolder: HOME, engine: !!opts.engine?.(), terminals: terminalsAvailable(), clis: cliStatus(),
      });
    }
    if (p === "/api/chats/clear" && m === "POST") return send(res, 200, { deleted: clearChats() });
    if (p === "/api/chats" && m === "GET") return send(res, 200, listChats(q("all") ? undefined : ws.root));
    const cm = p.match(/^\/api\/chats\/([\w-]{8,64})(\/delete)?$/);
    if (cm && m === "GET" && !cm[2]) {
      const r = readChat(cm[1]);
      return r ? send(res, 200, r) : send(res, 404, { error: "No such chat" });
    }
    if (cm && m === "POST" && cm[2]) return deleteChat(cm[1]) ? send(res, 200, { ok: true }) : send(res, 404, { error: "No such chat" });
    if (p === "/api/upload" && m === "POST") {
      // A pasted screenshot for a terminal AI: saved privately, the AI gets its path.
      const b = (await readJson(req, 8_000_000)) as { media?: string; data?: string };
      if (!IMAGE_TYPES.includes(String(b.media)) || typeof b.data !== "string" || !/^[A-Za-z0-9+/=]+$/.test(b.data)) return send(res, 400, { error: "png, jpeg, gif or webp image required" });
      const dir = join(HOME, "uploads");
      mkdirSync(dir, { recursive: true });
      const file = join(dir, `${randomUUID()}.${String(b.media).split("/")[1].replace("jpeg", "jpg")}`);
      writeFileSync(file, Buffer.from(b.data, "base64"), { mode: 0o600 });
      return send(res, 200, { path: file });
    }
    if (p === "/api/ext" && m === "GET") return send(res, 200, { extensions: listExtensions(), permissions: PERMISSIONS });
    if (p === "/api/ext/install" && m === "POST") {
      const b = (await readJson(req, 10_000)) as { github?: string; folder?: string };
      const e = b.github ? await installFromGithub(String(b.github)) : b.folder ? installFromFolder(String(b.folder)) : null;
      if (!e) return send(res, 400, { error: "github or folder required" });
      logEvent({ kind: "ext-install", source: "dashboard", detail: { id: e.id, from: b.github ? "github" : "folder" } });
      return send(res, 200, e);
    }
    const em = p.match(/^\/api\/ext\/([a-z0-9-]{2,40})\/(enable|disable|uninstall)$/);
    if (em && m === "POST") {
      if (em[2] === "enable") {
        const { grant } = (await readJson(req, 10_000)) as { grant?: string[] };
        return send(res, 200, enableExtension(em[1], Array.isArray(grant) ? grant.map(String) : []));
      }
      em[2] === "disable" ? disableExtension(em[1]) : uninstallExtension(em[1]);
      return send(res, 200, { ok: true });
    }
    if (p === "/api/token/rotate" && m === "POST") {
      rotateApiToken();
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: "Not found" });
  };

  const server = createServer(async (req, res) => {
    securityHeaders(res);
    try {
      if (!isLocalRequest(req)) return send(res, 403, { error: "Forbidden host or origin" });
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (url.pathname === "/mcp") return await handleMcp(req, res);
      if (url.pathname === BASE_PATH || url.pathname.startsWith(`${BASE_PATH}/`)) return proxyEngine(req, res);
      // The webview host page (public engine files, no session): see webviewOrigin().
      const wv = url.pathname.match(/^\/reins-webview\/(index\.html|fake\.html|service-worker\.js)$/);
      if (wv && req.method === "GET") {
        const eng = opts.engine?.();
        const file = eng?.dir ? join(eng.dir, ...WEBVIEW_PRE, wv[1]) : "";
        if (!file || !existsSync(file)) return send(res, 404, { error: "Not found" });
        res.removeHeader("Content-Security-Policy"); // the page brings its own
        res.removeHeader("X-Frame-Options"); // the studio frames it
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "text/plain" });
        return void createReadStream(file).pipe(res);
      }
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      // The VS Code studio shows Socials, profile and settings in a sheet: only Reins itself
      // (same origin) may frame these pages; every other site still may not.
      if (url.searchParams.has("embed") && ["/lite", "/social.html"].includes(url.pathname)) {
        res.setHeader("Content-Security-Policy", String(res.getHeader("Content-Security-Policy")).replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
      }
      if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
      // Extension files run in an opaque-origin sandbox: no cookies, no network, no API.
      const xm = url.pathname.match(/^\/ext\/([a-z0-9-]{2,40})\/(.+)$/);
      if (xm) {
        const abs = extFile(xm[1], decodeURIComponent(xm[2]));
        if (!abs) return send(res, 404, { error: "Not found" });
        res.setHeader("Content-Security-Policy", extCsp(req.headers.host ?? ""));
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
        // The sandboxed frame has an opaque origin, so its own files are "cross-origin" to it.
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.writeHead(200, { "Content-Type": MIME[extname(abs)] ?? "application/octet-stream" });
        return void createReadStream(abs).pipe(res);
      }
      if ((url.pathname === "/welcome.html" || url.pathname === "/social.html") && !sessionOf(req)) {
        res.writeHead(302, { Location: "/login.html" });
        return res.end();
      }
      if (url.pathname === "/" || url.pathname === "/index.html" || url.pathname === "/lite" || url.pathname === "/studio") {
        if (!sessionOf(req)) {
          res.writeHead(302, { Location: "/login.html" });
          return res.end();
        }
        // First visit: the intro asks for a name and a role before the studio opens.
        const prof = getProfile();
        if (!prof.onboarded) {
          res.writeHead(302, { Location: "/welcome.html" });
          return res.end();
        }
        // Marketers and investors start in Reins Socials; the studio stays one click away (/lite).
        if (url.pathname === "/" && (prof.role === "marketer" || prof.role === "investor")) {
          res.writeHead(302, { Location: "/social.html" });
          return res.end();
        }
        // The full VS Code studio is the default once its engine runs; /lite keeps the light one.
        // /studio is "the studio this Reins runs", for every role: links in Socials use it.
        const studio = url.pathname === "/" || url.pathname === "/studio";
        if (studio && opts.engine?.()) {
          res.writeHead(302, { Location: `${BASE_PATH}/` });
          return res.end();
        }
        if (studio && opts.engineState?.() === "starting") {
          res.writeHead(200, { "Content-Type": MIME[".html"], "Cache-Control": "no-store" });
          return res.end(STARTING_PAGE);
        }
        if (url.pathname === "/studio") {
          res.writeHead(302, { Location: "/lite" });
          return res.end();
        }
        if (url.pathname === "/lite") return serveStatic(req, res, "/index.html") || undefined;
      }
      if (serveStatic(req, res, url.pathname)) return;
      send(res, 404, { error: "Not found" });
    } catch (e) {
      if (!res.headersSent) send(res, 400, { error: (e as Error).message });
      else res.end();
    }
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 1_000_000 });
  const chatWss = new WebSocketServer({ noServer: true, maxPayload: 40_000_000 }); // room for screenshots
  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const okOrigin = !!req.headers.origin && isLocalRequest(req);
    if (url.pathname.startsWith(`${BASE_PATH}/`)) {
      const eng = opts.engine?.();
      if (!okOrigin || !sessionOf(req) || !eng) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        return socket.destroy();
      }
      const up = connect(eng.port, "127.0.0.1", () => {
        const lines = [`${req.method} ${req.url} HTTP/1.1`];
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          if (req.rawHeaders[i].toLowerCase() !== "cookie") lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
        }
        lines.push(`Cookie: ${engineCookie(req.headers.cookie, eng.token)}`);
        up.write(lines.join("\r\n") + "\r\n\r\n");
        if (head?.length) up.write(head);
        socket.pipe(up).pipe(socket);
      });
      const close = () => (socket.destroy(), up.destroy());
      up.on("error", close);
      socket.on("error", close);
      return;
    }
    if (url.pathname === "/ws/chat" && okOrigin && sessionOf(req)) {
      return chatWss.handleUpgrade(req, socket, head, (client) =>
        attachChat(client, ws.root, { mode: url.searchParams.get("mode") ?? undefined, resume: url.searchParams.get("resume") ?? undefined, model: url.searchParams.get("model") ?? undefined, effort: url.searchParams.get("effort") ?? undefined, port: (server.address() as { port: number }).port }),
      );
    }
    if (url.pathname !== "/ws/term" || !okOrigin || !sessionOf(req)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (client) => attachTerminal(client, ws.root, url.searchParams.get("cli") ?? undefined, url.searchParams.get("handoff") === "1"));
  });

  return new Promise((resolveP, reject) => {
    server.once("error", (e: NodeJS.ErrnoException) =>
      reject(e.code === "EADDRINUSE"
        ? new Error(`port ${opts.port} is already in use, probably by Reins started earlier (an older copy keeps the old version running). Stop it (Ctrl+C in its window, or close that terminal) and run reins serve again, or pick another port: reins serve --port ${opts.port + 1}`)
        : e));
    server.listen(opts.port, "127.0.0.1", () => resolveP({ url: `http://127.0.0.1:${opts.port}` }));
  });
}
