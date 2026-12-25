# Word list, Dutch to English

The words for names in the code: files, folders, types, functions, constants, variables, CSS classes. Text shown in the app stays Dutch. Rule 6 of the [code standard](code-standard.md) points here.

## Rules

- One word per concept. An English name that already exists in `src/` goes first: where the code has `proposal`, `catchUp` or `topUp`, use that and do not add a second word.
- New code follows this list at once. A word that is missing: take the plain English word and add it here.
- Renaming existing names is its own step, one concept per commit, with the language service and not with search and replace, and `npm run app-map:compare` after it.
- Stored ids, prefixes and values stay as they are: `tpl_kb_`, `kb_`, `tpl_herstel`, the values of `strengthAim`, settings keys, names of IndexedDB stores. They only change with an alias (read old, write new) and a migration step in `src/storage/core/migrations.ts`, so that old back-ups stay importable.

## Words the code already has

- voorstel: `proposal` (`proposalId`, `proposals`)
- inhalen: `catchUp` (`catchUpEligibility`)
- bijvullen: `topUp` (`topUpMissed`, `topUpExtra`); not `refill`. Filling in a form field beforehand is `prefill`
- samenvoegen: `merge` (`mergedInto`)
- gemist: `missed` (`missedTraining`)
- gast and gastheer (a session that joins another one): `guest` and `host` (`guestTemplate`, `hostId`)
- week: `week` (`weekStart`, `mondayOfWeek`)
- rust, rustdag: `rest`, `restDay`
- herstel: `recovery`
- doel: `goal` (`goalId`, `goalMilestones`)
- mijlpaal: `milestone`
- tocht: `trek` or `hike`, whichever the code around it has (`tpl_mountain_hike`, `trek_hut`)
- rugzak: `backpack` (`backpackWeightKg`)
- ziek: `sick`; vakantie: `vacation`
- ochtend and avond: `morning`, `evening` (`eveningBefore`)
- afbouw: `taper`; piek: `peak`
- kern (the number or the sets that count most): `core`, but mind `score`; when in doubt `key` or `main`

## Words for names that are still Dutch

- ijktocht, ijkset, ijktochten: `calibrationTrek`, `calibrationSet` (`calibration` is already used for the block)
- krachtDoel, krachtdoelen: `strengthGoal`; `strengthAim` is the stored choice and keeps its name
- loopdoel: `runGoal`
- PHASE_OPBOUW, OPBOUW, `'opbouw'` (phase): `build`; PHASE_BASIS: `base`; PHASE_BERG: `mountain`; PHASE_ONDERHOUD: `maintenance`; PHASE_GOLF: `wave`. The stored values stay
- rustNaTocht: `restAfterTrek`
- terugkeerRustdagInhalen and terugkeerVoorInhalen: `returnRestDayCatchUp`, `returnBeforeCatchUp`
- backupSamenvoegen: `backupMerge`
- voorstelEindstand: `proposalFinalState`
- eenPlanEersteVoorstel: `onePlanFirstProposal`
- ochtendDubbel: `morningDuplicate`
- vakantieZiekGemist: `vacationSickMissed`
- gastheer_niet_open: a stored or shown code; it stays until there is an alias (then `host_not_open`)

| Dutch | English | Note |
| --- | --- | --- |
| stand | four words, see below | no blind replace |
| tekst | text | |
| basis | basis | already English; leave. The phase is `base` |
| controleer | check | scripts |
| scherm, schermen | screen, screens | |
| kracht | strength | |
| oefening, oefeningen | exercise, exercises | |
| zonder | without | |
| regel, regels | rule or line | rule of the planner: `rule`; line of text: `line` |
| doel, doelen | goal, goals | `DoelGroup` becomes `GoalGroup` |
| vandaag | today | also the folder |
| lopen, loop | running, run | |
| voortop | leadUp | `voortop` itself is a value, stays |
| rij | row | |
| krachtblok | strengthBlock | already in the list; `strengthBlock.ts` exists, so check each name |
| tocht | trek | |
| lichaam | body | |
| kaart, kaarten | card or map | on screen `card`, geography `map` |
| uitleg | help | the code already has `SettingsHelp` |
| weer | weather | |
| gegevens | data | settings group: `DataGroup` |
| kop | heading | |
| zwaar, zwaarder; licht | heavy, heavier; light | |
| blok | block | |
| besluit | decision | |
| opbouw | build | the ramp of a block: `ramp`, already used |
| klok | clock | |
| herstel | recovery | |
| koppeling, koppelingen | connection, connections | |
| melding, meldingen | notice, notices | on the phone: `notification` |
| reis | journey | `Journey` exists; the folder `reis/` becomes `journey/` |
| slaap, slapen | sleep | |
| dag, dagen | day, days | |
| nadruk | focus | `focusPlan` exists, so `nadrukPlan` needs another name: `draftFocusPlan` |
| golf | wave | |
| bronnen | sources | |
| foto | snapshot or photo | `snapshot` in the parity tests, `photo` for a picture |
| gids, gidsen | guide, guides | |
| plek, plekken | place, places | on the body: `spot` |
| vast | fixed | |
| hoogte | elevation | |
| duur | duration | |
| romp | trunk | |
| toestel | machine | |
| etappe, etappes | stage, stages | the route path `/etappes` stays |
| oorzaak | cause | |
| vastgelegd | recorded | |
| afdruk (scripts) | print | |
| botsing, botsingen | conflict, conflicts | |
| inhalen, terugkeer, samenvoegen | catchUp, returnAfterBreak (code: `reentry`), merge | in test file names |
| klacht, lichaam in `components/body/` | complaints | so no double folder name `body/body` |
| je dag, vandaag in `components/today/` | yourDay | same reason |
| ijktocht, ijken | calibrationTrek, calibration | the ids `ijktocht` and `tpl_ijktocht` stay |
| terugblik | review | |
| inhaal | catchUp | |
| gemist, vervallen, overgeslagen | missed, lapsed, skipped | |
| feestdag | publicHoliday (map), holiday | `leave` is time off you plan |
| kaart (of the texts) | map | the folder `docs/app-map/`, `npm run app-map` |
| maak, bij, haal (scripts) | build or make, update, fetch | |

`stand` has four meanings and needs a look per name:
1. The page with your numbers: `standing`. `pages/Standing.tsx` holds the overview; `StandScreenPage` becomes `StandingDetailPage`, `components/goals/stand/` becomes `standing/`.
2. The remembered weights of a machine: `machineWeights` (exists in `components/forge/exercises/MachineWeights.tsx`); `learnStand` becomes `learnMachineWeight`. The weights the app learned by itself are `learnedWeights` (`machineWeights.ts` holds the fixed steps of a machine).
3. The state of something (`RowStand`, `BriefingStand`, `PlaceStand`): `state`.
4. The position of a setting (`MuscleStand`): `mode`.

Never changed: `tpl_*`, `phase_*`, `kb_*`, values such as `'voortop'`, `'prima'`, `'let_op'`, `'kracht'`, settings keys such as `slaapGenoeg`, help keys, storage keys such as `ascend.krachtblokconcept`, `CustomEvent` and cache names, `share_target` fields, route paths (`/stand`, `/etappes`, `?actie=afvinken`) and app text. When in doubt whether a string is stored: it is. For the same reason these names in the repository stay Dutch: the pictures `public/shortcut-*.png` (the installed app asks for them) and the ids of settings, icons and screens in the address.

`src/data/knowledge/*.ts` (17 files, kebab-case, Dutch) keep their names: `data/knowledge.ts` loads them with `import.meta.glob` and the file name **is** the topic id. Rule 3 of the standard and the guard name this exception.
