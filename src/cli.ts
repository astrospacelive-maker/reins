#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { exec } from "node:child_process";
import { resolve } from "node:path";
import QRCode from "qrcode";

const HELP = `Reins: keep AI assistants efficient, on task, and honest.

Usage
  reins serve [--port 7777] [--dir <folder>] [--no-open] [--lite]
                                                           Start Reins Studio (VS Code engine) + MCP;
                                                           --lite skips the engine (light studio only)
  reins hub [--port 7900] [--host 0.0.0.0] [--rotate-code] [--open]
                                                           Share Reins Socials with your team (rooms,
                                                           chat, decks); members join with the code
  reins stdio                                              MCP over stdio (for AI clients)
  reins 2fa                                                Set up or reset authenticator 2FA
  reins token [--rotate]                                   Show (or rotate) the MCP API token
  reins setup                                              Print setup for Claude, Cursor, VS Code, Codex...
  reins refine "<text>"                                    Refine a request in the terminal
  reins stats                                              Tokens and money saved
  reins scan <file|folder>                                 Safety-scan skills, extensions or any text
  reins map [folder]                                       Compact code map an AI can read instead of files
  reins hook prompt|pretool                                Claude Code hook handlers
`;

function flag(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
}

async function enroll(): Promise<void> {
  const { beginEnrollment, confirmEnrollment } = await import("./security.js");
  const { uri, secret } = beginEnrollment();
  console.log("\nScan this QR code with Google Authenticator, Microsoft Authenticator, Authy or 1Password:\n");
  console.log(await QRCode.toString(uri, { type: "terminal", small: true }));
  console.log(`Or enter this key manually: ${secret}\n`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  for (let i = 0; i < 5; i++) {
    const code = (await rl.question("Enter the 6-digit code from the app: ")).trim();
    if (confirmEnrollment(code)) {
      rl.close();
      console.log("2FA is on. Studio sign-in now requires a code from your authenticator.\n");
      return;
    }
    console.log("That code did not match. Check the phone's clock and try the next code.");
  }
  rl.close();
  throw new Error("2FA setup failed.");
}

function openBrowser(url: string): void {
  const cmd = process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => undefined);
}

