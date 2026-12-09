# Verloop van de training: tekens in plaats van zinnen

Datum: 2026-12-08
Status: aangenomen

## Besluit

In het blad Verloop van de training staan onder een set geen zinnen meer, maar kleine tekens rechts in de regel: een vlag voor de zwaarste set, een potlood voor zelf aangepast, een chevron met het bronnummer voor doorgevoerd, een pijl voor door Forge bijgesteld, een amber rondje met min voor let op, een plus of kruisje voor toegevoegd of weggehaald, een schild voor de spotter en een leeg rondje voor niet gedaan. Een legenda achter de infoknop naast de schakelaar legt de tekens uit die in deze training voorkomen. Dit vult `2026-11-11-forge-verloop.md` aan; dat besluit (een regel per set, Wijzigingen of Alle sets) blijft gelden.

## Reden

De eigenaar leest de zin onder een set niet en wil in een oogopslag zien welke sets anders gingen en welke de zwaarste was. Ontwerp: `docs/ontwerp/Forge verloop visueel 2026-12-08.md`.

## Keuzes

- `SetLine.marks` (`engine/forgeLog.ts#marksFor`) geeft de tekens per set, uit dezelfde gebeurtenissen als `reason`. `reason` blijft: de schermlezer leest hem voor, en de tests en dit besluit steunen erop.
- Eén nieuw teken in `icons.tsx`: het potlood (`potlood`). De eigenaar koos het advies (I-337).
- Geen tik op een regel; alleen de legenda. De eigenaar koos het advies.
- De zwaarste set is een vlag in volle inkt, geen tweede mint accent.
- Alleen amber voor let op. Alleen een open melding dat geen gewicht past houdt een zichtbare regel: "Past niet op dit toestel".
- De legenda gaat door `Sheet` en staat boven het verloop (`Sheet` kreeg de keuze `above`).

## Alternatieven

Een gevulde stip voor zelf aangepast (geen nieuw teken), een tik op de regel met de volledige zin, vet met een streepje voor de zwaarste set. Alle drie afgewezen op advies van de eigenaar.

## Bron

Gesprek met de eigenaar, besluit I-337, ontwerp van 8 december 2026.

## Vervangt

Niets. Alleen de weergave van de zinnen onder een set in `2026-11-11-forge-verloop.md` vervalt.

## Terugdraaien

Toon `SetLine.reason` weer onder de regel in `ForgeLogSheet.tsx`; de engine hoeft niet te veranderen.
