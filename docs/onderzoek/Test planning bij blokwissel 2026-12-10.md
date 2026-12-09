# Test planning bij blokwissel (2026-12-10)

Testpersoon: planning rond een Krachtblok-wissel met "Nu al laten ingaan". Alle data is nagemaakt (demo-programma, nagebootste klok: woensdag 2026-12-09, weken vanaf 12-07). Er is geen back-up van de eigenaar gebruikt en niets in de code is aangepast. Ik heb de engine (`computeStrengthPlacementPlanForCommittedRange`, `applyPlanChangeItems`) direct aangeroepen en op opslagniveau de acceptatie nagebootst met de repos, gevolgd door drie keer de openingsronde (`syncProgramHorizon`, `runWeeklyPrescriptionStep`). Geen browser en geen Lookout.

Zekerheid per bewering: [Zeker] is waargenomen, [Waarschijnlijk] is een sterke afleiding, [Gok] is invulling.

Belangrijke voorbehoud: mijn opzet had geen doel (`goalOverviews` leeg). Daardoor hebben alle niet-krachtsessies relevantie 0 en zijn het allemaal kandidaten voor de ruil in bevinding 1. Met een echt doel kan een deel beschermd zijn. Dat heb ik niet nagelopen.

## Samenvatting

Zes bevindingen: twee hoog, drie midden, één laag. Wat goed ging: een tweede Akkoord verandert niets, de openingsronde na Akkoord is na de eerste keer stabiel, een sessie met log wordt niet vervangen, logs worden nergens aangeraakt, de voorspelvariant (zonder "Nu al") raakt week 0 en 1 niet.

## Bevindingen

### 1. De planningsronde verplaatst na Akkoord stil een training, zelfs op een dag met een log (hoog)
- Stappen: demo-programma, vandaag wo 9-12, LoA gelogd vandaag. Nieuw blok 3x (UpA, LoB, UpB). Nu al laten ingaan, Akkoord. Daarna een opening draaien.
- Verwacht: na Akkoord verandert de planning niet meer zonder nieuw voorstel. Geen tweede beenzware training op een dag met een logged beenzware training.
- Gezien: [Zeker] de opening meldt twee reparaties en past ze zonder voorstel toe: "Lange duurloop: zo 13-12 naar wo 9-12" en "Bovenlichaam B: vr 11-12 naar za 12-12". Resultaat in week 0: woensdag Lange duurloop plus LoA met log (beenzwaar op dezelfde dag), zondag leeg, zaterdag LoB plus UpB (twee krachtsessies op één dag).
- Ernst: hoog. Stille wijziging, 48-uursregel geschonden, en de reparatie schuift een duurloop naar vandaag.
- Bestand: `src/storage/` openingsronde, `syncProgramHorizon` (reparatiestap); oorzaak is de toestand die Akkoord achterlaat (zie bevinding 2 en 3). Exacte regel niet gevonden, [Gok] in de reparatiestap van `syncProgramHorizon`.

### 2. De ruil-terugval haalt een training weg zonder de 48-uursregel te controleren (hoog)
- Stappen: engine, asOf woensdag, 4x blok (UpA, LoA, UpB, LoB) tegen weekindeling ma UpA, di Easy, wo LoA, vr UpB, za Tempo, zo Lange duurloop.
- Verwacht: LoB komt op een plek die minstens 48 uur van de lange duurloop en de andere beenzware dagen ligt, of er komt geen wijziging.
- Gezien: [Zeker] `pickSwapCandidate` verwijdert zaterdag Tempo en voegt LoB toe op diezelfde zaterdag, de dag voor de lange duurloop op zondag. In een variant wordt een TEST verwijderd, en in een andere (asOf zondag) de lange duurloop van vandaag zelf. De zwaarte-afstand wordt in deze terugval niet getest, alleen `dayHasRoomFor`.
- Ernst: hoog. Raakt het Nooit-punt "twee beenzware sessies binnen 48 uur" en een test verdwijnt voor een krachtsessie. Voorbehoud: zonder doel (zie boven).
- Bestand: `src/engine/weekReconciliation.ts` regel 58 tot 112 (`pickSwapCandidate`) en 541 tot 590 (ruil-terugval).

### 3. Afstand tussen zware dagen wordt alleen binnen dezelfde week gecontroleerd (midden)
- Stappen: engine, zelfde opzet. Zondag heeft de lange duurloop; het nieuwe blok plaatst LoA of LoB op maandag van de volgende week.
- Verwacht: een beenzware sessie landt niet 24 uur na de lange duurloop.
- Gezien: [Zeker] LoB op 12-14 (maandag) volgt direct op de lange duurloop van 12-13. `hardValidDates` kijkt alleen naar `weekSessions` van die ene week. [Waarschijnlijk] omdat `longRunThenLegs` standaard uit staat, zou dit 48 uur moeten zijn.
- Ernst: midden.
- Bestand: `src/engine/weekReconciliation.ts` regel 213 tot 230 en 362 tot 413.

