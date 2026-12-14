<p align="center">
  <img src="assets/brand/app-icon.png" width="112" alt="Reins logo" />
</p>

<h1 align="center">Reins</h1>

<p align="center">
  <b>Keep AI assistants on task, efficient and honest.</b><br/>
  A local MCP server and a VS Code–style studio that turns messy requests into clear briefs,
  gives the AI the right skills, supervises what it does, and shows what you saved.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#connect-your-ai">Connect your AI</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#security">Security</a> ·
  <a href="#ozbekcha">O'zbekcha</a>
</p>

![Reins Studio, dark](docs/screenshots/studio-dark.png)

## Why

People use AI every day, but most requests are long, vague and conversational. The model guesses,
does things nobody asked for, loops on failed steps, and burns tokens. Reins sits between you and any AI:

| Problem | What Reins does |
| --- | --- |
| The AI misreads what you want | **Prompt Studio** turns your words (any language) into a brief: goal, must, must-not, output, open questions, language |
| The AI does extra, unrequested work | Every brief carries strict working rules; the **core skill** forbids extras |
| The AI does not know the domain's checklist | **Skill libraries** for code, video, web security, UI design, writing, data, deploy, research, images, plus your own |
| The AI drifts, loops or touches what it should not | The **supervisor** checks each action against your goal and scope: ok, redirect or strike |
| The AI ignores corrections | **Three strikes lock it**: tools are refused until it restates your goal faithfully |
| Unknown clients call your tools | **Proof-of-agent check**: a reverse CAPTCHA a model passes in seconds and a person cannot type in time |
| You cannot see the value | **Savings**: measured prompt compression plus estimated waste avoided, in tokens and dollars |

## Reins Studio

A full workspace in the browser, served from your own computer:

- **Editor**: Monaco, the editor inside VS Code: syntax highlighting for 60+ languages, minimap, multi-cursor, sticky scroll, find/replace.
- **Real terminals**: your own shell (zsh on macOS, PowerShell on Windows, bash on Linux). One click starts **Claude Code**, **Codex CLI** or **Gemini CLI**.
- **Composer**: write to the AI in your own words, press `Ctrl/Cmd Enter` to refine, `Ctrl/Cmd Shift Enter` to send the brief to the terminal.
- **Explorer, search, quick open (`Ctrl/Cmd P`), command palette (`Ctrl/Cmd Shift P`)**, tabs, save (`Ctrl/Cmd S`).
- **Supervisor, Skills, Savings and Connect** panels.
- iOS-inspired, minimal design with light and dark themes. Sign-in with an **authenticator app (2FA)**.

![Prompt Studio, light](docs/screenshots/prompt-studio-light.png)

## Install

Requirements: **Node.js 22.5 or newer** on macOS, Windows or Linux.

```bash
git clone https://github.com/astrospacelive-maker/reins.git
cd reins
npm install
npm run build
npm link            # makes the `reins` command available everywhere
```

Start the studio in any project folder:

```bash
cd ~/my-project
reins serve
```

The first start shows a QR code. Scan it with Google Authenticator, Microsoft Authenticator, Authy or 1Password,
type the 6-digit code, and Studio opens at `http://127.0.0.1:7777`.

<details>
<summary>All commands</summary>

```text
reins serve [--port 7777] [--dir <folder>] [--no-open]   Start Studio + MCP over HTTP
reins stdio                                              MCP over stdio (for AI clients)
reins 2fa                                                Set up or reset authenticator 2FA
reins token [--rotate]                                   Show (or rotate) the MCP API token
reins setup                                              Print setup for every AI client
reins refine "<text>"                                    Refine a request in the terminal
reins stats                                              Tokens and money saved
reins hook prompt|pretool                                Claude Code hook handlers
```
</details>

## Connect your AI

`reins setup` prints ready-to-paste settings with the right paths for your machine. Studio shows the same under **Connect AI**.

| Client | How |
| --- | --- |
| Claude Code | `claude mcp add reins --scope user -- node /path/to/reins/dist/cli.js stdio` |
| Claude Desktop, Cursor, Gemini CLI, Windsurf | add `{"mcpServers":{"reins":{"command":"node","args":["/path/to/reins/dist/cli.js","stdio"]}}}` to the client's MCP config |
| VS Code (Copilot agent mode) | `.vscode/mcp.json` with `{"servers":{"reins":{"type":"stdio","command":"node","args":[".../dist/cli.js","stdio"]}}}` |
| Codex CLI | `[mcp_servers.reins]` in `~/.codex/config.toml` |
| Any HTTP client | `http://127.0.0.1:7777/mcp` with header `Authorization: Bearer <reins token>` |
| ChatGPT | ChatGPT only reaches public HTTPS servers. Expose `/mcp` through a tunnel you control. **Experimental**: ChatGPT connectors may not send a custom Bearer header. |

### Claude Code hooks: automatic briefs and real enforcement

With the hooks from `reins setup` in `~/.claude/settings.json`:

- every prompt longer than a few words gets a Reins brief attached (`UserPromptSubmit`);
- every edit and shell command is checked against the active task (`PreToolUse`): out-of-scope files, forbidden commands and loops are **denied before they run**;
- while a task is locked, every tool except Reins' own `acknowledge_correction` is denied.

Create the task in Studio (**Supervisor → New task**) or let the AI call `start_task`.

## How it works

### MCP tools

