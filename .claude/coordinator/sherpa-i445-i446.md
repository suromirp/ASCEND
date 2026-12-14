# Sherpa: I-445 en I-446 (14 december)

Tak `claude/planner-rustdag-legspacing`. Besluit `docs/beslissingen/2026-12-14-ontdubbelen-houdt-48-uur.md`.

## I-446 nagespeeld
- Nagemaakte week: rustige duurloop maandag, Benen A dinsdag, Upper A woensdag, zaterdag Heuvelintervallen en Upper B, rustdag vrijdag.
- Oud: ontdubbelen zet Upper B op donderdag. De zoekactie (`candidatePlacement.ts`) noemt twee zware dagen voor het bovenlichaam op een dag afstand nog `clean`: een enkele as haalt de drempel van `compromised` niet.
- Na Akkoord heeft Upper B status `moved` (slot 1). De weekcontrole mag hem niet aanraken en verzet Upper A naar maandag, naast de rustige duurloop. Nagespeeld met `repairWeeks`: precies de melding van Lookout.
- Nieuw: de kandidaten in `scheduleFit` gaan door `respectsHeavySpacing` (zelfde toets als LEG-SPACING). Upper B gaat naar vrijdag, de schone rustdag; de weekcontrole verzet niets (test in `ontdubbelenVrijeDag.test.ts`, faalt op de oude code).
- Er is geen herstelverplaatsing meer die in het bevestigblad moet: de zoekactie kent de regel nu.

## Gevolg dat de eigenaar moet weten
- In de week uit I-443 (Upper A woensdag) gaat Upper B nu naar de rustdag, niet naar donderdag. Donderdag breekt de 48 uur voor het bovenlichaam. Dat volgt het besluit van I-443 (alleen een regelbreuk over, rustdag schoon: de rustdag), maar het is precies de dag waarover de eigenaar klaagde. Twee I-443-tests heb ik daarom op een week gezet waarin donderdag schoon is.
- `trainingstijdAanUit.test.ts`: de testweek had Upper A op vrijdag en verwachtte Upper B op donderdag (zelfde fout). Testweek aangepast; met Upper A op vrijdag blijft Upper B nu staan (`stuck`) en trekt de terugtrekking Upper A naar donderdag. Vrijdag komt daardoor vrij, maar Upper B gaat er in dezelfde ronde niet heen. Bestaand gedrag van de volgorde in `computeScheduleFit`, niet aangepast.

## I-445
- `computeSportFrequencyPlan` krijgt `restDay` en gebruikt `searchRestDayLast` (gedeeld met het ontdubbelen): eerst een vrije dag die de 48 uur houdt, dan de rustdag, pas dan de oude zoekactie met de waarschuwing "dicht op andere zware beenbelasting". `clashWeeks` telt nu ook een dag die de 48 uur breekt terwijl de zoekactie hem `clean` noemde.
- `restDatesOfWeek`: een gewone Wandeling (rol `plain_walk`) maakt geen rustdag meer, een Herstelwandeling wel.
- Aanroepers: `usePlanSettingChange.tsx` (settings.restDay) en `AppDataProvider.tsx` (appSettings.restDay, net gelezen).
- Tests in `sportFrequency.test.ts`: schone vrije dag voor de rustdag; vrije dag met regelbreuk, rustdag schoon; alleen regelbreuk (met waarschuwing); alleen de rustdag; opgegeven rustrij.

## Heuvelsprints 40 minuten
- `tpl_hills_descent` (Heuvelsprints en afdalen) heeft de ladder 35, 40, 45, 35 per week in de fase, volledig 45. 40 minuten is week 2. Geen 50 in de gegevens of in docs. Bedoeld; niets veranderd. Waar Lookout 50 vandaan had is niet gevonden.

## Niet gecontroleerd
- Niet nagespeeld met de back-up van de eigenaar en niet in de app zelf (geen Lookout-doorloop); alleen engine en tests.
- De waarschuwingstekst bij sportfrequentie noemt "beenbelasting", ook als de botsing het bovenlichaam is (zelden bij een sport). Niet aangepast.

## Herstel na Warden en Lookout
- Besluit `docs/beslissingen/2026-12-14-frequentie-houdt-een-rustdag.md` (apart, het eerdere besluit niet herschreven).
- Bevestigblad: een training op de rustdag krijgt een zin met de reden in de uitleg onder de regels (`consequences`), niet in de regel zelf (die komt uit `describeChanges`; een veld erbij is een andere opgeslagen vorm).
- `stuckNote` zegt nu "geen andere dag vrij" of "de vrije dagen liggen te dicht op een zware training voor dezelfde spieren"; de zin viel ook weg als alleen het terugtrekken iets verplaatste, nu niet meer.
- Sportfrequentie: na het toevoegen houdt de week een dag zonder training, anders een keer minder met melding (`restKeptWeeks`). Test voor het geval van Lookout.
- `AppDataProvider`: budget en zoekactie lezen beide `appSettings.restDay`.
