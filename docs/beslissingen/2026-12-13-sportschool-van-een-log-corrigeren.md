# Sportschool van een log corrigeren

Datum: 2026-12-13
Status: aangenomen

## Besluit

De eigenaar kan de sportschool van een krachttraining corrigeren, tijdens en na de training (I-415). Tijdens een lopende training blijft Wisselen beschikbaar, ook na de eerste set: de sets die je nog niet deed rekenen opnieuw met de nieuwe sportschool, de sets die je deed blijven staan, en het log krijgt bij Afronden de sportschool die dan gekozen is. Na afloop komt in het logblad een rij Sportschool met Wijzigen, als terug te zetten laag over het log. Dat is de zevende uitzondering op append-only, op verzoek van de eigenaar en terug te zetten.

## Reden

De eigenaar trainde in Basic-Fit terwijl Forge Movement gym toonde. Het log kreeg de verkeerde sportschool (`gymProfileId`, vastgelegd bij het maken van het log) en telde daardoor mee voor de toestelgewichten en het voorschrift van de verkeerde sportschool (besluiten `2026-10-26-gewichten-per-toestel.md` en `2026-12-12-apparaten-per-sportschool.md`: `countsForProfile`, `gymView`). Tijdens de training kon wisselen alleen voor de eerste set; daarna zat je vast aan wat Forge toonde.

## Wat er gebeurt

**Tijdens de training (a).** Wisselen blijft naast "Sportschool: ..." staan zolang de training niet alleen-lezen is. Het veiligste gedrag, in volgorde:

1. Wat je deed blijft precies staan: elke afgevinkte set, elke set die je zelf aanpaste, elke set die je zelf toevoegde.
2. Wat je nog niet deed rekent opnieuw met de nieuwe sportschool, alleen voor oefeningen op een toestel (`gymDevice.ts#gymBound`). Een stang, dumbbells of eigen gewicht blijft zoals het was, ook wat Forge daarin al bijstuurde. De sets houden hun id, dus de set die aan de beurt is blijft dezelfde. Het toestel krijgt de regel, de meetset en de Vorige-kolom van de nieuwe sportschool (`engine/gymSwitch.ts#regymWorkout`).
3. Heb je bij een toestel sets toegevoegd of weggehaald, of de oefening geruild, dan past het plan niet meer op de rijen. Dat toestel rekent niet opnieuw en het blad noemt het bij naam.
4. Het log krijgt de sportschool die actief is op het moment van Afronden. Dat is het bestaande gedrag (`forgeLogInput` leest het actieve profiel); het blad zegt het nu.
5. Eén zin in het keuzeblad en onder de regel nadat je koos: "Je gedane sets blijven staan. Wat je nog niet deed rekent opnieuw met X, en dit log hoort bij X."
6. Bewaren heeft een tijdsgrens van 8 seconden; lukt het niet, dan staat er "Wisselen lukte niet. Probeer het opnieuw." en blijft de training zoals hij was.

Wisselen is een wisseling van de actieve sportschool in de instellingen, zoals het was. Wie daarna een andere training start, begint in die sportschool.

**Na afloop (b).** In het logblad van een krachttraining staat een rij Sportschool (de sportschool zoals hij geldt, met "Was ..." als er gecorrigeerd is) en Wijzigen, zodra er meer dan één sportschool is of er al een correctie ligt. Het blad toont de sportscholen; kiezen schrijft de laag, "Terugzetten" haalt haar weg. Schrijven heeft een grens van 15 seconden en een zichtbare uitkomst.

