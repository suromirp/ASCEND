# Overdracht coördinator ASCEND

## Start (13 december, ~02:30 Amsterdam, coördinator session_01LnDpSkn4zGdzoSJ3RjEV8D)

Eigenaar: snelheid; Forge en hardlopen eerst; grens VIJF bouwers; advies kiezen in plaats van vragen; coördinator is gezag voor bouwers (besluit 2026-12-12-coordinator-is-gezag.md); Fable mag als nodig. Lange taken met run_in_background, nooit nohup. Scratchpad en worktrees gaan bij een wissel verloren.
Live op main: I-382 stap 0 tot 5 (aae16ce), I-398 (8cad913), I-387 (d0f8035), I-389, I-390, I-393, I-384, I-386, I-385, I-383, I-394, I-392, I-397. Een bouwer in auto mode mag niet naar main pushen: de coördinator pusht zelf vanuit een worktree (merge origin/main, checkout origin/main -- .claude, commit-tree -p origin/main).
Geen bouwers lopen. I-382 staat nog als stap-item in de Inbox, staat nu volledig live (stap 0 tot 5, plus I-387): verplaats het naar Pas live of laat het de eigenaar zeggen.
Open: I-388 (nu mogelijk, geen bouwers meer), I-391 wacht op modelnummer band en nRF Connect-test van de eigenaar. Mag-punten Wardens: I-395, I-396 staan in de backlog; die van I-382 stap 2 tot 5 (docs/onderzoek/i382-uitvoering-uitslag.md, plus bron van "150 minuten" in het blad tegen 60+75=135 in Week) nog naar de backlog. Uit I-387: fillByBudget houdt geen rekening met apparaten van de sportschool; bijgevulde sets hebben in Forge geen eigen redenregel.
Niet gecontroleerd: echte band, klembord op Android, naspelen met zijn back-up, blad Eigen gewicht en laden (I-383), Zelf zetten (I-398) en Bijvullen (I-387) op zijn telefoon en met zijn back-up.
Eigenaar vroeg 12 dec om advies voor zondag 13 dec (Lange duurloop 70 min op de Amerongse Berg, daarna Upper B kort 55 min, gym dicht om 16:00, half uur van de berg); advies gegeven, geen vervolg nodig.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan vijf bouwers (eigenaar 12 dec, was drie) of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable alleen als nodig (eigenaar 12 dec: mag zelf beslissen, geen vraag meer nodig); planning stil veranderen. Minder tekst in de app.
