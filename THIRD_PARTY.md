# Credits and third-party software

## Ideas we learned from

Reins' code is its own. No source code was copied from the projects below. We read them, learned from their
ideas and rebuilt those ideas in TypeScript, with Reins' rules on safety and on measuring honestly. Thank you to
their authors.

| Project | License | What it taught us | Where it lives in Reins |
| --- | --- | --- | --- |
| [NVIDIA/SkillSpector](https://github.com/NVIDIA/SkillSpector) | Apache-2.0 | Check AI skills and extensions for prompt injection, hidden text, data theft and dangerous code before they are used | `src/scanner.ts`, `reins scan`, the `scan_content` tool, scans when skills and extensions are added |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | MIT | Spend fewer tokens on context: a map of symbols instead of whole files, and reading only the lines needed | `src/codemap.ts`, `reins map`, the `code_map` and `read_lines` tools, `skills/lean.md` |
| [Panniantong/Agent-Reach](https://github.com/Panniantong/Agent-Reach) | MIT | Let agents read the web and search it | `src/web.ts`, the `web_read` and `web_search` tools (Reins adds the local-network block, redirect checks and untrusted-content fencing) |
| [tashfeenahmed/freellmapi](https://github.com/tashfeenahmed/freellmapi) | see the repository | Send simple jobs to free OpenAI-compatible providers, one after another when one is rate limited | `src/router.ts`, the `ask_cheap_model` tool, Settings > Free models |
| [lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar) | see the repository | A style library for videos made in code. Reviewed; not built into Reins | none |

## Software Reins uses

| Software | License | Use |
| --- | --- | --- |
| [VSCodium](https://github.com/VSCodium/vscodium) (VS Code, open source) | MIT | Reins Studio's full editor. It is downloaded on first start, its checksum is checked, and it is branded locally |
| [Monaco Editor](https://github.com/microsoft/monaco-editor) | MIT | Editor in the light studio |
| [xterm.js](https://github.com/xtermjs/xterm.js) and addons | MIT | Terminals |
| [node-pty](https://github.com/microsoft/node-pty) | MIT | Real shells |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | MIT | MCP server |
| [ws](https://github.com/websockets/ws) | MIT | WebSockets |
| [zod](https://github.com/colinhacks/zod) | MIT | Input checks |
| [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) | MIT | Token counts |
| [node-qrcode](https://github.com/soldair/node-qrcode) | MIT | 2FA QR code |

Open VSX ([open-vsx.org](https://open-vsx.org)) is where extensions are installed from inside Reins Studio. Each
extension keeps its own license.