- De laag is `SessionLog.gymCorrection` (`wasGymProfileId`, `nowGymProfileId`, `at`). `gymProfileId` zelf wordt nooit herschreven. Het veld `wasGymProfileId` is de vingerafdruk: de correctie geldt alleen zolang `gymProfileId` van het log nog dat is (afwezig is ook een waarde). Past ze niet meer, dan wordt ze zonder fout genegeerd en blijft ze terug te zetten ("Geldt niet meer").
- Alles leest de sportschool van een log via `engine/gymCorrection.ts#effectiveGymProfileId` (of `gymField`): de geschiedenis per oefening (`strengthHistory.ts`), de kalibratie (`forgeCalibration.ts`) en de toestelgewichten (`toestelStanden.ts#usedKgFromLogs`). `countsForProfile` en `gymView` lezen daarmee vanzelf de laag mee: ze krijgen sessies waarvan de sportschool al de geldende is. Een scantest (`gymCorrection.scan.test.ts`) laat elk nieuw bestand dat `log.gymProfileId` rauw leest falen, tenzij het met reden op de lijst staat.
- Zonder correctie, of met één sportschool, geeft de selector precies `gymProfileId` terug: niets verandert.
- Opnieuw wijzigen vervangt de vorige correctie; de vingerafdruk is altijd het log zoals het is. Terug naar wat het log zelf zegt geldt als Terugzetten, niet als nieuwe laag.
- Een log zonder sportschool (van voor 26 oktober, of niet bekend) kan er een krijgen; Terugzetten maakt het weer een log zonder sportschool, dat voor elke sportschool telt.
- Wat er in het log staat blijft staan. Een meetset of startschatting die Forge die dag deed zit in het verloop (`forgeLog`) en blijft zoals hij was; de laag zegt alleen waar het log voortaan telt. De gewichten die je schreef zijn echt wat er hing, dus ze horen bij de sportschool waar je was. De laadwijze van een toestel met schijven (`exerciseMachine`) wordt gelezen met de regel van de sportschool die nu geldt, op de dag van het log.
- Wat een gecorrigeerd log ook doet: de sets, de duur, de oefeningen en de planning veranderen niet; geen gehaalde stap en geen toestelstand wordt geschreven.
- Samenvoegen bij een import laat een bestaand log staan (zoals bij `exerciseCorrections`), vervangen neemt de laag mee.

## Zevende uitzondering op append-only

Op verzoek van de eigenaar (I-415, 13 december 2026) en terug te zetten: de lijst in `CLAUDE.md` en `docs/architectuur/historie-en-logs.md` telt nu zeven. De eerder genoemde zes blijven wat ze waren. Het verschil met de andere is klein: het gaat om één veld dat zegt waar een training telt, en de originele waarde blijft in het log staan.

## Opgeslagen vorm

`SessionLog.gymCorrection` is optioneel en additief. Een oude back-up heeft het veld niet en werkt zoals altijd; een nieuwe back-up neemt het mee in leesbare JSON. Het schemanummer van de back-up gaat niet omhoog, net als bij `exerciseCorrections`. De importstap `storage/migrationsLogs.ts#migrateLogGymCorrection` laat een hele correctie staan en haalt alleen het veld weg als het kapot is; het log blijft altijd. Een oudere versie van de app die een back-up met dit veld inleest, negeert het veld en leest het log als van de oorspronkelijke sportschool.

## Alternatieven

- `gymProfileId` van het bestaande log overschrijven. Valt af: historie wordt niet herschreven en het kan niet terug.
- Alleen de wissel tijdens de training. Valt af: de eigenaar merkt het ook pas na afloop.
- Bij een wissel tijdens de training ook de gedane sets omrekenen. Valt af: wat je typte is echt wat er hing; omrekenen verzint getallen.
- Bij een wissel alle sets opnieuw plannen, ook de gedane. Valt af: gedane sets mogen niet bewegen.
- Een lijst correcties per oefening, zoals `exerciseCorrections`. Valt af: een log heeft één sportschool; één veld volstaat.

## Bron

Backlog I-415 (13 december 2026, eigenaar); besluiten `2026-10-26-gewichten-per-toestel.md`, `2026-12-12-apparaten-per-sportschool.md` en `2026-12-01-dit-was-eigenlijk.md` (het patroon).

## Vervangt

Niets. Vult `2026-10-26-gewichten-per-toestel.md` aan: de zin "Een bestaande log wordt nooit herschreven" geldt voor `gymProfileId` zelf nog steeds, de laag erover is nieuw.

## Terugdraaien

De rij Sportschool uit het logblad halen en `effectiveGymProfileId` altijd `log.gymProfileId` laten teruggeven; het veld `gymCorrection` blijft dan ongebruikt in het log staan. De wissel tijdens de training terugdraaien kan met `!started` weer terug in `ForgeWorkout.tsx` (de knop) en het weghalen van het pad in `applyStrength`.
