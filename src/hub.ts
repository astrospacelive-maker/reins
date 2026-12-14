// `reins hub`: serves Reins Socials to a team. Each member's Reins joins it with the hub address and
// the join code; after that every call carries that member's own key (Bearer). Data lives in the same
// ~/.reins/social.db the host already uses, so a founder can start alone and open it to the team later.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { HOME } from "./db.js";
import { handleSocial, startupForInvite, userForToken } from "./social.js";

const FILE = () => join(HOME, "hub.json");

/** The join code new members need. It persists across restarts; rotate it to stop new sign-ups with the old one. */
export function joinCode(rotate = false): string {
  try {
    const c = existsSync(FILE()) && !rotate ? (JSON.parse(readFileSync(FILE(), "utf8")) as { code?: string }).code : "";
    if (c) return c;
  } catch {
    /* make a new one */
  }
  const code = randomBytes(6).toString("base64url").replace(/[-_]/g, "x").slice(0, 8).toUpperCase();
  writeFileSync(FILE(), JSON.stringify({ code }), { encoding: "utf8", mode: 0o600 });
  return code;
}

async function body(req: IncomingMessage, limit: number): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw Object.assign(new Error("Body too large"), { status: 413 });
    chunks.push(c as Buffer);
  }
  const t = Buffer.concat(chunks).toString("utf8");
  if (!t) return {};
  const v = JSON.parse(t) as unknown;
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Object.assign(new Error("Send a JSON object"), { status: 400 });
  return v as Record<string, unknown>;
}

export interface HubOptions { port: number; host: string; open?: boolean }

export function startHub(o: HubOptions): Promise<{ url: string; code: string; addresses: string[] }> {
  const code = joinCode();
  // Per address and minute: 10 failed tries (wrong code or key) and 30 sign-ups.
  const windows = { fail: new Map<string, { n: number; at: number }>(), join: new Map<string, { n: number; at: number }>() };
  const over = (kind: keyof typeof windows, ip: string, max: number) => {
    const e = windows[kind].get(ip);
    return !!e && Date.now() - e.at < 60_000 && e.n >= max;
  };
  const count = (kind: keyof typeof windows, ip: string) => {
    const t = Date.now();
    const e = windows[kind].get(ip);
    if (!e || t - e.at > 60_000) windows[kind].set(ip, { n: 1, at: t });
    else e.n++;
  };
  const send = (res: ServerResponse, status: number, b: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(b));
  };
  const server = createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    try {
      const url = new URL(req.url ?? "/", "http://hub");
      if (url.pathname === "/" || url.pathname === "/v1") return send(res, 200, { service: "reins-socials-hub", version: 1 });
      if (!url.pathname.startsWith("/v1/")) return send(res, 404, { error: "Not found" });
      const path = url.pathname.slice(3);
      const m = req.method ?? "GET";
      const ip = req.socket.remoteAddress ?? "";
      let b: Record<string, unknown> = {};
      if (m === "POST") b = await body(req, path === "/decks" ? 22_000_000 : 1_500_000);
      if (over("fail", ip, 10)) return send(res, 429, { error: "Too many tries; wait a minute" });
      if (path === "/signup") {
        if (m !== "POST") return send(res, 405, { error: "POST only" });
        if (over("join", ip, 30)) return send(res, 429, { error: "Too many sign-ups; wait a minute" });
        // The hub's join code, or a startup's invite code (which also credits that startup).
        if (!o.open && String(b.code ?? "").trim().toUpperCase() !== code && !startupForInvite(b.code)) {
          count("fail", ip);
          return send(res, 403, { error: "Wrong join code. Ask the hub's host for it." });
        }
        count("join", ip);
      }
      const auth = req.headers.authorization ?? "";
      const me = auth.startsWith("Bearer ") ? userForToken(auth.slice(7).trim()) : null;
      if (path !== "/signup" && path !== "/meta" && !me) {
        count("fail", ip);
        return send(res, 401, { error: "Unknown key" });
      }
      const r = handleSocial(m, path, b, url.searchParams, me);
      if (r.raw) {
        res.writeHead(r.status, { "Content-Type": r.type ?? "application/octet-stream", "Content-Disposition": "inline", "Content-Security-Policy": "sandbox" });
        return res.end(r.raw);
      }
      send(res, r.status, r.body);
    } catch (e) {
      const err = e as Error & { status?: number };
      if (!res.headersSent) send(res, err.status ?? (err instanceof SyntaxError ? 400 : 500), { error: err.status || err instanceof SyntaxError ? err.message : "Hub error" });
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(o.port, o.host, () => {
      const port = (server.address() as { port: number }).port;
      const lan = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal).map((a) => `http://${a!.address}:${port}`);
      const open = o.host === "0.0.0.0" || o.host === "::";
      resolve({ url: `http://${open ? "127.0.0.1" : o.host}:${port}`, code, addresses: open ? lan : [] });
    });
  });
}
