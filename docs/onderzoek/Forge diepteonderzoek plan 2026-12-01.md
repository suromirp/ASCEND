# Forge diepteonderzoek: plan (1 december 2026)

Onderzoeksplan voor I-240 (Forge zonder vast schema), met I-238 (variatie en volume) erin. Doel van de eigenaar: per oefening tot in detail welke spieren en welke beweging, en een generator in `src/engine/` die per dagslot zelf de oefeningen kiest, deterministisch, met wissels alleen als voorstel met Akkoord.

Een eerste korte verkenning is gedaan, maar die rapporten zijn hier niet beschikbaar. Alles wordt opnieuw gezocht en zelf geverifieerd; eerder bleken twee genoemde bronnen niet te bestaan zoals genoemd. Dit plan bouwt voort op wat er al staat: `Spierindex opzet.md`, `Kracht loggen en progressie.md` (KR-10, fractioneel tellen), `Spierbelasting en beenvermoeidheid.md`, `Echte vervangers bij ruilen in Forge.md`, `Lichaamsgewicht in de last bij beenoefeningen.md`, `Pijn spierpijn en vermoeidheid melden.md`, `RIR en RPE in krachtapps.md` en de vijf batches `Bronnen bij de uitleg van oefeningen`.

## Werkwijze en eisen aan elke helper

- Elke bewering heeft een bron-URL of DOI en een label: [Zeker] (meerdere goede studies of een meta-analyse, volledige tekst gelezen of samenvatting eenduidig), [Waarschijnlijk] (één studie, of afgeleid uit goed bewijs), [Gok] (expertmening, praktijk of eigen afleiding).
- Apart vermeld: wat alleen via een samenvatting of een preprint is gezien.
- Geen bron noemen die niet is opgezocht. Een bron die niet te vinden is, wordt als zodanig gemeld.
- De coördinator controleert per rapport steekproefsgewijs of bronnen bestaan en kloppen.
- Nooit data, regels of logica van MacroFactor overnemen of als bron noemen (besluit 2026-10-25, voorwaarden 7.4). Andere commerciële apps alleen via openbare uitleg, nooit via reverse engineering.
- Nederlands, zonder tabellen en zonder gedachtestreepjes. Helpers schrijven een concept in de scratchpad; de coördinator zet het in `docs/onderzoek/`.

## Onderwerpen

### A. Spierbijdrage per oefening (vier helpers, per familie)

Vragen:
1. Welke spieren werken per oefening als drijver (gewicht 1), als duidelijke helper (0,5) en als kleine helper of stabilisator (0,25 of 0)?
2. Waar is regionale groei gemeten (MRI, echo, CT) per oefening, en welk deel van de spier groeit (proximaal, distaal, kop)?
3. In welke lengte werkt de spier het zwaarst (lang, middel, kort), en is er bewijs voor meer groei op lange lengte bij deze oefening?
4. Welk bewegingspatroon en welke gewrichtsacties, in welk vlak, unilateraal of bilateraal, axiale belasting, stabiliteitseis?
5. Hoe sterk is het bewijs: gemeten groei, EMG, of anatomisch afgeleid?

Bronnen: PubMed, Google Scholar, SportRxiv; anatomie en kinesiologie (Neumann, Kinesiology of the Musculoskeletal System; Kendall, Muscles: Testing and Function); naslag in de stijl van ExRx; open datasets (wger, free-exercise-db, ExerciseDB); bestaande batches in `docs/onderzoek`.

Verdeling over helpers: A1 knie (squat, lunge, step, pistol, varianten); A2 heup, hamstring, kuit, scheenbeen, heupspieren en evenwicht; A3 duwen (borst, dips, schouders, handstand en pike); A4 trekken, armen, romp en calisthenics aan de stang.

Klaar als: elke oefening uit `src/data/exercises.ts` een toekenning heeft met spieren en gewicht, regio waar bewijs is, lengtepositie, patroon, bewijssterkte en bron-id's, en per familie de afwijkingen van de huidige indeling in de app zijn benoemd.

Lever: per familie een bijlage `docs/onderzoek/Forge spierkaart <familie> 2026-12-01.md`, geen code.

### B. Bewegingstaxonomie en vermoeidheidskosten voor de benen

