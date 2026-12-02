# I-231, I-262, I-255: bediening (Sherpa Bediening)

- I-231: RunDetailScreen kreeg een klik op zijn eigen achtergrond (alleen target gelijk aan currentTarget) die `requestClose` roept; Escape klikt de bovenste laag. Test: `runDetail/runDetailEscape.scan.test.ts` (bronscan; vitest draait hier zonder DOM).
- I-262: ja/nee in `PainReportFields` (Toggle) kreeg `min-w-[44px]`.
- I-255a: de 0 tot 10 van de ochtendvraag naar de pijnplek (`MorningCheckInSheet`) stond in 11 kolommen (29 px); nu 6 kolommen, twee rijen, geen horizontale scroll. Niet in een browser op 360 px gemeten (geen browser hier), wel uit de rekensom: ruim 44 px per knop.
- I-255b: de snelle vraag Hoeveel over? had 0 tot 3+, het blad 0 tot 5+. Het datamodel (`SetLog.rir`, `RirBubble`, `overFace`) draagt al 0 tot 5+; dus de snelle rij is uitgebreid (`QUICK_RIR` 0 tot 5, `quickRirLabel` 5+), met `flex-wrap` zodat de zes knoppen van 44 px op 360 px op een tweede regel mogen. Besluit 2026-11-03 bijgewerkt.
- I-255c: de regel onder Zwaarte in het logblad zei "in de zware stukken, rustig ertussen" voor elke training met een rustige stap, dus ook de Testloop (inlopen en uitlopen). Nu alleen bij echte rust tussen zware stukken (`restBetweenHard`, test).
- I-255d: de telling van weken verschilde: de strook rondde tussen doelen af naar dichtstbij, de rest naar boven. Eén functie `weeksUntil` (`engine/goalRoute.ts`) voor kaart, kop, strook en afrondingstekst. Niet met de data van de testpersoon nagespeeld; de tweede Ascend-telling `journeyWeeksLeft` (vanaf maandag) is bewust een andere grootheid (planweken) en blijft.
- I-255e: plank afvinken zonder gewicht werkt in de engine (test `forgePlankTick.test.ts`); in de interface niet in een browser geprobeerd.
