# De opbouw begrenst ook de training, en een lopend blok kan aansluiten op wat je doet

Datum: 2026-12-14
Status: voorgesteld

## Besluit

Tijdens de opbouw van een Krachtblok groeit een training per week hooguit 2 sets of het ingestelde percentage, gerekend op wat je de laatste keer in die training deed; de strengste van deze grens en de bestaande grens per spier wint. Een lopend blok kan met een voorstel en Akkoord een opbouw starten vanaf wat je deed, of een opbouw vastzetten op wat je doet. Een nieuw blok leest je niveau.

Wat er vastligt als dit wordt aangenomen:

- Week 1 van een nieuw blok: de mediaan van je werksets per krachttraining over de laatste vier weken met logs, plus de stap. Zonder historie 1 set per oefening, zoals nu.
- Past een training niet binnen de grens, dan gaan sets weg in de volgorde van Wat eerst weggaat, nooit onder 1 per oefening.
- Geen nieuwe instelling: Hoeveel erbij per week geldt voor beide grenzen, met de zin "Hoeveel een spier en een training per week hooguit groeien. Altijd minstens 1 set per spier en 2 per training."
- De regel boven de training en de knop noemen getallen: "Opbouw, week 3. 13 sets, het volle blok is 23." en "Deze week volle volume: 23 sets". Het overzicht van de wizard toont week 1 naast het volle blok per training.
- Twee voorstellen met Akkoord en Liever niet, nooit tegelijk, hoogstens één per vier weken per blok, na drie weken met krachtlogs onder ongeveer 70 procent: Opbouw starten (in een blok zonder opbouw) en Vastzetten (in een blok met opbouw). Eén tik terug. Ze vallen onder Rustig opbouwen bij een nieuw blok.
- De grens per training geldt alleen voor een opbouw die na de bouw is aangenomen of via een voorstel is gestart. Een oudere opbouw rekent zoals hij deed.
- Een blok dat na de bouw is aangenomen geeft het niveau van de start van het blok mee aan `focusPlan`. Alleen Beginner merkt het.
- Opgeslagen vorm: optionele velden in `forgePlan[blok]`, alleen erbij, gelezen via `cleanForgePlan`. Warden beslist of een migratiestap nodig is; een oude back-up leest in elk geval ongewijzigd in.

## Reden

De eigenaar zag trainingen waarin het aantal sets in één stap bijna verdubbelt (I-430). De opbouw van 12 december begrenst de stap per spier; per training kan hij veel groter zijn, door één set erbij op een kleine basis, afronden naar boven per oefening en de regel dat een oefening zijn verste hoofdspier volgt. Doorgerekend op het standaardprogramma (23, 22 en 23 sets): vanaf niets 7, 14, 20, 23 sets per training; vanaf 30 procent 9, 16, 23. Met de nieuwe grens 7, 9, 11, 13, 15, 18, 21, 23.

Het doel zakt in de opbouw nooit. Wie structureel minder doet, krijgt een plan dat daar steeds verder boven ligt, en de app meet een tekort af dat volgens het onderzoek klein is (de helft van de sets geeft ongeveer 61 tot 65 procent van de groei). Een blok van voor 12 december of met Meteen vol heeft geen enkele weg om aan te sluiten.

## Alternatieven

- Alleen de afronding per oefening verbeteren. Lost de sprong van 1 naar 2 sets per oefening niet op.
- Het doel vanzelf laten zakken als je minder doet. Niet gekozen: het doel blijft het doel; omlaag kan alleen met Akkoord.
- Een eigen mechanisme Plan en uitvoering naast de opbouw (*Sets per training en per week*). Niet gekozen: de opbouw bestaat al en vertrekt al van het gedane volume (*Krachtplanning onafhankelijk oordeel*, punt 5).
- De grens ook op lopende opbouwen toepassen. Niet gekozen: dan verandert een lopend blok stil.
- Alleen het niveau lezen. Lost de klacht niet op: het raakt alleen Beginner.

## Bron

`docs/visie/Ontwerp Forge volume en eerlijkheid 2026-12-14.md`, hoofdstuk 2. `docs/onderzoek/Krachtplanning onafhankelijk oordeel 2026-12-13.md` (punt 8 en stap 8), `docs/onderzoek/Sets per training en per week 2026-12-13.md` (Plan en uitvoering), `docs/onderzoek/Setrendement en volumeprofiel 2026-12-11.md` (hoofdstuk 4). Melding van de eigenaar, I-430; backlog I-418 stap 8. De 2 sets, de 70 procent en de drie weken zijn een gok; naar een veilig opbouwtempo is geen onderzoek.

## Vervangt

Niets, zolang dit een voorstel is. Bij aannemen vult het `2026-12-12-opbouw-krachtblok.md` aan: de grens per spier blijft, de grens per training komt erbij, en "het doel zakt nooit" krijgt Vastzetten met Akkoord als enige uitzondering.

## Terugdraaien

Een opbouw zonder de nieuwe vlag rekent zoals voor dit besluit; de vlag niet meer schrijven zet elk nieuw blok terug. Een gestart of vastgezet blok gaat met één tik terug. De velden mogen blijven staan en doen dan niets.
