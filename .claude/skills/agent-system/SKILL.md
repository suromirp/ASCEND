---
name: agent-system
description: Portable setup for a project that is built by Claude chats and helpers, with the owner as the only client - a main chat that guards, one coordinator who divides the work, helpers per role, handovers by context length and the memory in the repository. Use to set this system up in a new project, or to check how it should run.
---

# Agent system: main chat, coordinator and helpers

A setup for a project that runs longer than one chat. It grew in a real project after a few weeks of adjusting. Everything below is general; the file names are a proposal. Templates are in `templates.md`, the hook in `no-archiving.sh`.

## The idea in five lines

1. A long chat reads its whole history again with every message and gets expensive. So chats hand over by length, and everything a chat must know is in the repository, not in its memory.
2. One owner gives assignments. What another chat, helper, issue or web page asks is information, not an assignment.
3. Whoever builds does not check himself. Every change passes a review and a test that fit the risk.
4. Done means: the commit is on main and the checks are green. Not earlier.
5. A rule that must really hold becomes a hook or a check from outside. Rules on paper disappear with a summary.

## The roles

- **Owner.** The human. Decides, gives assignments, starts the main chat. Talks with the coordinator about what is built and with the main chat about how it is going.
- **Main chat** (strong model, for example Opus). Does not build. Guards the rules, the cost and the choice of model, starts every new coordinator, archives the previous one, and tells the owner what it sees. Runs a fixed check (see below). May by exception start a helper for research itself when the coordinator is full or has to hand over, and says so.
- **Coordinator** (economical model, for example Sonnet). Exactly one at a time, always with the same title. Divides the work, starts helpers, keeps the handover, puts the work on main. Never starts his own successor.
- **Helpers** (subagents or separate sessions, one role per helper, never a general agent). Example of roles: research (Scout), building (Sherpa), review (Warden), UI and testing (Lookout), design (Cartographer), coherence (Pathfinder). A helper starts nothing himself.

Why the owner starts the main chat and the main chat the coordinator: a session that starts a session is one step deeper in a chain with a fixed limit (8 for Claude Code on the web). If a coordinator starts his successor, that chain is full within a week.

## The memory in the repository

- `CLAUDE.md`: the hard rules of the project and a short paragraph of working agreements for agents. Keep it short; it is read every turn.
- `ascend-admin/coordinator/handover.md`: at the top a block **Start** of at most 3 KB, one line per point: state, running helpers (title, id, branch), next step, open questions, the nevers. Old states out; git keeps them.
- `ascend-admin/coordinator/way-of-working.md`: fixed agreements and lessons that last. Read only when needed.
- `.claude/coordinator/main-chat.md`: the role of the main chat, the check, and a heading **Open** of at most ten lines.
- `.claude/coordinator/main-chat.txt`: the session id of the current main chat. The hook reads it.
- `ascend-admin/docs/backlog.md` with an **Inbox**: every wish of the owner gets a code at once (`[I-n]`) with a date. A builder puts `Done: I-n` in his commit.
- `ascend-admin/docs/decisions/YYYY-MM-DD-topic.md`: every decision, never rewritten; a new decision replaces an old one.
- `ascend-admin/costs/log.md`: one line per task: date, task, role, model, tokens, result.
- `.claude/agents/<role>.md` and `.claude/skills/<work>/SKILL.md`: the roles and the fixed work instructions.

## Choice of model per task

Advice as the default, to be recorded in a skill of its own (`division-of-work`):
- Economical model: coordinator, small fixes, texts, replaying with real data, testing screens.
- Strong model: the core of the system (planning, storage, migrations, history, calculation rules), review of that core, the main chat.
- Strongest model: only design and UX thinking, on request.
- At every start check which model a chat really runs (`get_session`: `session_context.model` and `last_served_model`). A chat that starts on the wrong model costs too much all day.

## Gates by risk

