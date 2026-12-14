import { chmodSync, existsSync, statSync } from "node:fs";
import { HANDOFF_PROMPT, writeHandoff } from "./handoff.js";
import { delimiter, join } from "node:path";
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

/**
 * macOS and Linux: node-pty starts shells through a small "spawn-helper" program. npm can unpack it
 * without the execute bit, and then every terminal fails with "posix_spawnp failed". Restore it once.
 */
function fixSpawnHelper(): void {
  if (process.platform === "win32" || !pty) return;
  try {
    const root = join(require.resolve("node-pty/package.json"), "..");
    for (const dir of [`prebuilds/${process.platform}-${process.arch}`, "build/Release", "build/Debug"]) {
      const helper = join(root, dir, "spawn-helper");
      if (existsSync(helper) && (statSync(helper).mode & 0o111) !== 0o111) chmodSync(helper, 0o755);
    }
  } catch {
    /* read-only install: the spawn error below explains it */
  }
}
fixSpawnHelper();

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
// On Windows, PowerShell often refuses npm's .ps1 shims (execution policy); the .cmd shims always run.
const WIN = process.platform === "win32";
const cmdShim = (c: string) => (WIN ? `${c}.cmd` : c);
export const AI_CLIS: Record<string, string> = {
  claude: "claude",
  codex: "codex",
  gemini: "gemini",
  aider: "aider",
};
/** What is typed to start each CLI: npm-installed ones use their .cmd shim on Windows. */
const CLI_LAUNCH: Record<string, string> = { claude: cmdShim("claude"), codex: cmdShim("codex"), gemini: cmdShim("gemini"), aider: "aider" };

/** Official install commands, typed into a terminal only when the user presses Install. */
export const CLI_INSTALL: Record<string, string> = {
  claude: `${cmdShim("npm")} install -g @anthropic-ai/claude-code`,
  codex: `${cmdShim("npm")} install -g @openai/codex`,
  gemini: `${cmdShim("npm")} install -g @google/gemini-cli`,
  aider: "python -m pip install aider-install; aider-install",
};

/** True when a command can be found on PATH (with PATHEXT on Windows). */
export function onPath(cmd: string): boolean {
  const exts = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.PS1").split(";").concat([".ps1"]) : [""];
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    for (const e of exts) {
      try {
        if (statSync(join(dir, cmd + e.toLowerCase())).isFile()) return true;
      } catch {
        /* not here */
      }
    }
  }
  return false;
}

export function cliStatus(): Record<string, { installed: boolean; install: string }> {
  // REINS_CLAUDE_BIN (tests, custom builds) counts as an installed Claude Code.
  return Object.fromEntries(Object.keys(AI_CLIS).map((c) => [c, { installed: onPath(AI_CLIS[c]) || (c === "claude" && !!process.env.REINS_CLAUDE_BIN), install: CLI_INSTALL[c] }]));
}

/**
 * Bridges one browser WebSocket to one pseudo-terminal.
 * Client -> server messages: {"t":"in","d":"..."} | {"t":"resize","c":80,"r":24}
 * Server -> client: raw terminal output as text frames.
 */
export function attachTerminal(ws: WebSocket, cwd: string, startCli?: string, handoff = false): void {
  if (!pty) {
    ws.send("\r\nTerminals need the optional node-pty module. Reinstall Reins with build tools available.\r\n");
    ws.close();
    return;
  }
  const sh = defaultShell();
  const env = { ...process.env, TERM_PROGRAM: "reins", COLORTERM: "truecolor" } as Record<string, string>;
  let term: ReturnType<Pty["spawn"]>;
  try {
    term = pty.spawn(sh.file, sh.args, { name: "xterm-256color", cols: 100, rows: 28, cwd, env });
  } catch (e) {
    // Never let a terminal take Reins down: report it in the terminal and stop.
    if (ws.readyState === ws.OPEN) {
      ws.send(`\r\nThe terminal could not start (${(e as Error).message}). Shell: ${sh.file}\r\n`);
      ws.close();
    }
    return;
  }

  term.onData((d) => {
    if (ws.readyState === ws.OPEN) ws.send(d);
  });
  term.onExit(() => {
    if (ws.readyState === ws.OPEN) ws.close();
  });

  if (startCli && AI_CLIS[startCli]) {
    // "Continue in Codex": the CLI starts with the shared handoff instead of exploring the project again.
    const prompt = handoff && startCli !== "aider" ? ` "${HANDOFF_PROMPT}"` : "";
    if (handoff) writeHandoff(cwd);
    setTimeout(() => term.write(`${CLI_LAUNCH[startCli]}${prompt}\r`), 600);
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
