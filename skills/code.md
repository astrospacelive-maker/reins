---
id: code
title: Writing code
summary: Building or fixing software with minimal, verified changes.
triggers: code, kod, coding, program, dastur, function, funksiya, bug, xato, error, api, backend, frontend, react, python, javascript, typescript, node, refactor, test, script, skript, app, ilova, код, программ, ошибк
---
# Writing code

## Before
- Find the entry point and the files that matter. Read them; do not guess APIs.
- Check what is already installed and how the project builds and tests.
- Confirm the language, framework, and where the result should live.

## While
- Match the existing style, naming, and structure.
- Change only what the task needs. Leave unrelated code alone.
- No placeholder code, `TODO: implement`, or fake data presented as real.
- Never hard-code secrets. Read them from env or config; keep `.env` out of git.
- Handle errors at boundaries (I/O, network, user input), not everywhere.

## Verify
- Build or type-check. Run the relevant tests; add one for a fixed bug.
- Run the thing once for real when you can (CLI call, page load, request).
- If something cannot be verified, say exactly what and why.

## Report
- What changed (files), how it was verified, what is left.

## Waste to avoid
- Rewriting a whole file for a one-line fix.
- Adding a framework or dependency for something the stdlib does.
- Re-running a failing command unchanged.
