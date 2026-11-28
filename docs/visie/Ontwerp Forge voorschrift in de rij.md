# Ontwerp Forge voorschrift in de rij

Datum: 2026-11-28. Status: voorstel van Cartographer, nog geen besluit. Raakt `src/` niet aan.

Hoort bij twee wensen van de eigenaar: I-177 (het voorschrift per set terug, de wisselkolom met Vorige keer) en I-180 (te veel tekst in het oefeningblok). Het ontwerp doet beide in één keer, want de kolom lost precies op wat de tekst nu probeert te zeggen.

Mockup met de echte tokenwaarden, vóór en ná op 412 px (en 360 px): `/tmp/claude-0/-home-user-ascend/0497fe64-7c66-5a14-a5d8-ae9f3d3f1d91/scratchpad/forge-mockup.html`.

Eerlijk over de bron: ik kon `git show 96899a3` niet draaien (geen shell). Het oude gedrag heb ik herleid uit het besluit `docs/beslissingen/2026-11-26-forge-herinrichting-rest.md`, `docs/visie/Ontwerprapport Forge.md`, de nog bestaande `targetText` en `WorkoutDraft.column` (`forgeDraft.ts`), en de leesregel `Plan` in `src/data/forgeReadLines.ts`, die nog zegt "Tik op de kop om te wisselen". De bouwer leest het oude `ExerciseBlock.tsx` zelf na met `git show 96899a3 -- src/components/forge/ExerciseBlock.tsx`.

## Toets van de richting van de coördinator

- Ondertitel en citaat weg: ja. Maar het citaat is meer dan "Je programma vraagt nu ...". Het bevat ook de reden van het gewicht en soms een waarschuwing (zie Waar elke informatie heen gaat).
- Kop alleen naam, rol en Rust 2:00: ja.
- Waarom zo als klein icoon: ja, op de kopregel naast Rust, met de bestaande `InfoButton`.
- Herh. toont 7+ of 7-9: nee. Het vak Herh. is een invoervak met je eigen getal (ook als je het afvinkt). Het bereik erin zetten maakt van een invoer een label en breekt `ValueCell`. De kolom Voorschrift doet dit werk, en zegt ook het gewicht.
- Het rondje Over toont F bij tot falen: ja. Het rondje is al het gedimde doel (omlijnd). F past daarin en blijft ook zichtbaar als je de kolom op Vorige keer zet.
- Kolom Voorschrift terug met Vorige keer onder een tik op de kop: ja, zoals de eigenaar koos.

## Het blok per regel

Hoogte: nu ongeveer zeven regels tekst boven de tabel (op 360 px breekt de ondertitel over drie regels, plus Rust, plus het citaat over twee of drie regels plus Waarom zo). Straks één regel onder de naam.

Van boven naar beneden, straks:

1. Kop: tekening (44 px, bestaat al), naam in Marcellus (breekt af over meerdere regels), de drie puntjes (44 px).
2. Onder de naam, één regel in `text-xs` gedempt: `Bijwerk · Rust 2:00`, met direct erachter de `InfoButton` (label "Waarom zo") als er iets te zeggen is. Na een ruil: `Bijwerk · Rust 2:00 · voor Barbell Row`. Geen "tussen sets": de rust is het enige getal met een tijd erin.
3. Eventuele regels die handelingen zijn en blijven: Terugzetten na Forge rekent mee, het voorstel Lichter, de toestelstanden, de waarschuwing (amber, zie onder). Ongewijzigd.
4. Tabelkop: `Set` | `Plan` met wisselteken | `kg` | `Herh.` | `Over` | de i van Zo lees je dit.
5. Per set een rij, zelfde raster als nu (`.forge-grid`, 36 / rest / 54 / 44 / 38 / 44 px, geen CSS-wijziging): setnummer, kolom Plan, kg-vak, Herh.-vak, rondje Over, afvinkvak.
6. Onder de tabel: Ongedaan maken, Terugzetten, Set toevoegen. Ongewijzigd.

De kolom Plan (tweede kolom):

