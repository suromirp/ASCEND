# Overdracht coördinator ASCEND

## Start (bijgewerkt 5 december, middag)

Fase 0 klaar op `claude/krachtblok-wizard` (besluit `2026-12-05-krachtblok-wizard.md`, regel in bronnen.json, kennisindex en werkbriefjes-scan groen). Fase 1 (motor, Opus, poort Warden en Lookout) wacht op bevestiging van de hoofdchat dat 'ga door, maak alles op' van de eigenaar komt.

Eigenaar 5 dec (direct, na screenshot van de OUDE versie, waarschijnlijk PWA-cache): Krachtblok-wizard. Fable-ontwerp versie 4 staat in `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md` (fases 0 besluit, 1 motor, 2 trainingen uit de regel, 3 pagina `/forge/krachtblok/:stap`, 4 niveau en mijlpalen, 4b schermen per onderdeel, 5 lichte week blokeinde = stap 4 van I-309, 6 herstart, 7 opruimen, 8 signalen later). Scout-verslagen (vier, privé, scratchpad, nooit in repo). Besluiten eigenaar: vier doelen, alleen aantal trainingen, app stelt trainingen samen, herhalingen volgen doel (instelling), bloklengte 4/6/8, bergwaarden nieuw met romp, lopen apart voorstel, toestellen buiten mijlpalen, geslacht alleen man of vrouw via bestaande instelling Figuur, niveau per spiergroep gewenst (twee onderdelen Bovenlichaam, Benen en bil; één niveau standaard), geen lager niveau maar "Rustig terug beginnen" na 28 dagen pauze, lichte week eerst alleen blokeinde. Beantwoord 5 dec: niveau meegroeien op eigen vooruitgang = ja; niveau per onderdeel met schermen direct na fase 4 = ja (standaard één niveau). Loopdagen (plek minder bij drie of meer loopdagen): eigenaar zei "Ik snap dit niet", uitleg gegeven, advies geldt zonder antwoord (nee als standaard, wel als instelling). Bouwen pas na "ga door" van de eigenaar (pauze); fase 0 is een besluit door de coördinator.

Pauze van 3 dec geldt nog, behalve voor wat de eigenaar direct vroeg. Krachtblok-fix is live (main 713d94c0, deploy groen): Akkoord alleen bij echte wijziging, nieuw blok zichtbaar, aantal is het aantal vinkjes, Doel en Focus onder Slim, feitregel "blok tot <datum>" (besluit `2026-12-04-krachtblok-feitregel.md`). Warden vond lege keuze met Akkoord; hersteld. Ontwerp/diagnose: `docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md`.
Open: I-310 (saveModel tijdsgrens, stap 4 en 5), I-313 (uitleg forge-slim, snapshot), I-314 (Ongedaan maken), I-315 (Eigen gewicht), I-316 (tekst na toepassen, musclePriorities). Lookout Doel afsluiten (9c) nog open. Niet nagespeeld met echte back-up (blok 26 sep tot 21 nov). Remote tak `claude/vervallen-inhaalrij` en `claude/krachtblok-fix` mogen weg. Hoofdmap loopt achter op de tak (reset geweigerd door classifier; vraag aan eigenaar): `git pull --ff-only` na tak wissel.
Kostenlogboek bijgewerkt t/m 5 dec. Les: draai `npx vitest run src/werkbriefjes.scan.test.ts` na docs-wijzigingen. Weeklimiet op waarschuwing: geen Fable of Opus zonder vraag aan de eigenaar. Loopdagen-vraag staat nog open (advies geldt).

## Eerdere start (3 december, pauze na I-309)

**Pauze op verzoek eigenaar sinds 3 dec; niets starten tot de eigenaar zegt verder te gaan.**

Stand: I-309 stap 1 t/m 3 live (leesmodel `engine/strengthBlock.ts`, blad Krachtblok `components/forge/KrachtblokSheet.tsx`, rij Kracht op Ascend met feitregel; oude StrengthProgramCard en Wizard weg). Zonder Warden naar main (pauze); Lookout deed de bouwer op 360, 390, 412. Bouwverslag: `docs/onderhoud/2026-12-03-krachtblok-blad-bouwverslag.md`. Eigen keuzes bouwer: blok 8 weken, woordgrens Ascend zonder doel 45 naar 50.
Eerstvolgende stap bij hervatten: Warden over I-309 (engine), Lookout-doorloop Doel afsluiten (herstel 9c), dan I-309 stap 4 (blokeinde als voorstel) en 5 (opruimen: prioriteit en onderhoud tonen niet meer, evaluatie blokeinde heeft nu geen scherm, kracht uit: lopend blok niet meer te beëindigen), daarna I-253 fase 3, I-302, I-296, I-297. Eigenaar 4 dec: I-311 (vervallen inhaalrij dubbel) en I-312 (Rustdag-tekst afgekapt) in de Inbox, eerste punten bij hervatten. Open vragen: geen. Wacht op eigenaar: I-182, APK testen.

Eerdere stand (ronde 9 en volgorde):
Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 3 dec (main na 337e252b): ronde 1 t/m 9 live. 9c: Doel afsluiten fase 2 (herstel in de planner, Fit blijven, Niets plannen; I-306, I-307, I-308). 9b: Forge slim stap 4 (beenbelasting, maxima, "Als het niet past"; I-304). 9a: I-303, I-305. Geen lopende bouwers, geen open worktrees in de scratchpad. Takken claude/doel-afsluiten-fase2, claude/forge-slim-stap4 en claude/kleine-fixes-r9 staan volledig op main (squash), niets meer open; mogen weg. Open vragen: geen.

Volgorde (ronde 10): (1) blad Krachtblok vervangen (I-309) volgens `docs/beslissingen/2026-12-03-krachtblok-een-plek.md` en de bouwvolgorde in `docs/ontwerp/Kracht in de app inventaris 2026-12-03.md` (woord Krachtblok; Liever niet = 4 weken door, dan weer vragen; Ascend-rij blijft als ingang). (2) Doel afsluiten fase 3 (I-253 rest). (3) Week per spier fase 2 met Scout-invoer (`docs/onderzoek/Forge doel lopen en bergen 2026-12-03.md`; I-302). (4) I-296, I-297 en overig Inbox. Klein: visie `Forge zonder vast schema.md` deel 4A in bronnen.json op deels; weekFromRules.ts is nog niet aangesloten (onderhoudslijst). Mag uit ronde 9, niet gebouwd: voorstel Doel afsluiten toont max. 3 regels (uitslagregel valt dan weg); Niets plannen toont daarna nog fase-kop en krachtblok-advies; uitlegtekst "Als het niet past" stroef (dubbele dubbele punt).

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`).

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Eigenaar 3 dec: model per taak: kleine fixes, teksten en nagespeelde meldingen op sonnet; opus voor planner, opslag, migraties, historie en de rekenkern van Forge slim; Fable alleen ontwerp en UX-denkwerk. Herstel na een rode Warden door een sonnet-bouwer, niet zelf. Les ronde 9: een containerherstart doodt bouwers; hun commits staan dan nog lokaal in de worktree, push die eerst.

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
