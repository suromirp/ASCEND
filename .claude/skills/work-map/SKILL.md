---
name: work-map
description: Keeps the Werkkaart of ASCEND, the dashboard for the owner (address in ascend-admin/coordinator/owner.md) with four blocks (Vraag aan u, Stuk of vast, Loopt goed, Net live), the flow and a map of the app. Use at every round of the hourly task, after every push to main and at the coordinator handover.
---

# Keeping the Werkkaart

Why (owner): a dashboard that updates itself and says in two seconds which questions wait for them, what is broken and what is going well; below it the flow of the work and a real map of the app, alive but calm. Reading live from GitHub is not possible (GitHub is not a connector of their account), so a session writes the file `werkkaart.json` and the page reads that.

## Who does it

The session "Werkkaart ASCEND" on Sonnet, three times a day (8:20, 13:20 and 20:20 Amsterdam). The coordinator also updates it after every push to main. The Wachter only looks whether it is fresh (not older than six hours). The coordinator keeps `coordinator/owner.md` in the private repository `suromirp/ascend-admin`; the four blocks come from there, so this session needs that repository attached (add_repo, clone to `/home/user/ascend-admin`).

## What comes from where

- Vraag aan u: every `###` under `## Question for you` in `owner.md`, with the lines Choices, Without an answer, Since.
- Stuk of vast: the points under `## Broken or stuck` in `owner.md` (write "Niets." when there is nothing), plus by itself: a red deploy on main, a builder with bucket failed, or a builder who is working but gave no update for more than two hours; amber for a builder who is blocked or has a needs_action.
- Loopt goed: the builders from `stand.json`, with their step (bouwen, controle, naar main) and the last state in ordinary language; `build.py` takes commit hashes and branch names out.
- Net live: `## Just live` in `owner.md`, newest date on top.
- Flow: Inbox from `## Inbox` of `ascend-admin/docs/backlog.md` (only the title, without the code `[I-n]`), Bouwen and Controle from the builders, Live the last five commits on main.
- Map of the app: nodes are the work briefs, their files the paths under `## Files`, lines the imports between those files in `src/`. A topic where a builder changes files (branch against origin/main) pulses with the name of the builder.

## Steps (three times a day, and after every push to main)

1. In `/home/user/ascend`: `git fetch origin` and work on the newest `origin/main`. In `/home/user/ascend-admin`: `git pull --rebase` (`owner.md` is there).
2. `list_sessions` with `mine: true`, limit 50 (the filter on tags does not work: filter yourself). Take every session with tag `ascend:builder` whose `session_status` is not `SESSION_STATUS_ARCHIVED`. Write `stand.json` in the scratchpad:
   ```
   {"bouwers": [{"titel": "<title>",
                 "bucket": "<status_bucket without SESSION_STATUS_BUCKET_, in lower case: working, completed, blocked, review_ready, failed>",
                 "bijgewerkt": "<updated_at>",
                 "samenvatting": "<post_turn_summary.recent_action, otherwise task_summary, otherwise empty>",
                 "vraag": "<post_turn_summary.needs_action or empty>",
                 "branch": "<claude/... when you know it, otherwise leave out>"}],
    "deploy": {"status": "groen|rood|bezig", "commit": "<7 characters>"}}
   ```
   The deploy: `mcp__github__actions_list` with `list_workflow_runs`, branch main, perPage 2; the run "Deploy ASCEND to GitHub Pages": success is groen, failure rood, otherwise bezig. Without a branch `build.py` looks for it in the summary.
3. `python3 -I .claude/skills/work-map/build.py --repo . --stand <stand.json> --uit <scratchpad>/werkkaart.json --admin /home/user/ascend-admin` (takes a second).
4. Upload: Artifact publish with the `url` above, `file_path` the new file, `asset: true`. Remember the new `/_blob/<id>`.
5. Read the datasets: ArtifactData `list` on `datasets` (gives the versions). There are nine: `briefing`, `vragen`, `stuk`, `bouwers`, `netlive`, `stroom`, `onderwerpen`, `lijnen`, `bestanden`, all the same file. One `batch` with per dataset `{"op": "update", "collection": "datasets", "doc_id": <id>, "if_version": <version>, "data": {"source": {"url": "<new blob>"}, "updated": {"at": <now UTC>, "by": "Claude (werkkaart)"}, "edit": {"via": "claude", "at": <now UTC>}}}`. If the batch fails on a version: read again and try again, never without `if_version`.
6. Remove the old file (Artifact delete with `url` and `path` the old asset id), only when no dataset names it any more.
7. Read `data/users/me` (`check`, `runs`): if there is an error, report it to the coordinator. You do not touch the page itself (`files/index.html`); the source is in `.claude/skills/work-map/index.html` and only a builder changes it (first read `artifact-type/reference/one-writer.md` of the type).

## The page

Source: `.claude/skills/work-map/index.html`, written to `files/index.html` with `if_version`. Times in Amsterdam time (`wk.zone()`), never UTC. Motion: counters run up, cards slide into their column from the left and a card that moves up a column lights up, the map unfolds from a circle, a topic that is being built pulses and the lines to it flow. Everything stands still with `prefers-reduced-motion`. A red notice stands out by colour and border, never by blinking.

No personal data in the file: the dashboard is private and so is `owner.md`, which holds no personal data either.