Vragen: welke indeling in bewegingspatronen gebruiken onderzoek en open-source planners; welke kenmerken (gewrichtsacties, vlak, lengte, unilateraal, axiale belasting, stabiliteit, technische eis) maken twee oefeningen echt uitwisselbaar; welke oefeningen kosten de benen het meeste herstel (excentrisch, spierschade, zware heupscharnieren) en hoe lang; welke ordening van kosten is te onderbouwen?

Klaar als: een voorstel voor een taxonomie met velden en waarden, een onderbouwde rangorde van beenvermoeidheid per patroon, en een regel voor uitwisselbaarheid.

### C. Variatie en rotatie

Vragen: wat zeggen studies over dezelfde oefeningen houden tegenover wisselen (Fonseca 2014, Baz-Valle 2019, Kassiano 2022, Costa 2021 en nieuwere); bewuste tegenover willekeurige variatie; regionale groei door variatie; wisselinterval; motivatie en plezier; hoofdoefening houden en hulpoefeningen wisselen; wanneer wisselen (stagnatie, pijn, verveling)?

Klaar als: per vraag een antwoord met bewijslabel, plus een voorstel voor een wisselregel en wat expertmening is.

### D. Volume, frequentie, intensiteit, sessiegrens, onderhoud

Vragen: dosis per spier per week (Pelland 2025 en Schoenfeld 2017 nagaan), fractioneel tellen, sets per spier per sessie en het plafond daarvan, frequentie bij gelijk volume, nabijheid tot falen, onderhoudsdosis (Bickel 2011, Spiering 2021), sessieduur en Schumann 2022 nagaan.

Klaar als: concrete getallen met bandbreedte en bewijslabel die de generator kan gebruiken.

### E. Gecombineerde training met lopen en bergwandelen, bergspecifieke kracht

Vragen: interferentie (Wilson 2012, Schumann 2022, Lundberg en nieuwer) voor kracht en spiermassa bij hardlopen tot 10 km; volgorde en afstand in uren tussen lopen en beentraining; welke krachtoefeningen helpen bij dalen (excentrisch quadriceps, herhaalde-belastingseffect), kuit en achillespees, tibialis, heupabductoren, rugzak dragen; fase-indeling richting een bergdoel (opbouw, specifiek, afbouw).

Klaar als: regels voor het plaatsen van beenwerk rond lopen en tochten, en een fasemodel met bewijslabel.

### F. Progressie, autoregulatie, deload en stagnatie

Vragen: dubbele progressie, RIR-gestuurd, percentage; hoe stagnatie te herkennen (hoeveel sessies zonder vooruitgang, e1RM-trend); deload nut en vorm (Bell 2023 en nieuwer); wat doen open-source planners?

Klaar als: deterministische regels met drempels en wat daarvan expertmening is.

### G. Hoe adaptieve planners en open-source apps werken

Vragen: hoe kiezen open-source projecten (wger, Liftosaur, Boostcamp-achtige programma's, OpenBarbell, ExRx-achtige generatoren, GZCLP, nSuns, Juggernaut) oefeningen en wissels; wat staat in openbare helppagina's van commerciële apps (Fitbod, JEFIT, Hevy, Dr. Muscle, RP Hypertrophy) en in patenten over het automatisch kiezen van oefeningen? Alleen openbare uitleg en open-source code met licentie; geen reverse engineering. MacroFactor wordt niet als bron gebruikt.

Klaar als: een overzicht van gangbare mechanismen (spierherstelmodel, ruilen binnen patroon, rotatie, volumedoel) met bron, licentie en wat bruikbaar is als idee.

### H. Pijn, blessure en beperkingen in materiaal en tijd

Vragen: hoe vervang je een oefening bij pijn (pijnmonitoringmodel, Silbernagel; laden bij peesklachten); welke kenmerken bepalen een veilige vervanger; hoe kies je bij beperkt materiaal (thuis, hotel, alleen dumbbells) of beperkte tijd (supersets, minder oefeningen, prioriteit); hoe gaan planners daarmee om?

Klaar als: vervangregels en een prioriteitsvolgorde bij weinig tijd, met de grens naar arts of fysiotherapeut.

## Synthese

Per onderwerp één rapport in `docs/onderzoek/`, en een samenvatting `Forge diepteonderzoek 2026-12-01.md` met concrete deterministische regels voor de generator en de keuzes zonder bewijs, die naar de eigenaar gaan. Elk nieuw document krijgt een regel in `docs/kennisindex/bronnen.json`.

## Grenzen

Geen code in `src/`. Geen besluit: dit onderzoek is achtergrond voor een ontwerp en een besluit later. Geen medisch advies.
