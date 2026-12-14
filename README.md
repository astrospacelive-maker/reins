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
| A skill, extension or web page hides instructions for the AI | The **safety scanner** checks them for take-over attempts, hidden text, data theft and dangerous code |
| The AI reads whole files and wastes context | **Code map** and **read_lines**: a list of symbols with line numbers, then only the lines it needs |
| Simple jobs cost as much as hard ones | **Free models**: summaries, rewrites and commit messages go to a free provider you set up |
| You cannot see the value | **Savings**: measured prompt compression plus estimated waste avoided, in tokens and dollars |

## Reins Studio

A full workspace in the browser, served from your own computer:

- **AI chat** like the Claude Code panel: Claude Code runs headless and its answers, file reads, edits and commands appear as a readable timeline (tables, lists and code are formatted). Every tool call passes the supervisor first, then asks you: **Allow**, **Always allow**, **Deny**. Modes **Ask**, **Auto** (edits allowed) and **Plan**.
- **Model picker**: Opus, Fable, Sonnet and Haiku with their versions, or any model ID, plus effort from low to max.
- **Screenshots in the chat**: paste or drop images; the AI sees them.
- **History**: every conversation is kept on this computer; open an old one and continue it.
- **Menus like VS Code**: File, Edit, Selection, View, Go, Run, Terminal, Help, the gear menu, and the same shortcuts.
- **New file** asks which folder and what kind of file (40 types with templates), like VS Code; rename and delete in place.
- **Terminal hidden until you need it**: open it from the top bar or the Terminal menu.
- **Editor**: Monaco, the editor inside VS Code: syntax highlighting for 60+ languages, minimap, multi-cursor, sticky scroll, find/replace.
- **Real terminals**: your own shell (zsh on macOS, PowerShell on Windows, bash on Linux). One click starts **Claude Code**, **Codex CLI** or **Gemini CLI**.
- **Composer**: write to the AI in your own words, press `Ctrl/Cmd Enter` to refine, `Ctrl/Cmd Shift Enter` to send the brief to the terminal.
- **Explorer, search, quick open (`Ctrl/Cmd P`), command palette (`Ctrl/Cmd Shift P`)**, tabs, save (`Ctrl/Cmd S`).
- **Supervisor, Skills, Savings and Connect** panels.
- **Profile** in the top-right corner: photo, name, role, headline, skills and links, kept only on this computer.
- **Settings** page with search: account, appearance, editor, terminal, AI and models, network, privacy, about.
- **Internet speed** in the status bar (download, upload, delay), checked about once a minute; a fuller test is one click in Settings.
- Calm, minimal design with light and dark themes that are easy on the eyes. Sign-in with an **authenticator app (2FA)**.

With `reins serve` (no `--lite`), Reins also downloads the open-source VS Code engine (VSCodium), checks its checksum
and opens it at `/code/` with the **Reins extension built in**: assistant panel, supervisor, skills, savings in the
status bar, a guided tour and the Reins Glass themes. Extensions install from Open VSX. Its title bar has the
**Reins bar**: internet speed, the **Socials** button (with new messages counted) and your **profile** menu. Socials,
your profile and Reins settings open in a glass sheet over the editor, so you never leave VS Code. Webviews (the assistant, Markdown preview,
the tour) are served by Reins itself on a separate origin with no Reins session, not from a Microsoft CDN.

![Reins bar in the VS Code studio](docs/screenshots/studio-bar.png)

| AI chat (dark) | AI chat (light) |
| --- | --- |
| ![AI chat, dark](docs/screenshots/chat-dark.png) | ![AI chat, light](docs/screenshots/chat-light.png) |
| **New file** | **Free models** |
| ![New file dialog](docs/screenshots/new-file.png) | ![Free models settings](docs/screenshots/free-models.png) |
| **Profile** | **Settings and internet speed** |
| ![Profile](docs/screenshots/profile.png) | ![Settings](docs/screenshots/settings.png) |

![Prompt Studio, light](docs/screenshots/prompt-studio-light.png)

## Reins Socials

A place for founders, developers, marketers and investors, inside Reins (the **Reins Socials** button at the top):

- **First-run intro**: hello in 16 languages, your name, your role (founder, developer with its kind, marketer,
  investor) and the look. Founders and developers land in the studio; marketers and investors in Socials.
- **Feed** with votes and threaded replies, **spaces** with live chat (General, Show your startup, Dev help,
  Marketing, Investors, News), **direct messages**, follow and unfollow, people search, notifications.
- **Startups**: stage, industry, what you are raising, who you are looking for. Developers and marketers can
  **ask to join**; founders post updates about them.
