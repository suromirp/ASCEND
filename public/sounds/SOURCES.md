# Sources of the sounds

Recordings for the rest bell of Forge are in this folder, with the source and licence per file. Only
CC0 or public domain, without login or key, at most around 30 KB each (mp3, mono). A
recording goes into the precache (`vite.config.ts`) and is registered in `REST_SOUND_FILES` in
`src/engine/settings/restSounds.ts`. If loading fails, the bright bell sounds (`src/utils/restBell.ts`).

State on 11 November 2026: there is no recording here yet. All ten sounds are made with
Web Audio. Downloading from Wikimedia Commons was refused in the build environment (HTTP 429, also for
the converted mp3s). Decision: `ascend-admin/docs/decisions/2026-11-11-rest-timer-sounds.md`.

Candidates to fetch later (both CC0 on Wikimedia Commons, not listened to yet):

- Viking horn: "Jönses mor skrämde björn - tjulning i horn - SMV - SVA BB 5412 03.wav", a Swedish
  cow horn from the archive of Svenskt visarkiv (SMV). Cut one call of about one and a half seconds.
- Cornu: "Hunting horn tone.ogg", a natural horn. Cut a short call.

## Cues of a guided run

`cues/<tone>/<cue>.ogg` (opus, stereo) are made by ASCEND itself with plain synthesis: no recording and no licence of
someone else. Not in the precache; `src/integrations/cueSounds.ts` loads only the chosen tone.
