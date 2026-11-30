# Vlak, rustig stuk op afgevlakt tempo

Datum: 2026-11-30
Status: aangenomen

## Besluit

Het vlakke, rustige stuk voor efficiëntie en drift (`src/engine/runMetrics.ts#steadyBlock`) meet de tempospreiding op het tempo afgevlakt over vijf stukjes (gecentreerd, nooit over een stukje heen dat niet meetelt), hoogste min laagste hoogstens 8 procent van het gemiddelde. Daarnaast is de variatiecoëfficiënt van de losse stukjes hoogstens 8 procent (`maxPaceCvPct`). Helling per stukje en hartslag blijven de poort zoals ze waren (I-227).

Een lange duurloop zonder zo'n stuk, met hartslag, krijgt in het loopinzicht een zin met zijn eigen cijfers (`src/engine/runInsight.ts#longRunFacts`): afstand en tijd zonder stilstaan uit het profiel, het tempo daaruit en de gemiddelde hartslag, gevolgd door de reden. Alleen als niets vergeleken kon worden en het onderwerp Lange dagen (drift) aan staat; zonder hartslag blijft de oude reden staan (I-225). Het loopinzicht staat ook bovenaan het logblad, zonder rem.

## Reden

Op een volledig vlakke, rustige lange duurloop verschillen stukjes van ongeveer anderhalve minuut door GPS- en pasruis 15 tot 20 procent van elkaar (variatie 4 tot 6 procent). De oude eis op de ruwe stukjes brak elk blok af voor de 15 minuten en de app zei "geen vlak, rustig stuk". Naspelen met de back-up van de eigenaar bevestigde dat alleen de tempo-eis de oorzaak was.

De variatiecoëfficiënt houdt intervallen buiten die de afvlakking anders zou uitmiddelen (snel en traag stukje om stukje: 17 procent). Een blok dat met de oude regel slaagde, heeft een variatie van hoogstens 4 procent en faalt daar nooit op.

## Gevolg

De berekening is afgeleid, er wordt niets opgeslagen of herschreven: oude en nieuwe lopen gaan door dezelfde regel, ook in de vergelijking met eerdere lopen, de trend en de invloeden. Lopen die eerst geen stuk hadden, krijgen er nu een, dus er kunnen punten bijkomen in efficiëntie en drift. De afvlakking reikt tot twee stukjes buiten een blok: een blok dat vlak voor een duidelijke versnelling eindigt, kan aan de rand een stukje verliezen. `aerobicTrend` (tempo bij zone 2) leest `zone2Pieces` en verandert niet.

## Alternatieven

Alleen de variatiecoëfficiënt: laat een geleidelijk weglopend tempo te makkelijk door. De grens van 8 procent ruimer zetten op de ruwe stukjes: laat ook echte tempowisselingen door. De afvlakking aan de rechterkant afkappen bij het kandidaatblok: duurder en zonder winst op de echte lopen.

## Bron

`docs/backlog.md` I-225 en I-227, naspelen door de coördinator (alleen lezen). Besluit `2026-10-22-loopinzicht.md` (tempo binnen 8 procent), `docs/onderzoek/Loopgegevens en vooruitgang.md`.

## Vervangt

De regel "tempo binnen 8 procent" op de ruwe stukjes uit `2026-10-22-loopinzicht.md`; de rest van dat besluit blijft.

## Terugdraaien

`maxPaceCvPct` en de afvlakking in `steadyBlock` weghalen en weer de ruwe spreiding meten; `longRunFacts` niet aanroepen. Er is niets opgeslagen om terug te zetten.
