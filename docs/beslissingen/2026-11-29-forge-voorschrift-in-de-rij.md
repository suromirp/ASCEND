# Forge: het plan weer in de rij, minder tekst boven de tabel, twee keuzes bij Over vindbaar

Datum: 2026-11-29
Status: aangenomen

## Besluit

Volgens `docs/visie/Ontwerp Forge voorschrift in de rij.md`, door de eigenaar goedgekeurd (I-177, I-180, I-179).

- Kolom Plan terug (I-177): de tweede kolom van de tabel toont per set het plan, `27,5 kg × 7-9`, bij tot falen of een open set `30 kg × 7+`. Een tik op de kop wisselt naar Vorige keer. De kop is een knop van 44 px hoog (`-my-3.5 h-11`). De kolomnaam volgt `forgeLabels(words).plan`: Plan in Gewoon, Voorschrift in Vaktaal. In de stand Vorige keer zegt de kop `Vorige`, de schermlezer zegt "Vorige keer". Dit vervangt het eerste punt van `2026-11-26-forge-herinrichting-rest.md` (de tweede kolom is altijd Vorige keer). De rest van dat besluit blijft staan.
- De keuze geldt alleen binnen de training: `WorkoutDraft.column` (optioneel) bewaart hem in het concept, elke nieuwe training begint op Plan. Alleen `previous` wordt bewaard. Een concept zonder het veld opent op Plan (`columnOfDraft`). Geen nieuwe instelling.
- Minder tekst (I-180): de ondertitel met de zin van het voorschrift, de regel "Rust 2:00 tussen sets", de terugval "0 van 4 sets" en het citaat met de reden zijn van de kaart. Onder de naam staat één regel, `Bijwerk · Rust 2:00` (na een ruil `· voor ...`). Waarom zo is de bestaande `InfoButton` achter die regel, alleen als er een reden is (niet in een samengeklapte oefening en niet in een training om mee te kijken); hij opent het blad Oefening, waar de reden bovenaan staat. De zin van `prescriptionLine` blijft als onzichtbare beschrijving van de tabel (`sr-only`, `aria-describedby`) voor de schermlezer.
- Tot falen (engine): `targetParts(row, exercise)` geeft `{ lead, reps }` zodat een regel alleen tussen gewicht en herhalingen breekt; `targetText` is er een string van, en de bestaande tests bleven gelijk. `overFace(row, value)` geeft `F` bij tot falen zolang de waarde 0 is, anders het getal (5 en hoger als `5+`). Het rondje Over (`RirBubble`, nieuwe prop `face`) toont dus `F`; Herh. blijft een invoervak.
- De waarschuwing is een eigen veld, `WorkoutExercise.notice` (I-177 vraag 4): `planExercise` plakt `rx.notice` niet meer voor `reason`. Ze staat zichtbaar onder de kop als amberkleurige regel met `border-l-2` (`--color-warning`, zoals `barLine`) en ook bovenaan in het blad Oefening in `ForgeMenus.tsx`.
- Het blad Zo lees je dit (`ForgeReadSheet.tsx`) kreeg een regel voor `F` en onderaan de twee keuzes bij Over (I-179): Afvinken telt als het doel (schakelaar, alleen met Kracht meerekenen aan) en Hoeveel over na een set (drie keuzes met de korte namen en de zin van de gekozen). Ze schrijven naar dezelfde opslag als de pagina Forge in Instellingen (`strengthModel.assumedCounts`, `quickRirMode` en `quickRir`) met dezelfde opties (`CHOICES.rirSnel`); er is geen tweede bron en geen nieuwe instelling.
- Instellingen (I-179): beide stonden in een rij onder Geavanceerd (de bundels Rekenmodel en Bij het invullen). Ze zijn nu een eigen rij in de sectie In de sportschool op de pagina Forge (`place: { row: true }`). De Forge-pagina heeft daardoor 15 rijen; het plafond in `settingsLayout.test.ts` ging van 13 naar 15. `BUNDLE_MODEL` en `BUNDLE_FILL` in `settingsSummary.ts` tellen ze niet meer mee, dus de samenvatting van Rekenmodel en Bij het invullen telt er één minder (`10 aangepast` werd `9 aangepast` in de foto). Zoeken springt nu naar de rij zelf in plaats van naar het blad.

## Wat ik vond in forgeDraft.ts (notice zonder migratie)

Het plan wordt bij het openen opnieuw opgebouwd (`resumeDraft` en `mergeDraft` in `engine/forgeInput.ts`): een oefening die je niet aanraakte krijgt het nieuwe plan, met `notice` apart. Een aangeraakte oefening uit een concept van voor deze wijziging houdt zijn oude `reason`, waar de waarschuwing nog voor geplakt staat, en heeft geen `notice`. Dat toont dezelfde zin, alleen weer achter het icoon in plaats van als amber regel. Het veld is optioneel, niets wordt gelezen dat ontbreekt, dus geen migratie en geen versiesprong van het concept. Ook `column` is optioneel.

## Eigen keuzes buiten de opdracht

- Chip, tikdoel en `Icon`: het wisselteken `ruilen` staat op 14 px naast het woord in de kop.
- In een training om mee te kijken (`readOnly`) werkt de kop ook (in het geheugen van het scherm); het icoon Waarom zo staat er niet.
- Bij een samengeklapte voltooide oefening (de kop is dan zelf een knop) staat het icoon er niet: een knop in een knop kan niet. De reden staat dan nog in het menu van de oefening.
- De rustregel staat nu ook in een training om mee te kijken (eerder `N sets`).
- Het label van het rondje bij tot falen is `Tot falen, set 1, tik om je eigen waarde in te vullen` (in RIR-woorden `... je eigen RIR ...`).
- De Forge-pagina krijgt twee rijen erbij (hierboven), en de test `forgeOpwarmen.test.ts` die op `reason` de waarschuwing las, leest nu `notice` (zie het commitbericht).

## Reden

Het voorschrift per set stond na de herinrichting van 26 november nergens meer (I-177), en de kaart had te veel tekst boven de tabel (I-180). De kolom zegt per set wat de zin zei. De twee keuzes bij Over waren alleen via Geavanceerd te vinden terwijl je ze in de training nodig hebt (I-179).

## Alternatieven

Het bereik of F in het vak Herh. zetten: dat maakt van een invoer een label. Twee kolommen (Plan en Vorige) tegelijk: past niet op 360 px. De cel van Plan tikbaar maken (overnemen): blijft in het blad Set. Een onthouden keuze voor alle trainingen: de eigenaar koos alleen binnen de training. De twee instellingen in het blad Zo lees je dit alleen als link naar de instellingenpagina: dat zou de training uit lopen, terwijl het wijzigen ter plekke één tik is.

## Bron

`docs/visie/Ontwerp Forge voorschrift in de rij.md`, `docs/beslissingen/2026-11-26-forge-herinrichting-rest.md`, I-177, I-179 en I-180 uit de Inbox.

## Vervangt

Het eerste punt (kolom Voorschrift weg) van `2026-11-26-forge-herinrichting-rest.md`. De rest van dat besluit blijft gelden.

## Terugdraaien

De commit van dit besluit terugzetten. In het concept blijft hooguit `column: 'previous'` staan, dat een oudere versie negeert; er is niets opgeslagen dat weg moet.
