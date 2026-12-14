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
  reins stdio                                              MCP over stdio (for AI clients)
  reins 2fa                                                Set up or reset authenticator 2FA
  reins token [--rotate]                                   Show (or rotate) the MCP API token
  reins setup                                              Print setup for Claude, Cursor, VS Code, Codex...
  reins refine "<text>"                                    Refine a request in the terminal
  reins stats                                              Tokens and money saved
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
      let engine: { port: number; token: string } | null = null;
      const { url } = await startHttp({ port, dir, engine: () => engine });
      console.log(`Reins: ${url}   (workspace: ${dir})`);
      console.log(`MCP endpoint: ${url}/mcp   (Bearer token: reins token)`);
      if (!process.argv.includes("--lite")) {
        const { startEngine } = await import("./engine.js");
        try {
          engine = await startEngine(dir, (s) => console.log(s));
          console.log(`Reins Studio (VS Code engine): ${url}/code/`);
        } catch (e) {
          console.error(`Reins Studio engine could not start: ${(e as Error).message}\nThe light studio is still available at ${url}/lite`);
        }
      }
      if (!process.argv.includes("--no-open")) openBrowser(url);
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
