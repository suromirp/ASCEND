# Krachtblok fase 6: rustig terug met minder sets, zonder gewicht

Datum: 2026-12-07
Status: aangenomen

## Besluit

Rustig terug beginnen (ontwerp hoofdstuk 8, fase 6) geeft na een pauze in kracht alleen minder sets: een week de helft, een week driekwart, daarna je gewone blok. Het gewicht blijft van "Na een pauze lichter beginnen" (`forge-pauze`, 5% minder na meer dan 28 dagen, alleen de eerste training). Er komt geen `weightFactor` en niets stapelt.

Dit vult het punt "twee voorstellen voor één pauze" uit `2026-11-23-terugkeer-na-pauze.md` aan voor kracht na de drempel: Rustig terug beginnen en de rustiger instap bestaan naast elkaar als twee onderwerpen. De instap gaat over de duur van de hele week, Rustig terug over de sets in Forge. Rustig terug past de 5% van de instap niet nog eens toe. Het gewichtsdeel van 8.1 vervalt.

De invulling:

- Plaats: de rij en het blad op Forge op dezelfde plek als fase 5 (`ForgeBlockRows`), plus de regel bovenaan de training in ijsblauw. Liep het blok af tijdens de pauze, dan is de schakelaar aan het blokeinde "Begin rustig terug" en komen de weken in het nieuwe blok (R45).
- Instellingen in het Rekenmodel: "Minder sets na een pauze" (`restartAfterBreak`, advies aan) en "Na hoeveel dagen" (`restartDays`, 14, 21, 28 of 42, advies 28).
- Opslag: per week een rij in `forgePlan[blok].lightWeeks` met `from: 'pauze'`, `rirExtra` 0 (geen extra reserve, alleen minder sets). Liever niet zet `restartAsked` op de dag van je laatste krachtlog, zodat het voor deze pauze niet terugkomt. Beide velden zijn optioneel en worden opgeschoond in `normalizeStrengthSettings`; er is geen migratiestap nodig.
- De eerste week is de week van de eerstvolgende geplande krachttraining binnen zes dagen; zonder zo'n training en zonder actief blok geen voorstel.
- Stoppen met rustig terug zet `undoneAt` op de weken van deze week en later. In de training kan dat alleen zolang er niets is afgevinkt.
- De weken tellen als lichte week voor het maximum van fase 5 (E6.9).
- Zolang er een herstartweek loopt (deze week of later, niet gestopt) biedt het blad aan het blokeinde geen lichte week aan; twee lichte weken achter elkaar is te veel.
- Akkoord aan het blokeinde met de schakelaar Begin rustig terug uit is ook een antwoord: dan staat `restartAsked` net als bij Liever niet.
- Akkoord schrijft voor een week geen tweede rij als er al een actieve rij uit een pauze staat. Stoppen rekent vanaf de latere van vandaag en de dag van de training.

## Reden

Het gewicht had al een regel (`lighterAfterBreak`); een tweede verlaging erbovenop zou de eerste training dubbel lichter maken. Minder sets beperkt spierpijn na een pauze zonder het niveau of de mijlpalen te raken.

## Alternatieven

- Een derde week met alle sets bij lange pauzes (8.1). Niet gebouwd: zonder gewichtsverlaging is die week gelijk aan je gewone blok, dus er valt niets te schrijven. Na meer dan een jaar staat er wel een extra regel in het blad (R50).
- Een leeftijdsgrens (boven 65 hoogstens 14 dagen). De rekenregel bestaat (`restartThreshold`), maar de app kent geen leeftijd; de drempel is de instelling.
- Een hoger niveau pas na een mijlpaal na de pauze (8.4). Niet in fase 6: het staat niet in de bestanden en eisen van de fase.

## Bron

`docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md`, hoofdstuk 8 en fase 6. Besluit van de coördinator op 7 december (eigenaar niet bereikbaar, het advies geldt).

## Vervangt

Het gewichtsdeel van 8.1 in het ontwerp. Vult `2026-11-23-terugkeer-na-pauze.md` aan.

## Terugdraaien

Zet "Minder sets na een pauze" uit; er komt dan geen voorstel meer. Bestaande weken stop je met "Stoppen met rustig terug" of in de code met `restartStopped`. De velden `restartAfterBreak`, `restartDays` en `restartAsked` kunnen blijven staan: zonder de code worden ze genegeerd.