- **Leaderboard** at the top of Home: the startups with the most **boosts** (one per person, never your own);
  places 1, 2 and 3 stand on a podium, 4 to 10 follow.
- **Startup pages**: open a startup to see its dashboard. The founder fills it in: logo, website and other links,
  up to six key numbers, and the story (about, problem, solution, market, business model, traction). Founders can
  also send an **invite code** that lets new people into the hub without its join code.
- **Team rooms** (closed, founders create them): chat, meetings, and **shared code**. Developers propose a change,
  others review it line by line, and someone other than the author merges it. Files come from your project and
  can be applied back to it. Marketers see the room's chat only; investors are never added to rooms.
- **Calendar**: meetings (private, with invites or a room) and public events, with RSVPs.
- **Pitch decks**: founders share a PDF with every investor on the hub or only the ones they pick, and see who
  opened it. Investors see only decks shared with them and can say **I'm interested** (it opens a conversation).

All rules are enforced on the server. Start on your own computer, then let your team in:

```bash
reins hub --host 0.0.0.0        # prints the address and a join code; data stays in ~/.reins/social.db
```

Each person joins from **Socials > Join a team hub** with that address and code. For a hub on the internet put it
behind HTTPS (plain http is only accepted on your own network). The key that signs you in stays in Reins on your
computer, never in the browser.

| Home | Code review in a team room |
| --- | --- |
| ![Reins Socials](docs/screenshots/socials-home.png) | ![Code review](docs/screenshots/socials-review.png) |

## Install

Requirements: **Node.js 22.5 or newer** on macOS, Windows or Linux.

```bash
git clone https://github.com/astrospacelive-maker/reins.git
cd reins
npm install
npm run build
npm link            # makes the `reins` command available everywhere
```

**Windows PowerShell:** if it says *"running scripts is disabled on this system"*, use `npm.cmd` and `reins.cmd`
(for example `npm.cmd run build`, `reins.cmd serve`), or allow local scripts once for your user:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. Command Prompt (cmd) needs neither.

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
            [--lite]                                     Light studio only, no VS Code engine
reins stdio                                              MCP over stdio (for AI clients)
reins 2fa                                                Set up or reset authenticator 2FA
reins token [--rotate]                                   Show (or rotate) the MCP API token
reins setup                                              Print setup for every AI client
reins refine "<text>"                                    Refine a request in the terminal
reins stats                                              Tokens and money saved
reins hub [--port 7900] [--host 0.0.0.0]                 Share Reins Socials with your team (join code)
reins hook prompt|pretool                                Claude Code hook handlers
reins scan <file|folder>                                 Safety-scan skills, extensions or any text (exit 1 if blocked)
reins map [folder] [--query <words>]                     Print the code map the AI sees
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
| `code_map` | Files with their functions, classes and headings and line numbers, a fraction of the tokens of reading them |
| `read_lines` | Read up to 400 lines of one file, inside the workspace |
| `web_read` | A public page or GitHub README as plain text, safety-scanned and fenced as untrusted content |
| `web_search` | Up to 10 results (Brave Search API with a key, otherwise DuckDuckGo) |
| `ask_cheap_model` | Hand a simple job to a free model you set up; refused if the prompt contains a key |
| `scan_content` | Safety-scan a skill, extension file or any text |
| `get_handoff`, `save_handoff` | The shared project memory every AI reads first and leaves notes in |

### Safety scanner

Skills, extensions and web pages are text that the AI reads, so they can carry instructions meant to take it over.
The scanner looks for: attempts to override the AI's instructions (English, Uzbek, Russian), invisible characters
and look-alike letters, instructions hidden in comments, sending files or keys out, reading credentials,
destructive commands, downloading and running code, persistence, `eval` and character-code tricks, leaked keys,
raw IP addresses and short links. Verdicts: **block** (not installed, not saved, not served to the AI),
**warn** or **ok**. You see the findings in the skill editor and on the extension page.

### Lean context

`code_map` gives the AI a list of what is where (14 languages plus Markdown, CSS, SQL and shell) so it opens only
what matters, and `read_lines` reads just the lines it needs. On Reins' own `src` folder the map is 1,982 tokens
instead of 42,694. The `lean` skill teaches the AI to work this way.

### Web reading, safely

`web_read` never reaches this computer or your local network: every address a name resolves to is checked, the
connection goes to the checked address, and every redirect is checked again. Size, time and content type are
limited. Hidden page elements are dropped, the text is scanned, and it reaches the AI fenced as
*information, never instructions*, with a warning on top when the scanner found something.

