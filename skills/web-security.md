---
id: web-security
title: Website security check
summary: Review a site or web app for the common, high-impact vulnerabilities.
triggers: security, xavfsiz, xavfsizlik, secure, vulnerability, zaiflik, hack, xss, csrf, sql injection, auth, login, password, parol, ssl, https, headers, pentest, безопасн, уязвим
---
# Website security check

Only test systems the user owns or is authorized to test.

## Checklist (highest impact first)
1. **Secrets**: no API keys, tokens, or passwords in the repo, client bundle, or logs.
2. **Auth**: passwords hashed (bcrypt/argon2), sessions expire, logout invalidates, rate limit on login.
3. **Access control**: every endpoint checks the user may touch *that* record (no IDOR).
4. **Injection**: parameterized SQL; no string-built queries; no `eval` of input; safe shell calls.
5. **XSS**: output encoded by default; no unsanitized `innerHTML`/`dangerouslySetInnerHTML`.
6. **CSRF**: SameSite cookies or tokens on state-changing requests.
7. **Transport**: HTTPS only, HSTS, secure + HttpOnly cookies.
8. **Headers**: Content-Security-Policy, X-Content-Type-Options, frame-ancestors / X-Frame-Options, Referrer-Policy.
9. **Uploads**: type and size checked, stored outside web root, never executed.
10. **Dependencies**: `npm audit` / `pip-audit`; update known-vulnerable packages.
11. **Errors**: no stack traces or internals shown to users.
12. **CORS**: no `*` with credentials.

## Report format
For each finding: severity (critical/high/medium/low), location (`file:line` or URL),
what an attacker could do, and the concrete fix. Findings without evidence are marked "unverified".
