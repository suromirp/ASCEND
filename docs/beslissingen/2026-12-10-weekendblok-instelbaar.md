# Weekendblok instelbaar, en eerlijk genoemd

Datum: 2026-12-10
Status: aangenomen

## Besluit

Het weekendblok (heuvels op zaterdag, lange duurloop of bergtocht op zondag) blijft de standaard van het programma, maar is nu een instelling: Weekendblok, onder Planning, Geavanceerd (`AppSettings.weekendBlock`, `engine/weekendBlock.ts`). Uit geldt ook tussen die twee 48 uur, zoals tussen elke twee zware beendagen. De zin onder Belasting per dag noemt het slechtste paar zware beendagen, en noemt het weekendblok als te kort met waar je het instelt.

Daarbij:

1. Aan is het advies en verandert niets aan de planning (golden A en C bewegen niet).
2. Uit gaat via `changeSetting`: een voorstel met Akkoord (of meteen met Ongedaan maken, zoals je bij Wijzigingen koos). De lange duurloop houdt zijn dag; de heuvels zoeken een dag met 48 uur aan beide kanten (`repairWeeks`, alleen met de instelling uit). Wat jij of een voorstel vastzette en je logs blijven staan.
3. Twee dagen van één tocht zijn geen weekendblok en blijven bewust aaneen.

## Reden

De eigenaar zag op Belasting per dag "Tussen Benen A en Heuvelintervallen zit één dag, net genoeg" terwijl zaterdag en zondag twee zware beendagen achter elkaar waren (I-375). De zin sloeg het weekendblok over omdat het bewust was. Bewust is niet hetzelfde als genoeg rust; de zin moet het droge feit geven. De eigenaar wil geen twee zware beendagen achter elkaar zonder dat het een keuze is, en een betere indeling alleen met Akkoord.

## Alternatieven

- Het weekendblok uit de standaard halen. Niet gedaan: dat verandert de planning van iedereen stil en golden A (een weekendblok in bijna elke week) beweegt. Kan alsnog als besluit van de eigenaar: de standaard van de instelling omzetten.
- Een wekelijks voorstel om het weekendblok te splitsen. Niet gedaan: elke week dezelfde vraag, en de planner zet het de week erna weer terug.

## Bron

Backlog I-375, `docs/beslissingen/2026-11-02-48-uur-lange-duurloop.md` (punt 2, het weekendblok als enige bewuste uitzondering).

## Vervangt

Niets. Punt 2 van `2026-11-02-48-uur-lange-duurloop.md` blijft de standaard; dit maakt het instelbaar.

## Terugdraaien

Zet Weekendblok aan. In de code: `isIntentionalBackToBack` zonder de schakelaar, en de zin in `engine/weekProfile.ts#ridgeSentence` zonder het weekendblok in de lijst van te korte paren. Er is niets opgeslagen dat terug moet; de sleutel `weekendBlock` is optioneel en een oude back-up zonder die sleutel leest als aan.
