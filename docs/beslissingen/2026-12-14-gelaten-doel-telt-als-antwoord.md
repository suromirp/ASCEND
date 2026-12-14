# Een gelaten doel telt als antwoord, standaard aan

Datum: 2026-12-14
Status: aangenomen op verzoek van de eigenaar, 14 december 2026

## Besluit

Een afgevinkte werkset waar je zelf aan zat (minder herhalingen of een zwaarder gewicht dan Forge vroeg) en waar je het doel in het bolletje liet staan, telt als je eigen RIR. Dat is de gewone werking: de instelling Gelaten doel telt als antwoord bestaat (elke keuze is instelbaar), maar advies en standaard zijn Aan. Het raakt het leren van vermoeidheid (`learnFatigue`, `learnAfterHard`, `learnCross`), de stap zwaarder (`topReached`), de voorspelling in Hoe goed kent Forge je en de harde sets voor Vermoeidheid tussen oefeningen. Het is een regel bij het lezen: een log wordt nooit herschreven.

In de woorden van de eigenaar: het RIR-bolletje klopt altijd, hij past het aan als het niet klopt.

Wat er vastligt:

- Aangeraakt is lezen, geen nieuw veld (`assumedSets.ts#leftTargetAnswers`): `rirAssumed`, met minder herhalingen dan `repsAsked`, of een zwaarder gewicht dan Forge als laatste in de rij zette (`forgeKg`, anders `weightKgAsked`). Een gewicht dat Forge zelf lichter of zwaarder zette is geen aanraking; lichter dan gevraagd met evenveel herhalingen blijft zoals het was (dat houdt de stap tegen). Meer herhalingen dan gevraagd blijft bij regel 4 (`confirmedRir`, de helft van het verschil telt).
- Oude logs en ingelezen logs zonder `repsAsked` blijven aangenomen: nooit geraden. Een set zonder bolletje (zonder `rir`) blijft onbekend.
- Een set waar kilo's, herhalingen en RIR allemaal Forges eigen getallen zijn, bevestigt de voorspelling (afwijking 0 in Hoe goed kent Forge je) en houdt de kracht vast zoals nu (`confirmedAssumed`), maar telt niet als nieuwe meting: hij komt niet in het leren van vermoeidheid en tilt de kracht niet op.
- Met de instelling aan vraagt Forge na een te korte set niet meer hoeveel je over had: het bolletje is al je antwoord. Bij een zware set, de meetset en de eerste drie trainingen van een oefening blijft de vraag.
- De amberzin bij Hoeveel over op Uit ("Forge leert dan niet van een set die te zwaar was en waar je het doel liet staan") staat alleen nog als ook Gelaten doel telt als antwoord uit staat.
- Een wissel van de instelling verandert `strengthModelKey` en `checkModelKey`: de historie telt dan één keer opnieuw, een lezing, geen schrijfactie. Een gewicht kan na het aanzetten iets zakken na een training die te zwaar was; dat is de bedoeling.
- Een set met meer herhalingen dan gevraagd is ook in de voorspelling geen meting (regel 4).
- Eén melding op de Forge-pagina, alleen als je logs een set hebben die hiermee anders telt: "Forge leert nu ook van sets waar je het doel liet staan. Je gewichten kunnen iets zakken." met Begrepen (`leftNoticeSeen`, raakt geen getal).
- De eenmalige vraag "Kijk je na elke set naar het bolletje?" uit het ontwerp komt er niet: de eigenaar heeft het antwoord gegeven en het is de standaard.

## Reden

De eigenaar kijkt na elke set naar het bolletje en tikt alleen als het anders was. Het log kan een bewust gelaten doel niet onderscheiden van een set waar niemand naar keek: beide staan er als `rirAssumed`. Zonder deze regel leerde Forge juist het minst van een training die te zwaar was, want een set onder de gevraagde herhalingen telde niet als bevestigd. Het eerdere antwoord van die ochtend (standaard uit, pas na één vraag) is door hem zelf vervangen, later op 14 december, na een melding uit de Fable-profielsessie.

Het risico staat er open bij: wie het aantal verlaagt na een set tot falen en nooit naar het bolletje kijkt, telt met deze regel te gunstig. Daarom blijft de instelling, met één zin uitleg, en gaat een afwijkend resultaat via het bolletje en via Terugzetten.

## Alternatieven

- Standaard uit, na een eigen Ja (het ontwerp en het eerdere antwoord): vervangen door de keuze van de eigenaar.
- Een bewuste bevestiging per set (een tik op het bolletje, ook als het klopt): een tik meer per set voor iemand die al kijkt.
- Gelaten doelen vertrouwen op grond van hoe vaak iemand zelf wijzigt: een gok over een persoon.

## Bron

`docs/visie/Ontwerp Forge volume en eerlijkheid 2026-12-14.md`, hoofdstuk 1, en het voorstel `2026-12-14-hoeveel-over-eerlijk.md` (herziene versie 573a0401). `docs/onderzoek/RIR en RPE in krachtapps.md`. Antwoord van de eigenaar op I-429, 14 december, doorgegeven door de coördinator.

## Vervangt

Het voorstel `2026-12-14-hoeveel-over-eerlijk.md` voor wat de standaard (uit), de eenmalige vraag en de melding betreft; de rest van dat voorstel, de teksten bij Uit en het blok Hoe goed kent Forge je, blijft.

Het wijkt af van, zonder ze te herschrijven, alleen voor een aangeraakte set met een gelaten doel en alleen met de instelling aan: `2026-11-08-forge-afvinken-doel.md` (regel 6 en 7: aangenomen sets tellen niet voor het leren van vermoeidheid en klaar voor je doel), `2026-11-09-hoe-goed-kent-forge-je.md` (een afgevinkte set zonder eigen RIR zegt niets) en `2026-11-11-forge-kern-zichtbaar.md` (punt 6 en 7). Voor een set waar alles van Forge was en voor oude of ingelezen logs gelden ze ongewijzigd.

## Terugdraaien

Zet Gelaten doel telt als antwoord uit: het gedrag van voor dit besluit. Er is niets opgeslagen behalve de keuze; geen log en geen plan is veranderd.
