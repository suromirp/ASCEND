---
name: coordinator-handover
description: The coordinator of ASCEND hands over every day (or when the chat gets too long) to a fresh coordinator chat, so the history stays short and cheap. Use at the daily handover or when the owner asks for a new coordinator.
---

# Coordinator handover

Why (owner): a long coordinator chat reads its whole history again with every message and gets expensive. A fresh chat keeps that low. Everything the coordinator must know is in the repository, not in his memory.

Never archive: the main chat ASCEND (id in `.claude/coordinator/main-chat.txt`). Not at the handover either.

Fixed agreements (owner, decision `2026-12-03-main-chat-and-referee.md`):
- The owner talks directly with the coordinator about what is built; with the main chat about how it is going.
- Every coordinator has exactly the title "Coördinator ASCEND". Only one is open at any time: after the takeover the main chat archives the previous one.
- Every new coordinator works by decision `2026-12-22-coordinator-works-on.md`: he goes on with NEXT at once, asks no questions he can answer himself with the advice, and does not stop as long as the backlog has open points. Put this in his opening text too.
- The main chat starts the new coordinator, on Opus; a coordinator never starts his own successor.
- At every handover the owner gets a push notification with the name of the new chat.
- Hand over at about 200k context, or when your chat has been summarised and the running round is on main. Do not keep working in a chat that runs on summaries.

The successor needs the repository `suromirp/ascend-admin` (add_repo, clone to `/home/user/ascend-admin`): the handover, `way-of-working.md`, `owner.md` and the cost log are there. Without that access he cannot start: report that to the owner.

## Checklist for a good handover (owner, 22 December)

The successor must be able to go on at once without your chat. Ask for the handover only when everything below is right:

- [ ] **Going on** is at the top of the block Start: do not stop as long as there are open points, decide yourself, do not wait for approval, what the gates are, and that he passes this on to his successor again.
- [ ] **NEXT** is a concrete first action, with the name of the plan in `ascend-admin/plans/`, not only a topic.
- [ ] **What is running**: per builder the session id, branch, assignment, last state and what you still had to do. Helpers inside your chat are finished; they do not go along.
- [ ] **Pull requests and branches**: every open number, what it still lacks, and which branches may go.
- [ ] **What the owner said** since the previous handover, with the date, and separately what you assumed yourself.
- [ ] **Traps** of these days, and what was not checked.
- [ ] Nothing is only in your scratchpad: plans, helper scripts and lists are committed and pushed in `ascend-admin`.
- [ ] Read the block Start as someone who knows nothing: can every line be understood without this chat? `git status` is clean in both repositories.

Before going on, the successor checks main, open pull requests, branches and running sessions against the handover. If something is wrong, what is really there counts; he corrects the handover and reports it to the main chat. Update the block Start in between as well, after every merge and every new agreement: a chat can simply drop away.

## Steps for the leaving coordinator

1. Update the block **Start** of `ascend-admin/coordinator/handover.md`, at most 3 KB, one line per point: state, running builders (title, session id or agent, branch), next step, open questions in one line, the nevers. Remove old states (git history keeps them). Fixed agreements, learned ways of working and lessons are in `ascend-admin/coordinator/way-of-working.md`; add there only what lasts. Commit and push in `ascend-admin`.
2. Do not start your successor yourself (decision `2026-11-20-mixed-builders-and-handover.md`): sessions that start a session are one step deeper in a chain with a limit of 8, and that chain can fill up. Report the handover with `create_trigger` (claude-code-remote) to the main chat "ASCEND": `persistent_session_id` the id in `.claude/coordinator/main-chat.txt`, `run_once_at` one to two minutes ahead, `initiation` own_followup, `name` "Wissel coördinator". In the prompt: the branch and the opening text for your successor, for example "You are the coordinator of ASCEND. Read CLAUDE.md and the block Start of `ascend-admin/coordinator/handover.md` and pick up the work at NEXT. First add suromirp/ascend-admin with add_repo (push). Work on by decision 2026-12-22-coordinator-works-on.md: decide yourself, do not wait for approval, do not stop as long as there are open points, with all gates. Running builders still report to the previous coordinator; look at their state yourself with get_session. New builders report to you (your session id through get_session without an argument)." The chat "ASCEND" starts the new coordinator on Opus (decision `2026-12-22-coordinator-on-opus.md`), pins it and removes your pin.
3. Send the owner a push notification: the handover has been requested from the main chat; the new chat is again called "Coördinator ASCEND".
4. Start no new checks or builders. Messages that still come in after that: point the owner to the new chat; the new coordinator sees the builder through get_session.

Builders you do start yourself: they are one step deeper and start nothing themselves.

## Starting cheaply (owner)

- The successor reads CLAUDE.md and the block Start, nothing else. `way-of-working.md` only when he needs it. `ascend-admin/coordinator/owner.md` and `ascend-admin/docs/backlog.md` he does not read at the start: search with grep for an I-number.
- Every helper assignment ends with: "Answer in at most ten lines; details in a file on your branch." The results of helpers fill the memory fastest.

## When

By length, not by the clock: at about 200k context (`get_session`, `context_usage`) or after three bundles, whichever comes first (owner). A send_later at 04:47 [Europe/Amsterdam] may stay as a safety net; if the chat is still short then, skip the handover and plan the next one. Keep the block Start under 3 KB.
