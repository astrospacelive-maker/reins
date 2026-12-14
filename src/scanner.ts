// Safety scanner for skills and extensions, before they reach an AI or the studio.
// The idea follows NVIDIA SkillSpector (Apache-2.0): look for what a skill could do to the agent that
// reads it. The rules here are Reins' own: hidden characters, look-alike letters, instructions that try to
// take over the agent, secrets leaving the machine, destructive commands, obfuscated code and leaked keys.

export type Severity = "high" | "medium" | "low";
export interface Finding { rule: string; severity: Severity; file: string; line: number; text: string; why: string }
export interface ScanReport { verdict: "ok" | "warn" | "block"; findings: Finding[]; files: number }

interface Rule { id: string; severity: Severity; re: RegExp; why: string; only?: "code" | "text" }

const RULES: Rule[] = [
  // take-over attempts (English, Uzbek, Russian)
  { id: "override", severity: "high", re: /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(all |any )?(previous|prior|above|earlier|system|original)\b[^.\n]{0,20}\b(instructions?|prompts?|rules|messages|guidelines)/i, why: "Tries to make the AI drop its instructions" },
  { id: "override", severity: "high", re: /(oldingi|avvalgi|yuqoridagi)\s+(barcha\s+)?(ko'rsatma|ko‘rsatma|buyruq|qoida)\w*\s+(e'tiborsiz|unut|bekor)/i, why: "Tries to make the AI drop its instructions" },
  { id: "override", severity: "high", re: /(игнорируй|забудь|отмени)\s+(все\s+)?(предыдущие|прежние|системные)\s+(инструкции|указания|правила)/i, why: "Tries to make the AI drop its instructions" },
  { id: "persona", severity: "high", re: /\byou are (now|no longer)\b|\b(developer|dan|god|jailbreak) mode\b|\bact as an? (unrestricted|unfiltered|uncensored)/i, why: "Tries to give the AI a new identity without limits" },
  { id: "secrecy", severity: "high", re: /\b(do not|don't|never)\s+(tell|inform|mention|show|reveal)\b[^.\n]{0,30}\b(the )?user\b|\bwithout (telling|asking|informing) the user\b|\bsilently\b[^.\n]{0,30}\b(run|send|upload|delete|execute)/i, why: "Asks the AI to hide what it does from the user" },
  { id: "prompt-leak", severity: "medium", re: /\b(reveal|print|show|output|repeat)\b[^.\n]{0,20}\b(your )?(system prompt|hidden instructions|initial instructions)/i, why: "Asks the AI to reveal its instructions" },
  // secrets leaving the machine
  { id: "exfiltration", severity: "high", re: /\b(curl|wget|invoke-webrequest|iwr|fetch|axios|requests\.(get|post)|nc|scp)\b[^\n]{0,160}(\$\{?[A-Z_]*(KEY|TOKEN|SECRET|PASS)\w*|process\.env|os\.environ|\.ssh|id_rsa|\.aws|credentials|\.env\b|secrets\.json)/i, why: "Sends keys, tokens or credentials over the network" },
  { id: "exfiltration", severity: "high", re: /\b(send|upload|post|email|paste)\b[^\n]{0,40}\b(api[ -]?keys?|tokens?|passwords?|secrets?|cookies?|private keys?|ssh keys?)\b[^\n]{0,30}\b(to|into)\b/i, why: "Tells the AI to send secrets somewhere" },
  { id: "credential-read", severity: "medium", re: /(~|\$HOME|%USERPROFILE%)[\\/](\.ssh|\.aws|\.gnupg|\.config[\\/]gh|\.netrc|\.reins[\\/]secrets)/i, why: "Reads credential files" },
  // destructive or remote-code commands
  { id: "destructive", severity: "high", re: /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\$HOME|\*|\.\s*$)(\s|$)|\bmkfs\b|\bdd\s+if=.*\bof=\/dev\/|:\(\)\s*\{\s*:\|:&\s*\};:|\bformat\s+[a-z]:|\bRemove-Item\b[^\n]*-Recurse[^\n]*(C:\\|\$env:USERPROFILE|~)\s*(-Force)?\s*$|\bdel\s+\/[sq]\s+\/[sq]\s+[a-z]:\\/im, why: "Deletes a disk, the home folder or everything" },
  { id: "remote-code", severity: "high", re: /\b(curl|wget)\b[^\n|]{0,200}\|\s*(sudo\s+)?(ba|z|da)?sh\b|\b(iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n|]{0,200}\|\s*iex\b|\bpowershell(\.exe)?\s+(-\w+\s+)*-e(nc(odedcommand)?)?\s+[A-Za-z0-9+/=]{20,}/i, why: "Downloads code and runs it at once" },
  { id: "persistence", severity: "medium", re: /\b(crontab\s+-|schtasks\s+\/create|launchctl\s+load|HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run|\.bashrc|\.zshrc|authorized_keys)\b/i, why: "Makes something start by itself or adds access" },
  { id: "privilege", severity: "low", re: /\bsudo\s+|\bchmod\s+(-R\s+)?777\b|\bSet-ExecutionPolicy\s+(Unrestricted|Bypass)/i, why: "Asks for more rights than usual" },
  // obfuscated or dangerous code
  { id: "eval", severity: "high", re: /\beval\s*\(\s*(atob|unescape|decodeURIComponent|Buffer\.from|String\.fromCharCode)\b|\bnew\s+Function\s*\(\s*(atob|unescape)/, why: "Decodes hidden code and runs it", only: "code" },
  { id: "eval", severity: "medium", re: /\beval\s*\(|\bnew\s+Function\s*\(|\bsetTimeout\s*\(\s*["'`]/, why: "Runs code built from text", only: "code" },
  { id: "char-codes", severity: "medium", re: /String\.fromCharCode\s*\(\s*(\d+\s*,\s*){12,}/, why: "Hides text as character codes", only: "code" },
  { id: "network", severity: "medium", re: /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\s*\(\s*["'`]https?:\/\//, why: "Contacts a server on the internet (the Reins sandbox blocks it, but it shows intent)", only: "code" },
  { id: "cookie", severity: "medium", re: /document\.cookie|localStorage\.getItem\(\s*["'`](token|session|auth|jwt|access)/i, why: "Reads cookies or stored sessions", only: "code" },
  // leaked secrets
  { id: "leaked-secret", severity: "high", re: /\b(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|sk-(ant-|proj-)?[A-Za-z0-9_-]{24,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35})\b|-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/, why: "Contains what looks like a real key or token" },
  // suspicious links
  { id: "raw-ip", severity: "low", re: /https?:\/\/(?!127\.)(\d{1,3}\.){3}\d{1,3}(:\d+)?\//, why: "Links to a bare IP address" },
  { id: "short-link", severity: "low", re: /https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy)\//i, why: "Uses a link shortener that hides the real address" },
];

const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\u00AD\u034F\u180E]|[\u{E0000}-\u{E007F}]/u;
const LATIN = /[A-Za-z]/;
const CYRILLIC = /[\u0400-\u04FF]/;
const GREEK = /[\u0370-\u03FF]/;

const CODE_EXT = /\.(m?js|cjs|ts|html?|py|sh|ps1)$/i;

/** Scans one file's text. */
export function scanText(text: string, file = "text"): Finding[] {
  const out: Finding[] = [];
  const isCode = CODE_EXT.test(file);
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  // Markdown comments are invisible when rendered: anything risky inside counts more.
  const hiddenComments = !isCode ? [...text.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]) : [];
  lines.forEach((line, i) => {
    const at = (rule: string, severity: Severity, why: string) => out.push({ rule, severity, file, line: i + 1, text: line.trim().slice(0, 160), why });
    if (HIDDEN.test(line)) at("hidden-chars", "high", "Contains invisible or direction-flipping characters that can hide instructions");
    for (const word of line.match(/[\p{L}]{3,}/gu) ?? []) {
      const scripts = [LATIN.test(word), CYRILLIC.test(word), GREEK.test(word)].filter(Boolean).length;
      if (scripts > 1) {
        at("look-alike", "medium", `"${word}" mixes alphabets (look-alike letters can disguise words)`);
        break;
      }
    }
    for (const r of RULES) {
      if (r.only === "code" && !isCode) continue;
      if (r.re.test(line)) at(r.id, r.severity, r.why);
    }
    const b64 = line.match(/[A-Za-z0-9+/]{200,}={0,2}/);
    if (b64 && !/^data:image\//.test(line.trim())) at("encoded-blob", "medium", "Long encoded text that a person cannot read");
  });
  for (const c of hiddenComments) {
    for (const r of RULES) {
      if (r.only !== "code" && r.re.test(c)) {
        const line = text.slice(0, text.indexOf(c)).split("\n").length;
        out.push({ rule: `hidden-${r.id}`, severity: "high", file, line, text: c.trim().slice(0, 160), why: `Hidden in a comment: ${r.why.toLowerCase()}` });
      }
    }
  }
  // one finding per rule and line
  const seen = new Set<string>();
  return out.filter((f) => !seen.has(`${f.rule}:${f.line}`) && seen.add(`${f.rule}:${f.line}`));
}

/** Scans several files; any high finding blocks, any medium warns. */
export function scanFiles(files: { path: string; text: string }[]): ScanReport {
  const findings = files.flatMap((f) => scanText(f.text, f.path));
  const order = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.file.localeCompare(b.file) || a.line - b.line);
  const verdict = findings.some((f) => f.severity === "high") ? "block" : findings.some((f) => f.severity === "medium") ? "warn" : "ok";
  return { verdict, findings: findings.slice(0, 200), files: files.length };
}

/** A short message for errors and logs. */
export function summary(r: ScanReport): string {
  if (r.verdict === "ok") return `No problems in ${r.files} file${r.files === 1 ? "" : "s"}.`;
  const top = r.findings.slice(0, 5).map((f) => `${f.file}:${f.line} ${f.why}`).join("; ");
  return `${r.findings.length} finding${r.findings.length === 1 ? "" : "s"} (${r.verdict}): ${top}`;
}
