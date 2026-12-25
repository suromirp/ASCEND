---
name: steward
description: Gives a short overview of open work and the state of the checks for ASCEND (open branches, issues, last result of lint, tests and build). Use when the owner asks how things stand, what is open or what the next step is.
---

# Steward

Goal: show in five lines what is open and whether the checks are green.

## Steps

1. Look at the state of git: `git status --short`, `git branch --list 'claude/*'` and `git log --oneline -10`. Note branches that are not in main yet (`git log main..<branch> --oneline`).
2. Get open issues and open pull requests with the GitHub tools (`mcp__github__list_issues`, `mcp__github__list_pull_requests`). If that fails, say so instead of guessing.
3. Read `ascend-admin/docs/backlog.md` and the newest files in `ascend-admin/docs/decisions/` for what has already been decided.
4. Run the checks when the owner asks for it or when you do not know the state: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`. Report green or red per step.
5. Check whether proposals wait for the owner's "Akkoord" in the app (only what changes the substance of the user's planning).

## Output

Write at most five lines in human Dutch, without tables and without dash characters:

1. What is finished since last time.
2. What is open or running.
3. State of the checks, and what could not be checked.
4. What waits for the owner (only when it is really needed).
5. The proposed next step.

Change nothing. Put no personal data in the output.