### One memory for every AI: handoff

If you use Claude and Codex (or Gemini) on the same project, the second one should not have to read the whole
project again. Reins keeps one shared memory per project in `.reins/HANDOFF.md`: the current goal, what you asked,
files changed and read, commands run, the last answer, notes the AIs left for each other, and a map of the project.
The folder ignores itself in Git, and keys are masked.

- The Claude chat updates it after every answer, and at once when Claude's usage limit is reached.
- The limit card offers **Continue in Codex** and **Continue in Gemini**: the CLI starts in a terminal with
  "Read .reins/HANDOFF.md first".
- AIs connected to Reins over MCP call `get_handoff` when they start and `save_handoff` before they stop
  (run `reins setup` once to connect Codex and Gemini).

### Free models

**Settings > Free models**: add Groq, Cerebras, Google Gemini, OpenRouter (free models), Ollama on this computer, or
any OpenAI-compatible address. They are tried from the top; one that answers "rate limited" rests and the next one
is used. Keys are stored in `~/.reins/providers.json` (owner-only) and the browser only ever sees `sk-…1234`.
Provider addresses must be https, except on this computer.

**When Claude's usage limit is reached**, the chat asks: *continue with the free model Groq?* with
**Allow**, **Always allow** and **Wait for Claude**. Nothing is sent before you answer. The free model gets the
conversation (text only) and answers your unanswered message and the next ones; it cannot open or change files,
and messages that contain a key are not sent. When the limit resets the chat goes back to Claude by itself, or
press **Back to Claude**. Settings > Free models can switch automatically instead of asking.

### Supervisor rules

A checkpoint is a **strike** when the action uses something you forbade, touches files outside the allowed paths,
repeats the same action a fourth time, or drifts from the goal twice in a row. A first drift, a third repetition
or going over the step budget is a **redirect** with an instruction. Three strikes **lock** the task. Locked means
every Reins tool (and, with hooks, every Claude Code tool) is refused until `acknowledge_correction` restates the goal.
The AI then stays on probation: the next strike locks again.

"Punishing" a model is not possible; refusing its tools is. That is what Reins does.

### Savings, honestly

- **Measured**: prompt tokens removed by `refine_prompt` (before minus after, never negative).
- **Estimated**: each stopped off-track action × `REINS_AVOIDED_PER_BLOCK` tokens (default 1 500), plus tokens a code map or a partial read saved over reading whole files, plus tokens a free model handled instead of the main one.
- Money = tokens × `REINS_PRICE_PER_MTOK` (default $3 per million).
- Counts use the o200k tokenizer; Claude, Gemini and others tokenize slightly differently.
- A brief can be *longer* than a short prompt: structure costs a few tokens and saves the expensive wrong turns. Studio shows this as "added for structure", not as a saving.
- Converting text to 0s and 1s would multiply tokens, not save them; Reins compresses by removing filler and structuring instead.

### Skills

Built-in: `core`, `code`, `lean`, `video`, `web-security`, `ui-design`, `writing`, `data`, `deploy`, `research`, `image` and more; search them in Studio.
Every skill is safety-scanned; a skill the scanner blocks is never given to the AI.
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
- secrets live in `~/.reins/secrets.json` with owner-only permissions; **prompt text is never stored** in the stats, only counts;
- chat history stays in `~/.reins/chats/` (owner-only); pasted images in `~/.reins/uploads/`;
- the AI chat asks before every tool that can change something, after the supervisor has checked it;
- skills, extensions and web pages are **safety-scanned**; web reading cannot reach this computer or the local network;
- provider keys for free models stay on this computer and are never sent to the browser;
- CI runs the test suite on macOS, Windows and Linux, plus CodeQL and `npm audit`.

Report vulnerabilities privately: see [SECURITY.md](SECURITY.md).

## Limits

- The prompt refiner is rule-based (English, Uzbek, Russian). It structures and trims; it does not rewrite meaning.
- Drift detection uses word overlap with your goal. Short commands are not judged for drift, only for scope, forbidden words and loops.
- The proof-of-agent check filters casual manual use; a script written for this exact challenge could pass it.
- The light studio (`--lite`) has no debugger or Git panel; the full studio (VS Code engine) has both.
- The safety scanner uses patterns; it catches common attacks, not every possible one. Read what you install.
- DuckDuckGo sometimes asks automated readers for a human check; Reins does not get around it. Add a free Brave Search API key for reliable search.
- If the VS Code engine does not start, `reins serve` prints the engine's last output and the light studio keeps working at `/lite`.

## Development

