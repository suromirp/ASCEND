# Krachtblok-wizard fase 4b: niveau per onderdeel, de schermen, waar de bouw afwijkt of invult

Datum: 2026-12-07
Status: voorgesteld; invulling door de bouwer; terug te draaien

## Besluit

Fase 4b maakt de stand Per onderdeel zichtbaar, zonder dat het niveau aan de planning hangt (I-322). Waar het ontwerp (4.5, 4.7, 4.8 en de eisen E4b.*) openliet of de code iets anders vroeg, geldt dit.

- **Schakelaar.** Het blad Je niveau (en een rij in Instellingen, "Niveau bijhouden") heeft Eén niveau (advies) en Per onderdeel. De schakelaar schrijft alleen `levelMode`, nooit een regel in `levelHistory` (E4b.2). Het schrijven gaat via `storage/strengthLevelWrite.ts`, vers gelezen: `levelOnly` neemt naast nieuwe regels en dagen in `levelAsked` nu ook een geldige `levelMode` mee. Een onbekende waarde of een ontbrekende verandert niets.
- **Twee rijen en het tweede blad.** In de stand Per onderdeel staan er twee rijen (`SheetRow` kreeg de optionele `value` en `aria`, zonder die geeft hij dezelfde opmaak als voorheen) en een tweede blad (`PartLevelSheet`) per onderdeel. Een keuze schrijft één regel met dat `part` en bron `zelf` via `chooseLevel`; de reeks zonder `part` blijft onaangeroerd. Het blad toont het aantal trainingen uit `strengthTrainings(logs, today, part)`, dezelfde functie als de motor, de laatst gehaalde mijlpaal van dat onderdeel en de eerstvolgende stap. In plaats van "in 16 weken" staat er "de eerste op 3 oktober": dat is wat de functie weet en klopt altijd.
- **Stap 1, 4 en 5.** Stap 1: "Je niveau: bovenlichaam gevorderd, benen en bil beginner. Klopt dit?" met Aanpassen. Stap 5: "Doel: spiermassa. Niveau: ..." Stap 4 krijgt alleen het feit "Je niveau: ..." en **niet** het getal per groep volgens het onderdeel (E4b.5): zolang het niveau niet aan de planning hangt zou een lager getal onder Benen een belofte zijn die de week niet nakomt. De halve zin "Je benen staan op beginner" en het getal per onderdeel komen met I-322, `focusPlan` kan ze al rekenen.
- **Het voorstel.** De naam en het gevolg per onderdeel stonden al in fase 4 (`proposalText`, één blad met twee regels bij twee onderdelen, hoogstens één per acht weken). Het gevolg noemt alleen het niveau, geen setgetal (besluit fase 4).
- **Mijlpalen.** In de stand Per onderdeel groepeert het blad met een kop per onderdeel en een kop Algemeen voor wat bij geen onderdeel hoort (volhouden, het eerste blok). In Eén niveau ontbreekt het veld `groups` en is het blad gelijk aan voorheen.
- **Eén niveau is overal gelijk aan voorheen** (E4b.1, E4.21): zonder `levelMode`, met `een` en met een onbekende waarde staat er op geen scherm iets van onderdelen. De schakelaar zelf, met het woord Per onderdeel, is het ingangspunt en staat daarom wel in het blad en in Instellingen. Een rendertest bewaakt het.
- **Terugzetten.** De generieke knop Terugzetten naar advies van de instelling haalt `levelMode` weg uit het krachtmodel; de reeksen blijven staan. Die route schrijft het krachtmodel zoals alle andere instellingen uit geheugen; de schermen van het niveau doen dat niet.

## Reden

Zo is de stand zichtbaar en bruikbaar zonder dat een scherm iets belooft dat de planning nog niet doet, en blijft de historie append-only.

## Alternatieven

De getallen op stap 4 en 5 al per onderdeel laten rekenen: dat laat de schermen sets beloven die de week niet plant. Een eigen opslagsleutel voor de stand: `levelMode` bestond al in het krachtmodel en reist mee in de back-up.

## Bron

Het ontwerp `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md`, 4.7, 4.8 en fase 4b; het besluit `2026-12-06-krachtblok-fase-4-invulling.md`.

## Vervangt

Niets.

## Terugdraaien

De nieuwe schermen weghalen (`PartLevelSheet`, `LevelModeSheet`, `levelParts.ts`) en de schakelaar uit het blad Je niveau halen; `levelMode` blijft optioneel en wordt dan niet meer gelezen.
