# Oefening erbij in een lopende krachttraining, alleen vandaag

Datum: 2026-12-01
Status: voorgesteld (de coördinator neemt aan)

## Besluit

In een lopende krachttraining kun je eenmalig een oefening toevoegen (I-237). Onder de laatste oefening staat een knop met een plusteken en het woord Oefening; hij opent het blad Oefening erbij met een zoekveld en de bibliotheek. Bovenaan staat wat bij deze training past: eerst dezelfde familie als een oefening die er al staat (`src/data/exerciseFamilies.ts`), dan dezelfde hoofdspier (`src/engine/muscleVolume.ts#topMuscles`, de groeigewichten), steeds op naam. Een oefening die al in de training staat komt er niet in. Logica: `src/engine/sessionExtras.ts`; bladen en knop: `src/components/forge/ExtraSheets.tsx`.

De oefening staat alleen in deze sessie en dus alleen in het log van vandaag. Het plan, het sjabloon en `strengthModel` veranderen niet. Na Afronden stelt Forge één vraag, Vaker in deze training?, als je van zo'n oefening minstens één werkset afvinkte. Ja is het Akkoord en gebruikt de bestaande toevoeging uit `2026-11-02-forge-herinrichting.md` (`strengthModel.addedExercises`, hoogstens drie per training, `withAddedExercise`). Nee, sluiten of de terugknop laten alles zoals het was.

Keuzes bij open punten, steeds het advies:

- Bewaren: de lijst staat in het concept (`WorkoutDraft.extra`, optioneel, alleen bekende id's, hoogstens vier). Bij het heropenen plant Forge hem weer achter de training, dus hij overleeft herladen. Geen nieuw opgeslagen veld, geen migratie: het concept is geen back-up en het log is een gewoon log.
- De plek heet `erbij:<id>` en krijgt de rol Extra (`optional`) en het voorschrift van een toevoeging (`addedPrescription`, drie sets).
- Vermoeidheid en opwarmen rekenen mee: de oefening wordt gepland als laatste van de training zoals die nu staat (`planExtra` via `planStateBefore`), precies zoals Forge hem bij heropenen plant. Met Lichter is het voorschrift lichter zoals de rest.
- De tijdsgrens rekent bewust niet mee: de oefening valt er nooit door weg en telt niet in de regel "Ingekort tot". Je koos hem zelf, midden in de training; wegstrepen zou ingaan tegen wat je net deed. De regel onder de klok leest de echte tijd, dus die zegt het wel als je lang bezig bent.
- Weghalen kan in het blad Oefening zolang er geen set van is afgevinkt; afgevinkte sets gaan nooit stil weg. Ruilen werkt zoals bij elke oefening.
- Vol: kan geen van de oefeningen er meer bij (al drie toevoegingen), dan zegt het blad dat eerlijk ("Deze training heeft al 3 toevoegingen. ... past er niet meer bij.") met alleen Begrepen. Past er één van twee, dan noemt Ja de oefening die past en de regel eronder wat niet past.
- Ja schrijft met een tijdsgrens van tien seconden. Lukt het niet, dan zegt het blad dat het plan bleef zoals het was en dat de training in je logboek staat; het log is dan al geschreven.
- Niet bij alleen kijken, niet met MacroFactor als bron (dan is Forge alleen lezen) en niet zonder oefeningen.

## Reden

De eigenaar vroeg op 30 november waarom hij geen oefening kon toevoegen tijdens een training. Een toevoeging kon alleen via een voorstel met Akkoord. "Het doel blijft het doel" en "alles wat de planning verandert is een voorstel met Akkoord": daarom verandert vandaag alleen het log, en de vraag na Afronden is het Akkoord voor volgende keren, met dezelfde lijst en dezelfde grens als het bestaande voorstel.

## Alternatieven

- De oefening meteen in `addedExercises` zetten: verandert het plan stil, tegen de regel van het Akkoord.
- Een eigen veld in de instellingen voor de oefeningen van vandaag: een opgeslagen vorm voor iets wat alleen de sessie aangaat; het concept doet dat al.
- De tijdsgrens laten meerekenen: dan kan een oefening die je net zelf toevoegde direct "weg door je tijdsgrens" zijn.
- Bij vol de vraag weglaten: dan weet je niet waarom Forge niets vraagt.

## Bron

`docs/backlog.md` (I-237, 30 november, eigenaar), `2026-11-02-forge-herinrichting.md`, `2026-12-01-spiergewichten-gedrag-gelijk.md` (de zoeklijst leest de groeigewichten, zoals Ruilen).

## Vervangt

Niets. Vult `2026-11-02-forge-herinrichting.md` aan: een toevoeging kan nu ook na de vraag na Afronden, met hetzelfde Akkoord.

## Terugdraaien

De knop weglaten in `ForgeWorkout.tsx` (`extraButton`). Een concept met `extra` opent dan nog met de oefening erin; een log van vandaag blijft zoals het is. Wat bij Ja in de training kwam haal je weg met Uit deze training halen.
