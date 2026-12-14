// Stand-in for `claude -p --input-format stream-json --output-format stream-json`.
// Speaks the same event protocol and asks the --permission-prompt-tool before a tool runs,
// so the Reins chat can be tested end to end without an Anthropic account.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const argv = process.argv.slice(2);
const arg = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
const cfg = JSON.parse(readFileSync(arg("--mcp-config"), "utf8")).mcpServers.reins_chat;
const session = arg("--resume") ?? "6f1d2c3b-0000-4000-8000-00000000c1a0";
const out = (ev) => process.stdout.write(JSON.stringify({ session_id: session, ...ev }) + "\n");

let mcp;
async function approve(tool_name, input) {
  if (!mcp) {
    mcp = new Client({ name: "fake-claude", version: "0" });
    await mcp.connect(new StreamableHTTPClientTransport(new URL(cfg.url), { requestInit: { headers: cfg.headers } }));
  }
  const r = await mcp.callTool({ name: "approve", arguments: { tool_name, input, tool_use_id: "t" } });
  return JSON.parse(r.content[0].text);
}

out({ type: "system", subtype: "init", cwd: process.cwd(), model: arg("--model") ? `claude-${arg("--model")}-5-5` : "claude-opus-5-5", effort: arg("--effort"), permissionMode: arg("--permission-mode"), tools: ["Read", "Bash", "Edit"] });
let n = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const content = JSON.parse(line).message.content;
  const text = Array.isArray(content) ? content.filter((c) => c.type === "text").map((c) => c.text).join("\n") : content;
  const pics = Array.isArray(content) ? content.filter((c) => c.type === "image" && c.source?.type === "base64" && c.source.data) : [];
  if (pics.length) {
    out({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: `I can see ${pics.length} image(s): ${pics.map((p) => p.source.media_type).join(", ")}.` }] } });
    out({ type: "result", subtype: "success", is_error: false, result: "ok", total_cost_usd: 0.001, duration_ms: 900, usage: { input_tokens: 1500, output_tokens: 20 } });
    continue;
  }
  const id = (k) => `toolu_${++n}_${k}`;
  out({ type: "assistant", message: { role: "assistant", content: [{ type: "thinking", thinking: "Plan the change." }] } });
  if (/summary/i.test(text)) {
    const md = "Loyihani ko'rib chiqdim. Qisqa xulosa:\n\n## Bu nima\n**Reins**: sun'iy intellekt bilan ishlashni tartibga soluvchi lokal dastur, versiyasi 0.1.0. Repo: `astrospacelive-maker/reins`, MIT.\n\n## Asosiy qismlar\n| Qism | Joyi | Vazifasi |\n|---|---|---|\n| CLI | `src/cli.ts` | `reins serve`, `stdio`, `2fa` buyruqlari |\n| MCP server | `src/mcp.ts` | `refine_prompt`, `get_skill`, `start_task` |\n| Nazoratchi | `src/supervisor.ts` | AI chetga chiqsa yo'naltiradi, 3 xatodan keyin bloklaydi |\n\n### Keyingi qadamlar\n1. Testlarni ishga tushirish\n2. README'ni yangilash\n   - skrinshotlar\n\n```bash\nnpm test\n```\n\n> Eslatma: `.env` faylini commit qilmang.";
    out({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: md }] } });
    out({ type: "result", subtype: "success", is_error: false, result: md, total_cost_usd: 0.004, duration_ms: 2100, usage: { input_tokens: 900, output_tokens: 300 } });
    continue;
  }
  if (/limit/i.test(text)) {
    out({ type: "result", subtype: "success", is_error: true, result: "Claude AI usage limit reached|" + Math.floor(Date.now() / 1000 + 3600), total_cost_usd: 0 });
    continue;
  }
  if (/login/i.test(text)) {
    out({ type: "result", subtype: "success", is_error: true, result: "Invalid API key · Please run /login", total_cost_usd: 0 });
    continue;
  }
  const r1 = id("read");
  out({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "I'll look at the **project** first." }, { type: "tool_use", id: r1, name: "Read", input: { file_path: "README.md" } }] } });
  const d1 = await approve("Read", { file_path: "README.md" });
  out({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: r1, content: d1.behavior === "allow" ? "# my-app\nA demo." : d1.message, is_error: d1.behavior !== "allow" } ] } });
  const b1 = id("bash");
  const cmd = /delete/i.test(text) ? "rm -rf /" : "npm test";
  out({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: b1, name: "Bash", input: { command: cmd, description: "Run the tests" } }] } });
  const d2 = await approve("Bash", { command: cmd, description: "Run the tests" });
  out({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: b1, content: d2.behavior === "allow" ? "pass 12\nfail 0" : d2.message, is_error: d2.behavior !== "allow" }] } });
  out({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: d2.behavior === "allow" ? "All 12 tests pass.\n\n- `README.md` read\n- tests run" : `Stopped: ${d2.message}` }] } });
  out({ type: "result", subtype: "success", is_error: false, result: "done", total_cost_usd: 0.0123, num_turns: 3, duration_ms: 4200, usage: { input_tokens: 1800, output_tokens: 240 } });
}
process.exit(0);
