---
name: build-round
description: The fixed building moment of ASCEND (Monday, Wednesday and Friday at 19:43, started by itself in the session Bouwmoment ASCEND) - building the Inbox of the backlog independently in one round. Also to be used when the owner says "bouwmoment".
---

# Building moment

The coordinator works on without waiting for a building moment (decision `2026-12-22-coordinator-works-on.md`). The steps below on grouping, building and closing still hold; the fixed days and the maximum of three tracks do not, and work goes to main through a pull request.

Between the building moments nobody builds what the owner reports, with two exceptions. At once, in between: something that is broken now (the app does not work, wrong numbers in your training, data that can be lost) and small fixes that the coordinator does in a few minutes without a helper (a text, a line, a number). Everything else goes
into `## Inbox` at the top of `ascend-admin/docs/backlog.md`, with the date and the owner's words in short and the next number `[I-<n>]` (the highest is at the top of the Inbox; raise it along). A second remark about the same thing
joins the first point. That way it is built once, with all wishes in it.

1. Read `ascend-admin/docs/backlog.md` (Inbox first), `ascend-admin/background/maintenance/2026-11-06-costs-for-monday.md` and the skill `division-of-work`. The backlog has three groups: **Must** and **Wish** in the Inbox (what is broken and what the owner asked for; you build Must first) and **Maybe later** in Later (findings by helpers). You build Later only when it fits in the same files. The version is finished when Must and Wish are empty. First close the expired points: a point in Later marked Niet nu or Mag that is still open three weeks (21 days) after its date goes away with one line why in the commit message (`Backlog: I-<n> expired: <reason>`). In doubt whether a builder needs it: leave it. A point of the owner never closes through age. A collecting point you split into separate points with their own code, or close; a lesson goes here or into `ascend-admin/coordinator/way-of-working.md`, not into the list.
2. Group the Inbox by topic (work brief) and build that first. Then the next open round from "Roster for the building moments" in the backlog: up to three tracks at once, each a helper in its own worktree (`isolation: worktree`, in the background), only tracks with different work briefs and never two in Forge. Merge them one after the other and run `npx tsc -p tsconfig.app.json --noEmit` on every trial merge before Lookout begins (two branches that are each green can break together without a conflict). Then run the full checks once and go to main in one go. A track that does not get finished is there again next time, with what has been done. Mind the weekly limit of the subscription: if a helper or the session says the limit is near, finish only what is running.
3. Independently: the owner does not start the building moment and answers no questions. With every choice take the advice,
   and put every choice in the message at the end. A point where you really cannot do without the owner (a goal that would
   change, something that contradicts their words) you do not build: it stays in the Inbox with your question, and that
   question is at the top of the message.
4. Build per topic: small yourself, larger with one helper per topic by the assignment template. Targeted tests
   during the work, the full set once before main.
5. Once to main with everything of this round, one push notification. After the squash run `npm run backlog:update` and commit the
   backlog in ascend-admin: that puts every point with `Done: I-<n>` under Recently live. The rest stays, with the reason. Before every start first
   `git log origin/main --grep "I-<n>"`; if it is there, the point has been built.
6. If the Inbox is empty: build nothing, only one line "Bouwmoment: Inbox leeg". A cost line per helper in `ascend-admin/costs/log.md`. A short message to the owner: what is live, what stayed, what
   they must do (open the app twice, an APK).
