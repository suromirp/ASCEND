# Overdracht coördinator ASCEND

## Start (10 december)

Stand 10 dec: main 5fd09460 (I-350, I-351, I-352 en I-356 live, Warden en Lookout akkoord; I-353 en I-354 daarvoor). Geen lopende bouwers of testers. Inbox tot I-372. Niet gecontroleerd: echt toestel, naspelen met de back-up van de eigenaar (aantal in de melding "n vervangen trainingen weggehaald" onbekend).
Stand later 10 dec: I-373 (gymtermen terug, tak claude/gymtermen-terug bf445422): Lookout akkoord, Warden loopt (a1a02f5effcf71c02). I-374 (grijze rij Benen A wo 9 bleef staan: slot lock.by='user' van 23:09:41Z op rij A en inhaalrij B, na voorstel P1 en voor P2; tak claude/i-374-grijze-rij, opus-bouwer a185a140e5812053f) loopt. Daarna Warden en Lookout op I-374, dan één squash van beide met de coördinatortak (let op conflict "Hoogste code" en Inbox in backlog.md), kaart:vergelijk, kennisindex:vergelijk, backlog:bij, logboekregel (I-373, I-374, reviews), pushmelding. Coördinatortak claude/coordinator-10dec-b moet mee naar main, nooit rechtstreeks.
Vraag open aan eigenaar: bleef naast de grijze rij Benen A (zwaar) wo 9 nog iets anders staan (bijv. Bovenlichaam B zo 13)? Advies: alleen die ene; zonder antwoord bouwt I-374 alleen dat. Back-up eigenaar alleen in scratchpad (own/b.json, chmod 600, python3 -I).
Eigenaar 10 dec: bloknamen van het Krachtblok blijven Upper, Lower en Full body (gymtermen, afgesproken 8 dec, c342c11f); I-352 was een fout en wordt teruggedraaid door I-373 (tak claude/gymtermen-terug, opus-bouwer, dan Warden, Lookout, squash). Standaardsjablonen Bovenlichaam/Benen blijven Nederlands. Les: een afspraak van de eigenaar hoort als besluit in docs/beslissingen, niet alleen in de overdracht; toets een backlogpunt aan de commitgeschiedenis.
Volgende: I-362 (Full body C komt nooit in planning; planner, opus-bouwer, Warden, Lookout, eerst akkoord, golden A en C niet bewegen), dan testpersoon-ronde (skill testpersoon), I-360 met besluit (coordinator, advies ja beschermen), I-371 (terugslepen verliest eigen slot) en overige Inbox bij een bouwmoment. Coordinatortak claude/coordinator-10dec-b (2e2b9471) bevat overdracht, logboek en backlog:bij; die moet met de volgende squash mee.
Besluit wacht: I-360 (ruil mag lange duurloop niet weghalen) coördinator beslist met advies ja, tenzij eigenaar anders zegt.
Volgorde (eigenaar via hoofdchat), geen nieuw werk erbuiten:
1. I-350 dubbel Krachtblok van de wizard (eerst naspelen). Warden en Lookout.
2. I-351 vervangen trainingen: eigenaar BESLIST "Mogen weg want ga dat niet meer doen" = echt weg, alleen wat het plan zelf verving (skipped door blokwissel) zonder SessionLog die ernaar wijst; wat de eigenaar zelf oversloeg of deed blijft. Opruimstap, terug te zetten via export. Warden en Lookout.
3. I-352 bloknamen Nederlands (FAMILY in engine/krachtblokDraft.ts, krachtblokWizard.ts, migratiestap). Warden en Lookout.
Daarna testpersoon (skill testpersoon); stuk mag meteen gefixt met dezelfde poorten.
Poorten: eerst akkoord, dan main; `git fetch`, merge origin/main, `git diff --stat origin/main` alleen eigen bestanden; tsc, lint, vitest, build, kaart:vergelijk apart (hing >15 min).
Niet gesquasht: I-344 en I-338 (tak claude/i-344-helper-of-chat, controles niet gedraaid, conflict "Hoogste code"), I-343 (tak claude/i-343-minuten, Warden en Lookout open), I-342 pas na I-343.
I-333 wacht op de eigenaar. 10 remote takken laten verwijderen (403).
Niet gecontroleerd: echt toestel, kaart:vergelijk bij de laatste fixes.
Les: Warden en Lookout eerst, ook bij een prio van de eigenaar.
Nooit: rechten aanpassen, hoofdchat archiveren, f7e63c3 op main, nieuw werk zonder backlogpunt.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
