---
name: main-chat-handover
description: The main chat ASCEND (referee) hands over to a fresh main chat that the owner starts, so the chat stays short and cheap. Use at about 200k context, after a week, or when the owner asks for it.
---

# Handover of the main chat

When: at about 200k context (get_session without an argument, context_usage), after a week, or at the owner's request.

The role file `coordinator/referee.md` is in the private repository `suromirp/ascend-admin`: attach it (add_repo, push) and clone it to `/home/user/ascend-admin`.

## Leaving main chat

1. Update `ascend-admin/coordinator/referee.md` if something lasting was learned, and put what is open (at most ten lines) under a heading `## Open` in that file. Commit and push in `ascend-admin`.
2. Do not start the successor yourself: a session that starts a session goes one step down the chain (limit 8). Give the owner this opening sentence to paste into a new chat on the repository, with Opus:
   "Je bent de hoofdchat ASCEND. Koppel eerst suromirp/ascend-admin met add_repo (push). Lees CLAUDE.md en ascend-admin/coordinator/referee.md, voer de stappen voor de nieuwe hoofdchat uit de skill main-chat-handover uit."
3. Do not archive yourself: the hook blocks it as long as your id is in `main-chat.txt`. The new main chat archives you (step 4 below).

## New main chat

1. Put your own id (get_session without an argument) in `.claude/coordinator/main-chat.txt` and squash to main.
2. Name the chat "ASCEND" (set_session_title) and set the tag ascend:root.
3. The check runs in the main chat itself (a fresh session has no repository and no remote tools). Create it again with create_trigger, persistent_session_id = your own id, the same assignment and cron as the current one (get_trigger, id under `## Open` or in list_triggers), and turn the old one off with update_trigger enabled=false.
4. Archive the previous main chat (id under `## Open`) with archive_session, right after steps 1 to 3, without asking: the owner wants that (7 December). If it fails, say why.
5. Read `## Open` in `ascend-admin/coordinator/referee.md`, remove it once it has been picked up (commit and push there), and tell the owner briefly that you are here and that the previous one is archived. The owner pins you in the sidebar.