| Tool | Purpose |
| --- | --- |
| `refine_prompt` | Raw request → structured brief, clarity score, tips. Runs locally; costs no tokens |
| `list_skills`, `get_skill` | Skill libraries (also exposed as `reins://skills/<id>` resources) |
| `verify_agent_start`, `verify_agent_submit` | Proof-of-agent: 20 small text tasks, 90 s, 90 % correct |
| `start_task` | Goal, plan, allowed paths, forbidden actions, step budget |
| `checkpoint` | Judge the next action: `ok`, `redirect`, `strike`, `locked` |
| `acknowledge_correction` | Unlock by restating the user's goal faithfully (on probation afterwards) |
| `finish_task` | Close with a summary |
| `savings_report` | Measured and estimated savings |

### Supervisor rules

A checkpoint is a **strike** when the action uses something you forbade, touches files outside the allowed paths,
repeats the same action a fourth time, or drifts from the goal twice in a row. A first drift, a third repetition
or going over the step budget is a **redirect** with an instruction. Three strikes **lock** the task. Locked means
every Reins tool (and, with hooks, every Claude Code tool) is refused until `acknowledge_correction` restates the goal.
The AI then stays on probation: the next strike locks again.

"Punishing" a model is not possible; refusing its tools is. That is what Reins does.

### Savings, honestly

- **Measured**: prompt tokens removed by `refine_prompt` (before minus after, never negative).
- **Estimated**: each stopped off-track action × `REINS_AVOIDED_PER_BLOCK` tokens (default 1 500).
- Money = tokens × `REINS_PRICE_PER_MTOK` (default $3 per million).
- Counts use the o200k tokenizer; Claude, Gemini and others tokenize slightly differently.
- A brief can be *longer* than a short prompt: structure costs a few tokens and saves the expensive wrong turns. Studio shows this as "added for structure", not as a saving.
- Converting text to 0s and 1s would multiply tokens, not save them; Reins compresses by removing filler and structuring instead.

### Skills

Built-in: `core`, `code`, `video`, `web-security`, `ui-design`, `writing`, `data`, `deploy`, `research`, `image`.
Add your own in Studio (**Skills → +**) or as Markdown files in `~/.reins/skills/`:

```markdown
---
id: my-skill
title: What it is for
summary: One line
triggers: words, that, select, it
---
# Checklist
- step one
```

## Security

Reins runs a terminal and edits files, so it is locked down by default:

- listens on **127.0.0.1 only**; `Host` and `Origin` must be local (blocks DNS rebinding and cross-site requests);
- Studio sign-in needs a **TOTP code** (RFC 6238) from an authenticator app; codes cannot be reused; 5 wrong codes lock sign-in for 5 minutes; sessions are HttpOnly, SameSite=Strict cookies that expire after 12 hours;
- the MCP endpoint needs a random 256-bit **Bearer token**, compared in constant time;
- file access is confined to the workspace folder; `..`, absolute paths and symlinks that leave it are refused, and so is Reins' own folder;
- strict **Content-Security-Policy**, `X-Frame-Options: DENY`, `nosniff`, `no-referrer`, request size limits;
- secrets live in `~/.reins/secrets.json` with owner-only permissions; **prompt text is never stored**, only counts;
- CI runs the test suite on macOS, Windows and Linux, plus CodeQL and `npm audit`.

Report vulnerabilities privately: see [SECURITY.md](SECURITY.md).

## Limits

- The prompt refiner is rule-based (English, Uzbek, Russian). It structures and trims; it does not rewrite meaning.
- Drift detection uses word overlap with your goal. Short commands are not judged for drift, only for scope, forbidden words and loops.
- The proof-of-agent check filters casual manual use; a script written for this exact challenge could pass it.
- Studio is not a full VS Code: there is no extension marketplace, debugger or Git panel yet. Use the terminal for Git.

## Development

```bash
npm install
npm run build
npm test         # builds, then runs the end-to-end suite
```

Brand: [docs/BRAND.md](docs/BRAND.md). Logo and palette art were generated with Higgsfield.

## O'zbekcha

**Reins** sun'iy intellektni (Claude, ChatGPT, Codex, Gemini...) to'g'ri ishlatishga yordam beradi:

- **Prompt Studio**: o'zingiz gapirgandek yozasiz, Reins uni AI adashmaydigan aniq topshiriqqa aylantiradi: maqsad, nima shart, nima mumkin emas, natija, ochiq savollar.
- **Skill kutubxonalari**: video, kod, sayt xavfsizligi, dizayn, matn, ma'lumotlar, deploy va boshqa yo'nalishlar uchun tayyor qo'llanmalar. O'zingiznikini ham qo'shasiz.
- **Nazoratchi (Supervisor)**: AI har bir qadamini maqsadingiz bilan solishtiradi. Chetga chiqsa yo'naltiradi, uch marta quloqsizlik qilsa bloklaydi va maqsadni to'g'ri qayta aytmaguncha asboblarini bermaydi.
- **AI ekanini tasdiqlash**: odamlar "men robot emasman" testidan o'tgandek, ulangan klient o'zi AI ekanini tasdiqlaydi.
- **Tejash hisoboti**: qancha token va pul tejaganingiz, o'lchangan va taxminiy qismlari alohida ko'rsatiladi.
- **Reins Studio**: VS Code'ga o'xshash muharrir, haqiqiy terminallar (Claude Code, Codex, Gemini CLI bir tugmada), iOS uslubidagi oq va qora mavzu.
- **Xavfsizlik**: faqat shu kompyuterda ishlaydi, kirish authenticator ilovasidagi 2FA kodi bilan, fayllarga kirish loyiha papkasi bilan cheklangan.

O'rnatish: Node.js 22.5+ kerak. Keyin `git clone`, `npm install`, `npm run build`, `npm link` va loyiha papkasida `reins serve`. Birinchi ishga tushirishda QR-kodni telefoningizdagi authenticator ilovasi bilan skanerlang. macOS, Windows va Linux'da ishlaydi.

## License

[MIT](LICENSE)