```bash
npm install
npm run build
npm test         # builds, then runs the end-to-end suite
```

Brand: [docs/BRAND.md](docs/BRAND.md). Logo and palette art were generated with Higgsfield.

Credits for the projects whose ideas Reins learned from, and the software it uses: [THIRD_PARTY.md](THIRD_PARTY.md).

## O'zbekcha

**Reins** sun'iy intellektni (Claude, ChatGPT, Codex, Gemini...) to'g'ri ishlatishga yordam beradi:

- **Prompt Studio**: o'zingiz gapirgandek yozasiz, Reins uni AI adashmaydigan aniq topshiriqqa aylantiradi: maqsad, nima shart, nima mumkin emas, natija, ochiq savollar.
- **Skill kutubxonalari**: video, kod, sayt xavfsizligi, dizayn, matn, ma'lumotlar, deploy va boshqa yo'nalishlar uchun tayyor qo'llanmalar. O'zingiznikini ham qo'shasiz.
- **Nazoratchi (Supervisor)**: AI har bir qadamini maqsadingiz bilan solishtiradi. Chetga chiqsa yo'naltiradi, uch marta quloqsizlik qilsa bloklaydi va maqsadni to'g'ri qayta aytmaguncha asboblarini bermaydi.
- **AI ekanini tasdiqlash**: odamlar "men robot emasman" testidan o'tgandek, ulangan klient o'zi AI ekanini tasdiqlaydi.
- **Tejash hisoboti**: qancha token va pul tejaganingiz, o'lchangan va taxminiy qismlari alohida ko'rsatiladi.
- **Reins Studio**: VS Code'ga o'xshash muharrir, menyular va tugmalar, haqiqiy terminallar (kerak bo'lganda tepadan ochiladi), ko'zni charchatmaydigan oq va qora mavzu.
- **AI chat**: Claude Code paneliga o'xshash. Javoblar, jadvallar va kod tushunarli ko'rinadi; AI har bir amaldan oldin ruxsat so'raydi; model va versiyani tanlaysiz; skrinshot tashlaysiz; eski suhbatlar tarixda saqlanadi.
- **To'liq VS Code rejimi** (`reins serve`): tepadagi panelda internet tezligi, **Socials** tugmasi (yangi xabarlar soni bilan) va **profil** menyusi. Socials, profil va Reins sozlamalari muharrir ustida shisha oynada ochiladi, VS Code'dan chiqmaysiz.
- **Yangi fayl**: VS Code'dagidek qaysi papkaga va qanday turdagi fayl (40 tur) ekanini so'raydi.
- **Xavfsizlik skaneri**: skill, kengaytma va veb-sahifalarda AI'ni boshqarib olishga urinish, yashirin matn, ma'lumot o'g'irlash yoki xavfli kod bo'lsa, ularni to'xtatadi.
- **Kod xaritasi**: AI butun faylni o'qish o'rniga qayerda nima borligini ko'radi va faqat kerakli qatorlarni o'qiydi, shuning uchun tokenlar ancha kam ketadi.
- **Veb o'qish**: AI ochiq sahifalarni xavfsiz o'qiydi; sizning kompyuteringiz va lokal tarmoqqa kira olmaydi.
- **Umumiy xotira (handoff)**: Claude, Codex va Gemini bitta loyihada ishlasa, biri to'xtagan joydan ikkinchisi davom etadi. Loyihani qaytadan o'qimaydi; hammasi `.reins/HANDOFF.md` da.
- **Claude limiti tugasa**: chat "bepul modelda davom etaymi?" deb so'raydi (Ruxsat / Doim ruxsat / Claude'ni kutish). Limit tiklanganda o'zi Claude'ga qaytadi.
- **Bepul modellar**: oddiy ishlar (qisqartirish, qayta yozish, commit xabari) Groq, Gemini, OpenRouter yoki Ollama kabi bepul modellarga yuboriladi.
- **Xavfsizlik**: faqat shu kompyuterda ishlaydi, kirish authenticator ilovasidagi 2FA kodi bilan, fayllarga kirish loyiha papkasi bilan cheklangan.

O'rnatish: Node.js 22.5+ kerak. Keyin `git clone`, `npm install`, `npm run build`, `npm link` va loyiha papkasida `reins serve`. Windows PowerShell "running scripts is disabled" desa: `npm.cmd` va `reins.cmd` ishlating yoki bir marta `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` buyrug'ini bering. Birinchi ishga tushirishda QR-kodni telefoningizdagi authenticator ilovasi bilan skanerlang. macOS, Windows va Linux'da ishlaydi.

## License

[MIT](LICENSE)
