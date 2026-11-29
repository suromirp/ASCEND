# Advies eerst: de plekregel en de Briefing met één lus

Datum: 2026-11-29
Status: aangenomen

## Besluit

Bij een training met een plek of route zegt de app zelf waar je traint, in één regel, en toont de Briefing alleen dat advies, één stille kaart met één lus, de tekstknoppen Anders kiezen en Bewaar bij deze training, en één hoofdknop. Alle andere keuzes staan in het blad Anders kiezen.

- De plekregel (`engine/placeAdvice.ts`, puur en deterministisch) kiest per heuveltraining, duurloop of wandeling met hoogtemeters een van drie standen: rijden naar echte heuvels, een heuvel dichterbij (lopend of hoogstens een kwartier rijden), of thuis op de loopband op helling met de StairMaster als alternatief. Haalt de lus vanaf je start minstens 75 procent van de hoogtemeters, dan zegt de regel "doe het hier" met de getallen. Elke stand heeft één zin wat je mist, uit hoofdstuk 5 van het onderzoek, en een reden achter de i (blad Waarom dit advies).
- De regel volgt het onderzoek `docs/onderzoek/Echte heuvels of thuis.md`: eerst pijn (regel E: knie, scheen, kuit, achillespees, enkel of voet met pijn 3 of meer in de laatste 14 dagen geeft geen rit vanwege de afdaling), dan de soort training (A: korte heuvelherhalingen nooit rijden; B: duurloop alleen met een daling boven het thuisplafond van 150 m die de buitenklok vraagt; C: wandeling met een daling boven het plafond of als de buitenklok afloopt), dan de buitenklok (D), dan regel 0 (rijden alleen als de training minstens de factor keer de enkele rijtijd duurt).
- De buitenklok naarmate de tocht nadert: meer dan 16 weken een echte afdaling (minstens 300 m daling buiten, nooit een trap) per 42 dagen, 16 tot 8 weken per 28 dagen, 8 tot 2 weken per 14 dagen, en de laatste 10 dagen geen rit vanwege de afdaling. De datum van de laatste echte afdaling komt uit de logs; er wordt niets opgeslagen.
- Precies één nieuwe instelling, naast Rijtijd naar heuvels: Wanneer adviseert de app de rit (Advies vanaf 3 keer de rijtijd, Vaker met 2, Zelden met 4, Nooit). Het thuisplafond van 150 m is een vaste waarde.
- Herhalingen op een helling (Heen en weer) alleen bij een heuveltraining (de rol hills, de rol descent bij een loop, de manier walking_hill_repeats). Een gewone duurloop krijgt altijd een Rondje, met een eerlijke zin over de gemiste hoogtemeters als de lus ze niet haalt. Dit herstelt de fout dat een duurloop herhalingen op een brug plande in plaats van een rondje om een plas.
- De lussen heten op het scherm Rondje (opgeslagen als `adventure`) en Heen en weer (`simple`). De opgeslagen waarden blijven; geen migratie. De bestandsnaam en de koersnaam van de GPX volgen de nieuwe namen.
- De Briefing toont één lus. Start bij, Waar train je?, de andere lus, Hoogtemeters halen of Afstand houden, Buiten plus, Andere lus, Bijsturen en Per stuk, GPX als tweede weg en Terug naar het advies staan in het blad Anders kiezen, in die volgorde. De knop Groter naast de lus vervalt: een tik op de kaart opent het routeblad. Het routeblad toont de adviesregel, de kaart, de hoofdknop, Anders kiezen en de bronnen.
- Start bij staat nog als chips op de hoofdpagina in de stand waarin de plek niet bepaald kon worden (besluit `2026-11-14-geen-stille-thuis.md`): waar de lus begint staat in elke stand, met naam.
- Amber alleen voor veiligheid (een stuk langs een grote weg, altijd volledig op de hoofdpagina) en een niet gehaald doel (niet dubbel als de adviesregel het al zegt), hoogstens twee regels. Een stuk heen en terug en een wandeling die langer duurt dan de training zijn gedempte tekst in Anders kiezen.
- De plekregel plant niets: hij verplaatst geen training, verandert geen doel en bewaart niets. Een training langer maken of een buitendag inplannen omdat de rit loont is later een voorstel met Akkoord; die bestaat nog niet. Terug naar het advies wist alleen jouw eigen keuze van de manier voor die training, nooit een log.

## Eigen keuzes van de bouwers

