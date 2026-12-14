# Het bolletje telt als antwoord, en Hoeveel over op Uit zegt wat het kost

Datum: 2026-12-14
Status: voorgesteld

## Besluit

Een set die je zelf aanraakte en waar je het doel in het bolletje liet staan, telt als jouw antwoord, na een eigen Ja en als instelling. De keuze Uit bij Hoeveel over na een set blijft bestaan en zegt wat hij kost, bij de instelling, in de uitleg en in het blok Hoe goed kent Forge je.

Wat er vastligt als dit wordt aangenomen:

- Aangeraakt is lezen, geen nieuw veld: de herhalingen wijken af van wat Forge vroeg (`repsAsked`), of het gewicht van wat Forge als laatste zette (`forgeKg`, anders `weightKgAsked`). Een gewicht dat Forge zelf lichter of zwaarder zette is geen aanraking.
- Zo'n set telt met het doel als RIR in het leren van vermoeidheid, in klaar voor je doel en in de Voorspelling van Hoe goed kent Forge je. Een regel bij het lezen, ook voor logs sinds 9 november; een log wordt nooit herschreven.
- De instelling staat in Forge, Rekenmodel: Gelaten doel telt als antwoord. "Liet je bij een set die anders ging het doel staan, dan rekent Forge dat als wat je over had." Standaard uit. Forge vraagt het één keer, zodra je in vier weken minstens vijf keer zelf een bolletje wijzigde: "Kijk je na elke set naar het bolletje? Dan telt een doel dat je laat staan als jouw antwoord." Ja, dat doe ik of Niet nu. Nooit stil aan.
- Na het Ja één melding dat de gewichten iets kunnen zakken, met Begrepen. Met de instelling aan komt de losse vraag na een te korte set niet meer; bij een zware set en de meetset wel.
- Bij Uit staat: "Forge vraagt nooit. Een doel dat je laat staan telt dan niet als jouw antwoord als een set anders ging." Met beide uit in amber: "Forge leert dan niets van een training die te zwaar was."
- Hoe goed kent Forge je toont wat meetelt en wat niet, met de knop Laten meetellen. Het blok zegt nooit dat je iets niet invulde.
- De alinea over het bolletje van de tak `claude/forge-rir-bolletje` gaat mee in het werkbriefje Forge.

## Reden

De eigenaar kijkt na elke set naar het bolletje en tikt alleen als het anders was (I-429, door hem bevestigd op 14 december). Het log kan een bewust gelaten doel niet onderscheiden van een set waar niemand naar keek: beide zijn `rirAssumed`. Een set onder de gevraagde herhalingen met een gelaten doel is daardoor niet bevestigd en valt buiten het leren van vermoeidheid en de voorspelling. Een training die te zwaar was leert Forge zo het minst. De losse vraag was de ene tik die dat antwoord vastzette; Uit haalt hem weg zonder dat de instelling dat zegt.

Het RIR-verslag sluit aangenomen sets uit van het leren omdat de herhalingen dan de eigen voorspelling van Forge zijn. Dat geldt niet voor een set waarin je zelf het aantal veranderde.

## Alternatieven

- Een bewuste bevestiging per set: een tik op het bolletje, ook als het klopt. Eerlijker in het log, maar een tik meer per set voor iemand die al kijkt. Blijft de tweede keuze voor de eigenaar.
- Gelaten doelen vertrouwen op grond van hoe vaak iemand zelf wijzigt, zonder te vragen. Niet gekozen: dat is opnieuw een gok over een persoon. De telling bepaalt alleen wanneer de vraag komt.
- De te korte set met de helft van het doel lezen (de eerste versie van dit voorstel). Geschrapt: het wantrouwt een eerlijke meting.
- Uit weghalen. Niet gekozen: het raakt de regel dat elke keuze instelbaar is en de eigenaar had een goede reden. Kan bij I-411 alsnog.

## Bron

`docs/visie/Ontwerp Forge volume en eerlijkheid 2026-12-14.md`, hoofdstuk 1. `docs/onderzoek/RIR en RPE in krachtapps.md` (hoofdstuk 2 en 4). Melding en correctie van de eigenaar, I-429; de alinea onder Valkuilen op de tak `claude/forge-rir-bolletje`. De grens van vijf is een gok.

## Vervangt

Niets, zolang dit een voorstel is. Bij aannemen vult het `2026-11-08-forge-afvinken-doel.md` (regel 6 en 7: wat meetelt voor leren en klaar voor je doel), `2026-11-09-hoe-goed-kent-forge-je.md` (wat een set zonder eigen keuze zegt) en `2026-11-11-forge-kern-zichtbaar.md` (punt 6 en 7) aan, alleen voor een aangeraakte set met een gelaten doel en alleen met de instelling aan.

## Terugdraaien

De instelling uit zetten geeft het gedrag van nu; er is niets opgeslagen behalve de keuze. De teksten en de regel in het blok weghalen verandert geen plan en geen log.
