import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import type { WebSocket } from "ws";

const require = createRequire(import.meta.url);
type Pty = typeof import("node-pty");
let pty: Pty | null = null;
try {
  pty = require("node-pty") as Pty;
} catch {
  pty = null;
}

export const terminalsAvailable = () => pty !== null;

/** Default interactive shell per OS: zsh on macOS, $SHELL on Linux, PowerShell on Windows. */
export function defaultShell(): { file: string; args: string[] } {
  if (process.platform === "win32") {
    const pwsh = "C:\\Program Files\\PowerShell\\7\\pwsh.exe";
    return existsSync(pwsh) ? { file: pwsh, args: ["-NoLogo"] } : { file: "powershell.exe", args: ["-NoLogo"] };
  }
  if (process.platform === "darwin") return { file: process.env.SHELL || "/bin/zsh", args: ["-l"] };
  return { file: process.env.SHELL || "/bin/bash", args: ["-l"] };
}

/** Commands Studio can start in a new terminal. Only these fixed strings are ever typed for the user. */
export const AI_CLIS: Record<string, string> = {
  claude: "claude",
  codex: "codex",
  gemini: "gemini",
  aider: "aider",
};

/**
 * Bridges one browser WebSocket to one pseudo-terminal.
 * Client -> server messages: {"t":"in","d":"..."} | {"t":"resize","c":80,"r":24}
 * Server -> client: raw terminal output as text frames.
 */
export function attachTerminal(ws: WebSocket, cwd: string, startCli?: string): void {
  if (!pty) {
    ws.send("\r\nTerminals need the optional node-pty module. Reinstall Reins with build tools available.\r\n");
    ws.close();
    return;
  }
  const sh = defaultShell();
  const env = { ...process.env, TERM_PROGRAM: "reins", COLORTERM: "truecolor" } as Record<string, string>;
  const term = pty.spawn(sh.file, sh.args, { name: "xterm-256color", cols: 100, rows: 28, cwd, env });

  term.onData((d) => {
    if (ws.readyState === ws.OPEN) ws.send(d);
  });
  term.onExit(() => {
    if (ws.readyState === ws.OPEN) ws.close();
  });

  if (startCli && AI_CLIS[startCli]) {
    setTimeout(() => term.write(`${AI_CLIS[startCli]}\r`), 600);
  }

  ws.on("message", (raw) => {
    let msg: { t?: string; d?: unknown; c?: unknown; r?: unknown };
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.t === "in" && typeof msg.d === "string" && msg.d.length < 100_000) term.write(msg.d);
    else if (msg.t === "resize") {
      const c = Number(msg.c), r = Number(msg.r);
      if (Number.isInteger(c) && Number.isInteger(r) && c > 1 && c < 1000 && r > 1 && r < 500) term.resize(c, r);
    }
  });
  ws.on("close", () => {
    try {
      term.kill();
    } catch {
      /* already gone */
    }
  });
}
