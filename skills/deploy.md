---
id: deploy
title: Deploy and publish
summary: Shipping code to GitHub, servers, or hosting without leaking secrets.
triggers: deploy, github, git, push, publish, host, hosting, server, docker, vercel, netlify, domain, domen, ci, release, chiqar, joyla, деплой, сервер
---
# Deploy and publish

- Before the first commit: `.gitignore` covers `.env`, keys, `node_modules`, build output.
- Scan staged files for secrets before pushing (`git diff --cached`).
- Public repos are public forever: caches and forks keep copies.
- README: what it is, install, run, configure, license.
- Pin versions; build in CI the same way as locally.
- After deploy: open the live URL and check one real request.