- Standaard Plan: per set het doel als `27,5 kg × 7-9`, bij tot falen of open `30 kg × 7+`. Dezelfde tekst als `targetText` in `forgeWorkout.ts` (voor hulp: `hulp 30 kg × 9-11`, voor tijd: `45 sec`).
- Een tik op de kop wisselt naar Vorige keer (`previousText`, zoals nu): `25 kg × 15`. De kop zegt dan `Vorige`.
- De kop is een echte knop van 44 px hoog (negatieve marge, zoals `RirBubble` en `InfoButton`, geen pseudo-uitbreiding, want die telt Lookout niet) met het bestaande icoon `ruilen` (14 px) naast het woord, zodat het een knop lijkt. Geen kleur, gedempt.
- De kop volgt `forgeLabels(words).plan`: in Gewoon heet hij `Plan`, in Vaktaal `Voorschrift`. De korte `Vorige` past op 360 px (de tweede kolom is daar ongeveer 84 px, `Vorige keer` met teken zou net niet passen); de schermlezer zegt "Vorige keer".
- De cel wraps netjes: `27,5 kg ×` en `7-9` zijn elk onafbreekbaar, ertussen mag een regelafbreking. Dan staat bij 360 px een lange tekst op twee regels binnen de 44 px van de rij. Op 412 px (de telefoon van de eigenaar, ongeveer 144 px beschikbaar) past alles op één regel, ook `47,5 kg × 8-10`.
- Eigen sets en de ijkset tonen in beide standen `eigen set` of `ijkset` (er is geen voorschrift), zoals nu.
- De cel is tekst, geen knop. Voorschrift overnemen blijft in het blad Set (besluit van 26 november).
- De keuze staat in het concept (`WorkoutDraft.column`, het veld bestaat nog, optioneel) en geldt voor de hele training, in elke pagina van de pager.

Het rondje Over:

- Bij een set met doel tot falen staat in het rondje `F` in plaats van `0`, zolang de waarde 0 is. Heb je zelf een getal ingevuld (bijvoorbeeld 1 over), dan staat dat getal er, met zijn kleur. Eigen 0 bij een tot-falen-set blijft `F`: 0 over is tot falen.
- Het blijft gedimd en omlijnd zolang het het doel is, zoals nu. Grootte en tikdoel ongewijzigd (24 px rondje in een knop van 44 px).
- Label voor de schermlezer: `Tot falen, set 1, tik om je eigen waarde in te vullen`.
- Een open set (`7+ met 1 over`): Plan zegt `7+`, het rondje zegt `1`.

## Wat weggaat

- De ondertitel met `prescriptionLine` ("1 set van 7+ tot falen, dan ...").
- De regel `Rust 2:00 tussen sets` als aparte regel (de rust zit nu op de rol-regel).
- `{workDone} van {workTotal} sets` als terugval voor oefeningen zonder regel: de rijen en de vinkjes zeggen het. Een oefening op tijd of een houding heeft nu de kolom Plan (`45 sec`).
- Het citaat met `border-l` en de drempel `REASON_SHORT` (100 tekens): alle redenen staan achter het icoon, niet meer alleen de lange.
- De losse tekstlink `Waarom zo` (vervangen door het icoon).

## Waar elke informatie heen gaat

- Aantal sets, welke tot falen, welke 7-9, hoeveel over per set: de rijen zelf (aantal rijen, Plan, het rondje Over met F). Lange en samengestelde zinnen als "met 1, 2 en 3 over" en "dan 1 set van 9+ tot falen" zijn de rijen onder elkaar; bij een oplopende of aflopende reserve staat elke waarde bij zijn set.
- De zin zelf voor schermlezers: `prescriptionLine` blijft bestaan en wordt een onzichtbare beschrijving van de tabel (`aria-description` of `sr-only`), zodat een schermlezer nog steeds één zin krijgt.
- Rust: `Bijwerk · Rust 2:00`. Rol: `roleLabel`, onveranderd.
- De reden van het gewicht ("Vorige keer haalde je alle herhalingen ...", vermoeidheid van een oefening ervoor, "Je deed dit een tijd niet"): achter het icoon, in het blad Oefening, bovenaan in de groep Waarom zo (bestaat al in `ForgeMenus.tsx`, geen nieuw blad, dus `sheetDrag.scan.test.ts` blijft gelijk).
- "Je programma vraagt nu ..." (als het programma van MacroFactor afwijkt van Forges eigen bereik, `fromProgram.differs` in `forgeWorkout.ts`): zie de volgende sectie.
- "Jij doet er 2." (`ownCountSentence`): blijft in het blad achter het icoon. Op de kaart zeggen het aantal rijen en de bestaande regel `1 set van je programma verwijderd` met Terugzetten hetzelfde.
- Forge rekent mee (de stap omhoog) met Terugzetten: blijft staan, het is een handeling.
- Waarschuwing dat je vorige gewicht niet bij je sportschool past (`rx.notice`, nu voor de reden geplakt): blijft zichtbaar, als amber regel met `border-l-2` (zoals `barLine`). De Stem zegt dat een waarschuwing nooit weggestopt staat. Dat vraagt dat het een eigen veld wordt (`WorkoutExercise.notice`), anders verdwijnt het met de reden achter het icoon. Zie bouwstap 6.
- Wat de i bij de kolomkop "Zo lees je dit" zegt: een regel erbij voor F en voor `7+` (zie bouwstap 8).

