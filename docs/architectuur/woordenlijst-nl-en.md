# Woordenlijst Nederlands naar Engels (I-388, stap 1)

Namen in de code zijn Engels. Schermtekst blijft Nederlands. Dit document is alleen de lijst; er wordt niets hernoemd.

## De regel

- Bestanden, functies, types en variabelen krijgen Engelse namen. Teksten voor de gebruiker, tests met Nederlandse beschrijvingen en documenten blijven Nederlands.
- Nieuwe code volgt deze lijst meteen. Een woord dat hier niet staat: kies het gewone Engelse woord en zet het erbij.
- Een bestaande Engelse naam in de code gaat voor. Staat in `src/` al `proposal`, `catchUp` of `topUp`, gebruik die en maak geen tweede woord.
- Oude bestanden met een Nederlandse naam worden alleen hernoemd als ze om een andere reden worden bewerkt. Nooit in één grote hernoeming, zeker niet naast de bouwtakken van I-384 en I-385.
- Opgeslagen id's en prefixen blijven staan: `tpl_kb_`, `kb_`, `tpl_herstel`, de waarden van `strengthAim`, instellingssleutels, de namen van IndexedDB-stores en `PHASE_`-waarden die worden opgeslagen. Die veranderen alleen met een alias (oud lezen, nieuw schrijven) en een migratiestap in `src/storage/migrations.ts`, zodat oude back-ups importeerbaar blijven.
- Hernoemen is een eigen stap per onderwerp, met `npm run kaart:vergelijk` erna.

## Woorden die nieuwe code gebruikt

Eerst wat de code al heeft (dat gaat voor), dan wat Nederlands is gebleven.

Al Engels in de code:
- voorstel: `proposal` (`proposalId`, `proposals`)
- inhalen: `catchUp` (`catchUpEligibility`)
- bijvullen: `topUp` (`topUpMissed`, `topUpExtra`); niet `refill`, dat is `prefill` voor invulvelden
- samenvoegen: `merge` (`mergedInto`)
- gemist: `missed` (`missedTraining`)
- gast en gastheer (een sessie die bij een andere meeloopt): `guest` en `host` (`guestTemplate`, `hostId`)
- week: `week` (`weekStart`, `mondayOfWeek`)
- rust, rustdag: `rest`, `restDay`
- herstel: `recovery`
- doel: `goal` (`goalId`, `goalMilestones`)
- mijlpaal: `milestone`
- tocht: `trek` of `hike`, naar wat de code al heeft (`tpl_mountain_hike`, `trek_hut`)
- rugzak: `backpack` (`backpackWeightKg`)
- ziek: `sick`; vakantie: `vacation`
- ochtend en avond: `morning`, `evening` (`eveningBefore`)
- afbouw: `taper`; piek: `peak`
- kern (getal of sets die het meest tellen): `core`, maar let op `score`; kies bij twijfel `key` of `main`

Nog Nederlands in de code, met het woord voor nieuwe code:
- ijktocht, ijkset, ijktochten: `calibrationTrek`, `calibrationSet` (de code gebruikt al `calibration` voor het blok)
- krachtDoel, krachtdoelen: `strengthGoal`; `strengthAim` is de opgeslagen keuze en blijft zo heten
- loopdoel: `runGoal`
- krachtblok (`KrachtblokSheet`, `KrachtblokEntry`): `strengthBlock`
- PHASE_OPBOUW, OPBOUW, `'opbouw'`: `build`; PHASE_BASIS: `base`; PHASE_BERG: `mountain`; PHASE_ONDERHOUD: `maintenance`; PHASE_GOLF: `wave`
- rustNaTocht: `restAfterTrek`
- terugkeerRustdagInhalen en terugkeerVoorInhalen: `returnRestDayCatchUp`, `returnBeforeCatchUp`
- backupSamenvoegen: `backupMerge`
- voorstelEindstand: `proposalFinalState`
- eenPlanEersteVoorstel: `onePlanFirstProposal`
- ochtendDubbel: `morningDuplicate`
- vakantieZiekGemist: `vacationSickMissed`
- gastheer_niet_open: opgeslagen of getoonde code; blijft staan tot een alias bestaat (dan `host_not_open`)

## Opmerking

Deze lijst is gemaakt met een steekproef op `src/`, niet met een volledige telling. Wie een ontbrekend woord tegenkomt, voegt het hier toe in dezelfde stijl.
