# Forge stelt ook zwaarder voor

Datum: 2026-12-12
Status: aangenomen

## Besluit

Ging een afgevinkte werkset beter dan gevraagd, dan stelt Forge voor alle open werksets die je niet zelf aanpaste een zwaarder gewicht voor, met de reden erbij. Eén tik op Zwaarder zet het, Liever niet laat alles staan. Nooit stil: ook de eerstvolgende set gaat niet meer vanzelf zwaarder. Instelling "Zwaarder voorstellen in de training" in de groep Forge, standaard aan (I-384).

## Hoe het rekent

- De poort: de set ging anders dan gevraagd en beter (`forgeReckon.ts#wentOtherwise` en `directionOf`), geen band, niet onder de lege stang. De reserve is die van meerekenen (`rirForStrength`: bij een zware topset voorzichtig).
- De kracht uit die set, met `strengthModel.ts#estimateSetAtLeast`: ligt de set boven de grens van "Sets die meetellen" (standaard 20 herhalingen tot falen), dan telt hij als precies die grens. Dat is een ondergrens van wat je kunt, dus veilig voor zwaarder; de tekst zegt dan "minstens 20 herhalingen tot falen". De gedeelde `estimateSet` blijft ongemoeid, zodat het voorschrift voor de volgende training niet verandert.
- Per open set de kracht min de vermoeidheid per set (niet bij Gelijke sets, met de extra daling na een topset), en het gewicht met de regel van het voorschrift: het zwaarste gewicht van je sportschool waarmee je de onderkant van het bereik nog haalt (`heaviestReaching`). Alleen als dat zwaarder is dan wat er staat. Bestaat er geen zwaarder gewicht (een toestel met "Alleen wat je gebruikte"), dan geen voorstel voor die set.
- De herhalingen in het vak worden wat je daarbij verwacht, hoogstens de bovenkant.
- Na elke afgevinkte set, en na een gekozen RIR bij "Hoeveel over?", rekent Forge opnieuw. Een nieuwe tik vervangt het oude voorstel van die oefening. Lichter en Zwaarder sluiten elkaar uit: een set die beter ging is nooit te zwaar.

Het geval van de eigenaar (nagemaakte getallen in de test): borstpers 45 kg, 6 tot 10 met 2 over, set 1 45 x 18 met 3 over. Dat is 21 tot falen, boven de grens, dus kracht minstens 75. Voorstel voor sets 2 tot 5: 55, 55, 52,5 en 50 kg (Aflopend), of 57,5 kg in elke set (Gelijke sets).

## Wat er vervalt

De stille stap omhoog van meerekenen (besluit 3 november: de eerstvolgende set "zwaarder met de kleinste stap die binnen het bereik valt", en de terugsets na een betere topset) gaat op in dit voorstel. Meerekenen zet na een betere set alleen nog de herhalingen bij het gewicht dat er staat, tot de bovenkant. Lichter na een mindere set blijft zoals het was, net als de stap omhoog tussen trainingen (een voorschrift met Terugzetten, geen bijsturing in de training).

## Reden

De eigenaar vroeg het (I-384, 11 december). Forge deed in zijn geval niets: de set lag boven de grens van 20, dus er was geen schatting, en meerekenen raakte alleen de eerstvolgende set met de kleinste stap. Een voorstel dat je weigert kost niets; een stille zwaardere set die mislukt kost de rest van de oefening. Daarom een voorstel en niet stil, en één regel voor zwaarder in plaats van twee die elkaar tegenspreken (52,5 stil in set 2, 57,5 als voorstel in set 3).

## Alternatieven

- Alleen de grens van 20 opheffen in `estimateSet`: zou ook het voorschrift voor volgende trainingen veranderen op de zwakste meting die het model kent (KR-1). Afgewezen.
- Meerekenen alle open sets stil laten bijwerken: in strijd met "nooit stil" en met het besluit van 3 november. Afgewezen.
- De kleinste stap zwaarder in plaats van de regel van het voorschrift: geeft 52,5 waar het voorschrift 55 tot 57,5 geeft. Afgewezen: één regel.
- Een plafond per training op de sprong (zoals de 5 procent tussen trainingen): niet gekozen, de eigenaar verwacht 55 tot 57,5 na 45. Het voorstel vraagt altijd een tik.

## Bron

Backlog I-384; `docs/onderzoek/Kaart Forge en apparaten 2026-12-11.md` (hoofdstuk 4); KR-8 in `docs/onderzoek/Kracht loggen en progressie.md` ("stel dan één stap zwaarder voor").

## Vervangt

Vult aan: `2026-10-25-bijsturen-in-forge.md` (daar alleen de kant van lichter; "Bijsturen naar zwaarder: nu niet" is hiermee wel) en `2026-11-03-forge-rekent-mee.md` (de stille stap zwaarder van de eerstvolgende set vervalt). Ook de terugsets na een betere topset uit `2026-11-03-forge-na-de-eerste-vergelijking.md` gaan alleen nog zwaarder via dit voorstel.

## Terugdraaien

De instelling uit zetten: dan stelt Forge in de training niets zwaarder voor en blijft het gewicht staan. In de code: `forgeHeavier.ts` en de aanroep in `ForgeWorkout.tsx` weg, en de tak voor zwaarder terug in `forgeReckon.ts#reckonAfterTick` en `reckonBackOffs`. Er is niets opgeslagen dat moet terug: de instelling is optioneel, het voorstel leeft alleen in het scherm, en het verloop leest Zwaarder af uit de kilo's van en naar.