## De zin bij afwijking

Het citaat "Je programma vraagt nu ..." verscheen alleen als het programma andere sets vraagt dan Forge zelf zou voorschrijven. De zin herhaalde de sets, en verving daarbij de eigen reden van het gewicht, want die reden hoort bij een ander bereik. Aan informatie voegde hij één ding toe: de bron is je programma.

Besluit in dit ontwerp: de zin hoeft niet op de kaart. De rijen zijn nu het voorschrift, en F en 7+ laten zien waar het van afwijkt. De zin blijft in het blad Waarom zo, dus wie wil weten waarom de sets zo zijn leest daar nog steeds "Je programma vraagt nu ...", inclusief "Jij doet er 2." als je sets weghaalde of toevoegde. Het icoon staat er dan ook, dus de afwijking is vindbaar zonder tekst op de kaart. Ik raad af om voor dit geval een apart merkteken te maken: dat zou een tweede teken naast het icoon worden voor iets wat de rijen al tonen.

## Randgevallen

- Tot falen (`failure`): Plan `30 kg × 7+`, rondje `F`. Oefening met alleen tot-falen-sets: elke rij `F`.
- Open doel (`open`, "11+"): Plan `25 kg × 11+`, rondje met zijn eigen reserve.
- Oplopende of aflopende reserve (1, 2, 3 over): drie rondjes met 1, 2 en 3. Pyramide in gewicht: elke rij zijn eigen kg in Plan.
- Opwarmset (`W`): Plan `20 kg × 8` (geen bereik, geen Over-rondje, zoals nu). Een gedempte opwarmset (`warmNow`, 55 procent dekking) dempt zijn Plan-tekst mee, de zin eronder blijft. In de stand Vorige keer staat de opwarmset van vorige keer.
- Oefening met hulp (negatief gewicht, `assisted_bodyweight`): kg-kop `hulp kg`, het vak toont de absolute waarde, Plan toont `hulp 30 kg × 9-11` via `targetText` (nooit `-30`). Op 360 px breekt dit na `kg ×`.
- Op tijd of houding: Plan `45 sec` of `10 sec` (met extra gewicht `5 kg × 10 sec`), geen Over-rondje, de kop van Herh. blijft `sec`.
- Geen programma of geen geschiedenis: de rijen hebben toch een doel (het eigen bereik van Forge, of het sjabloon), dus Plan werkt per rij en hangt niet af van een programma. Is er helemaal geen gewicht voor de oefening: `7-9 herh.` (bestaand terugval in `targetText`). Is er geen reden, dan geen icoon. Zonder vorige keer is de stand Vorige keer leeg (geen streepjes of nullen, zoals nu).
- Lange namen: de naam breekt af over meerdere regels, de rol-regel staat eronder; de rol-regel zelf is kort en breekt niet.
- Ingeklapte voltooide oefening: de samenvatting (`exerciseSummary`) vervangt de rol-regel, zoals nu; het icoon blijft op de rol-regel weg.
- Training om mee te kijken (`readOnly`): geen icoon voor Waarom zo (het blad is er ook niet), kolomkeuze werkt in het geheugen van het scherm. Geen concept dus niets te bewaren.
- Eigen gewicht (bolletje), ladderlijnen, ijkregel, notitie, spotter: ongewijzigd.

## Lege, laad- en foutstand

