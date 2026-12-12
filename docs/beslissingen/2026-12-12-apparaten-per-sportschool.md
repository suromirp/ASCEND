# Apparaten per sportschool

Datum: 2026-12-12
Status: aangenomen

## Besluit

Een apparaat is een oefening in een sportschool, geen eigen eenheid. Voor een oefening op een toestel (kabel, gewichtstapel, machine met schijven) rekent Forge alleen met de trainingen uit de actieve sportschool. Is er daar nog niets, dan maakt Forge een zichtbare startschatting uit de andere sportschool, min een veilige marge (instelbaar, advies 10 procent), en is de eerste werkset een meetset. Na de meetset rekent Forge om met de regel van I-384 (Zwaarder of Lichter, altijd een voorstel). Heb je in beide sportscholen getraind, dan haalt Forge de verhouding per toestel uit je logs en rekent het nieuwere werk uit de andere sportschool om. De verhouding wordt nooit opgeslagen. De actieve sportschool staat bovenaan de training, met een tik om te wisselen zolang er niets is afgevinkt (I-383).

## Hoe het rekent

- Welke oefeningen: `gymDevice.ts#gymBound`, de soorten weerstand `cable`, `machine_stack` en `machine_plates`. Een stang, dumbbells, eigen gewicht en een toestel met hulp zijn overal hetzelfde of hangen aan je lichaamsgewicht; die blijven zoals ze waren. Met één sportschool verandert er niets: een log zonder sportschool telt voor elke sportschool (besluit `2026-10-26-gewichten-per-toestel.md`, `countsForProfile`).
- Eigen trainingen: de logs van de actieve sportschool en de logs zonder sportschool. Daarmee rekent het voorschrift, de kolom Vorige en het aantal trainingen voor "Hoeveel over?". Tot nu toe telden alle sportscholen door elkaar; dat was voor een toestel fout.
- Startschatting: geen eigen trainingen, wel in een andere sportschool. Forge neemt de sportschool met de nieuwste training, zet elke set om naar de belasting (laadwijze, zie hieronder), haalt de marge eraf en rekent dan zoals altijd, met de gewichten die de actieve sportschool kent. De regel bij de oefening zegt waar het vandaan komt: "Schatting uit Sportschool A, 10 procent lichter."
- Meetset: de eerste werkset bij een startschatting, of na een nieuwe laadwijze. Forge vraagt na die set altijd Hoeveel over? (ook als Afvinken telt als het doel aan staat) en stelt daarna met de regel van I-384 zwaarder of lichter voor. Het woord "ijkset" blijft van de extra set eens per vier weken (besluit 9 november).
- Verhouding per toestel (`strengthRatio.ts`, gedeeld met I-236): per training de geschatte kracht (`sessionStrength`, de beste set van de dag), elke training in de ene reeks gekoppeld aan de dichtstbijzijnde in de andere binnen 28 dagen. Minstens twee paren, anders geen getal. De verhouding is de mediaan, alleen tussen een kwart en vier keer. Rekent alleen met logs die hun sportschool kennen.
- Omrekenen: heb je eigen trainingen en is de nieuwste training in een andere sportschool nieuwer, met een bekende verhouding, dan telt dat werk mee, omgerekend met die verhouding. Zonder verhouding alleen de eigen trainingen.

## Eigen gewicht en laadwijze

Per toestel met schijven in een sportschool kun je een eigen gewicht of startgewicht (de slee, de armen) en een laadwijze kiezen: een totaal of per kant. Het getal in de rij is het getal dat je schrijft: per kant is het gewicht van één kant, met het eigen gewicht erin. Forge stelt dan alleen gewichten voor die kunnen (eigen gewicht plus schijven) en rekent per kant als twee keer zoveel belasting, zodat een startschatting tussen sportscholen klopt.

Alleen vooruit: elke wijziging komt als nieuwe regel met een datum bij het toestel (`exerciseMachine` op het profiel, een lijst). Een log wordt gelezen met de regel die gold op zijn dag; niets in een log verandert. Na een nieuwe laadwijze is de eerste werkset weer een meetset.

## Wat er niet is

- Geen apparaat als eigen eenheid met meerdere oefeningen (Scout, kaart 11 december, hoofdstuk 3): te groot, raakt standen, ruilen en de correctielaag.
- Geen opgeslagen verhouding: hij komt elke keer uit de logs, dus een correctie (Dit was eigenlijk) of een verwijderd log telt meteen.
- Geen verhouding tussen verwante toestellen (I-236) in deze stap: de functie is er, de aanroep niet.

## Reden

De eigenaar vroeg het (I-383, 11 december): een nieuwe sportschool met andere toestellen, onder meer een dubbele borstpers. De kracht kwam uit alle sportscholen samen terwijl de gewichten van een toestel verschillen; Forge deed al een startschatting, maar zonder het te zeggen en zonder marge.

## Alternatieven

- De verhouding opslaan bij het profiel (Scout): afgewezen door de eigenaar, uit de logs is altijd actueel.
- Een vaste omrekenfactor per soort toestel: afgewezen in I-236, hefboom en nok verschillen per toestel.
- Laadwijze als weergave zonder datum: een wissel van totaal naar per kant zou oude logs halveren. Afgewezen.

## Bron

Backlog I-383 en I-236; `docs/onderzoek/Kaart Forge en apparaten 2026-12-11.md` (hoofdstuk 3); besluiten `2026-10-26-gewichten-per-toestel.md`, `2026-11-09-forge-toestelstanden.md`, `2026-11-09-ijkset.md` en `2026-12-12-forge-stelt-zwaarder-voor.md`.

## Vervangt

Niets. Vult `2026-10-26-gewichten-per-toestel.md` aan: kracht en voorschrift van een toestel zijn nu ook per sportschool, niet alleen de gewichten.

## Terugdraaien

De marge op 0 procent zetten houdt de schatting zonder aftrek. In de code: de aanroep van `gymView` in `forgeWorkout.ts#planExercise` weg, dan rekent Forge weer met alle sportscholen samen. Het veld `exerciseMachine` is optioneel en additief; zonder het rekent alles zoals eerst.
