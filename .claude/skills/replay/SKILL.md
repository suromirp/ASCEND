---
name: replay
description: Replays a report of the owner with their backup, the way the app itself opens (time zone, registers, start-up steps). Use when a fault only shows with real data, before you start a helper.
---

# Replaying with the owner's backup

Only with permission in the conversation, and read only. The backup is in the scratchpad (`backup-owner-N/b.json`,
chmod 600) and never gets into the repository, tests or commits.

1. Copy `.claude/skills/replay/probe.test.ts.txt` to `src/storage/zzprobe.test.ts` and put your question in the place
   at the bottom of the loop.
2. Run, with the owner's time zone and moment:
   `TZ=Europe/Amsterdam WHEN=<YYYY-MM-DDTHH:MM:00> PROBE=<scratchpad>/backup-owner-N/b.json OUT=<scratchpad>/probe.out npx vitest run src/storage/zzprobe.test.ts`
   The output of console.log is lost; read `probe.out`.
3. Remove `src/storage/zzprobe.test.ts` and `probe.out` at once, and check with `git status` that nothing stays behind.

Why like this: without `primePlanningRegisters()` the planning calculates with other durations than the app and you do not
see the fault; the time zone and the time of day decide what today is. The list of what the week check wrote
(`planChangeProposals` with `trigger: 'plan_check'`) shows in the backup itself whether something returns at every opening.
A quick first look is possible without the app: `python3 -I` over the backup, read only.
From backup schema 6 on, repeated explanation of proposals is stored once in `payload.proposalTexts`
and the proposal holds `{"$tekst": "t3"}`; look the text up there in Python. The probe reads through the app and sees the
full text.
From backup schema 8 on, a run in `payload.activityStreams` is deflated and an unchanged built-in template is only an id
in `payload.builtInTemplates`; read those through the probe.