- Leeg: geen vorige keer geeft een lege tweede cel in de stand Vorige keer; Plan is altijd gevuld. Geen reden betekent geen icoon.
- Laden: het blok wordt uit de geplande training getekend en wacht op niets. Geen laadstand nodig.
- Fout: er wordt niets opgehaald. De keuze Plan of Vorige gaat via het concept dat Forge al bewaart (`useForgeDraft.ts`); lukt bewaren niet, dan geldt de bestaande foutregel van het concept en verandert dit ontwerp niets.

## Tokens, tikdoelen en beweging

- Geen nieuw token en geen nieuwe kleur. Plan en Vorige keer zijn `--color-ink-dim` op 12 px (`text-xs`), het rondje F gebruikt dezelfde stijl als het gedimde doel (`--color-control-border`, `--color-ink-dim`); als echte waarde met `rirColor`.
- Eén mint accent per scherm blijft zoals het is: vinkjes en voortgang. Het wisselteken is gedempt, niet mint. Het icoon voor Waarom zo is de gewone gedempte `InfoButton`.
- Tikdoelen: kolomkop 44 px hoog (nieuw), icoon Waarom zo 44 bij 44 (de `InfoButton` heeft al een echt vlak van 44), rondje Over 44 bij 44 (bestaand). Niets onder 12 px.
- Beweging: de wissel tussen Plan en Vorige is meteen, zonder animatie (netjes in Rustig en Uit). Geen nieuw element met `animate-*`.

## Wat ik bewust niet doe

- Het bereik of F in het Herh.-vak zetten (zie de toets).
- Een tweede kolom (Plan én Vorige tegelijk): past niet op 360 px zonder de vakken te verkleinen.
- De cel van Plan tikbaar maken (Voorschrift overnemen): de eigenaar kreeg al het blad Set; een onzichtbare knop was precies de kritiek van het Ontwerprapport.
- Een percentage van je maximum in de rij.
- Een eigen merkteken voor "programma wijkt af".
- Een nieuwe letter of kleur, of een andere indeling van het raster.
- De ladderregels, de ijkregel en de Hoeveel over-tekst aanpassen (zie "Regel voor heel Forge").

## Bouwstappen

