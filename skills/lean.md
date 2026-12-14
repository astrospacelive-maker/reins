---
id: lean
title: Lean context: spend tokens on the answer, not on reading
summary: Read the project map first, then only the lines you need. Small diffs, short replies.
triggers: token, tokens, cheap, expensive, cost, limit, budget, large project, big repo, tejash, arzon, tez
---
# Lean context

## Read less
1. **Map first.** Call `code_map` (add `folder` or `query` to narrow it). It lists every function, class and type with its line number.
2. **Then read only the lines you need** with `read_lines` (or your own reader with an offset). One function is usually 20 to 60 lines, not the whole file.
3. **Search before you open.** A search for a name beats opening five files to find it.
4. **Never re-read** a file you just wrote or a part you already have in this conversation.
5. **Skip generated and vendored files**: `dist/`, `build/`, `node_modules/`, lock files, minified files.

## Write less
6. **Edit, don't rewrite.** Change the lines that need changing; never send a whole file back for a small fix.
7. **One change, one place.** No drive-by refactors, renames or formatting in the same edit.
8. **Show `path:line`, not code**, when you tell the user where something is.

## Say less
9. **Answer first**, then only what the user needs to act. No recaps of what you just did step by step.
10. **Ask one precise question** instead of guessing through three attempts.

## Spend smart
11. Hand small, mechanical jobs (summarize a log, classify, translate a string) to a cheaper model when one is available (`ask_cheap_model`).
12. Stop when the goal is met.
