# Security policy

Reins starts terminals and edits files on your computer, so security reports get priority.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting:
**Security → Report a vulnerability** on this repository. Include steps to reproduce,
the affected version (`reins --version`) and your OS.

You can expect a first answer within 7 days. Fixes for confirmed issues are released as soon as they
are ready, and reporters are credited unless they ask otherwise.

## Threat model

In scope:
- another website in your browser trying to reach the local server (cross-site requests, DNS rebinding, clickjacking);
- other users or processes on the network (the server must stay unreachable from them);
- reading or writing files outside the opened workspace;
- signing in to Studio without the authenticator code, or reusing a code;
- calling the MCP endpoint without the token.

Out of scope:
- someone who already runs code as your user account (they can read `~/.reins` like any other file you own);
- exposing Reins to the internet yourself (for example through a tunnel) without extra protection;
- the AI tools you choose to run inside the terminal.

## Hardening already in place

- Bound to `127.0.0.1`; `Host` and `Origin` must be local.
- TOTP 2FA for Studio with replay protection and lockout; HttpOnly, SameSite=Strict sessions.
- 256-bit Bearer token for MCP over HTTP, constant-time comparison, rotatable (`reins token --rotate`).
- Workspace jail for file access, including symlink checks.
- Strict Content-Security-Policy and security headers; body size limits; no prompt text stored.
- CodeQL, `npm audit` and Dependabot on this repository.