1. `src/engine/forgeWorkout.ts`: een kleine pure functie naast `targetText`, bijvoorbeeld `targetParts(row, exercise)` die `{ lead, reps }` geeft (`27,5 kg ×` en `7-9`), en laat `targetText` er zijn string van maken zodat `forgeOpwarmen.test.ts` en `forgeCalisthenics.test.ts` ongewijzigd slagen. Plus `overFace(row)` die `F` of het getal geeft (regel: `target.failure` en waarde 0 geeft F). Logica in de engine, niet in het component.
2. `src/components/forge/parts.tsx#RirBubble`: een optionele prop voor de tekst in het rondje (F), kleur en gedimd gedrag ongewijzigd.
3. `src/components/forge/ExerciseBlock.tsx`: kop terugbrengen tot naam en één regel (`role`, `Rust`, de `InfoButton`); `planLine`, `REASON_SHORT`, het citaatblok en de losse tekstlink weg; tabelkop met de knop (nieuwe prop `column` en in `BlockActions` een `toggleColumn`); de tweede cel kiest `targetParts` of `previousText`; de zin van `prescriptionLine` als `sr-only` beschrijving op de tabel.
4. `src/components/forge/forgeWorkoutHelpers.ts`: `BlockActions.toggleColumn`; `prescriptionLine` blijft (voor de schermlezer).
5. `src/components/forge/useForgeDraft.ts` en `ForgeWorkout.tsx`: `column` in het concept lezen en schrijven (het veld staat nog in `forgeDraft.ts`, optioneel, een concept van eerder zonder veld opent op Plan), doorgeven aan de blokken.
6. Waarschuwing apart: `src/engine/forgeWorkout.ts#planExercise` zet `rx.notice` in een eigen veld `WorkoutExercise.notice` in plaats van het voor `reason` te plakken; `ExerciseBlock.tsx` toont hem als amber regel, zichtbaar; `ForgeMenus.tsx` toont hem ook in het blad. Dit is engine, dus Warden erbij; de concepten van eerder lezen het veld niet, dus geen migratie (het plan wordt bij openen opnieuw opgebouwd, controleer dat in `forgeDraft.ts`).
7. `src/engine/forgeRows.ts`: geen wijziging in `reasonWithOwnCount`; wel een test dat het blad de zin met "Jij doet er 2." nog toont.
8. `src/data/forgeReadLines.ts`: een regel erbij: `F`: "Tot falen: je gaat door tot het niet meer lukt. Een plus, zoals 7+, is het minimum." De bestaande regel Plan klopt weer.
9. Tests aanpassen: `src/components/forge/forgeRest.render.test.ts` (nu: "de tweede kolom is altijd Vorige keer, zonder wisselknop", en de test dat `column === 'previous'` niet in de bron staat), `src/components/forge/tikdoelen.render.test.ts` (leest `<span role="columnheader">Vorige keer</span>` en de rijklasse van de kop), en nieuwe tests voor `targetParts`, `overFace`, het icoon alleen met een reden, en de kolomkeuze via het concept. Daarna `npx vitest run src/engine/forge src/components/forge src/components/sheetDrag.scan.test.ts`.
10. Documenten: een nieuw besluit in `docs/beslissingen/` dat het eerste punt van `2026-11-26-forge-herinrichting-rest.md` vervangt (kolom Voorschrift terug, reden: I-177) en het tekstdeel (I-180); `docs/werkbriefjes/forge.md` (valkuil over "De tweede kolom van de tabel is altijd Vorige keer" en `WorkoutDraft.column`) bijwerken; een regel voor dit document in `docs/kennisindex/bronnen.json` en `npm run kennisindex:vergelijk`.
11. Controles: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk` (de tekstkaart van Forge verandert, elk verschil verklaren). Lookout bekijkt 360, 390 en 412 px, en telt de tikdoelen opnieuw (doel 0 onder 44 px).

Poort: UI-wijziging plus Lookout; stap 6 raakt de engine, dus ook Warden. Eén Warden en één Lookout per bouwmoment.

## Regel voor heel Forge: tekst alleen als de UI het niet kan zeggen

Voorstel voor de werkregel (bij het besluit, en in het werkbriefje): een zin op een Forge-scherm mag alleen staan als de rijen, een getal, een icoon of een kleur het niet kunnen zeggen. Een uitleg of reden staat achter het icoon. Een waarschuwing of een handeling met een knop staat wel zichtbaar.

Kandidaten voor een volgende ronde, nu niet aangeraakt: de drie ladderregels (`ladderLines.step`, `.test`, `.explain`), de ijkregel, de zin onder Hoeveel over? (`QUICK_RIR_HINT`) en de zin onder een gedempte opwarmset (`warmAlreadyLine`). Alleen met akkoord, per stuk.

## Samenvatting

- Kolom Plan (Voorschrift) komt terug als standaard met per set `27,5 kg × 7-9`; een tik op de kop wisselt naar Vorige keer.
- Kop wordt naam plus één regel `Bijwerk · Rust 2:00` met een klein icoon voor Waarom zo; ondertitel en citaat verdwijnen.
- Tot falen is `7+` in Plan en `F` in het rondje Over; Herh. blijft een invoervak.
- Niets gaat verloren: de zin voor schermlezers, de reden in het blad Oefening, de waarschuwing blijft zichtbaar.

## Vragen aan de eigenaar

1. Naam van de kolom. Advies: laten volgen wat je bij Woorden in Forge koos, dus `Plan` in Gewoon en `Voorschrift` in Vaktaal. Wil je het woord `Voorschrift` altijd zien, dan kost dat niets extra, maar het beginnerswoord Plan is dan weg. Zonder antwoord: Plan in Gewoon.
2. Onthoudt Forge je keuze Vorige keer voor de volgende trainingen? Advies: nee, alleen binnen de training; elke training begint op Plan, zoals je koos. Alternatief: een instelling Kolom bij de sets. Zonder antwoord: alleen binnen de training.
3. Het icoon voor Waarom zo staat op de regel Bijwerk · Rust 2:00. Akkoord? Advies: ja. Er zijn dan twee i's in het blok (deze en die bij de kolomkoppen). Zonder antwoord: ja.
4. De waarschuwing "Je vorige gewicht past niet bij je sportschool" blijft zichtbaar als amber regel, en dat vraagt een kleine engine-aanpassing. Advies: ja. Zonder antwoord: ja.
