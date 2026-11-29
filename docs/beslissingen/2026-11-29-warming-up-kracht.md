# Warming-up voor een krachtdag: vervangers, Ruilen, timer en afvinken

Datum: 2026-11-29
Status: aangenomen

## Besluit

De warming-up van een krachtdag (I-176) volgt het ontwerp in `docs/visie/Ontwerp warming-up kracht.md` met de keuzes van de eigenaar van 29 november. Per stap kiest de app een oefening die in je sportschool kan, je kunt hem ruilen, een timer start je zelf en je vinkt af.

- Elke plek heeft een oefening zonder gereedschap. De app kiest de eerste die kan met het gereedschap van je sportschool (`GymProfile.warmupGear`). Zonder die lijst geldt kabel, roeitrainer, fiets en loopband: geen elastiek (keuze van de eigenaar). Op een dag zonder sportschool alleen eigen gewicht.
- Ruilen wordt onthouden per sportschool (`GymProfile.warmupPicks`), met Terug naar advies. Een oefening met gereedschap dat niet in je sportschool staat ("Heb je er een bij je?") geldt alleen vandaag.
- De timer start je zelf (instelling Timer bij de warming-up: Zelf starten, Vanzelf de volgende, Uit). Loopt hij af terwijl het blad open is, dan vinkt de stap zichzelf af; een tik haalt het vinkje weg.
- Op temperatuur telt niet mee in de teller en de minuten.
- De vinkjes en de keuzes voor vandaag staan per training en dag in `localStorage` (`utils/warmupStore.ts`). Ze gaan nooit in het logboek, de export of een `SessionLog`.
- Tekst kort: in de rij alleen naam en hoeveelheid. De uitleg per oefening, Daarna, Weinig tijd en de bronnen staan achter de i in de kop.

Inhoud nog te controleren door de eigenaar, de drie zwakste vervangers (vraag 5 van het ontwerp):

- Rotatie tegen de muur (`rotatie-muur`): isometrisch, elleboog in 90 graden, 5 keer 5 seconden per arm.
- Muurglijders (`muurglijders`).
- Wiegen in de diepe squat (`squat-wiegen`).

Zonder antwoord gaan ze live met deze markering; ze staan achteraan in hun plek en komen alleen als advies als er niets anders kan.

## Reden

De eigenaar heeft geen elastiek in zijn sportschool en wil vervangers, een optionele timer en mooi afvinken. Wat telt is schouderblad en rotator cuff aan het werk, of enkel en heup los; de band zelf is niet het punt (`docs/onderzoek/Warming up voor krachttraining.md`). De vervangers zijn afgeleid en niet los onderzocht; de uitleg achter de i zegt dat.

## Afwijkingen van het ontwerp

- De aftelling gebruikt een eigen `formatCountdown` (m:ss) in `engine/warmupPlan.ts`; `formatClock` is een tijd van de dag.
- De instelling Timer bij de warming-up staat in Je sportschool, naast Warming-up (het gereedschap), niet als eigen rij onder Forge: Forge zit op het plafond van 12 rijen (`settingsLayout.test.ts`).
- De rij in Je sportschool heet Warming-up, niet Opwarmen: Forge heeft al een rij Opwarmen (de opwarmsets).
- De notities, Daarna, Weinig tijd en de bronnen staan achter één i in de kop (keuze van de eigenaar), niet altijd zichtbaar en niet onderaan.
- Zonder sportschool gaat een gekozen oefening alleen naar de keuze voor vandaag, want er is geen profiel om in te onthouden.
- "Elastiek in je sportschool zetten" opent Je sportschool in Instellingen, met de rij Warming-up erin; het binnenblad zelf opent niet vanzelf.
- Geen aparte grens voor een traag profiel: het blad leest de instellingen die al in het geheugen staan en rekent live mee.
- Opslag: geen migratiestap. `warmupGear`, `warmupPicks` en `warmupTimer` zijn optionele velden die bij het lezen worden gecontroleerd, net als `spotterRack`; een oude back-up zonder die velden blijft geldig (test in `storage/backup.test.ts`). Ze tellen niet mee in de sleutel van het rekenmodel, dus Ruilen rekent de krachthistorie niet opnieuw.

## Alternatieven

- Ruilen alleen voor vandaag: eenvoudiger, maar dan kies je elke keer opnieuw dezelfde vervanger.
- De timer vanzelf laten lopen: sneller, maar het vinkje is dan niet meer jouw handeling.
- Elastiek standaard aan: klopt niet met de sportschool van de eigenaar.

## Bron

`docs/visie/Ontwerp warming-up kracht.md` (keuzes van de eigenaar van 29 november), `docs/onderzoek/Warming up voor krachttraining.md`, Andersson e.a. 2017 (schouderprogramma), Behm e.a. 2016 (rekken).

## Vervangt

Niets. Vult `docs/beslissingen/2026-10-23-opwarmen-per-spiergroep.md` aan: de opwarmsets blijven in Forge.

## Terugdraaien

Het oude blad staat in de geschiedenis van `src/components/WarmupSheet.tsx`. De velden op het profiel mogen blijven staan; zonder blad worden ze niet gelezen. `localStorage`-sleutel `ascend.opwarmen` mag weg.