async function main(): Promise<void> {
  const cmd = process.argv[2];
  switch (cmd) {
    case "serve": {
      const { twoFactorEnabled } = await import("./security.js");
      if (!twoFactorEnabled()) {
        if (!process.stdin.isTTY) throw new Error("2FA is not set up. Run `reins 2fa` in a terminal first.");
        await enroll();
      }
      const { startHttp } = await import("./http.js");
      const port = Number(flag("port", process.env.REINS_PORT ?? "7777"));
      const dir = resolve(flag("dir", process.cwd())!);
      // The full studio runs on the open-source VS Code engine; --lite keeps only the light studio.
      let engine: { port: number; token: string; dir: string } | null = null;
      let engineState: "off" | "starting" | "ready" | "failed" = process.argv.includes("--lite") ? "off" : "starting";
      const { url } = await startHttp({ port, dir, engine: () => engine, engineState: () => engineState });
      console.log(`Reins: ${url}   (workspace: ${dir})`);
      console.log(`MCP endpoint: ${url}/mcp   (Bearer token: reins token)`);
      if (!process.argv.includes("--lite")) {
        const { startEngine } = await import("./engine.js");
        try {
          engine = await startEngine(dir, (s) => console.log(s), url);
          engineState = "ready";
          console.log(`Reins Studio (VS Code engine): ${url}/code/`);
        } catch (e) {
          engineState = "failed";
          console.error(`Reins Studio engine could not start: ${(e as Error).message}\nThe light studio is still available at ${url}/lite`);
        }
      }
      if (!process.argv.includes("--no-open")) openBrowser(url);
      break;
    }
    case "hub": {
      const { startHub, joinCode } = await import("./hub.js");
      if (process.argv.includes("--rotate-code")) joinCode(true);
      const host = flag("host", "127.0.0.1")!;
      const h = await startHub({ port: Number(flag("port", "7900")), host, open: process.argv.includes("--open") });
      console.log(`Reins Socials hub: ${h.url}`);
      for (const a of h.addresses) console.log(`  on your network: ${a}`);
      if (!h.addresses.length) console.log("  only this computer can join. To let your team in: reins hub --host 0.0.0.0 (or put it behind HTTPS)");
      console.log(process.argv.includes("--open") ? "Anyone who can reach it may join (--open)." : `Join code: ${h.code}   (new code: reins hub --rotate-code)`);
      console.log("In Reins: Socials > Join > Team hub, then paste the address and the code.");
      break;
    }
    case "stdio": {
      const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
      const { createMcpServer } = await import("./mcp.js");
      await createMcpServer().connect(new StdioServerTransport());
      break;
    }
    case "2fa":
      await enroll();
      break;
    case "token": {
      const s = await import("./security.js");
      console.log(process.argv.includes("--rotate") ? s.rotateApiToken() : s.apiToken());
      break;
    }
    case "setup": {
      const { connectConfigs } = await import("./connect.js");
      const { apiToken } = await import("./security.js");
      for (const c of connectConfigs(Number(process.env.REINS_PORT ?? 7777), apiToken())) {
        console.log(`\n## ${c.name}\n${c.where}\n\n${c.snippet}\n${c.note ? `\nNote: ${c.note}\n` : ""}`);
      }
      break;
    }
    case "refine": {
      const { refine } = await import("./refine.js");
      const text = process.argv.slice(3).join(" ");
      if (!text) throw new Error('Usage: reins refine "<text>"');
      const r = refine(text);
      console.log(r.brief);
      console.log(`\nclarity ${r.clarity}/100 · tokens ${r.tokensBefore} → ${r.tokensAfter}`);
      for (const t of r.tips) console.log(`tip: ${t}`);
      break;
    }
    case "scan": {
      const target = process.argv[3];
      if (!target) throw new Error("Usage: reins scan <file|folder>");
      const { readdirSync, readFileSync, statSync } = await import("node:fs");
      const { join, relative } = await import("node:path");
      const { scanFiles } = await import("./scanner.js");
      const files: { path: string; text: string }[] = [];
      const walk = (p: string) => {
        if (statSync(p).isDirectory()) {
          for (const n of readdirSync(p)) if (!n.startsWith(".") && n !== "node_modules" && n !== "dist") walk(join(p, n));
        } else if (/\.(md|txt|json|m?js|cjs|ts|html?|css|svg|py|sh|ps1|ya?ml)$/i.test(p) && statSync(p).size < 2_000_000) {
          files.push({ path: relative(process.cwd(), p) || p, text: readFileSync(p, "utf8") });
        }
      };
      walk(target);
      const r = scanFiles(files);
      for (const f of r.findings) console.log(`${f.severity.toUpperCase().padEnd(6)} ${f.file}:${f.line}  ${f.why}\n       ${f.text}`);
      console.log(`\n${r.verdict === "ok" ? "OK" : r.verdict === "warn" ? "WARN" : "BLOCK"}: ${r.findings.length} finding(s) in ${r.files} file(s)`);
      if (r.verdict === "block") process.exitCode = 1;
      break;
    }
    case "map": {
      const { buildCodeMap } = await import("./codemap.js");
      const m = buildCodeMap(process.cwd(), process.argv[3] ?? "", flag("query") ?? "");
      console.log(m.text);
      console.log(`\n${m.files.length} files · map ${m.tokensMap} tokens instead of ${m.tokensAll}`);
      break;
    }
    case "stats": {
      const { savings } = await import("./stats.js");
      console.log(JSON.stringify(savings(), null, 2));
      break;
    }
    case "hook": {
      const h = await import("./hooks.js");
      try {
        if (process.argv[3] === "prompt") await h.hookPrompt();
        else if (process.argv[3] === "pretool") await h.hookPreTool();
      } catch {
        /* never break the user's session */
      }
      break;
    }
    case "--version":
    case "-v": {
      const { VERSION } = await import("./mcp.js");
      console.log(VERSION);
      break;
    }
    default:
      console.log(HELP);
  }
}

main().catch((e) => {
  console.error(`reins: ${(e as Error).message}`);
  process.exit(1);
});