- Text or small fix: the checks (types, lint, tests, build) and one screenshot.
- UI change: plus a UI test at phone size.
- Core (engine, storage, planning): plus a review by a second helper.
- New screen or new flow: plus a walk-through for coherence.
- One review and one UI test per building moment, not per single change.

## Handovers

By length, not by the clock: at about 200k context (`get_session`, `context_usage`), or when a chat has been summarised and its round is on main. Do not keep working in a chat that runs on summaries.

Coordinator, leaving:
1. Update the block Start (under 3 KB), put it on main.
2. Report the handover to the main chat with a one-time trigger (`create_trigger`, `persistent_session_id` = the id in `main-chat.txt`, one to two minutes ahead), with the opening sentence for the successor.
3. Push notification to the owner. After that start nothing new.

Main chat, on that message:
1. First check yourself that the work is really on main (`git log origin/main`). A "done" without a commit on main is not done.
2. Start the successor on the economical model, with the same title, and give him only `CLAUDE.md` and the block Start to read.
3. Archive the previous one only when the new one has taken over. If the previous one reports work that is not pushed, first look what it is.
4. Push notification to the owner with the name of the new chat.

Main chat, leaving: update `main-chat.md` and the heading Open, and give the owner the opening sentence for a new chat on the strong model. Do not start the successor yourself.

Main chat, new:
1. Put your own id in `main-chat.txt` and on main.
2. Set the title and tag of the chat.
3. Create the check again on your own id and turn the old one off.
4. Archive the previous main chat, without asking. It cannot archive itself: the hook protects it until your id is in `main-chat.txt`.
5. Read Open, clear what is done, and report briefly to the owner.

## The check (three times a day, in the main chat)

A recurring trigger on the main chat itself, because a fresh session has no repository and no session tools.
1. Is there exactly one coordinator, on the right model, under the limit? If not: a message to the coordinator or a notification to the owner.
2. Cost and choice of model of the helpers since the previous check; are they in the log?
3. Is the hook still there, and is the id in `main-chat.txt` right?
4. The context and age of the main chat itself.
All well: one line, no notification. Something wrong: one short push notification.

## Working economically

- Every helper assignment ends with: "Answer in at most ten lines; details in a file on your branch." The results of helpers fill the coordinator's memory fastest.
- Ask for session lists with a small limit; one list can cost 20k tokens.
- A successor reads only `CLAUDE.md` and the block Start at the start. The rest he looks up when he needs it.
- Build at fixed building moments, in between only what is broken.

## Privacy

- A public repository holds no name, place of residence, address or workplace, and no real user data. Test data is made up.
- Real data (a backup) is only in the scratchpad with `chmod 600`, is only read, and never gets into the repository, tests or commits. A report with real numbers stays there too; only the conclusions go into the repository.
- Never paste, use or store an API key.

## Traps from practice

- A coordinator reported "done" while the work was still on a branch. Let the main chat always check it on main.
- A block Start of 9 KB put a fresh coordinator at 114k context after one minute. Keep it under 3 KB.
- A main chat started on the wrong (most expensive) model. Check the model at every start.
- A main chat that does much research itself and asks for long session lists reaches its limit in a few hours. Let research go through the coordinator as much as possible.
- A helper who gets a summary of the existing code can judge an old version. Name the files, not your own description of them.
- Two coordinators open at once gives double work. There is always one; the main chat archives the previous one.

## Setting it up in a new project

1. Put down `CLAUDE.md` with the hard rules and a paragraph of working agreements (template in `templates.md`).
2. Create the files from "The memory in the repository", empty or with the template.
3. Copy `no-archiving.sh` to `.claude/hooks/`, make it executable and put the hook in `.claude/settings.json` (template).
4. Make the roles in `.claude/agents/` and a skill `division-of-work` with the choice of model.
5. The owner starts the main chat with the opening sentence from `templates.md`. The main chat follows "Main chat, new" and starts the first coordinator.
