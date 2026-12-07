# Overdracht coördinator ASCEND

## Start (7 december, middag)

Stand: Krachtblok-wizard fase 0 t/m 4b LIVE op main (6a8a8199). Coördinator nu: session_01LnDpSiqkSMKjVSyV6hKBW4. Hoofdchat: `hoofdchat.txt` (start jij nooit zelf de opvolger).
- Volgende: fase 5 lichte week blokeinde (= I-309 stap 4; opus; Warden, Lookout, Pathfinder; ontwerp `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md`, regel 1035 en hoofdstuk 7), fase 6 Rustig terug beginnen (opus), fase 7 opruimen (sonnet).
- `npm run backlog:bij` NIET blind: squash d3e33b55 bevat 'Klaar: I-309' maar I-309 is pas af na fase 5; I-323 is gebouwd met 4b zonder Klaar-regel (handmatig sluiten).
- Open punten: I-322 (niveau aan focusPlan), I-324, I-325 (opruimpunten 4b).
- Fase 7 opruimen: tak parkeer/hoofdmap-dubbel, remote takken claude/krachtblok-fase4 en -fase4b, worktrees onder .claude/worktrees/.
- Niet gecontroleerd: echt toestel, lege IndexedDB, 1,5 s-grens met grote historie, schermlezers, nagespeeld met echte back-up (R37a).
- Nooit stilstaan op een vraag: zonder antwoord geldt het advies. Weeklimiet op waarschuwing; budget vrijgegeven 5 dec.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`).
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