- Geen stand "hier" in de engine: haalt de lus het al, dan geeft `placeAdvice` geen advies met oorzaak `fits` en de getallen, en de regel zegt "doe het hier".
- Regel A is absoluut, ook voor heuvelsprints en afdalen; de buitenklok geldt voor wandelingen en duurlopen.
- Regel C geldt voor elke wandeling met hoogtemeters, ook zonder bergdoel; dan telt alleen de daling boven het plafond en loopt de klok niet.
- Een sleuteltocht (generale repetitie, eerste keer met tochtgewicht) herkent de regel nog niet. Een heuvelachtige wedstrijd als doel is een vlag in de invoer.
- Een heuvel dichterbij: geen trap, minstens 10 m per klim, lopend of hoogstens 15 minuten rijden en binnen Rijtijd naar heuvels. Rijden waard: geen trap, wel bergaf, 30 m per klim of een plek voor een lange tocht, ook een bewaarde plek.
- De soort training gaat voor de instelling Welke lus eerst zodra de training hoogtemeters vraagt.
- Zonder advies (vlak, geen startpunt, geen kaart of hoogte) blijft de bestaande indeling. Bij geen netwerk of een te lange zoektocht staat de foutregel met Opnieuw zoeken.
- Anders kiezen is ook bereikbaar zonder lus zodra een training meer dan één manier heeft, omdat de chips Waar train je? weg zijn.
- Bij thuisadvies zonder eigen keuze volgen de kaartplek (de regel van wat je op de band instelt), het horloge en de hoofdknop de geadviseerde binnenmanier, en staan weer, Plekken en de buurtregel er niet. Is er geen binnenmanier om te kiezen, dan geen thuisadvies: nooit een doodlopend scherm.
- Elke manier die afwijkt van het advies is een eigen keuze, ook de standaard buiten onder thuisadvies. Het advies zelf kiezen wist de keuze.
- Bij rijden of een heuvel dichterbij staan de rij Plekken en de buurtregel er niet: de plek staat in de regel en bij Start bij in Anders kiezen. Start bij staat niet dubbel in Anders kiezen als de chips op de hoofdpagina staan.
- De amberregel over een niet gehaald doel valt alleen weg als de adviesregel het zelf zegt (Doe het hier met de getallen). Meer hoogtemeters dan gevraagd is gedempt.
- Antwoordt de routeplanner niet, dan is er één foutregel voor de zoektocht. Viel Heen en weer weg bij een heuveltraining, dan zegt een regel dat het een Rondje is.
- Staat de standaardmanier binnen (bergop wandelen op de loopband) en koos je niet zelf, dan is er geen lus om een advies op te baseren: een stille zin zegt dat je binnen traint en dat buiten kiezen via Anders kiezen kan. Een echt advies daar vraagt een zoektocht buiten zonder dat je daarom vroeg; dat is een latere keuze.
- GPX downloaden staat als tekstknop alleen in Anders kiezen en alleen met een koppeling; zonder koppeling is het de hoofdknop.

## Reden

De eigenaar (28 november): de app is te vol, "wat moet ik eigenlijk?". Bij een heuveltraining stonden Heuvel, Loopband, StairMaster, Start bij, twee lussen, Groter en Andere lus even zwaar naast elkaar, en echte heuvels kosten hem een halve dag. De app weet genoeg om zelf te kiezen; afwijken blijft één tik.

## Alternatieven

Een schakelaar Advies eerst of Alle keuzes: niet gekozen, de coördinator vroeg precies één nieuwe instelling. Een instelling voor het thuisplafond en een voor binnen (loopband of StairMaster): idem; het plafond is een vaste waarde, de StairMaster staat als alternatief in de regel en in Anders kiezen. Twee lussen gedempt naast elkaar laten staan: dat was de klacht.

## Bron

Woorden van de eigenaar (28 november), opdracht van de coördinator (29 november), onderzoek `docs/onderzoek/Echte heuvels of thuis.md`, ontwerp `docs/visie/Ontwerp advies eerst.md` (het blok bovenaan gaat voor), besluiten `2026-11-24-route-per-training.md`, `2026-11-11-route-verfijnen.md` en `2026-11-14-geen-stille-thuis.md`.

## Vervangt

`2026-11-12-route-blok.md` (het Route-blok met Start bij als twee chips, de stille kaart met de regel van de gekozen lus en de knop Groter ernaast). Wat daarin over de stille kaart zelf staat (één lijn, geen eigen stip, korte naamsvermelding, ruimte onderaan boven de vaste knop) blijft gelden. Uit `docs/visie/Ontwerp route per training.md` de plek van de keuze Hoogtemeters halen of Afstand houden (nu in Anders kiezen).

## Terugdraaien

In `components/TrainingBriefing.tsx` de adviesregel en `AnotherChoiceSheet` weglaten en de chips Waar train je?, Start bij, de regel van de andere lus en Groter terugzetten (git-geschiedenis voor 207b4d4d); `routeSheetParts` zonder `adviceFirst`. De instelling Wanneer adviseert de app de rit op Nooit zet de rit uit zonder code te veranderen. De fout met herhalingen op een brug niet terugdraaien.
