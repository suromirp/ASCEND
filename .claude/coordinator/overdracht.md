# Overdracht coördinator ASCEND

## Start (10 december)

Stand 10 dec: main 80b0a94b (I-353 en I-354 live, Warden en Lookout akkoord). Zone 2-fix d8860fc2 door Warden en Lookout akkoord. Geen lopende bouwers. Vier testers in losse chats (tag ascend-tester, rapport op claude/test-wizard, -schermen, -planning, -taal); planning is binnen (I-353 tot I-358, I-359 tot I-361 uit review). Wekker trig_01LyaU4pzSctn4TLLxvWf4kJ om 02:40 Amsterdamse tijd: wizard session_01LnDpSkHBfzRK7zN6F6tMxK, schermen session_01LnDpSjsLxEGqogSC7ndSAm, taal session_01LnDpSkDeb9YuwV6kUdU7rf lezen, bevindingen in de Inbox, klare testers archiveren (planning session_01LnDpSiNgFnSUkLDD6vSfaJ is klaar).
Update 10 dec later: alle vier testers gearchiveerd, rapporten verwerkt (wekker afgehandeld). Inbox I-359 tot I-370, hoogste code I-370. Gebouwd, nog niet op main: I-350 (tak claude/i-350-dubbel-blok, herwerkt a81eb1bb, Warden en Lookout ronde 2 lopen), I-351 (claude/i-351-vervangen-weg d28b429f, Lookout akkoord, Warden loopt, streng op de opruimstap), I-352 (claude/i-352-bloknamen 5d0eed92, Warden en Lookout akkoord). Daarna één squash van de drie (kaart bijwerken, kaart:vergelijk, kennisindex, backlog:bij, logboekregel). Besluiten coordinator: I-360 ja beschermen; "Hele lichaam" blijft; 10-minutenvenster tweede Krachtblok vast. Klein punt bij I-370: stap 5 bij 4 keer leest verwarrend (nieuwe namen lijken op standaardnamen). Daarna I-362 (Full body C), dan testpersoon.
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
