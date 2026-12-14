import { join } from "node:path";
import { PKG_ROOT } from "./skills.js";

export interface ClientConfig {
  id: string;
  name: string;
  where: string;
  snippet: string;
  note?: string;
}

/** Ready-to-paste setup for each AI client. Stdio needs no token; HTTP uses the Bearer token. */
export function connectConfigs(port: number, token: string): ClientConfig[] {
  const cli = join(PKG_ROOT, "dist", "cli.js").replace(/\\/g, "/");
  const stdioJson = (key = "mcpServers") =>
    JSON.stringify({ [key]: { reins: { command: "node", args: [cli, "stdio"] } } }, null, 2);
  const httpUrl = `http://127.0.0.1:${port}/mcp`;

  return [
    {
      id: "claude-code",
      name: "Claude Code (terminal, VS Code, JetBrains)",
      where: "Run once in a terminal",
      snippet: `claude mcp add reins --scope user -- node "${cli}" stdio`,
    },
    {
      id: "claude-code-hooks",
      name: "Claude Code hooks (auto-refine + enforcement)",
      where: "~/.claude/settings.json → merge into \"hooks\"",
      snippet: JSON.stringify(
        {
          hooks: {
            UserPromptSubmit: [{ hooks: [{ type: "command", command: `node "${cli}" hook prompt` }] }],
            PreToolUse: [{ matcher: "Write|Edit|MultiEdit|Bash|NotebookEdit", hooks: [{ type: "command", command: `node "${cli}" hook pretool` }] }],
          },
        },
        null,
        2,
      ),
      note: "Every prompt you type gets a structured brief attached. Edits and commands are checked against the active Reins task and refused while it is locked.",
    },
    { id: "claude-desktop", name: "Claude Desktop", where: "claude_desktop_config.json (Settings → Developer → Edit config)", snippet: stdioJson() },
    { id: "cursor", name: "Cursor", where: "~/.cursor/mcp.json", snippet: stdioJson() },
    {
      id: "vscode",
      name: "VS Code (GitHub Copilot agent mode)",
      where: ".vscode/mcp.json",
      snippet: JSON.stringify({ servers: { reins: { type: "stdio", command: "node", args: [cli, "stdio"] } } }, null, 2),
    },
    {
      id: "codex",
      name: "OpenAI Codex CLI",
      where: "~/.codex/config.toml",
      snippet: `[mcp_servers.reins]\ncommand = "node"\nargs = ["${cli}", "stdio"]`,
    },
    { id: "gemini", name: "Gemini CLI", where: "~/.gemini/settings.json", snippet: stdioJson() },
    { id: "windsurf", name: "Windsurf", where: "~/.codeium/windsurf/mcp_config.json", snippet: stdioJson() },
    {
      id: "http",
      name: "Any client over HTTP (local)",
      where: "Streamable HTTP endpoint",
      snippet: `URL:    ${httpUrl}\nHeader: Authorization: Bearer ${token}`,
      note: "Keep this token secret. Rotate it in Settings if it leaks.",
    },
    {
      id: "chatgpt",
      name: "ChatGPT (web/desktop)",
      where: "Settings → Connectors → Developer mode",
      snippet: `ChatGPT only reaches public HTTPS servers, not 127.0.0.1.\nExpose the endpoint through a tunnel you control, e.g.\n  cloudflared tunnel --url ${httpUrl.replace("/mcp", "")}\nand add <tunnel-url>/mcp as a connector.`,
      note: "Experimental and off by default: a tunnel makes Reins reachable from the internet, and ChatGPT connectors may not send the Bearer header Reins requires.",
    },
  ];
}
