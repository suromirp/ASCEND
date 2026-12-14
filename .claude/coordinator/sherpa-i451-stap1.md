# Sherpa I-451 stap 1: Andere soort

Tak `claude/i451-andere-soort`. Stap 1 van I-451 (deel A van het ontwerp Weg naar een wedstrijd). Niet `Klaar: I-451`.

## Wat er is

- `src/engine/kindChoice.ts`: `kindChoices` (Rustig, Stevig; één regel uit de ondertitel van de trainingsgids), `canChangeKind` (alleen een open looptraining: niet voorbij, geen log, niet overgeslagen, niet samengevoegd of bijgevuld, geen vaste afspraak; nooit test, wedstrijd, ijktocht, lange training, kracht), `kindRow` en `backToPlanRow`, `validKindFrom`, `kindFromNote`.
- `src/engine/kindAsks.ts`: botsingen alleen uit de weekcontrole (`weekConcerns`, dus `dayRules`) plus `raceWeekGuard` voor een stevige keuze, gelezen vanaf de dag van de training. Geen eigen toets.
- `PlannedSession.kindFrom` (models/training.ts): sjabloon, tijdstip, en wat bij de oude soort hoorde (vaste lengte, `blockQuiet`, `afterGoal`, het slot van ervoor). Terug naar het plan zet het allemaal terug. Migratie `migratePlannedKindFrom` (migrationsPlanning.ts, export in migrations.ts, aangeroepen in backupNormalize.ts): een kapotte waarde valt weg, de rij blijft. Schemanummer blijft.
- `src/storage/kindChange.ts`: schrijven in één transactie met controle op een verouderde rij, en Ongedaan maken alleen als de rij nog is wat de keuze schreef. `RecentPlanChange.kindAfter`; melding met Ongedaan maken via `moveActions.changeKind`, undo in `planChangeActions`.
- Blad: actie `'kind'` in `sessionActions.ts` direct na Ruilen (`canKind`), stap Andere soort in `SessionActionSheet.tsx` met twee groepen SheetRows, Terug naar het plan bovenaan alleen met `kindFrom`, en bij een botsing de zin plus Liever niet (hoofdknop) en Toch doen. Andere soort is nooit de hoofdknop. Alleen in Week aangesloten, zoals Ruilen.
- Week: stille tekst "was tempoloop" via `rowExtra` (`kindNote`, rang van verplaatst; verplaatst gaat voor, gedaan zegt het niet). Een rij met "aangepast" toont alleen aangepast.
- raceBlock: een stevige eigen keuze (`kindFrom` plus stevig sjabloon, ook Fartlek of Progressieve duurloop) telt als de stevige training van de week. Test faalt zonder die regel.
- `swapRows` nam `kindFrom` al mee (spread); `catchUpRows` neemt het nu mee. Beide getest.
- Besluit `docs/beslissingen/2026-12-14-andere-soort.md`, regel in bronnen.json, werkbriefjes planning, week en historie-en-logs bijgewerkt (binnen 45 regels).
- Historie: dit is planning, geen laag over een log. Daarom niet in de uitzonderingen van CLAUDE.md of docs/architectuur/historie-en-logs.md; alleen een zin in het werkbriefje.

## Tests

- `src/engine/kindChoice.test.ts` (15), raceBlock (1 erbij).
- `src/storage/andereSoort.test.ts`: als golden A, zaterdag van heuvels naar tempoloop overleeft twee rondes en vier openingen, geen tweede tempoloop in die week, opening na opening geen verschil, Terug naar het plan geeft na de ronde precies de planning van ervoor; Ongedaan maken en verouderde rij; wedstrijdweek vraagt eerst bij stevig. Golden A tot en met G bewegen niet.

## Niet gedaan of open

- Geen Lookout of screenshot gemaakt; poort is Warden en Lookout.
- Op Vandaag niet aangesloten (Ruilen ook niet); Pathfinder noemde alleen het blad met Andere keuzes.
- Geen regel in `.claude/kosten/logboek.md` (doet de coördinator).
- De uitlegregel is de ondertitel van de gids; voor Duurloop met versnellingen is dat "Extra loop", niet sterk.