### 4. Vervangen trainingen blijven als grijs kruis tussen de nieuwe staan (midden)
- Stappen: Nu al laten ingaan met een blok dat andere sessies bevat. Bekijk week 0 en 1.
- Verwacht: een vervangen sessie verdwijnt of staat duidelijk apart.
- Gezien: [Zeker] dit is de klacht van de eigenaar, en structureel. 'remove' zet `status: 'skipped'` (`proposalEngine.ts` regel 277 tot 289). De rij blijft in de dag, bijvoorbeeld "do: Rustige(x) + UpA". Wisselen van blok A naar B naar A geeft vier grijze rijen in dezelfde weken. Er bestaat een `discard: true` dat de rij echt weghaalt, maar dat wordt alleen gezet bij leaveProposal, horizonChange en weekReplan, niet bij deze route. [Gok] dat grijze rijen als "gemist" of afgevallen meetellen; `streak.ts` en `weekLogs.ts` rond regel 101 tot 106 niet verder nagelopen.
- Ernst: midden.
- Bestand: `src/engine/proposalEngine.ts` 277 tot 289, `src/state/strengthAndReplan.ts` 179 tot 217.

### 5. Een training die de gebruiker zelf heeft overgeslagen komt terug (midden)
- Stappen: UpB overgeslagen op vrijdag, of LoA vandaag overgeslagen. Nieuw blok bevat die sessie nog. Nu al, Akkoord.
- Verwacht: een eigen skip blijft staan, of het voorstel zegt dat hij terugkomt.
- Gezien: [Zeker] `familySessions` laat overgeslagen rijen weg, dus de sessie telt als ontbrekend. Gevolg: UpB wordt vandaag toegevoegd en LoA verschuift naar donderdag; LoA (vandaag overgeslagen) wordt donderdag toegevoegd. Het gebeurt wel via een voorstel met Akkoord, maar zonder uitleg dat een skip wordt ongedaan gemaakt. Ook een zelf verplaatste sessie (lock) wordt verwijderd als het nieuwe blok hem niet heeft; dat is informatief, via voorstel.
- Ernst: midden.
- Bestand: `src/engine/weekReconciliation.ts` regel 295 tot 305.

### 6. Een week kan te veel krachtsessies hebben na een log op een sessie buiten het nieuwe blok (laag)
- Stappen: UpA gelogd, nieuw blok bevat UpA niet (LoB, UpB, LoA).
- Verwacht: een week met 3 krachtsessies voor een blok van 3.
- Gezien: [Zeker] logged sessie buiten het doel telt niet mee, dus week 0 eindigt met 4 (log plus 3). Bij een 2x blok: 3. Dat is deels bedoeld (log beschermd), maar de week is zwaarder dan het blok. Let op: mijn poging met een gelogde training op maandag leverde niets op omdat de nagebootste datum woensdag was; de gelogde variant is getest met een log van vandaag en in de engine.
- Ernst: laag.
- Bestand: `src/engine/weekReconciliation.ts` regel 295 tot 305; `src/engine/strengthScheduling.ts` regel 220 tot 252.

## Wat goed ging

- Tweede Akkoord na "Nu al laten ingaan" is idempotent: nul wijzigingen, in alle vier de opslagscenario's.
- Drie openingen achter elkaar: na de eerste is alles stabiel (zie bevinding 1 voor wat de eerste doet).
- Logs: geen enkele log gewijzigd, een sessie met log is nergens vervangen of grijs gemaakt.
- Voorspelvariant zonder "Nu al": alleen week 2 en later, week 0 en 1 ongewijzigd.

## Niet getest

- Waarom de wizard het blok twee keer maakte: `acceptKrachtblok`, `activateStrengthProgram` en `restartProgram` roepen allemaal het activeren aan. [Gok] dat een dubbele klik of dubbele aanroep van `restartProgram` plus `activateStrengthProgram` zonder `planSettled` het blok twee keer schrijft. Niet bewezen.
- Een voltooid (verleden) blok, een duurloop of test in een echt doel, golden scenario's A en C (`planGolden.test.ts` niet gedraaid), de browser en de weergave.
- Lock of verplaatsing en daarna een nieuw blok, behalve de verwijdering in bevinding 5.

## Werkwijze

Ongeveer 55 minuten. Eerste engine-proef gaf onzin omdat ik `weekDates` met een niet-maandag aanriep; de uitkomsten daarvan zijn weggegooid. Wat werkte: engine rechtstreeks aanroepen met een nagemaakte week en daarna de openingsronde erachteraan, dat laat meteen zien wat de ronde terugzet. Tip: voeg een testhulp toe die een weekindeling in één regel per week afdrukt; ik moest die zelf bouwen.
