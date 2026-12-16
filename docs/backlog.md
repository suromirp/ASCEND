# Backlog

Wat nog op de lijst staat, zodat een nieuwe sessie het niet uit het gesprek hoeft te halen. De
coördinator houdt dit bij: iets wat live staat gaat eruit, iets nieuws komt erbij met een regel uitleg.
Opnieuw opgebouwd op 11 november 2026 tegen main (2a333d5): alles wat live staat is eruit, wat eruit ging
en waarom staat in `docs/onderhoud/2026-11-11-backlog-opnieuw.md`. De geschiedenis staat in git en in
`docs/beslissingen/`.

Twee lijsten bovenaan (besluit van de eigenaar via de hoofdchat, 8 december, I-338):
- **Inbox**: wat de eigenaar vroeg of meldde en wat stuk is. Het bouwmoment bouwt dit eerst. Een punt van de eigenaar sluit nooit door ouderdom, alleen als het af is.
- **Later (vondsten van helpers)**: wat Warden, Lookout, Pathfinder, testers en bouwers vonden. Zonder haast. Niet nu of Mag dat drie weken (21 dagen) na zijn datum nog open staat gaat dicht met één regel waarom in het commitbericht (`git log -S "I-<n>" -- docs/backlog.md`). Twijfel of een bouwer het nog nodig heeft: laten staan.
- Een verzamelpunt wordt gesplitst in losse punten met elk een code, of gesloten. Een les hoort in de werkwijze (skill `bouwmoment`, `.claude/coordinator/werkwijze.md`), niet in de lijst.
- `Klaar: I-<n>` werkt voor beide lijsten; `npm run backlog:bij` zoekt in Inbox en Later.

## Inbox
Hoogste code: I-469. Een nieuw punt krijgt het volgende nummer (zet het getal hier mee op). Een bouwer zet `Klaar: I-<n>` in zijn commit; na de squash naar main zet `npm run backlog:bij` het punt onder Pas live, ook als het in Later staat.
Wat de eigenaar vroeg of meldde, en wat stuk is. Een punt van de eigenaar sluit nooit door ouderdom, alleen als het af is. Wat een helper vond staat onder Later.
Wat de eigenaar tussendoor meldt, voor het volgende bouwmoment (maandag, woensdag, vrijdag; skill `bouwmoment`).
Vast punt, elk bouwmoment: na de punten hieronder de eerstvolgende open ronde uit het rooster hieronder. Een opmerking over hetzelfde komt bij het bestaande punt. Meteen, tussendoor: iets dat nu stuk is (de app werkt niet, verkeerde getallen in je training, data die verloren kan gaan) en kleine fixes die de coördinator zelf in een paar minuten doet, zonder helper (een tekst, een regel, een getal). De rest gaat in de Inbox.
Leeg: alles van 11 november staat in de Bouwrij hieronder, die de coördinator deze week zelf bouwt.
- [I-428] (14 december, eigenaar, Fable) Een bodem voor een week die misloopt: de eigenaar kiest vooraf welke trainingen dan blijven staan (zijn keuze: twee keer kracht en de lange loop); de rest vervalt zonder dat de week als gemist telt.
- [I-432] (14 december, eigenaar, Fable) Te veel voorstellen: vrijwel alles krijgt Akkoord. Bundel kleine dingen of doe ze stil met een regel achteraf en tik terug; vraag alleen wat echt een keuze is. Raakt de regel dat planning nooit stil verandert: eerst een besluit van de eigenaar.
- [I-433] (14 december, eigenaar, Fable) Slaap als patroon: de app vraagt alleen naar een losse korte nacht. Zie structureel kort slapen, laat het meewegen in hoeveel er gepland wordt, en laat slaap als eigen doel kiezen (hij wil het veranderen).
- [I-435] (14 december, eigenaar, Fable) Doeltijd: na twee keer Liever niet zegt de app niets meer, terwijl de afstand tot de doeltijd groot is. Een eerlijke regel over de verwachte tijd blijft nodig.
- [I-437] (14 december, eigenaar, Fable, naspelen) Een eigen getypt gewicht net boven het voorschrift krijgt 1 herhaling meegerekend ("Herhalingen door Forge meegerekend"); `repsAsked` en `weightKgAsked` in het log horen daarna niet bij elkaar (oud gewicht met de meegerekende herhaling van het nieuwe), en `confirmedAssumed` en `forgeCalibration` rekenen dan met een vraag die nooit gesteld is. Eerst naspelen (skill naspelen) op appversie 65b7c36; zie I-413 en I-420.
- [I-438] (14 december, eigenaar, Fable) Verkeerde sportschool actief: een training liep onder de ene sportschool en is achteraf met Sportschool wijzigen naar de andere gezet; het voorschrift kwam uit de andere sportschool en de standen van die training staan nog in het profiel van de verkeerde sportschool (de correctie verhuist het log, niet de standen). Ontbreekt: een vraag of controle bij de start welke sportschool, en standen die meeverhuizen bij de correctie (laag over `gymProfileId`, zie I-415).
- [I-439] (14 december, eigenaar, Fable) Terugsets te optimistisch: bij vier sets op een toestel zakt de eigenaar ongeveer twee herhalingen per set op gelijk gewicht; het voorschrift hield de herhalingen gelijk of liet ze in de laatste set stijgen. Hangt samen met I-429 (gelaten RIR-doelen buiten `learnFatigue`). Ook: een nieuwe oefening zonder gewicht krijgt geen startschatting (Forge vroeg alleen de bovenkant van het bereik), en een toestel in een nieuwe sportschool begon soms veel te licht. Eerst een startschatting voor een nieuwe oefening ontwerpen.
- [I-426] (14 december, eigenaar, uit Fable-onderzoek `docs/onderzoek/Forge beenvolume naast hardlopen 2026-12-14.md`, tak claude/onderzoek-forge-benen) Beenvolume naast hardlopen. Bevinding: Forge weigert Benen op Meer bij twee zware loopdagen, de beenfocus doet dus niets; focusPlan belooft sets die het plafond van 10 per spier per training niet toelaat (invariant). Bouwen in volgorde: (1) een eerlijke weigering, (2) de regel "één beendag omdat je week twee zware loopdagen heeft", (3) opzet boven met lichte benen, onder, boven, (4) een voorstel met Akkoord via addedExercises voor een licht tweede beenmoment (4 tot 6 sets, eenbenig plus kuit) in de boventraining het verst van het weekend, (5) één instelling. Geen vierde dag. Eerst Warden (engine). De eigenaar doet de ene beendag nu ongeveer de helft van de keren: weeg dat mee (profielgesprek 14 december), ook in I-430. Stap 1 en 2 (weigering, regel) staan op main (14 december, 9dec07e); stap 3 tot 5 volgen.
- [I-425] (13 december, eigenaar) Creatine. Eerst onderzoek (Scout): wat de nieuwste studies zeggen over hoe en wanneer je creatine gebruikt (dosis, laden of niet, tijdstip, dagelijks of alleen trainingsdagen, wat het doet voor kracht, hardlopen en bergtochten, veiligheid en wie het niet moet nemen), met bron en hoe sterk het bewijs is; geen medisch advies. Daarna implementeren in ASCEND: bij de dag staat wanneer je creatine neemt, instelbaar (uit, dagelijks of op trainingsdagen, tijdstip), als herinnering en nooit als plicht; is het antwoord 'altijd, elke dag', dan een simpele dagelijkse herinnering. Ontwerp en tekst eerst voorleggen. Onderzoek eerst, bouwen pas na akkoord van de eigenaar op het voorstel.
- [I-416] (13 december, Scout sets, bug, Warden nodig) Samenvoegen overschrijdt de harde grens van 10 fractionele sets per spier per sessie: 158 van 2982 plannen (bil tot 12,5, lats tot 13), op de vaste sessies Benen A met Benen B bovenbeen 16 en bil 17,5, Bovenlichaam A met B lats 13 tot 14. `planMerge` toetst tijd en 48 uur, niet `sessionCap`. Ook de week: bil 20,5 tot 21,5 in 12 scenario's (Hypertrofie, 3 dagen, nadruk benen), de bil krijgt halve sets van elke beenoefening zonder eigen plafond. Bron: `docs/onderzoek/Sets per training en per week 2026-12-13.md` (tak `claude/onderzoek-sets-per-training`, hoofdstuk 7).
- [I-418] (13 december, eigenaar en Scout sets, ontwerp, wacht op Fable-rapport `claude/onderzoek-fable-krachtplanning`) Eén tijdmodel en tijd als richting voor krachttraining: de generator rekent 3 minuten per samengestelde set en vult tot de gekozen minuten (29 sets in 75 min, 33 in 90), de instelling Sets per training rekent 20 in 75 min. Eigenaar (13 dec): de duur is een richting, geen voorwaarde. Besluit: sets uit onderzoek (per spier per sessie en per week), duur een uitkomst met schatting, wat de eigenaar kiest (30 tot 90 min, I-343) een plafond; past het plan er niet in, dan eerst de kern (4 per spier, 2 per hoofdlift), als voorstel met Akkoord; bestaande blokken blijven. Ook: de Forge-tijdsgrens bij 45 min laat in 3005 van 3240 scenario's een doelspier onder het minimum. Planner: golden A en C bewegen niet, Warden en Lookout. Bron: `docs/onderzoek/Sets per training en per week 2026-12-13.md` (tak `claude/onderzoek-sets-per-training`, hoofdstuk 7). Stand 13 december, Fable (`docs/onderzoek/Krachtplanning onafhankelijk oordeel 2026-12-13.md`, tak `claude/onderzoek-fable-krachtplanning`): tijd is in de code al een plafond; de echte oorzaak van te vol is twee telwijzen (Sets per training telt directe sets per groep, de vulling telt per spier: 16 per uur geeft 19 tot 21, op 8 gezet nog 13 tot 14). Volgorde: (1) meten: gedaan, de back-up laat zien dat de staart wegvalt (Lower A 5 van 5 oefeningen gepland, 2 gedaan, 32 min; Upper A 6 gepland, 3 gedaan, 45 min; Upper A 8 dec 7 gepland, 4 gedaan, 45 min) en per oefening 3 tot 4 van 5 sets; (2) één telwijze voor Sets per training; (3) woorden rechtzetten (amber pas onder ongeveer 80 procent van het doel, niet 6,5 van 7); (4) sessie in lagen (kern 2 sets per hoofdbeweging, standaard, extra; breed eerst) plus Kern klaar in Forge; (5) bergdoel twee beenmomenten, eenbenig werk, scheen en romp in de kern; (6) twee dagen per spier vanaf doel 8, hoogstens 4 sets per oefening; (7) generator leest geleerde minuten per set; (8) opbouw kan ook omlaag. Stap 2 en 3 hoe dan ook, 4 tot 8 na stap 2. Correcties op het Scout-rapport: de helft van de sets geeft 61 tot 65 procent van de groei (niet 71); Remmert 2026 is gepubliceerd (Sports Medicine, DOI 10.1007/s40279-026-02590-6), geen preprint.
- [I-422] (13 december, Warden I-415, Mag) Vervolg op de sportschool-correctie. (1) `engine/gymCorrection.scan.test.ts:16`: de regex ziet alleen `log|l|lg.gymProfileId`; maak hem `\.gymProfileId\b` buiten een korte lijst. (2) `ForgeWorkout.tsx:478-509`: bij een wissel na de eerste set wordt `kept` en de melding berekend op een momentopname van `workout` vóór de opslagtijd van 8 s; bereken `kept` binnen de `setWorkout`-callback, en laat de foutmelding bij een time-out zeggen dat de eigenaar moet kijken of de sportschool klopt (de instelling kan toch zijn geschreven, dan schrijft Afronden de nieuwe sportschool in het log). (3) Besluit `2026-12-13-sportschool-van-een-log-corrigeren.md`: één zin dat sets die Forge zelf bijstuurde (Lichter, Zwaarder) bij een wissel opnieuw rekenen. (4) Tests: een MacroFactor-log (' @ naam') met correctie en een sync die `gymProfileId` verandert; een rendertest van de wissel in ForgeWorkout. (5) `GymCorrectionSheet.tsx:63`: `SheetRow` krijgt een disabled-stand tijdens `busy`.
- [I-421] (13 december, rest van I-404 (c), Warden I-371, planner-vraag, Mag) Planner-vraag, bestaand gedrag (Lookout, zelfde uitkomst op main): na Toch doen, ruilen en terugruilen (klok 26 okt) staat Benen A op Vr 30 met 45 min waar hij 75 had; een weekcontrole-inkorting op die dag verklaart het misschien. Beslis of dat bedoeld is. Delen (a) en (b) van I-404 zijn live (fd0a254); backlog:bij verplaatste het hele punt.
- [I-419] (13 december, Scout sets) Blijvende invariantentest `src/engine/setsInvarianten.test.ts` die de hele matrix doorloopt (ongeveer 15 s): harde invarianten (geen spier boven `sessionCap` in elk pad, nooit een stil weektekort, week hoogstens 20, short korter dan full, minimum minstens 1 oefening en 2 sets, één tijdmodel) en zachte met ratchet (zacht plafond 8, oefening boven 4, scheefheid, 0,32 sets per minuut). Aan met bekende uitzonderingen; per rood punt een I-regel (I-416, I-417, I-418). Bron: `docs/onderzoek/Sets per training en per week 2026-12-13.md` (tak `claude/onderzoek-sets-per-training`, hoofdstuk 7), hoofdstuk 8.
- [I-414] (13 december, Warden I-412, Mag) In de Briefing van een gedane training (`TrainingBriefing.tsx` ~r.366) tonen het loopbandkaartje en de plekchips nog de opgeslagen plek (`storedPlace`), niet wat het log zegt (`outdoorData.environment`): ze kunnen de uitslag tegenspreken. Eerst vaststellen met een gedane buitenloop met `storedPlace` loopband. Verder klein: `longerBlock` en `adviceRoute` achter `!resultMode`; `showsPlanning(standKind)` typen als `BriefingStand['kind']`; een rendertest van de uitslagstand in plaats van brontests (`?raw` regex). Ook: indoorNote (`TrainingBriefing.tsx:279`) controleert niet of de gekozen plek binnen is, alleen dat er geen advies is; de zin kan dus ook onwaar zijn bij een geplande training met standaard buiten zonder advies (Lookout bevestigt op main).
- [I-411] (13 december, eigenaar, voorrang) Instellingen versimpelen. De eigenaar: "gigantisch veel instellingen", veel overbodig, de weg kwijt, niets is te vinden; hij wil keuzes maken wat standaard aan staat en wat instelbaar blijft, en hoe de app eruitziet. Eerst ONDERZOEK en VOORSTEL, nog niets bouwen of weghalen: (a) tel alle instellingen (`src/engine/settingsDefs/*.ts`, ongeveer 130 in 37 groepspagina's) en breng per instelling: wat doet ze, hoe vaak wordt ze gezet (nooit gemeten, dus: is de standaard bijna altijd goed), wat gaat er mis als ze weg is; (b) voorstel per instelling: weg (vaste waarde, advies), blijft maar verhuist naar Geavanceerd, of blijft; (c) een eenvoudiger vindbaarheid: zoeken in Instellingen, korte lijst bovenaan, groepen op wat je wilt doen in plaats van op techniek; (d) wat dit betekent voor de regel "Instelbaar: elke keuze die de app maakt is instelbaar" in CLAUDE.md en besluit I-337; de eigenaar kiest hier bewust anders, dus een nieuw besluit in `docs/beslissingen/` en de regel in CLAUDE.md bijwerken NA zijn akkoord op het voorstel. Rol: Cartographer (ontwerp), model Fable op verzoek van de eigenaar (weeklimiet staat op waarschuwing: één rapport, geen bouwers). Daarna een voorstel aan de eigenaar met de lijst, dan pas bouwen in kleine bundels; historie en opgeslagen waarden blijven geldig (een weggehaalde instelling houdt haar waarde als vaste waarde, migratiestap indien de opgeslagen vorm verandert). Golden A en C bewegen niet.
- [I-378] (10 december, eigenaar, Forge, ontwerp met besluit) Twee dingen in het Rekenmodel van Forge. (a) Vermoeidheid per set: bij Leren per oefening (`learnFatigue` in `strengthModel.ts`) komt het geleerde getal per oefening nergens in beeld; toon het onder Hoe goed kent Forge je (bijv. "Overhead Press: 2,4% per set, standaard 3%", onder de drempel "Nog te weinig sets"), alleen lezen, het verandert niets aan de planning; eerst zoeken of er al een plek is. (b) Sets per training (`setsPerTraining` in `settingsDefs/forge.ts`) overlapt in tempo met rusttijd en trainingsduur; voeg een zin toe aan de uitleg ("volgt ook uit je rusttijd en trainingsduur, pas aan als de week te vol of te leeg voelt"); een geleerde standaard is een apart besluit in docs/beslissingen, niet bouwen zonder eigenaar. Raakt hetzelfde blad als I-376, bouw samen. Instelling blijft instelbaar. Stand 13 december (5f35850): beide delen gebouwd, besluit `2026-12-13-forge-leest-vermoeidheid-en-uitleg-kent-je.md`. Open: een geleerde standaard voor Sets per training (eigen besluit van de eigenaar).
- [I-344] (9 december, eigenaar, via de hoofdchat: "geen limiet, wel beter nagaan wat wanneer het beste is; eerder startten we gewoon losse chats") Per taak kiezen: helper in de chat van de coördinator of een losse chat. Aanleiding 8 op 9 december: vier bouwers in de eigen chat, coördinator $18,29 in 14 uur (voorganger $4,85), en een achtergrondproces dat bij een herstart van de machine stopte, waarna niets hem wekte (tien uur stil). Nu staat in skill `werkverdeling` en besluit `2026-11-21-zuinige-stand.md`: losse chats alleen voor opslag of migraties. (a) Meet met het logboek wat een bouwer kost in de eigen chat tegenover een losse chat; (b) leg een vuistregel vast (bijvoorbeeld: lang werk, eigen poorten of meer dan één bouwer tegelijk in een losse chat; korte checks als helper); (c) wie op een achtergrondproces wacht, zet een wekker (send_later) zodat een herstart hem niet laat hangen. Geen vaste grens op het aantal bouwers. Nieuw besluit, het oude niet herschrijven. Klein, Sonnet.
- [I-337] (8 december, eigenaar, via de hoofdchat: "Gelijk instellen voor de hele app graag", bij de keuze "niet meer vragen") Werkregel: keuzes in de app niet meer aan de eigenaar voorleggen; kies meteen het advies en maak het instelbaar met het advies als standaard. Open keuzevragen met een advies sluiten op het advies. Niet voor rechten, push naar main, verwijderen, doelen of historie; voorstellen met Akkoord in de app blijven. Vastleggen als besluit in `docs/beslissingen/` met een regel in de kennisindex. Klein, Sonnet.
- [I-334] (8 december, eigenaar, na I-332) De drempel leert van gewone lopen, met marge en Akkoord, volgens het voorstel in `docs/onderzoek/Drempel volgen door de tijd.md` (hoofdstuk 2 en de samenvatting): (a) een ondergrens uit een stevig stuk van 20 minuten op hoge hartslag (alleen voor minuut 45, drift als valkuil); (b) een kritieke snelheid uit je snelste stukken van 3 tot 20 minuten, als ondergrens voor je tempokant en als signaal dat je tempo's achterlopen; (c) de drempel getoond als getal met marge, breder met de maanden en na een stop of ziekte, smaller bij elke goede meting; (d) bij een te brede marge of achterlopende tempo's een voorstel voor een testloop. Het getal zelf verandert nooit stil, alleen via een voorstel met Akkoord. Sluit aan op I-326 (labwaarde gaat voor) en I-328 (oordeel met marge). Wacht op I-332: zonder alle echte lopen valt er weinig te leren. Rekenkern: opus, Warden en Lookout, naspelen met de back-up; geen nieuwe Scout, het onderzoek ligt er.
- [I-333] (8 december, eigenaar, stuk, voorrang) Inzichten over hardlopen zijn weg. De eigenaar zag eerst veel inzichten over wat hij met hardlopen deed en waar hij staat; nu vindt hij niets meer en is het karig. Eerst uitzoeken wat er verdween en door welke commit: kandidaten zijn 85de5f5 (I-328, wijzigde `IntensityMixCard.tsx`, `standChartData.ts`, `useStandData.ts`) en c788a85 (fase 7 opruimen); en of het met de echte back-up anders oogt dan met testdata (skill `naspelen`). Terugzetten wat per ongeluk wegviel; wat bewust wegging met de eigenaar bespreken. Stand 13 december (Sherpa): geen commit haalde een loopscherm weg; 85de5f5 verving alleen de oude regel te hard door easyRunVerdict (marge 3 slagen), dus minder regels in Je stand. Het loopinzicht vraagt de schakelaar Details van loopjes en `log.detail`. Antwoord eigenaar 13 december: Run in detail. Bouwen: het loopinzicht in Run in detail terugbrengen (schakelaar Details van loopjes en `log.detail` nagaan, naspelen met zijn back-up).
- [I-332] (8 december, eigenaar, stuk, voorrang) Oudere lopen ophalen (I-327) vindt maar 18 lopen, terwijl de eigenaar er veel meer heeft (bijna altijd met borstband, ook loopband). Uitzoeken waar ze wegvallen, met de echte back-up (skill `naspelen`): alleen soort `run` (vallen TrailRun, VirtualRun of loopband weg?), het filter wandeltempo, de periode, paginering of een grens van intervals.icu, of de ontdubbeling. Het voorbeeld moet zeggen hoeveel er gevonden zijn en waarom de rest niet meetelt. Stand 13 december (Sherpa): de reden-zin bestaat al (`oldRunsPreviewLine`: "De bron gaf N activiteiten. Niet meegeteld: ..."); geen periode- of pagineringsgrens in de code; waarschijnlijk geeft intervals.icu Strava-activiteiten als lege stubs zonder starttijd. Wacht op de zin uit Zoeken van de eigenaar.
- [I-326] (7 december, eigenaar) Drempel uit een labtest. De eigenaar laat een lactaattest doen; de zones hangen nu aan één geschatte drempel (5 km keer 0,98, zie `docs/onderzoek/Drempel en submaximale test.md`). Drie delen, plus de eerste drempel: (a) een verloop van je drempelhartslag door de tijd, ook als je hem zelf invult (nu overschrijft Lichaam, Hartslag het getal zonder spoor); (b) een labwaarde heeft voorrang: de kaart Zones bijwerken na een testloop vervangt hem niet zomaar, hoogstens een voorstel dat zegt dat het een schatting tegenover een labwaarde is; (c) je eigen factor: een testloop in dezelfde week als de labtest geeft de factor in plaats van 0,98 (instelling `drempelUitTest`), voor latere veldtests; (d) de eerste drempel (LT1) uit het lab apart invullen, zodat de bovenkant van zone 2 daarop rust in plaats van op 89 procent. Opslag, engine en historie: opus, Warden en Lookout; eerst Scout op het onderzoek. Geen plaats of lab bij naam in de repo.
- [I-321] (6 december, eigenaar) Een .fit-bestand rechtstreeks in ASCEND inlezen, voor een loop zonder horloge (bijv. Wahoo op de telefoon met de borstband). Het moet hetzelfde doen als een activiteit uit intervals.icu: koppelen aan een handmatige log (pairWithManualLogs, watchAlign), met de handmatige waarden terug te zetten. Via een generieke adapter met een `source`-veld, nooit een leveranciersveld. Advies hoofdchat was nee (uploaden in intervals.icu doet hetzelfde); eigenaar wil het toch.
- [I-295] (2 december, eigenaar) Soorten krachtschema's kiezen en bladeren. Eigenaar: verschillende soorten workouts kunnen selecteren, advies op het aantal dagen dat je kiest ("je kan beter dit doen"), en door schema's heen kunnen bladeren. Nu is de split-keuze in StrengthProgramWizard alleen een label (`utils/splitLabel.ts`): de oefeningen blijven de vier vaste sessies uit `data/defaultProgram.ts`. Advies: bouwen bovenop I-240 (Forge stelt sessies samen uit regels; een split is dan een set regels), niet als losse catalogus vaste schema's. Advies per dagen: 2 hele lichaam, 3 hele lichaam, 4 boven/onder, 5-6 duwen/trekken/benen of boven/onder plus; altijd als voorstel met Akkoord. Samen met I-238 en I-240 vervolg in ronde 6 (Forge slim), opus.
- [I-238] (30 november, eigenaar) Variatie en volume in het log. Eigenaar: "Ik wil graag wat toevoegen aan de log die we gaan oppakken en dit moet goed gebeuren. Het valt me op dat ik nu constant zelfde oefeningen heb en dat is goed maar is er iets wat dat wisselt. En wat bepaalt wat een goede indicatie is aan sets per week en maand per spiergroep. Wat zegt onderzoek. En wat bijv voor 2x per week dezelfde spiergroep." Bekend, niet opnieuw onderzoeken: volume per spiergroep staat in `docs/onderzoek/Spierindex opzet.md` en `Kracht loggen en progressie.md` (KR-10, Pelland 2025, ongeveer 10 harde sets per week, fractioneel tellen, `engine/muscleVolume.ts`). Nog niet onderzocht: variatie van oefeningen (wanneer wisselen, hoofdoefening houden en hulpoefeningen per blok wisselen; Kassiano e.a. 2022) en sets per spier per training bij twee keer per week. Nu wisselt er niets vanzelf: ruilen gaat met de hand (`swapOptions`), toevoegen via een voorstel (`addedExercises.ts`). Aanpak: Scout (sonnet) kort onderzoek in `docs/onderzoek`, dan een voorstel aan de eigenaar; een wissel verandert de planning, dus alleen als voorstel met Akkoord, nooit stil; dat deel bouwt een Sherpa op opus. Op het bouwmoment.
- [I-236] (30 november, eigenaar, later) Een gewicht van het ene toestel afleiden van een verwant toestel: geen vaste omrekenfactor (hefboom, nok en startweerstand verschillen per toestel) maar een persoonlijke verhouding uit het geschatte maximum (`strengthModel.ts#estimateSet`) op beide toestellen binnen een paar weken. Alleen als startadvies en als schatting benoemd, nooit samengevoegd in de lijn; zonder genoeg sets op beide geen getal. Na I-235.
- [I-182] (28 november, eigenaar) De app testen op zijn echte telefoon (S25 Ultra) met een kabel aan zijn Windows-computer; de coördinator vertelt wat hij moet doen. Wacht op de eigenaar (map delen via Remote Control, USB-foutopsporing).
- [I-388] (11 december, eigenaar, groot, WACHT) Namen in de code Engels (bestanden, functies, types; schermtekst blijft Nederlands). Eerst een woordenlijst Nederlands naar Engels in `docs/`; nieuwe code volgt hem meteen; oude bestanden hernoemen alleen als ze om een andere reden worden bewerkt. Opgeslagen id's en prefixen (`tpl_kb_`, `kb_`, strengthAim-waarden, instellingssleutels, IndexedDB-stores) alleen met alias en migratiestap. Niet in één grote hernoeming naast de bouwtakken van I-384 en I-385.
- [I-391] (12 december, eigenaar, groot, WACHT, onderzoek eerst) Hartslagborstband en Technogym-loopband koppelen. Onderzoek `Technogym loopbanden en koppelingen 2026-12-12.md`: de min-stand is alleen voor de Skillrun bevestigd, de mywellness-API is een partner-API (botst met geen backend, geen account, geen sleutel), sturen via Bluetooth FTMS is niet bevestigd. Kansrijk: hartslag zelf opnemen via Web Bluetooth (Polar H10 laat twee verbindingen toe), als bron "eigen opname" in `src/integrations/types.ts` en `attachHrTimeFromStreams`, gekoppeld aan de geplande stappen; Web Bluetooth werkt niet in Safari op iPhone. Eerst door de eigenaar na te kijken: modelnummer van de band en een test met nRF Connect. Geen bouw zonder dat.
- [I-440] (14 december, eigenaar, via Fable-profielgesprek) Wens, geen fout: toon de actieve sportschool bij de start van een training nadrukkelijker (nu blijft de sportschool van de vorige training actief). De te zware voorschriften die de eigenaar zag kwamen van vóór I-415 en zijn opgelost: de correctie via Sportschool wijzigen werkt in zijn back-up. Mogelijk een regel boven de training en een tik om te wisselen; eerst Pathfinder vooraf voor de plek.
- [I-441] (14 december, eigenaar, via Fable-profielgesprek) Sportschool wijzigen achteraf en Wisselen tijdens de training verhuizen de standen niet mee die in die training zijn onthouden (`exerciseStandsKg`, geschreven door `rememberStand`). Het besluit `2026-12-13-sportschool-van-een-log-corrigeren.md` zegt dat een correctie geen toestelstand schrijft. Gevolg in zijn back-up: de standen staan bij de verkeerde sportschool en ontbreken bij de juiste, en `strengthModel.ts#usedBefore` leest die lijst vóór de logs, dus Forge biedt in de verkeerde sportschool standen aan die daar niet bestaan. Alleen in de back-up gezien, niet nagespeeld (skill `naspelen`). Standen meeverhuizen of er een voorstel van maken; historie blijft append-only. Engine, Warden nodig.
- [I-447] (14 december, eigenaar, via Fable-profielgesprek met zijn nieuwe back-up) Wens zonder datum (I-427) helpt hem nog niet: zijn tocht staat als actief doel met datum, `wishGoal.ts#isWish` is onwaar en de tocht stuurt nog steeds (heuvels op zaterdag, zondag Bergtocht in de twee weken voor zijn wedstrijd en de dag erna), terwijl de instelling op Wacht staat. Nu alleen Archiveren en terughalen uit Eerder. Hij wil het tochtdoel voor nu weg. Ontbreekt: één rij op het doel, iets als Nog geen datum, die van een bestaand doel met datum een wens maakt, als voorstel met Akkoord en met één tik terug (doel blijft het doel: alleen op zijn verzoek). Eerst naspelen (skill `naspelen`). Engine, Warden nodig.
- [I-448] (14 december, eigenaar, via Fable-profielgesprek) Hij begrijpt niet wanneer het tempowerk voor zijn 10 km begint. Het staat gepland (testloop, daarna het raceblok negen weken voor de wedstrijd) maar de app laat die opbouw nergens zien; hij ziet alleen heuvels en rustige lopen en denkt dat het schema niet deugt. Ontbreekt: bij een race met doeltijd één regel of blad met de weg naar de wedstrijd (nu basis, vanaf week X tempo, dan intervallen, afbouw). Eerst Pathfinder vooraf voor de plek; geen nieuwe planning, alleen tonen wat er al is. UI, Lookout.
- [I-450] (14 december, eigenaar, MET VOORRANG, via Fable-profielgesprek: "Ik wil dit nu gefixt hebben, zo snel mogelijk, en goed over nagedacht") Gericht trainen voor zijn 10 km. Doeltijd blijft zoals hij is (zijn keuze, bewust ambitieus). Met alleen een loopdoel geeft het plan tot negen weken voor de race heuvels op de harde dag (die kwamen van het tochtdoel en bleven na het archiveren staan); hij krijgt vijf weken alleen rustige lopen en heuvels en kan daar niets aan doen. Voor een race met doeltijd hoort daar een drempelloop of tempo te kunnen staan, als voorstel met Akkoord. Raakt de planner en golden scenario C (loopdoel): eerst ontwerp (Fable, op verzoek van de eigenaar, docs/visie, geen src), dan bouwen. Hoort bij I-448 (weg naar de wedstrijd tonen), I-449 (rijen na de race) en I-428 (bodem: lopen laten voorgaan voor deze veertien weken).
- [I-452] (14 december, coördinator, uit I-449 punt 3) De fasenamen Basisfase, Opbouw, Bergcapaciteit en Expeditieklaar komen uit `layoutPhasesWithoutGoal` en staan ook in een vers plan met alleen een 10 km zonder ladder. Hernoemen raakt alle plannen zonder einddag, scenario's en de app-kaart: eerst een besluit over de namen, dan bouwen.
- [I-453] (14 december, coördinator, Warden bij I-449) Tekst en test rond het opruimen na het einde van een rollend plan: de notitie en `rollingEnd.ts` zeggen dat tests en wedstrijden altijd blijven, maar `mayGo` laat met releaseAnchors ook lockLevel 2 door (een systeemtest voorbij het einde, of een race zonder blok, gaat in het voorstel wel weg). Zet de tekst recht of sluit level 2 uit, en voeg een test toe voor een overgeslagen systeemrij en een testrij voorbij het einde.
- [I-454] (14 december, coördinator, Warden bij I-451) Opruimen rond een eigen soortkeuze: (1) `proposalTidy.ts` leest alleen `s.lock.proposalId`, niet `kindFrom.lock.proposalId`, dus een voorstel kan worden opgeruimd terwijl Terug naar het plan nog naar zijn slot wijst; (2) `proposalEngine.ts` kan bij Akkoord het sjabloon van een rij met `kindFrom` zetten en laat dan een verouderd was-X en Terug naar het plan staan: laat `kindFrom` vallen als een voorstel het sjabloon zet (regel voor het werkbriefje planning); (3) `kindAsks.ts` bouwt `raceGoals` met een cast `as unknown as`, beter een eigen smalle invoer.
- [I-455] (14 december, coördinator, Lookout bij I-451) Het blad Andere soort toont de groepen Rustig en Stevig alleen met een aria-label; het ontwerp noemt ze als groepen, dus een zichtbare kop is de vraag. Ook niet in beeld bekeken: de botsmelding (Liever niet, Toch doen), het gedrag in Rustig en Uit en de grip. UI, Lookout met een stand met een weekcontrole-botsing of een wedstrijdweek.
- [I-456] (15 december, eigenaar, uit zijn back-up) Hij weet niet wat 'Zonder benen A' is. Het is de vierde krachtdag van de opzet boven, onder, boven, zonder benen (`upper_heavy`, bovenlichaam zonder beenwerk) en staat op de dag van de lange duurloop, met de regel 'Eerst de lange duurloop, dan Zonder benen A'. De app zegt nergens waarom die dag er is of wat hij inhoudt. Ontbreekt: een uitleg bij de naam en bij de opzet (liever 'Bovenlichaam zonder benen' of een regel in het blad), en een zichtbare reden waarom hij op de loopdag staat. Tekst en UI, Lookout.
- [I-457] (15 december, eigenaar, MET VOORRANG) Hij wil zo snel mogelijk beginnen met tempo voor zijn 10 km en heeft het gevoel dat het hardlopen naar de achtergrond raakt achter vier krachtdagen; de doeltijd haalt hij naar eigen zeggen niet meer. Feiten uit zijn back-up: het loopdoel heeft planRole 'secondary' en geen ladder, dus het plan rolt zonder hoofddoel en het eerste tempowerk staat pas negen weken voor de wedstrijd. Hoort bij I-450 (drempel in de aanloop), I-428 (lopen voorop) en I-448; naspelen met de skill naspelen. Daarna een voorstel met Akkoord, nooit stil. Hij vraagt ook of zone 2 zijn tempo helpt: antwoord uit docs/onderzoek, niet uit het hoofd.
- [I-460] (16 december, Warden en bouwer bij I-459) De avondgrens (eveningBeforeTime) geldt alleen voor een nieuw krachtblok. De weekcontrole (`weeklyPrescriptionEngine`, `reconcileWeekComposition` zonder asOf) en Week opnieuw plannen (`replanWeek`, `slot.scheduledDate >= today`) kennen hem niet en kunnen na 20:00 nog op vandaag plaatsen. Ontwerp eerst: moet vandaag na de avondgrens overal als voorbij gelden?
- [I-461] (16 december, Lookout bij I-459) In de uitleg bij De avond ervoor staan 'Planning: de kaart is alleen tekst' en 'Nieuwe plekken' direct onder elkaar en lezen tegenstrijdig. Tekst: één zin die zegt dat de kaart zelf niets plant en dat alleen nieuwe plaatsingen na de avondtijd op morgen beginnen.
- [I-462] (16 december, coördinator, uit de back-up van de eigenaar) Krachtblok inplannen zette week 2 van een blok van 4 weken (start 15 december 2026) in juli 2027 (26 juli tot 1 augustus), plus een Rustige duurloop op 27 juli, binnen één geaccepteerd voorstel waarvan de rest in maart 2027 viel. Vermoedelijk een weekindex of datumberekening bij het plaatsen van blokweken; niet nagespeeld. Naspelen met een nagemaakt blok van 4 weken, oorzaak vinden, test, Warden. Bij de eigenaar zijn de rijen met de hand uit een kopie van zijn back-up gehaald.
- [I-463] (16 december, eigenaar, STUK, uit zijn back-up) Vrije dagen en dubbele training bij het inplannen: (1) Krachtblok inplannen zette Upper B (3) op vr 25 december, een vrije dag die hij zelf instelde (leavePeriods kind free_days); (2) de planningsronde schoof stil een Rustige duurloop naar diezelfde vrije dag ('past in je tijd voor die dag'); (3) een nieuw blok (3x, gestart 15 december) zette Upper A (3) op zondag terwijl Upper A die week al gelogd was (ander template, buiten het blok, telt wel mee). Eigenaar heeft een met de hand rechtgezette kopie tot 12 januari (locks by user). Naspelen, oorzaak, test, Warden. Hoort bij I-462.
- [I-464] (16 december, eigenaar: 'ik wil het schoon hebben') Krachtblok-sjablonen krijgen bij elke herziening een nummer achter de naam (Upper A (3), via `krachtblokDraft.ts#draftTemplates`, rev > 1) en in Week, Vandaag en Logboek staat dat nummer er dan achter. Naspelen (16 december): geen enkele opzoeking gaat op naam, alles op id; het nummer weglaten is veilig, hoogstens tonen kiezerlijsten dezelfde naam dubbel. Fix: laat ` (${rev})` vallen voor het actieve blok (id blijft uniek) en hernoem oude sjablonen niet stil; test dat het volgende blok 'Upper A', 'Lower A', 'Upper B' heet. Let op `trainingFilters` in forgeHistory.ts (voegt gelijke namen samen) en `weekSwap.ts` regel 107. UI-tekst, Lookout.
- [I-465] (16 december, ontwerp Nalopen loopdoel als hoofddoel, gat A1) De uitleg bij het aanmaken van een wedstrijd zonder ladder klopt niet: `horizonActions.ts` belooft 'een doel bepaalt de fasen en de dag waarop het eindigt', maar met planRole secondary en geen ladder is er geen einddag. Tekst: de ware uitleg plus de datums van het wedstrijdblok uit `raceBlocks` (gat A2). Alleen controles en een screenshot.
- [I-466] (16 december, ontwerp Nalopen, gat B4) Een eerste testloop als voorstel als er geen tellende test is of die ouder is dan acht weken. Voorstel met Akkoord, nooit stil.
- [I-467] (16 december, ontwerp Nalopen, gat C2 en C3) Eén zin dat tempo's de testtijd volgen en niet de doeltijd, en één zin over de groei achter de verwachte tijd (vast percentage, los van wat je traint). Tekst.
- [I-468] (16 december, ontwerp Nalopen, gat C5) De verhouding lopen en kracht tonen, en een krachtopzet met drie dagen tot de wedstrijd als voorstel dat de eigenaar kiest. Hoort bij I-428.
- [I-469] (16 december, ontwerp Nalopen, gat E1) De rij Afsluiten zegt wat er gebeurt als je wacht. Tekst, hoort bij I-453.

## Later (vondsten van helpers)
Wat Warden, Lookout, Pathfinder, testers en bouwers vonden en wat niet van de eigenaar komt, zonder haast. Het bouwmoment pakt het alleen op als de Inbox leeg is of als het bij een Inbox-punt in dezelfde bestanden past. Een punt met Niet nu of Mag dat drie weken (21 dagen) na zijn datum nog open staat gaat dicht met één regel waarom in het commitbericht (terug te vinden met `git log -S "I-<n>" -- docs/backlog.md`). Staat een punt dat een bouwer nog nodig heeft in twijfel, dan blijft het hier. Een punt gaat naar de Inbox als de eigenaar erom vraagt of als het stuk blijkt.
- [I-405] (13 december, Lookout bundel 4) De route-kaart in de Briefing met verlaagde hoogte is alleen met een unit-test gedekt: zonder gekozen plek toont de Briefing geen route en een plek kiezen vraagt netwerk. Zoek een manier om hem visueel te zien (een nagemaakte plek in testdata) en leg die vast in skill `lookout`. Klein.
- [I-403] (13 december, Warden planner-2, Mag, planner) `runDaysOfWeek` in `krachtblokWizard.ts` (~r.225) leest de week van vandaag, terwijl `busyDaysOfWeek` week +2 leest. Beslis of runs ook week +2 volgen (planninggedrag: golden A en C onbewogen, Warden). Ook `weekValidator.ts:425`: alleen een betere melding; `weekReconciliation.ts:88` sluit rol long op elke dag uit en geeft dan een eerlijke zin (besluit staat), laten.
- [I-396] (12 december, Warden I-383, Mag) Apparaten per sportschool: zonder verhouding negeert `gymView` nieuwer werk uit een andere sportschool zonder regel bij de oefening (valkuil forge: "Negeert gymView werk uit een andere sportschool, dan zegt de oefening dat"); meetsets tellen mee in de trefzekerheid van `forgeCalibration`; een nieuw eigen gewicht rekent oude logs niet om; de meetset-zin staat alleen bij Per kant; logica uit `MachineSetupForm` halen; back-uptest voor de twee nieuwe velden. Klein. Stand 13 december: gymView-regel, logica uit MachineSetupForm en back-uptest af. Open (keuze eigenaar): tellen meetsets mee in de trefzekerheid (het log mist dan een veld).
- [I-358] (10 december, tester planning, laag) Na een log op een sessie buiten het nieuwe blok heeft de week 4 krachtsessies bij een blok van 3 (`weekReconciliation.ts` 295 tot 305, `strengthScheduling.ts` 220 tot 252). Deels bedoeld, alleen zichtbaar maken of laten. Stand 13 december (4bb28f1): alleen zichtbaar gemaakt in de voorstelregel ("blijft deze week staan, buiten het blok, en telt mee"); de plaatsing verandert niet. Laten of de plaatsing aanpassen is een keuze.
- [I-363] (10 december, tester wizard, midden) "15 weken bijgewerkt" en 56 geplande sessies tot maart 2027 bij een blok van 8 weken (tot 26 december): `strengthBlockChange.ts:70-73`, `DoneStep.tsx`. Uitzoeken of de plaatsing voorbij het blokeinde plant en of de zin klopt. Rapport `docs/onderzoek/Test Krachtblok-wizard 2026-12-10.md` op claude/test-wizard. Stand 13 december: geen bewezen fout; de planning loopt bewust door na het blokeinde. Alleen nog een planner-besluit als de eigenaar het anders wil.
- [I-365] (10 december, tester wizard, midden) Trainingen van 75 minuten krijgen maar twee oefeningen (geen grote beenoefening): `krachtblokDraft.ts` (slots per dagsoort, `draftPreview`). Stap 3 zegt "In 75 minuten doe je 2 tot 5 oefeningen". Stand 13 december: geen bewezen fout; de week is op volume per spier gebouwd, minuten zijn een bovengrens (beendag 38 van 75 min). Productkeuze in `weekFromRules`.
- [I-370] (10 december, testers, klein, bundel) Wizard: alleen 45, 60 en 75 minuten (`DRAFT_MINUTES`, de instelling kent ook 90); "11 van 10" met volle balk bij "te weinig" (`OverviewStep.tsx`); dubbele sjabloonnamen na Dit blok aanpassen (`nextRevision`); een Nadruk-tik zonder uitleg bij de knop (`FocusStep.tsx`). Taal: knop "Bekijk" zonder onderwerp (`CoachCard.tsx:113`, `:161`, `FirstAdviceHost.tsx:190`); een gedachtestreepje U+2013 in `modalities.ts:375`; afgekapte tekst op 360 px ("Beenindex: fris", "Hardloopwedstrijd"); "0 min van 150 uur" (`goalReadiness.ts:314-320`); "Calisthenics" en "sets" naast "herhalingen"; "Verder" en "Volgende" naast elkaar. Schermen: Rustweek maakt een eigen krachttraining niet korter (eerst vergelijken met een standaardtraining). Ook: Krachtblok-wizard stap 5 bij 4 keer leest verwarrend ("Bovenlichaam A erbij, Bovenlichaam A en Benen A (zwaar) weg"; nieuwe namen lijken op standaardnamen). Ook: test die faalt als de `check()`-aanroepen in `writeStrengthBlock` (`strengthBlockWrite.ts`) en `strengthAndReplan.ts` verdwijnen (losgelaten ticket schrijft niets in `StrengthProgramStrategiesRepo` of `SettingsRepo`). Niet nu bouwen, bundelen bij een bouwmoment. Stand 13 december: Bekijk voorstel en begrensde balk af. Open: `0 min van 150 uur` (GR5-golden pint de zin), afgekapte tekst op 360 px, dubbele sjabloonnamen, Nadruk-uitleg, Calisthenics/sets, Verder/Volgende, Rustweek, stap 5 bij 4 keer.
- [I-372] (10 december, Warden I-351, klein, tekst) Besluit `2026-12-10-vervangen-trainingen-weg.md`: de melding "n vervangen trainingen weggehaald" komt niet als er geen enkele log is (`AppDataProvider.tsx:218`; bij de eigenaar speelt dit niet), en "zonder tweede melding" klopt niet op een gewist toestel met een oude back-up (de melding komt dan opnieuw, met Ongedaan maken). Maak de zinnen precies. Ook (Lookout): na de wizard zegt de melding "3 trainingen aangepast" in plaats van 2, omdat de oude zelf-overslagmelding en de opruimregel samenkomen; kan verwarren. Niet nu bouwen. Stand 13 december: besluit `2026-12-13-vervangen-trainingen-melding-precies.md`. Open: het getal "3 in plaats van 2" na de wizard (verwacht aantal onduidelijk).
- [I-325] (7 december, Pathfinder en Warden Krachtblok fase 4b, Niet nu) Niveau per onderdeel, opruimpunten: (a) de instelling Niveau bijhouden doet nog niets zichtbaars voor de planning, laat haar achter `B.phase4` of leg het eerlijk uit tot I-322; (b) twee ingangen naar de schakelaar (rij in Instellingen en blad Je niveau), kies er één (keuze voor de eigenaar, advies één); (c) drie namen voor één onderwerp ('Krachttraining ervaring', 'Je niveau', 'Niveau bijhouden'); (d) het tweede blad ligt drie lagen diep, en bij de Mijlpalen-rij op Forge hoort de regel 'Je niveau'; (e) de kop 'Algemeen' op Mijlpalen is onduidelijk; (f) het voorstel in `strengthLevel.ts` (regel 378, test regel 263) en de comments in `LevelProposalEntry.tsx` zeggen nog 'Vanaf je volgende blok', dat is pas waar na I-322; (g) Terugzetten via de generieke resetregel schrijft het hele krachtmodel uit geheugen, dekken met I-324 b.
- [I-324] (7 december, Warden Krachtblok fase 4, Niet nu) Je niveau en de mijlpalen, drie kleine punten: (a) `useLevelWrite`: een late uitkomst van een oudere schrijfactie sluit het blad terwijl een tweede loopt, geef elke schrijfactie een volgnummer; (b) vijf plekken schrijven nog het hele `strengthModel` uit geheugen terug (`KrachtblokSheet`, `ForgeGroup`, `ForgeSettingsSheet`, `ForgeReadSheet`, `useWizard`), borg `levelHistory` en `levelAsked` centraal in `SettingsRepo.set`, met een test met twee tabbladen; (c) `useStrengthMilestones` bewaart ook het terugvalresultaat in de gedeelde ronde, bewaar alleen een geslaagde ronde. Ook: de Verder-balk springt 24 px omhoog als je onderaan stap 1 bent (oorzaak niet onderzocht).
- [I-331] (8 december, fase 7) `focusTargets` en de oude `focus.muscles`-route weghalen en de ongebruikte velden `musclePriorities` en `muscleMaintenance` uit `strengthProgram.ts` (sluit I-316) zodra de eigenaar bevestigt dat geen blok zonder niveaus meer loopt; elk verschil verklaren (E1.15 in forgeSlim.test.ts).
- [I-329] (8 december, Warden fase 6) `useRestartStop`: de ref in `useEffect` naar `useLayoutEffect` of direct in de render, en een `inFlight`-ref tegen twee tikken in dezelfde frame. Klein, geen blokker.
- [I-330] (8 december, fase 6) Krachtblok 8.4: een hoger niveau pas na een mijlpaal na de pauze is niet gebouwd (stond niet in fase 6); beslis of het nodig is. Ook: de oefeningsnaam in het voorbeeld van Rustig terug beginnen komt Engels uit de template.
- [I-322] (7 december, Krachtblok fase 4) Het niveau hangt nog niet aan de planning: geen aanroeper geeft niveaus aan `focusPlan`. Het voorstel belooft daarom geen sets. Aansluiten in een eigen stap, met golden A en C onbewogen en een hoger niveau pas vanaf het volgende blok (E4.13).
- [I-320] (5 december, Pathfinder Krachtblok fase 3, Niet nu) De rij Krachtblok op Forge (`KrachtblokEntry.tsx`) rechtstreeks naar de Krachtblok-pagina als er iets te kiezen valt (geen blok of een voorbij blok), in plaats van eerst het blad. Eerst vastleggen wanneer er "iets te kiezen valt" en waar Slim of vast en Week per spier dan staan. Verder gaan onder de rij en dezelfde doelwoorden op blad en stap 1 zijn al gedaan.
- [I-318] (5 december, Warden Krachtblok fase 2, punt 9, Niet nu) Begrenzing bij een korter blok: een lopend blok korter maken rekent het einde vanaf het oude begin (`krachtblokDraft.ts#draftStrategy`), dus het einde kan voor of vlak na vandaag vallen. Nagaan welke grens geldt en wat het blad dan zegt.
- [I-319] (5 december, Warden Krachtblok fase 2, Niet nu) De voorkeur voor oefeningen op één been bij Sterk voor de berg is niet gebouwd (besluit fase 2): hij zou de week van fase 1 zonder niveaus veranderen (E2.1). Alleen met niveaus bouwen, met een eigen test.
- [I-317] (5 december, coördinator) Het label "Core" in `bodyAreas.ts` hernoemen naar "romp" voor de hele app; de Krachtblok-wizard zegt al romp. Niet als bijwerking van een andere taak.
- [I-314] (4 december, Fable) Ongedaan maken na Akkoord in het Krachtblok: kaart "Weekplanning bijgewerkt" via `setRecentChange`, zoals bij andere voorstellen.
- [I-315] (4 december, Fable, planner, Warden) Eigen gewicht telt nu als krachtblok-familie (`strengthScheduling.ts:86`), dus het voorstel kan zo'n training in een periode zonder sportschool weghalen. Regel nagaan.
- [I-316] (4 december, Lookout Krachtblok-fix) Na "Ook deze en volgende week" staat "zijn aangepast" met direct een amber regel dat het in 1 week niet past; leest tegenstrijdig. Tekst scherper. Ook: `musclePriorities` van het afgesloten blok aanbieden als focusvoorstel (stap 5 van I-309 leest het laatste afgesloten blok).
- [I-302] (3 december, Lookout en Pathfinder ronde 7, Mag, voor fase 2 Week per spier) Amberstip op elke gat-rij valt te veel op (kleiner of alleen op de groepskop); balk toont gedaan tegen doel terwijl gepland al gevuld is (overwegen "0 + 3 / 10"); geen gat-voorstel in een week die al vol is; rij "Kracht per spier" heet in het blad "Week per spier"; 11 rijen is 3 schermen op 360 px.
- [I-301] (3 december, Warden ronde 6) Bij een 5 km-test trager dan ongeveer 40 minuten loopt de Rustige loop voorbij 10:00 per km, waar de app een loop als wandeling leest (activityFit.ts). Nagaan of de wandelgrens voor zo iemand moet meeschuiven.
- [I-296] (3 december, Sherpa I-245) De start vraagt geen huidig loopvolume of vaste loopdagen. Een gevorderde loper begint daardoor op een te laag weekvolume. Advies: twee profielvragen bij de start (km per week nu, loopdagen), standaard leeg.
- [I-297] (3 december, Sherpa I-245) Bij 4 dagen met kracht krijgt een loper maar 2 loopdagen, en een 4e loopdag verschijnt maar in de helft van de weken. Nagaan of de verdeling bij 4 dagen beter kan; altijd als voorstel.
- [I-285] (2 december, Sherpa ronde 4, rest van I-254) Oefeningnamen in Forge en Ruilen zijn grotendeels Engels (161 oefeningen in data/exercises.ts, Nederlandse aliassen bestaan). Vertalen als eigen opdracht; zoeken op oude naam moet blijven werken.
- [I-284] (2 december, Sherpa ronde 4, rest van I-246, keuze eigenaar) "10 km zonder wandelen" en "800 hoogtemeter" als doel: elk doel is nu een gebeurtenis met datum; een prestatiedoel zonder datum vraagt een nieuwe doelsoort, voortgang en planner. Advies: nu niet bouwen; wie het wil kiest een wedstrijd of trailrun met een eigen datum. Zonder antwoord geldt het advies.
- [I-283] (2 december, Lookout ronde 3, Mag) Lichaam-kaart "Hoe voelt je lijf? Je meldde pijn aan je knie" blijft staan na antwoord op de ochtendvraag en het pijnvoorstel. Overwegen hem na een antwoord die dag zachter of weg te laten.
- [I-282] (2 december, Sherpa ronde 3, Mag) Opwarmvideo's die maar half passen: Fiets (sportschoolketen, geen kliniek), Armen zwaaien en marcheren (alleen armzwaaien), Knie naar de muur (de test), Squat met pauze (zonder pauze). Beter vervangen als er een betere bron is.
- [I-281] (2 december, rest van I-260) Teller "1 van 4 trainingen" telt de duurloop mee: niet gevonden welke teller de testpersoon bedoelde (Kracht in adviceLoad telt al alleen kracht; Weekterugblik telt bewust alle sporten). Eerst het scherm vinden, dan pas veranderen.
- [I-280] (2 december, Sherpa ronde 2 dec, advies: niet doen) Instellingen op 360 px: bij een korte titel valt het midden van de rij binnen het i-knopje (44x44, x 140 tot 184). Oplossen betekent de i in alle instellingsrijen verplaatsen. Zonder antwoord blijft het zo.
- [I-279] (2 december, Lookout ronde 2 dec, Mag) Lang drukken op de afhaakring in Rondje is op touch niet te demonstreren (ring niet focusbaar). Nagaan of de uitleg ook zonder lang drukken bereikbaar is.
- [I-278] (2 december, Warden ronde 2 dec, Mag) Het krachtdeel van I-247 (inhoud passend maken binnen de tijd, niet alleen begrenzen) hoort bij I-240.
- [I-277] (2 december, Warden ronde 2 dec, Mag) I-265 vervolg: bij een schouderklacht Matig of erger staat nu een hint met Ruilen in Forge; een voorstel voor een lichtere krachtvariant is niet gebouwd.
- [I-276] (2 december, Warden ronde 2 dec, Mag) Rondje: een "echte lus" met tot 25 procent dubbel gelopen stuk wint van een schone lus die 11 procent te lang is. Overwegen de grens voor dubbel strenger te maken.
- [I-259] (1 december, testpersoon gevorderde lifter, tak claude/test-forge-gevorderd) Geen bewuste rustweek: een week niet trainen heet gemist ("0 van de 5 trainingen", inhalen), er is geen knop Rustweek nemen en na de pauze start Forge gewoon op het oude gewicht. Verwant I-240 (blok met looptijd).
- [I-257] (1 december, testpersoon gevorderde lifter, tak claude/test-forge-gevorderd) Golven bereiken Forge niet: in Week 4 van 4 van de golf dezelfde sets en gewichten, twaalf weken vlak volume. Twee tellingen naast elkaar (Week 1 van 4 van je golf en week 1 van 16). Bloklengte invullen verandert het voorstel niet. Progressie vraagt de top van de range in alle sets; in twaalf weken niet boven 77,5 kg bij een doel van 100 kg (twijfel: deels door het script). Meenemen in I-240.
- [I-253] (1 december, testpersonen, bundel van vijf rapporten op de testtakken) Na de race geen afsluiting van het doel: direct golven naast een Bergtocht van 130 minuten; vijf dagen voor de race "Herstelloop, je wedstrijd is net achter de rug"; racedag met label "Dag voor je tocht". Verwant I-29.
- [I-248] (1 december, testpersonen, bundel van vijf rapporten op de testtakken) Teksten die niet kloppen met het plan: intake belooft "donderdag Testloop" terwijl er iets anders staat; Week-tab noemt dinsdag of vrijdag als zwaarste dag (Benen A staat woensdag, twee rapporten); "Je benen zijn dan fris" bij hard-na-hard (heuvels zaterdag, lange duurloop zondag); "Zwaarste week" boven 35 minuten rustig; "kies de korte versie" gevolgd door meer minuten.
- [I-406] (29 november, Pathfinder, rest van I-34 stap 5, Mag) De groep Gidsen uit het tandwiel (Instellingen, Gidsen) naar ingangen op hun moment; de Kennisbank staat al op Ascend bij een tocht (besluit `2026-11-29-na-een-loop-een-moment.md`), zonder tocht nog bij Gidsen. Ontwerp `docs/visie/Ontwerp Na een loop één moment.md`; Pathfinder en Lookout.
- [I-407] (29 november, Pathfinder, rest van I-34 stap 7, Mag) Instellingen samenvoegen per onderwerp (`claude/instellingen-<onderwerp>` in het ontwerp). Eigen besluit per stap; Lookout op 360 en 390 px.
- [I-408] (29 november, Pathfinder, rest van I-34 stap 8, Mag) Alleen onderweg samen met Als het misgaat (`TrekOnly.tsx`, `JourneyRows.tsx`, `journeyAccess.ts`). Pathfinder en Lookout.
- [I-409] (29 november, Pathfinder, rest van I-34, Mag) Bij Verder zeggen dat een test die op Telt mee wacht ook op Vandaag staat; een korte wachttekst als het blad Instellen in Forge laadt. Stand 13 december (Sherpa, niets gebouwd): (2) de wachttekst bij Instellen in Forge is niet nodig, de acht rijen renderen direct uit settings en wachten op niets. (1) De zin bij Verder over een test op Vandaag is niet aan te tonen: Telt mee staat alleen in CompletionMoment, LogDetailSheet en RunDetailScreen, niet op Vandaag. Wacht op de eigenaar: waar gaat de test na Verder heen (aanname: het logboek, zin 'Je kunt dit later nog beantwoorden in je logboek.')?
- [I-410] (13 december, rest van I-34 stap 2, nakijken) Training bekijken op Vandaag als stille knop: `Today.tsx` en `SessionActionSheet.tsx` noemen hem, maar of dat de knop uit stap 2 is staat niet vast. Eerst kijken, dan schrappen of bouwen.

## Bouwrij (open punten)

Het bouwmoment bouwt na de Inbox de eerstvolgende open ronde van het Rooster hieronder. Deze rij start de coördinator zelf, hoogstens drie bouwers tegelijk, nooit twee aan dezelfde bestanden, model volgens skill werkverdeling. Volgorde is de volgorde van starten zodra er plek is.

- Profielen, vervolg (coördinator 14 november, eigenaar vroeg of er meer nodig zijn): niet nu. Eerst D, H en Q op main. Dan de negen profielen van 14 november opnieuw als herhaling (werken de reparaties, brak er niets). Daarna een derde ronde op wat nog niemand bekeek: lange termijn (zes weken Forge, een GR5-doel over maanden met de Ascend-tab en de rugzakladder), de echte Android-app (installeren, back-up in de map, meldingen), toegankelijkheid (grote letters, één hand), lang offline (meerdaagse tocht). Sonnet, hoogstens drie tegelijk. (nakijken: of de herhaalronde en de derde ronde gedraaid zijn is niet uit de code vast te stellen)
- Volgorde na de huidige rij (eigenaar 14 november: "kies jij"): de vaste ijktocht staat live (Rooster ronde 5; routes voor wandelen staan live: 6517ccf, bf7acc7). Open: MacroFactor eruit (eigenaar), als opruimklus; oude logs blijven leesbaar. Op main staan nog MacroFactorCard, MacroFactorLinkCard en MacroFactorDurationSheet.
- Hoogtemeters met precisie, rest (eigenaar 12 november, `docs/onderzoek/Hoogtemeters met precisie.md`; stap 1, 2, 3 en de instellingen live, zie Pas live). Stap 4 staat grotendeels al live (I-216, `reliefOfPlaces`, instelling `adventureRelief`); proef 13 december: `docs/onderzoek/hoogte-stap4-proef.md`. Open: één bekende heuvellus naast het horloge; de optie Alleen via wifi is niet gebouwd (eigenaar 13 december: nee); proef op een echt toestel (Android-WebView); één gedeeld tegelgeheugen met stap 2; reliëf aan tegelranden is een ondergrens. De planning verandert alleen via een voorstel.
- Trainingsscherm en ontwerpregels (getoetst tegen main op 29 november: sporen 1 tot 4 live, 86be2a9; Route-blok 7fa66cc; Briefing per manier 540d0de; spoor 5 live, het blad Hoe ging het? (`HowDidItGoSheet`); spoor 6 live, de rij in Je dag met `WatchAskSheet` en de instelling Vragen na je loop; spoor 7 live (I-211, bf9f29e); spoor 8 deels: het hoogteprofiel staat in het blad Route, in de Briefing bewust niet (de kaart in de lage stand boven de vouw, `RouteInfo` met `compact`); open zijn spoor 9, de balk als uitslag, en spoor 10) (besluit `2026-11-12-trainingsscherm-en-ontwerpregels.md`, ontwerp `docs/visie/Ontwerp trainingsscherm minimaal.md`): sporen 1 tot 4 zodra Andere plek op main staat (zelfde bestanden van de Briefing), spoor 5 en 6 na Je dag, 7 tot 9 daarna, spoor 10 per regel met eigen besluit. Daarna Je week tot nu (Cartographer bezig) en dan Week, Stand en Logboek met dezelfde regels.
- Lookout-kit (14 november): de stand kracht begint niet meer rustig; er verschijnt "Weekplanning bijgewerkt" over de afdrukken. Standen opnieuw maken met `npm run kaart:standen`. (nakijken: niet getoetst in de opruimronde van 26 november)
- Week minimaal, rest (spoor 1 tot 6 en Stand live; de volle week als punt in `weekConcerns` met amber stip live, `fullWeekConcern`): open zijn Ascend en Logboek in dezelfde lijn. Ontwerp `docs/visie/Ontwerp Ascend en Logboek minimaal.md`, conceptbesluit `2026-11-29-ascend-en-logboek-minimaal.md` (voorgesteld, zes sporen A1 tot A4 en L1, L2); wacht op de eigenaar voor twee vragen (besluit Stand: `2026-11-12-stand-minimaal.md`).


## Rooster voor de bouwmomenten

Het bouwmoment bouwt na de Inbox de eerstvolgende open ronde hieronder. Een ronde heeft tot drie sporen die elkaars bestanden niet raken; ze lopen tegelijk, elk met een eigen helper in een eigen worktree, en gaan samen in één keer naar main. Nooit twee Forge-sporen tegelijk (zelfde bestanden), nooit twee planner-sporen tegelijk. Afgerond: uit dit rooster en uit de groepen hieronder, met een regel onder Pas live.

Geen open ronde.

## Pas live
- [I-459] Een krachtblok mag op vandaag plaatsen terwijl de dag al voorbij is (16 december, 2a5991c)
- [I-458] Week opnieuw plannen bouwt de week uit het basisprogramma en negeert het actieve krachtblok (16 december, a76ddd3)
- [I-451] Hij kan een geplande training niet zelf door een andere soort vervangen (14 december, 6302fc8)
- [I-449] Mogelijk een fout, eerst naspelen (14 december, 9eb168d)
- [I-446] Staat Upper A op woensdag en Upper B op donderdag, dan zet de weekcontrole na Akkoord van het… (14 december, eeed60d)
- [I-445] computeSportFrequencyPlan heeft dezelfde zoekactie als scheduleFit zonder rustdagkennis en kan een… (14 december, eeed60d)
- [I-430] Krachtblok rekent vanaf het doel, niet vanaf het volume dat je deed (14 december, eeed60d)
- [I-443] Bij het ontdubbelen van een dag zet de planner de verplaatste training op de RUSTDAG en schuift… (14 december, ef234b4)
- [I-444] Het gewicht uit Health Connect werd niet opgehaald; pas nadat hij de koppeling in de instellingen… (14 december, 4f29126)
- [I-429] Hoeveel over op Uit (14 december, 4f29126)
- [I-442] De hele functie Trainingstijd per dag aan of uit kunnen zetten (14 december, 0fa9680)
- [I-434] Rustdag (14 december, bb78a80)
- [I-427] Een doel als wens zonder datum stuurt de planning pas zodra het echt gepland is (14 december, 4932bae)
- [I-436] Halters uit MacroFactor dubbel (14 december, cb6ce89)
- [I-431] Krachtblok-wizard (14 december, 3419bed)
- [I-424] Hartslagankers (14 december, 9d8b3a1)
- [I-423] Hartslagankers stap 1 (13 december, d49eb66)
- [I-417] De korte stand doet niets (13 december, a99325c)
- [I-342] Krachtblok-wizard, stap Doel (13 december, ba4b64d)
- [I-415] Sportschool wisselen tijdens en na een krachttraining (13 december, ba4b64d)
- [I-420] Upper B, Underhand Grip Cable Lat Pulldown (13 december, ba4b64d)
- [I-413] Upper B, Pin-Loaded Machine Chest Press, set 1 (13 december, ba4b64d)
- [I-404] Een test voor de hele keten Toch doen, ruilen, terugruilen die bij restoredRow begint (13 december, fd0a254)
- [I-343] Krachtblok-wizard, stap Tijd (13 december, fd0a254)
- [I-412] Na een gedane lange duurloop zegt de Briefing eronder "Je doet dit nu binnen (13 december, fd0a254)
- [I-338] Backlog opruimen (13 december, a73bf12)
- [I-34] Verborgen schermen: het ene moment na een loop, het logblad met Wat het betekent, Beter en Let op daarin met een tijdsgrens van 8 seconden (29 en 30 november, besluiten `2026-11-29-na-een-loop-een-moment.md` en `2026-11-30-na-loop-logblad.md`; de rest is gesplitst in I-406 tot I-410)
- [I-402] Na Akkoord op Minder hoogtemeters noemen briefing.ts, eveningBefore.ts en de hartkaart nog de oude… (13 december, 0d8339e)
- [I-371] Een gemiste training kan via een omweg verdwijnen (13 december, 0d8339e)
- [I-401] In het blad van het eerste advies staan Akkoord en Bekijk voorstel naast elkaar terwijl het… (13 december, b47e898)
- [I-400] Het voorstel van Week bood bij een losse Benen A-log op woensdag 9 en een geplande Benen B op… (13 december, b47e898)
- [I-399] De amber regel in het blad Route staat er bijna altijd; hij klopt met de kaart, de training vraagt… (13 december, b47e898)
- [I-395] Samenvoegen (13 december, b47e898)
- [I-381] weekendBlokReparatie.test.ts (13 december, b47e898)
- [I-379] busyDaysOfWeek leest alleen de week van vandaag (13 december, b47e898)
- [I-367] Lijsten kappen stil af (13 december, b47e898)
- [I-360] De ruil van een krachtblok mag nu een lange duurloop op een andere dag dan vandaag weghalen (13 december, b47e898)
- [I-357] Een zelf overgeslagen training komt terug na een nieuw blok, zonder dat het voorstel zegt dat de… (13 december, 4bb28f1)
- [I-355] Afstand tussen zware dagen wordt alleen binnen één week gecontroleerd (13 december, 4bb28f1)
- [I-361] Drie punten in de planning (13 december, 4bb28f1)
- [I-380] De zin onder Belasting per dag kijkt alleen naar paren binnen één week (13 december, 4bb28f1)
- [I-377] In Je sportschool, Schijven krijgt een eigen gewicht een kruisje achter het getal (13 december, 5f35850)
- [I-369] Twee lussen buiten de uitzondering voor de missiekaart (13 december, 5f35850)
- [I-368] Knoppen die wachten zonder tijdsgrens of zonder uitkomst bij een fout (13 december, 5f35850)
- [I-366] Een eigen training mist Waarom deze training en Hoe je het doet (13 december, 5f35850)
- [I-359] In het blad Krachtblok staat de regel "In N weken is er geen dag voor nog een krachttraining"… (13 december, 5f35850)
- [I-364] Het blad Krachtblok zegt "Je nieuwe blok begint over twee weken" met de knop Nu al laten ingaan… (13 december, 5f35850)
- [I-376] Het blad Hoe goed kent Forge je misleidt (13 december, 5f35850)
- [I-387] Dynamische Forge (13 december, d0f8035)
- [I-382] Gemiste Upper en Lower samenvoegen, uitvoering van plannen (stap 0 tot 5 live; 13 december, aae16ce, ontwerp en bouw afgerond met I-387)
- [I-398] Forge past een zwaarder voorstel zelf toe na een afgevinkte set die beter ging, zonder tik (13 december, 8cad913)
- [I-397] Een script dat de vaste botsingen bij een squash oplost (12 december, ebd4568)
- [I-392] Volumeprofiel per spier en doel (12 december, ebd4568)
- [I-394] Loopbandkaartje is onvindbaar (12 december, cbd5a55)
- [I-383] Apparaten per sportschool (12 december, d2d0026)
- [I-385] Volume van een nieuw Krachtblok (12 december, f0b2308)
- [I-386] Namen van de doelen (12 december, 613ab6a)
- [I-384] Forge stelt ook zwaarder voor (12 december, de6bc78)
- [I-390] Negatieve helling loggen op de loopband en laten meetellen als thuisafdaling; het veld Helling % is… (12 december, b0bcaae)
- [I-393] Opruimen voor I-384 en I-385, gedrag gelijk (12 december, 14c154f)
- [I-389] Loopbandkaartje (12 december, 99c5bd4)
- [I-362] Full body C komt nooit in de planning (10 december, f409587)
- [I-375] De kaart Belasting per dag zegt "Zondag is je zwaarste dag (10 december, f409587)
- [I-374] Een vervangen training blijft grijs in Week staan na I-351 (10 december, be416c3)
- [I-373] Gymtermen terug (10 december, be416c3)
- [I-356] Vervangen trainingen blijven grijs in de dag (10 december, 5fd0946)
- [I-352] De bloknamen van een zelfgemaakt Krachtblok zijn Engels naast Nederlandse standaardnamen (10 december, 5fd0946)
- [I-351] Week: trainingen die het plan verving staan grijs met een kruisje tussen de echte trainingen (10 december, 5fd0946)
- [I-350] De Krachtblok-wizard maakte het blok vandaag twee keer (10 december, 5fd0946)
- [I-354] De ruil-terugval verwijdert Tempo, een TEST of de duurloop van vandaag voor een krachtsessie en… (10 december, 80b0a94)
- [I-353] Na Akkoord op Nu al laten ingaan verplaatst de planningsronde stil een duurloop naar de dag van een… (10 december, 80b0a94)
- [I-335] Rusttijd tussen sets en tussen oefeningen (09 december, aa9cc0a)
- [I-336] Vinkje bij een oefening in een krachtsessie (09 december, d778e15)
- [I-340] Oefeningenstrip volgt de gewisselde oefening (09 december, 893cc39)
- [I-341] Verloop van de training toont tekens in plaats van zinnen (09 december, 6d6d60e)
- [I-313] Uitleg forge-slim gelijk aan Vast; Krachtblok-blad opgeruimd (fase 7) (08 december, main)
- [Fase 6] Krachtblok Rustig terug beginnen: sets de helft en driekwart na een pauze, geen gewichtsfactor (08 december, 1177eac)
- [I-328] Oordeel te hard met marge en de uitkomst Rond je grens (07 december, 85de5f5)
- [I-327] Oudere lopen ophalen uit intervals.icu (eenmalig, hervatbaar, met Ongedaan maken) (07 december, 85de5f5)
- [I-323] Niveau per onderdeel: schermen (schakelaar, twee rijen, tweede blad) (07 december, 85de5f5)
- [I-310] saveModel Krachtblok met tijdsgrens en zichtbare uitkomst (blokeinde, lichte week) (07 december, 85de5f5)
- [I-312] De Rustdag-rij kapt "bewust herstel · aangepast" af door de knop Herstel; geef de rij een tweede… (04 december, 2f55ddc)
- [I-311] Een vervallen inhaalrij staat als tweede dode rij naast de gemiste training (04 december, 2f55ddc)
- [I-309] Blad Krachtblok op Ascend (03 december, 3fdb67a)
- [I-308] Tijdens het herstel-advies adviseert Vandaag nog een gemiste krachttraining in te halen en staat… (03 december, 337e252)
- [I-307] Doel afsluiten fase 2 (03 december, 337e252)
- [I-306] Na Akkoord op Doel afsluiten met Niet nu vanaf Ascend zegt de melding "Je 10 km afsluiten, 8… (03 december, 337e252)
- [I-304] Nog niet in slimTargets (03 december, 430dfcc)
- [I-305] Volledig herstellen van een oude back-up laat elke instelling die in die back-up ontbreekt op de… (03 december, 456b10c)
- [I-303] De snelle Klopt dit?-toets herkent eigen sjablonen niet (03 december, 456b10c)
- [I-298] De toets "test niet sneller dan je gewone lopen" kijkt alleen naar de trage kant (03 december, 44c4dec)
- [I-275] Forge (03 december, 44c4dec)
- [I-300] In het detailblad van een test die op "Klopt dit?" wacht staat nog "Telt mee voor Algemene conditie" (03 december, 44c4dec)
- [I-294] ProposalSheet rekent met het programma van voor Akkoord; geef pending.plan.input.program mee, zodat… (03 december, 44c4dec)
- [I-293] Het blad Zo train je toont nog template.exercises.length waar kaart en Forge er 3 tonen; geef het… (03 december, 44c4dec)
- [I-299] Rest uit de review van muscleBudget.ts (03 december, f27ac77)
- [I-250] Ziek: koorts of neus-of-keel haalt alleen vandaag en morgen weg, latere dagen staan nog als… (03 december, f27ac77)
- [I-249] Testtempo's zonder controle (03 december, efa992d)
- [I-245] Gevorderde loper krijgt geen plan voor zijn doel (03 december, efa992d)
- [I-289] Scantest dat alleen de planner TrainingPrescriptionsRepo schrijft, met een valkuil in… (03 december, 9518ad0)
- [I-287] Een snelkeuzedoel dat naar 10 km gaat houdt de naam "Halve marathon"; "Marathon" en "Hele marathon"… (03 december, 9518ad0)
- [I-286] Doeltijd (03 december, 9518ad0)
- [I-292] Bij een log met één oefening opent "Dit was eigenlijk" meteen de kiezer, zodat een verouderde… (03 december, 9518ad0)
- [I-291] De Vandaag-kaart zegt "35 minuten, 7 oefeningen" terwijl Forge door de tijdsgrens 3 laat staan; de… (03 december, 9518ad0)
- [I-288] CALM_START_LINE noemt kracht 35 en 45 minuten en de ladder niet; het eerste voorstel zegt dus… (03 december, 9518ad0)
- [I-290] Het voorstelblad "Zo ziet je eerste week eruit" toont kracht 75 minuten, Week na Akkoord 35 en 45 (03 december, 9518ad0)
- [I-241] Nazorg Dit was eigenlijk (02 december, 8f8df45)
- [I-254] Forge voor een beginner (02 december, 8f8df45)
- [I-246] Doel en tijd (02 december, 8f8df45)
- [I-252] "Weekplanning bijgewerkt, 22 tot 32 trainingen bijgesteld" zonder Akkoord, zonder te tonen wat, weg… (02 december, 8f8df45)
- [I-264] Na de rustige instap springt de lange duurloop van 35 naar 70 minuten in week 3; kracht blijft 75… (02 december, 8f8df45)
- [I-251] Pijnvraag en kaarten blijven hangen (02 december, cd3c34d)
- [I-263] Na antwoord op PAIN-SPOT komt INJURY-LEGS terug voor dezelfde klacht (02 december, cd3c34d)
- [I-260] Klein (02 december, cd3c34d)
- [I-274] Ochtendkaart na Ja bij moe (02 december, cd3c34d)
- [I-273] goalList.ts#seasonStrip (02 december, cd3c34d)
- [I-272] Blad Opwarmen (02 december, cd3c34d)
- [I-270] "Hier wil ik ook graag een foto zien van de oefeningen of filmpjes." Het blad Opwarmen toont alleen… (02 december, cd3c34d)
- [I-266] Rondje is nu één schone lus, maar toont +1,3 km in amber (02 december, d505e7a)
- [I-265] Schouder van 3 naar 5 geeft geen hint of voorstel bij kracht (02 december, d505e7a)
- [I-258] STUK: een schouderklacht via Lichaam verandert niets in Forge of plan; geen waarschuwing bij… (02 december, d505e7a)
- [I-247] Plan negeert gekozen tijd en dagen (02 december, d505e7a)
- [I-256] STUK: onboarding "4 keer kracht per week" geeft een plan met 3 (02 december, d505e7a)
- [I-255] Klein (02 december, 92fe268)
- [I-262] De ja/nee-knop in PainReportFields is 32 bij 44 en 43 bij 44 px; ontwerpregel vraagt minimaal 44… (02 december, 92fe268)
- [I-231] Escape sluit Run in detail niet (02 december, 92fe268)
- [I-267] Na de loop staat "Niet te vergelijken met je laatste lopen (02 december, 92fe268)
- [I-268] Ochtendkaart (02 december, 92fe268)
- [I-269] Slaap 5:55 u staat in amber met "langer, klopt dit?" (02 december, 92fe268)
- [I-271] De knop "+ Oefening" onder de laatste oefening werkt, maar is "beetje onduidelijk" (02 december, 92fe268)
- [I-233] Weer van de hele dag in één oogopslag (01 december, f9e00a5)
- [I-240] Forge zonder vast schema (01 december, 53192eb)
- [I-237] "Waarom kan ik geen extra oefeningen toevoegen?" In een lopende krachttraining is er geen Oefening… (01 december, 88ad214)
- [I-261] Rondje geeft geen echte lus (01 december, ccae770)
- [I-244] STUK, zwaarste punt (01 december, 26e33ea)
- [I-243] STUK, pijn stuurt niet bij (01 december, 26e33ea)
- [I-242] STUK, harde start (01 december, 26e33ea)
- [I-235] Twee toestellen, twee geschiedenissen (01 december, 8b492e2)
- [I-239] Inzoomen in de app voorkomen (01 december, 331b3d2)
- [I-234] De borstpers op de machine met losse schijven ontbreekt (01 december, a49943e)
- [I-232] De routezoeker keurt bij een looptraining een lus goed die tot 12 procent langer is dan het doel (01 december, b5ba9fd)
- Opruimronde 30 november, bewijs op main cb2e8b2: Instellingen op één plek, nazorg (herinnering-gewicht in LichaamSheets.tsx, gewicht-macrofactor bewust eigen anker)
- Opruimronde 30 november, bewijs op main cb2e8b2: Plekken en routes, rest (besluit 2026-11-29-route-uit-horlogeloop.md, WatchRouteRow.tsx)
- Opruimronde 30 november, bewijs op main cb2e8b2: Zoeken op de kaart en avontuurlijke plekken (openMeteo.ts#searchPlaces, engine/adventurePlaces.ts, 031b0071)
- Opruimronde 30 november, bewijs op main cb2e8b2: Info-blad spoor 3 en 4 (vervallen door besluit 2026-11-11-briefing.md)
- Opruimronde 30 november, bewijs op main cb2e8b2: Briefing spoor 1, 3 en 4 (besluit 2026-11-11-briefing-sporen-1-3-4.md)
- Opruimronde 30 november, bewijs op main cb2e8b2: Briefing spoor 2, blad Route met kaart (engine/routeSheet.ts, RouteInfo.tsx)
- Opruimronde 30 november, bewijs op main cb2e8b2: Briefing spoor 5 en 6 (besluit 2026-11-11-briefing-sporen-5-6.md)
- Opruimronde 30 november, bewijs op main cb2e8b2: Het oude Info-blad spoor 3 en 4 vervallen (vervallen door besluit 2026-11-11-briefing.md)
- Opruimronde 30 november, bewijs op main cb2e8b2: Proefversie per branch die de eigenaar op zijn telefoon kan openen vóór main (android.yml bouwt ascend-proef.apk op elke branch)
- Opruimronde 30 november, bewijs op main cb2e8b2: Helpers zetten de hoofdmap niet meer op een andere commit (werkwijze.md: opdracht in eigen worktree)
- Opruimronde 30 november, bewijs op main cb2e8b2: Routeplanner na het kaartje (routeStart.ts, PlacesPage.tsx, PlacePickSheet.tsx)
- [I-230] De lus voor een lange duurloop is veel te lang (30 november, d964c52)
- [I-229] Coachregel en citaat op Vandaag als tip tonen, als apart kort werk met Lookout (30 november, f15df9b)
- [I-226] De ochtendkaart is weg (30 november, f15df9b)
- [I-228] Minder wijzen naar één thuisplaats (30 november, 7420989)
- [I-225] Na een loop geen nabeschouwing meer gezien (30 november, 7420989)
- [I-227] Na een lange duurloop zei het loopinzicht "Niet te vergelijken (30 november, 7420989)
- [I-220] Spoor 10 regel 4 (29 november, e574d21)
- [I-213] MacroFactor eruit (29 november, e574d21)
- [I-219] Geen actuele kaart van de omgeving bij een nieuwe plek of startpunt (29 november, 801c76f)
- [I-210] Een route uit een horlogeloop bewaren bij de plek (29 november, 801c76f)
- [I-222] Rest van I-216 na de poorten (29 november, 801c76f)
- [I-224] Bij een zonedoel alleen die zone tonen, met het midden als mikpunt (29 november, 200da81)
- [I-221] Spoor 10 regel 6 (29 november, 1d562d4)
- [I-223] Hartslagzone op het horloge te breed bij een rustige loop (29 november, b6ae96f)
- [I-218] Buiten plus een helling telt het hellingwerk bovenop de volle lus en de weg erheen niet mee (29 november, 031b007)
- [I-216] Avontuurlijke plekken in Andere plek, met het hoogteverschil uit één hoogtetegel per plek (29 november, 031b007)
- [I-212] Trainingsscherm spoor 9 (29 november, 6b465d3)
- [I-217] Ascend minimaal, sporen A1 tot A4 uit docs/visie/Ontwerp Ascend en Logboek minimaal.md (29 november, 599a529)
- [I-215] heightCheck in de opsomming van afgeleide toevoegingen in CLAUDE.md en… (29 november, 9516cef)
- [I-214] De wankele test in routeProposal deterministisch maken (29 november, 9516cef)
- Spieren voor de berg, rest: een week met verlof telt mee als je die week krachtwerk deed (`2026-11-29-verlof-met-krachtwerk.md`), Ruilen noemt het echte aantal weken, tekeningen voor de vier evenwichtsoefeningen, tests op verlof bij Ruilen en op reps 4-6 (29 november, e75769b)
- [I-211] Trainingsscherm spoor 7 (29 november, bf9f29e)
- [I-204] Op Vandaag lezen de missiekaart, Korter en fullDuration de lengte nog via het register zonder… (29 november, 048b094)
- Hoogtemeters met precisie, stap 2 en de instelling: hoogte uit de tegels van Mapterhorn met PDOK-controle in Nederland, tijdsgrens en terugval op de routeplanner (`2026-11-29-hoogte-uit-tegels.md`); instelling Hoogtemeters bij twijfel (`2026-11-29-hoogtemeters-bij-twijfel.md`) (29 november)
- Hoogtemeters met precisie, stap 3: Hoogte ijken, na een loop met spoor een ijkpaar zonder spoor, een kaartlijn in het hoogteprofiel, een marge met punten bij de lus en de instelling Hoogte ijken (`2026-11-29-hoogte-ijken.md`) (29 november)
- [I-203] De rij in Jouw dag op Vandaag toont bij een overgeslagen rij na Langer en rijd nog de lengte van… (29 november, 6256fdf)
- [I-30] Samen 14 november, rest (29 november, 43d1ebd)
- [I-198] Na Langer en rijd en dan overslaan toont de overgeslagen rij in Week de lengte van het sjabloon in… (29 november, 43d1ebd)
- [I-202] De drie vervangers in de warming-up krijgen sportschoolnamen (29 november, 883f113)
- [I-201] Ondergrond (29 november, 621d32a)
- [I-200] De avond ervoor, plek (29 november, 621d32a)
- [I-199] Je week tot nu, spoor 6 (29 november, 621d32a)
- Instellingen op één plek, rest: samenvatting en groepspagina's lezen titel, pagina en uitleg uit `settingsDefs`, test op een rij zonder verklaring (29 november)
- [I-197] Een race-test (29 november, de61b84)
- [I-196] Een test op de Briefing-kant van clearTrainingPlace als het wissen in IndexedDB mislukt (29 november, de61b84)
- [I-195] engine/placeAdvice.ts rond regel 318 (29 november, de61b84)
- [I-194] Toets in de app (29 november, de61b84)
- [I-193] Een sleuteltocht die regel 0 haalt (29 november, de61b84)
- [I-192] Briefing bij Langer en rijd (29 november, de61b84)
- [I-104] Zin "Je rustige loop van <dag> krijgt dan geen korte test meer." niet op het scherm gezien; alleen… (29 november, fc2a0fa)
- [I-76] Luchtfoto buiten Nederland en Frankrijk (29 november, fc2a0fa)
- [I-186] De plekregel herkent een sleuteltocht nog niet; die zou de buitenklok voor moeten gaan (29 november, e1ca8e2)
- [I-185] Het voorstel met Akkoord "maak hem langer en rijd" bestaat nog niet (29 november, e1ca8e2)
- [I-103] Token voor de zachte mint vulling (29 november, 4819448)
- [I-183] Bij een heuveltraining viel Heen en weer weg met de nagebootste data; de Briefing zegt nu "Heen en… (29 november, 4819448)
- [I-191] De vaste forge-doorloop van Lookout was rood (29 november, 4819448)
- [I-190] Hulp 50 kg x 20 en x 16: de set die je zelf verandert blijft nu binnen het bereik, verloop zegt "herhalingen door Forge meegerekend" (29 november, aa61a1c)
- [I-184] clearTrainingPlace zet de cache niet terug als het wissen in IndexedDB mislukt; dan toont het… (29 november, f598dfd)
- [I-189] De IJkset-kaart in Forge heeft meer dan één mint accent; één accent overhouden, de rest gedempt (29 november, f598dfd)
- [I-187] Warming-up kracht (29 november, f598dfd)
- [I-188] Adviesregel op de Briefing leest verkeerd als de lus genoeg haalt (29 november, f598dfd)
- [I-174] De app is te vol en niet makkelijk te navigeren (29 november, ac5a946)
- [I-173] De app kiest per heuveltraining de plek en zegt het in één regel (29 november, ac5a946)
- [I-179] De Forge-instellingen "Afvinken telt als het doel" en "Hoeveel over na een set" zijn onvindbaar (29 november, f6b7d72)
- [I-180] Te veel tekst in Forge (29 november, f6b7d72)
- [I-177] Het voorschrift per set terug in Forge (29 november, f6b7d72)
- [I-175] In een nagemaakte stand met een voorstel "Rustiger instap" staat dat blad twee keer in de DOM op de… (29 november, f6b7d72)
- [I-181] Kabelgewichten als 29,3, 26,1 en 22,6 kg (29 november, f6b7d72)
- [I-176] Warming-up voor krachttraining (29 november, fe642f1)
- [I-178] Forge zette bij een optrekoefening met hulp open sets op hulp 50 kg x 20 en x 16 terwijl het… (29 november, e1fdcef)
- [I-172] De lussen zijn zonder kaart van de omgeving gezocht (28 november, 0da70bf)
- [I-171] Beenindex leert (28 november, 0da70bf)
- [I-170] IJktocht (28 november, 0da70bf)
- [I-169] StepProposalNotice.tsx r (28 november, 0da70bf)
- [I-168] Feestdagen (28 november, 0da70bf)
- [I-167] Voorstel squat op één been en L-sit (28 november, 0da70bf)
- [I-166] Na I-165, I-20 en I-36 (28 november, 0da70bf)
- Rooster ronde 6: de beenindex leert van je ochtenden, een eigen factor (0,7 tot 1,4) als voorstel met Akkoord in Je stand, Benen; de planning rekent nooit soepeler dan het model; instellingen in Lichaam, Signalen (26 november)
- Rooster ronde 5: de vaste ijktocht, met een bergdoel of bergtocht om de zes weken een voorstel met Akkoord op een vrije dag, uitkomst als rij IJktocht in Je stand, Belasting, instelling IJktocht in Doel (26 november)
- Rooster ronde 4: Klein en fouten deel 2 (Akkoord bij het maximum van 20 trainingen zegt eerlijk dat je plan niet veranderde; toevoegingen van Spieren voor de berg blijven in een lopende sessie) en R10, de teksten van Forge (29 schermzinnen, Forge-uitleg korter) (26 november)
- Rooster ronde 3: feestdagen als voorstel voor een vrije dag (Nager.Date, instellingen in Rond een vakantie), Forge herinrichting de rest (kolom Voorschrift weg, Kleiner maken en Afronden alleen in de kop, naam in Marcellus, setnummer opent het blad Set) (26 november)
- Rooster ronde 2: voorstel squat op één been en L-sit op de kaart Calisthenics algemeen, uitleg bij oefeningen batch 5, uitleg boven het blad Ruilen (26 november, 96f7ab1)
- [I-36] Kleding en wind, vervolg (26 november, b8a6800)
- [I-20] J. Tikdoelen, rest (26 november, b8a6800)
- [I-165] Na I-164 (26 november, b8a6800)
- Opruimronde 26 november, bewijs op main 9feda395: Buiten, UV en hoogte van je plek (`engine/outdoorSun.ts`, regel in `briefing.ts`, instelling `uv-hoogte`; de drempel is UV 3, de pet en zonnebril vanaf UV 6; ook 14 november, e99104c)
- Opruimronde 26 november, bewijs op main 9feda395: Back-up kleiner zonder dataverlies (I-63, 23e36ab; `storage/backupFile.ts`, `unpackProposalTexts`, test `backupCompact.test.ts`)
- Opruimronde 26 november, bewijs op main 9feda395: Forge, wens 3 november, de volgende open werkset bijstellen na afvinken, beide kanten op (`forgeReckon.ts#reckonAfterTick` en `estimateRepsAt`, aangeroepen in `ForgeWorkout.tsx`)
- Opruimronde 26 november, bewijs op main 9feda395: afvinkregels 4 en 5 lezen gelijk (`assumedSets.ts#confirmedRir`), geen `key` meer op het toestelformulier (`MachineWeights.tsx`, `standen.scan.test.ts`), de info-knop van een instellingsrij heeft een tikvlak van 44 bij 44 px (`settings.css` `.st-info`)
- Opruimronde 26 november, bewijs op main 9feda395: Geavanceerd als eigen pagina (route `/more/:groep/geavanceerd`, `App.tsx`), één notatie voor tijden (`utils/clock.ts#formatClock`, besluit `2026-11-02-instellingen-ronde3.md`)
- Opruimronde 26 november, bewijs op main 9feda395: Route-start na main, dode `hereStart`, `hereStartLine` en `startFailureLine` weg, de reden bij een mislukte plek (`engine/routeStart.ts#planStart`) en de valkuil dat een nieuwe vraag om je plek alleen uit een tik komt (`useRouteSearch.ts`)
- Opruimronde 26 november, bewijs op main 9feda395: mint Gedaan op Vandaag bij een loop met een horloge dat afvinkt (`engine/briefing.ts#missionButton`, `HowDidItGoSheet`), de horlogestand staat niet meer twee keer in het blad van een training, de route staat niet bij de loopband (`trainingPlace.ts#routeShownFor`), geen route in het blad in Week (`WeekPlanner.tsx#routeLineOf`)
- [I-105] Label "Ziek gemeld (26 november, cb082ce)
- [I-52] Eerste week bij heel licht (26 november, cb082ce)
- [I-139] Valkuil in een werkbriefje (26 november, cb082ce)
- [I-140] SessionLogsRepo.add leest bij elk nieuw log twee keer alle logs; op termijn een index op… (26 november, cb082ce)
- [I-87] Lookout Drempel 17 november (26 november, cb082ce)
- [I-141] Week op 360 px (26 november, cb082ce)
- [I-164] Na I-157, de planningpunten en I-163 (26 november, cb082ce)
- [I-163] Na het routepakket en I-162 (26 november, c14ca75)
- [I-156] In het voorstel "Intervallen rustiger" staan vaste afspraken voorbij de planhorizon doorgestreept… (26 november, c14ca75)
- [I-151] In engine/dayPlan.ts rekenen primary en rest van andere dagen dan vandaag met de ziekte van… (26 november, c14ca75)
- [I-148] Het weekvoorschrift zet bij een wedstrijd na de eerste opening rustige duurlopen in de vervolgweken… (26 november, c14ca75)
- [I-147] De opstartstap beschikbaarheid kiest een latere dag zonder te kijken of die open is (26 november, c14ca75)
- [I-146] Een training die Hoeveel per soort op Meer in de startweken erbij zet, krijgt na Akkoord een vaste… (26 november, c14ca75)
- [I-155] Twee kaarten voor dezelfde training kunnen naast elkaar staan (26 november, c14ca75)
- [I-157] Belangrijk advies in je gezicht (26 november, c14ca75)
- [I-153] "RIR" staat nog in de importmelding van ExerciseRow, de lege stand van Forge en de instelling "RIR… (26 november, 6e00642)
- [I-152] "RPE 3-4/10" is nog zichtbaar in de sportkeuze, de trainingsgids, de weekterugblik en… (26 november, 6e00642)
- [I-149] In de stand Hersteldag zeggen "Rustdag (26 november, 6e00642)
- [I-161] In het blad voor een meerdaagse tocht, bij "Hoe belangrijk is deze tocht?", staat vast een… (26 november, 6e00642)
- [I-158] Op de missiekaart in Vandaag staat "Zwaarte volgens MacroFactor" terwijl hij MacroFactor niet meer… (26 november, 6e00642)
- [I-150] Doe je vandaag een training van een andere dag op een rustdag, dan zegt de rij van vandaag in Week… (26 november, 6e00642)
- [I-162] In Week staat op di 24 november zowel de Rustige duurloop als de Rustdag "bewust herstel"; do 26… (26 november, 6e00642)
- [I-159] Na een pauze zonder ziekte stelt de terugkeer voor om de eerste rustdag van de instap te gebruiken… (26 november, 6e00642)
- [I-160] Een lange duurloop van 10 km en 300 hm haalt de hoogtemeters niet (26 november, 6e00642)
- [I-154] Geen suggestie om je rustdag te verplaatsen na een lange pauze (23 november, f61b85b)
- [I-23] M. Losse sport, alle stappen: elke sport te kiezen, passende woorden, een voorstel na een zware sport blijft tot je kiest en een duur verandert niet stil (23 november)
- [I-18] H. Beginner heel licht, alle stappen: de ladder, Akkoord, de belofte en de gewone woorden in Forge (23 november, 40a3c67)
- [I-14] D. Eén plan, alle stappen: C en D, eerste voorstel en dagbeeld (23 november, 5cd027b)
- [I-145] Losse sport (23 november, d99eb30)
- [I-143] Beginnersladder (23 november, d99eb30)
- [I-142] Vier kleine punten uit Verborgen schermen, alle vier nog op main (23 november, d99eb30)
- [I-144] Na een pauze van twaalf dagen zonder training staat op Vandaag de vaste Herstelwandeling als… (23 november, 7be515c)
- [I-138] De chip van de doeldag zit bij slepen achter de sleepkaart op 412 px; vraagt een andere indeling en… (23 november, 9f6c67f)
- [I-137] Bij verkouden zegt de uitleg bij een test of wedstrijd "Ziek train je niet" onder de kop "Je bent… (23 november, 9f6c67f)
- [I-136] Hoogte (23 november, 9f6c67f)
- [I-135] Forge zegt bij een opslag die nog loopt "sluit de app" met Annuleren, Hoe ging het? nu Sluiten (23 november, 9f6c67f)
- [I-134] Blad Versie noemt de stapnaam in de zin (23 november, 9f6c67f)
- [I-133] Run in detail toont geen totaal van de stijging, alleen het bereik; rules ?? rd in… (23 november, 9f6c67f)
- [I-132] De belastingkaart van een vorige week zegt "Deze week staat er geen training" bij een week met… (23 november, 9f6c67f)
- [I-131] Weekterugblik (23 november, 9f6c67f)
- [I-130] Werkbriefje planning (23 november, 9f6c67f)
- [I-125] Opmaak van docs/kennisindex/bronnen.json gelijk trekken (23 november, 9f6c67f)
- [I-82] Opruimen na de onderhoudsronde (23 november, 121f9c1)
- [I-74] Na I-67 (23 november, 121f9c1)
- [I-73] Wandeling van het horloge (23 november, 121f9c1)
- [I-60] Hoe ging het? (23 november, 121f9c1)
- [I-113] Heropen je een training terwijl Lichter aan staat en de aangenomen ijkset al weg is, dan weet het… (23 november, 121f9c1)
- [I-53] Routes op reis (23 november, fec6c45)
- [I-78] Vroeg zien dat je ziek wordt, scherper (23 november, fec6c45)
- [I-33] Hoogtemeters, na stap 1, rest (23 november, fec6c45)
- [I-77] Hoogtemeters van één loop (23 november, fec6c45)
- [I-72] Week: sleepregel en ruilblad netter (23 november, fec6c45)
- [I-59] Week: bij een gemiste sleuteltraining belooft de terugblik een inhaal na Akkoord en verwijst dan… (23 november, fec6c45)
- [I-58] Week, log in een andere week (23 november, fec6c45)
- [I-35] Grens van intervals.icu meten (23 november, 3654289)
- [I-54] Twee tabbladen (23 november, 3654289)
- [I-51] Opbouw van de start (23 november, 545d5a7)
- [I-123] Wind bij de lus (23 november, 545d5a7)
- [I-122] Na het omdraaien van de lus blijft de amber regel "Deze lus stijgt X m" op de oude hoogtemeters… (23 november, 545d5a7)
- [I-121] Andere lus, een richting waar niets ligt (23 november, 545d5a7)
- [I-120] Instelling Terug voor het donker heeft nog geen uitleg-knop; één zin uitleg erbij (23 november, 545d5a7)
- [I-112] Op de vraag of er ook langs water of bos en meer onverhard bij moet (23 november, 545d5a7)
- [I-118] Afhaken (22 november, ef1a92b)
- [I-117] Ondergrond (22 november, ef1a92b)
- [I-116] Hoogteprofiel onder de kaart van de lus, steile stukken in amber, uit de hoogtes die de lus al heeft (22 november, ef1a92b)
- [I-115] Terug voor het donker (22 november, ef1a92b)
- [I-114] Wind bepaalt de richting (22 november, ef1a92b)
- [I-111] "Ik mis hier een knop om een alternatieve andere route te maken  (22 november, ef1a92b)
- [I-71] IJkset Vragen en Lichter (22 november, d64572c)
- [I-108] Na bundel 22 november, Week (22 november, d64572c)
- [I-57] Week, rij van voor de start van het programma (22 november, d64572c)
- [I-69] Back-up automatisch, laat antwoord na de tweede poging (22 november, d64572c)
- [I-47] Richting Sterker worden met kracht uit (22 november, 40634d8)
- [I-110] Sterker worden met kracht uit (22 november, 40634d8)
- [I-109] Na I-46 en I-82 (22 november, 4302e8b)
- [I-46] Vaste notitie en uitleg bij de rij Weekbudget zeggen "2 keer kracht", ook met kracht uit; vraagt… (22 november, c19bfb5)
- [I-106] Back-up, na I-101 (22 november, 0eb7bce)
- [I-107] Koppelkaart, na bundel 22 november (22 november, 74855bb)
- [I-85] Vervallen training in het verleden (22 november, 2950cb7)
- [I-56] Ziek gemeld-melding (22 november, 2950cb7)
- [I-102] Koppelkaart springt als de knoppen aangaan (22 november, 2950cb7)
- [I-101] Strengere variant voor een tijdstip zonder bijpassende lijst (22 november, 2950cb7)
- [I-100] Gedeelde hook useShortTestStreams (22 november, 2950cb7)
- [I-99] Koppelvoorstel zegt niet dat een loop later in de week zijn korte test verliest (22 november, 2950cb7)
- [I-98] Import filtert manual:, garmin (22 november, 2950cb7)
- [I-97] Back-up importeren haalt uitgezette soorten voorgoed uit een ochtend zonder bron (22 november, 223614f)
- [I-96] Niet goed gemeten, tests en uitleg (22 november, 223614f)
- [I-95] Koppelvoorstel noemt niet dat de testloop verschuift (22 november, 223614f)
- [I-94] IJksetkaart, Akkoord als hoofdknop (22 november, 223614f)
- [I-93] Back-up, kopie van voor een import (22 november, 223614f)
- [I-91] Korte test, rest na de bouw van 18 november (20 november, ad2e4b9)
- [I-84] Ochtend dubbel na een oude back-up (20 november, 16f634a)
- [I-92] Niet goed gemeten, restpunten (20 november, 0daf3af)
- [I-83] IJkset te diep (20 november, 9c9e2dc)
- [I-68] Back-up terugzetten (20 november, c387de5)
- [I-90] Slaap niet goed gemeten kun je alleen zeggen als de app het vraagt (18 november, 83ed059)
- [I-89] Ochtendkaart zonder enig horlogegetal (18 november, 83ed059)
- [I-88] Week opnieuw plannen maakt een dubbele Heuvelsprints (18 november, 5ecd92c)
- [I-86] Drempel zonder voorstel zegt niets (18 november, 5ecd92c)
- [I-79] Eigen submaximale test (18 november, 5ecd92c)
- [I-66] Onderhoudsronde maandag 16 november (16 november, 23e36ab)
- [I-81] Wandeling plannen zegt doodlopend drie keer (16 november, 23e36ab)
- [I-49] Windjack vanaf 20 km/u (16 november, 23e36ab)
- [I-80] Blad van een overgeslagen training zegt niet waarom (16 november, 23e36ab)
- [I-63] Back-up kleiner zonder dataverlies (16 november, 23e36ab)
- [I-75] Wandeling plannen, route klopt niet met de vraag (16 november, e152f17)
- [I-67] Eén regel voor alle uitzonderingen (16 november, 4f5d722)
- [I-70] Wandelen loggen (16 november, f9039a7)
- [I-62] Wandeling plannen zonder training (16 november, 4cf7beb)
- [I-61] Waar je nu bent (16 november, af7fda7)
- [I-55] Trainingen sinds je back-up (16 november, b5b210d)
- [I-50] Back-up automatisch (16 november, b5b210d)
- [I-37] Weer van de plek, rest (15 november, 5d68b87)
- [I-32] Opslaan, rest van de rest (15 november, 9d035be)
- [I-9] Klein deel 2, rest (15 november, 9d035be)
- [I-38] Audit 13 november, nog open na Sherpa Opstarten (15 november, 9cdc1fb)
- [I-45] Forge Afronden (15 november, 701578c)
- [I-44] Forge Afronden (15 november, 701578c)
- [I-43] Week: een training op een andere dag gedaan dan gepland telt in Week op de geplande dag; de rij… (15 november, dee69d9)
- [I-42] Week: de kaart "Je hebt n trainingen gemist (15 november, dee69d9)
- [I-41] Inhaaladvies en kaart tellen anders (15 november, dee69d9)
- [I-40] Weekterugblik noemt alleen gemist (15 november, dee69d9)
- [I-48] Ziek melden (15 november, 91a4419)
- [I-8] Routes op reis (15 november, 09c716d)
- [I-39] Weekbudget bij kracht uit (15 november, 8cce377)
- [I-4] Afbreker randgevallen (15 november, 49eca57)
- [I-1] Week telt anders dan hij toont (15 november, 49eca57)
- [I-3] Q instellingen en wandelen in bpm, later (15 november, b243965)
- Zonder ASCEND als onderwerp, ronde 1 tot 3 (15 november, 969d2984, 4aa93017, 04c20065; besluit `2026-11-14-zonder-ascend-als-onderwerp.md`). Routes voor wandelen en rugzaktraining met klimtempo, stap 1 tot 3 (6517ccf, bf7acc7).
- [I-2] Kennisindex voor de documenten (15 november, 2d4ce3d)
- [I-27] Q. Instellingen (15 november, bba3a91)
- [I-7] StairMaster en wandelen naar het horloge (15 november, e78388d)
- [I-24] N. Starter en afbreker (15 november, 389d4c9)
- [I-6] Afbreker vervolg (15 november, 389d4c9)
- [I-17] G. Reisplanner begint in juli met taken uit het verleden; doelkop zegt hutten, paklijst is bivak… (15 november, 1fd6931)
- [I-29] R. De dag na een race (15 november, 4c6e911)
- [I-28] M2. Na Oude sportlogs (15 november, 0ad7ac8)
- [I-5] Tekstkaart ziet instellingenteksten niet (15 november, df46104)
- [I-26] P. Routes (14 november, 843aa4e)
- [I-25] O. Horloge (14 november, ca4c2dc)
- [I-22] L. Een zelf gemelde vakantie heet daarna "bleef liggen" en "0 van 5" met een advies Deze week nog… (14 november, 1861809)
- [I-21] K. Na ziekte en een vakantieweek springt het plan naar een volle week en loopt het blok door alsof… (14 november, 1861809)
- [I-15] E. De taperweek en de racedag beschermen tegen inhaaladvies, en Nog open ouder dan een week weg (14 november, 1861809)
- [I-19] I. De chip "Zwaarte volgens MacroFactor" en "Nog geen krachttrainingen ingelezen uit MacroFactor"… (14 november, e99104c)
- [I-16] F. Tempoloop (14 november, e99104c)
- [I-13] C. Een training met 2 van 23 sets krijgt "Gedaan zoals gepland" en de weekterugblik "Alles gedaan" (14 november, e99104c)
- [I-12] B. Duur 0 of negatief wordt stil een log van 0 min en telt als gedaan (14 november, e99104c)
- [I-11] A. Je dag noemt de geplande duur, de kaart de gelogde (14 november, e99104c)
- Avond 14 november (Portugese tijd): route bijsturen, UV en hoogte buiten, korte training eerlijk benoemd (e99104c); een losse sport telt nooit meer als hardlopen, ook oude logs bij het lezen (9f0b971, 2ee2f6f); geen stille Thuis: lukt je plek niet, dan een vraag (19f4f22). Profielen klein (A, B, C, F, I, J-start) in e99104c.

- Klein deel 2 (14 november): Volle week zegt "2 dagen met elk twee trainingen", telt "Nog n voorstel(len) open" en een gedane training krijgt geen stip; het blad heet overal "Waarom deze training"; de rij Racedag blijft onder de ochtendvraag (besluit `2026-11-14-racedag-plek-en-weer.md`).
- Samen 14 november 17:25 (52e607e): Opwarmset later volgt wat je afvinkte; Hoe ging het? bovenaan Je dag na een vanzelf afgevinkte training; een losse training nooit twee keer gelogd.
- Klein 14 november (branch `claude/klein-14-nov`): de sleuteltrainingen in één zin met één "of"; de cache van heuvels leest en schrijft in één wachtrij, zodat een gewist startpunt niet terugkomt; beide voorstellen van de krachtwizard met de knop Akkoord en de vaste voorstelzin. Besluit `2026-11-14-sleuteltraining-terugkijken.md`.
- Voorstel begrijpelijk (14 november, eigenaar: "ik snap echt niet wat we hier mee bedoelen"): het voorstel van Spieren voor de berg in de weekterugblik en in Forge zegt de oefening met Nederlandse naam, wat je doet, waarom in één zin en wat Akkoord doet; "evenwichtsoefening" in plaats van "werk op één been"; wat niet meetelde per rij achter de i; niet gekoppelde sets op het scherm; "In Forge heet hij ..." als de naam verschilt. Besluit `2026-11-14-voorstel-begrijpelijk.md`.
- Nee van logSession (14 november): bij een mislukte of trage opslag houden het oude trainingsscherm, het blad Hoe ging het?, de kaart Van je horloge en de sportvraag je invoer en zeggen één zin; dezelfde activiteit wordt nooit twee keer gelogd; is het scherm weg, dan komt de melding bovenin. Besluit `2026-11-14-nee-van-logsession.md`.
- Efficiëntie-blad (14 november): niet gebouwd naar main; de rij Efficiëntie staat sinds 12 november niet meer op Je stand (commit 26c08167), de weekgrafiek staat op de kaart Tempo bij zone 2. Branch `claude/efficientie-blad` blijft liggen.
- Hoogtemeters na stap 1 (14 november): elk oordeel over tempo, loopvorm en vergelijkbare lopen leest het merk van de teller; het horlogegetal geldt pas niet als het buiten 60 tot 140 procent en 20 m of meer afwijkt. Besluit `2026-11-14-hoogtemeters-na-stap-1.md`.
- Verborgen schermen (14 november): tochtschermen, Reis-regel en zoekresultaten alleen met een trekdoel; geen valse belofte in de Kennisbank; AdventureCard, LessonCard en Soon weg; laadfout offline in het Nederlands. Besluit `2026-11-14-verborgen-schermen.md`.
- Opstarten en intervals.icu (14 november): de grens van 15 s geldt tot het antwoord gelezen is; een herstelstap die een fout gooit wordt alleen zelf overgeslagen, opruimen wacht als samenvoegen mislukte. Besluit `2026-11-14-opstarten-en-intervals-grens.md`.
- Kleding en wind (13 november): de weerzin en de rij Weer in de Briefing noemen gevoel en wind vanaf 15 km/u; de eerste tik Te koud of Te warm is een graad, daarna een halve, met een zin wat er verandert. Besluit `2026-11-13-kleding-en-wind.md`.
- Weer van de plek, vervolg (13 november): een tik op de rij Weer in de Briefing opent de pagina Weer met het weer van de gekozen plek. Besluit `2026-11-13-weer-van-de-plek-pagina.md`.

Opgeschoond 13 november (coördinator, elk punt met een commit op main nagegaan): Briefing per manier (540d0de); Week na gemiste dagen, vragen met advies (0e73e48); Tempo bij zone 2, stip per week en eindlabel bij de stip (edfa8a9); Missiekaart, hoogstens twee kaarten boven de missie (5f5b528); Route voorstellen, Start bij en laadbalk (ff18625); Luchtfoto op de kaart (834918e); Forge kern zichtbaar, RIR en Verloop van de training (10ff510, ada4fc3); Rusttimer, nieuwe geluiden (374625a); Afdaalklok (besluit 2026-11-11-afdaalklok); Missiekaart (5f5b528); Stand opgeschoond (39baf86); Je week tot nu, weeklabel met de fase voorop (ab5294d); Wat ASCEND aanpaste heeft één thuis in Week (2eaa81d).

Opgeschoond 14 november (coördinator): de regels van 11 en 12 november staan in de git-geschiedenis van dit bestand; nog open daaruit: StairMaster op het horloge (eigenaar: staat de workout bij Wandelen, en welke zones heeft Wandelen in intervals.icu) en Photon in de browser nog niet gezien.

## De Briefing (eigenaar akkoord 11 november, besluit `2026-11-11-briefing.md`)

Elf sporen uit `docs/visie/Ontwerp Route en trainingsscherm.md`, hoofdstuk 7, allemaal Opus, geen planning. Volgorde:
- Daarna spoor 7 (namen gelijk, Waarom deze training, het dubbele weg), 8 (past het best), 9 (de lus onthouden tot middernacht), 10 (hoogteprofiel), 11 (wandelen en rugzak).

## Werkwijze (onderzoek autonome agents, 11 november)

- Een Stop-hook die een bouwer pas laat stoppen als tsc en de gerichte tests groen zijn (instellingen van Claude Code: alleen met akkoord van de eigenaar).

## Samenhang (Pathfinder)

- Hoe ging het? vanuit het Logboek en `SportFeltBlock` (spoor 6, het horloge, is live: `WatchAskSheet` in `Today.tsx`, besluit `2026-11-14-hoe-ging-het-horloge.md`): `components/sports/SportFeltBlock.tsx` vraagt alleen de zwaarte, en `LogDetailSheet.tsx` heeft geen Hoe ging het?; eigen spoor.
- Andere plek (Pathfinder, mag): de terugknop van Je plekken gaat naar Vandaag en meldingen, niet terug naar het blad Weer en kleding; het blad weer openen of de rij een gewone ingang maken.
- Andere plek (Pathfinder, mag): Thuis wissen kan bij Wis startpunt en op Je plekken; later Wis startpunt naar Je plekken laten verwijzen.
- Andere plek (coördinator, mag): op Je plekken staat bij Thuis twee keer Thuis (naam en soort, `PlacesPage.tsx`). Het afknippen van de schuifrij Start bij is weg (`RoutePanel.tsx#StartChips` wrapt).
- Andere plek (Pathfinder, mag): de rij Je plekken zegt alleen Bekijken, niet hoeveel plekken er zijn (afgewezen voor de laadproef van Instellingen; opnieuw bekijken).
- Briefing 5 en 6 (Pathfinder, mag): de knop op Vandaag staat onder de vouw doordat de ochtendkaart erboven staat; Vandaag zegt de missie niet in twee seconden als de ochtendvraag open is. (nakijken: `todayCards.ts` laat de ochtendkaart nog `lead: true`; of de knop onder de vouw valt is zonder scherm niet te meten)
- Briefing 5 en 6 (Pathfinder, mag): na de log staan twee getallen voor één loop op Vandaag (52 min in Zit erop, 50 min in Je dag). (nakijken: geen code of test gevonden die de twee getallen gelijktrekt; behandel als open)
- Briefing 5 en 6 (Pathfinder, mag): de plekkeuzes heten per training anders (Hardlopen, buiten of Buiten); op 360 px is de tweede keuze afgesneden zonder schuifhint. (nakijken: `shortPlaceLabels` en `PLACE_ROW_MAX = 3` bestaan, `engine/trainingPlace.ts`; of de namen overal gelijk zijn en op 360 px niets afvalt is niet gecontroleerd)
- Briefing 5 en 6 (Warden, moet klein): Health Connect telt wel mee bij Vanzelf afvinken (`WatchActivityCard.tsx`, alleen met de intervals.icu-stand `autoTick`), maar niet voor de Briefing-knop en de stand: `storage/sourceWatch.ts#readWatchLink` en `engine/briefing.ts#standOf` kijken alleen naar intervals.icu.

- Briefing spoor 2 (Pathfinder, moet op 360 bij 640): de hoofdknop van het blad Route valt daar net onder de vouw. Voorstel: rijen compacter (één regel per lus) of de knop als vaste onderrand van het blad. Op 412 (telefoon eigenaar) staat hij erboven. (nakijken: `routeSheet.ts` zet de kaarthoogte op `clamp(180px, 34vh, 340px)`; zonder scherm niet vast te stellen of de knop nu boven de vouw staat)

- Briefing spoor 2 (Warden, moet, later): `engine/routeSheet.ts#loopLines` herkent de korter-zin aan de tekst van proposalNotes; laat de planner de notes als {text, warn} teruggeven zodra routePlanner.ts mag bewegen (spoor 8).
- Briefing spoor 2 (Pathfinder, mag): de eerste vraag van de route is een lange tekstmuur zonder mint knop.

- Briefing A (Warden, mag): De avond ervoor laat de route-regel weg zolang de plekkeuzes nog niet gelezen zijn (nu telt dan de standaard; alleen als lezen langer dan 1 s duurt). (op main 9feda395 nog open: `useEveningBefore.ts` wacht niet op `useTrainingPlaces`)
- Briefing A (Warden, mag): readMap in storage/trainingPlace.ts neemt een lezing alleen over als er sinds de start geen save klaar is (versieteller).
- Eigen gewicht (Sherpa Afdaalklok): tpl_bodyweight en tpl_hill_easy hebben geen SESSION_STYLE; Eigen gewicht toont daardoor "Zone 2, praten kan" bij een krachttraining.
- Afdaalklok (Warden, mag): een weerruil of slepen kan Trap af uit het venster van de klok halen; de klok controleert dat niet. Test voor een ruil met Trap af als partner, en een test voor de duur bij een andere nieuwe rij in een voorstel.

- Afdaalklok (Pathfinder, mag): bij 21 dagen of meer mag de afdaalregel niet wegzakken achter "nog 3" in de adviezenkaart. (nakijken: geen gerichte aanpassing of test gevonden, `adviceCompute.ts`)
- Afdaalklok (Pathfinder, mag): na de afgevinkte duurloop wordt Trap af de missie, zoals elke tweede training op een dag. (nakijken: `descentRowNotes` doet alleen de aanwijzing in Week; voor de missie op Vandaag geen regel gevonden)
- Afdaalklok (Pathfinder, mag): telt het blad Gemist een vervallen Trap af mee als gemiste training? Nagaan en zo ja niet meetellen.
- Afdaalklok (Pathfinder, mag): de naam Trap af dekt geen duin of helling; pas als de uitleg in het scherm niet genoeg is.
- Afdaalklok (Pathfinder, mag): een korte Garmin-wandeling op een dag met duurloop en Trap af mag niet aan Trap af koppelen als de loop bedoeld is; testen met één dag.

Wat Pathfinder vindt en niet meteen terug naar een bouwer gaat. Eerste lijst (coördinator, 11 november), nog open: de avondkaart staat onder Advies, Nog open en Back-up (`Today.tsx`, `underDay` komt voor `EveningBeforeCard`). De redesign (Cartographer, `docs/visie/Ontwerp Route en trainingsscherm.md`) nam de rest mee; zie Pas live.
- Twee invarianten in de tekstkaart, open: dezelfde zin twee keer op één scherm of in één blad is een schending (`scripts/app-kaart/invarianten.mjs` kent dit alleen voor de Briefing); het aantal tikken van Vandaag tot de route en tot de datavelden staat in de kaart en mag niet stil groeien (geen invariant). De dubbele horlogeregel is weg. Opus.

## Groot

- Later, alleen voor de toekomst (eigenaar 11 november): andere horloges. Samsung Galaxy Watch komt via Samsung Health en Health Connect al binnen; telt mee zodra Health Connect als horloge dat afvinkt telt (zie Samenhang); een route naar een Samsung-horloge vraagt een app van derden. Apple Watch: gegevens zitten in Apple Health op de iPhone, daar kan een webapp niet bij; eerste stap is de omweg via intervals.icu (bijvoorbeeld HealthFit stuurt Apple Watch-trainingen door; Scout gaat eerst na of dat werkt), een eigen iOS-app (Mac, Apple-ontwikkelaarsaccount, TestFlight, WorkoutKit voor een loop naar het horloge) pas als iemand de app op een iPhone gaat gebruiken. Nieuwe bron altijd als adapter in `src/integrations/` met `source`, nooit velden per merk. Niet bouwen zonder vraag van de eigenaar.

- Herinrichting uit de ontwerprapporten (`docs/visie/Ontwerprapport gegevens.md`, `instellingen.md`): Stand met Ritme, de weekterugblik, het Logboek, Geavanceerd als eigen pagina, één notatie voor tijden ("13.05" bij het weer tegenover "06:11" in Instellingen). Een eigen ronde van een uur of meer met Cartographer. De keuzes uit de rapporten maakt de coördinator met het advies.
- Teksten stap 4: de teksten uit de code naar een vertaalbestand per taal, daarna Engels, te kiezen in Instellingen. Groot werk in alle componenten; de engine geeft ook zinnen terug. Pas na R10. Wacht: "Engels wacht" (plan van de coördinator, 9 november).

## Middelgroot

- Uitleg bij oefeningen: nog 28 oefeningen zonder uitleg (159 in `exercises.ts`, 131 in `exerciseGuides.ts`), in batches van twintig (Scribe schrijft, Scout toetst de techniek, bron in `docs/onderzoek/`; batch 5 live 26 november, 96f7ab1, batch 6 is de volgende; Scout heeft batch 5 nog niet getoetst). `src/data/exercises.ts`. Sonnet.
- Heuvels en de periode: de OpenStreetMap-regel op een vakantieadres of in een periode Zonder sportschool. Een periode heeft geen eigen plek; vraagt een nieuwe opgeslagen vorm met migratie (Fable).
- Health Connect, de rest: een ronde start alleen als je terugkomt in de app (niet na urenlang open staan); het blad Lichaamsgewicht toont heel even "Gewicht: staat uit" na weer aanzetten. (nakijken: `boot.ts` en `adviceAndWeek.ts` hebben een visibilitychange-luisteraar, maar of urenlang open staan gedekt is, en de tekst "Gewicht: staat uit", is niet vastgesteld)
- Zonder doel: de vorm van de week veranderen bij een andere richting (de kaart Je week op Je stand staat er al, `components/stand/YourWeekStandCard.tsx`). (nakijken: `engine/direction.ts` en de instelling richting bestaan; of de vorm van de week zelf verandert is niet vastgesteld)

## Klein en fouten

Deel 2 (Forge en Calisthenics):
- Spieren voor de berg heeft in Forge geen eigen schakelaar (Forge zit op het maximum van 6 rijen).
- Toestelstanden: standen in pond zijn alleen een omrekenvoorstel ("In pond"), geen vrije invoer; plaatjesnummers en optrekhulp; het strookje (nu "Ook schatten") op 390 px niet gezien; Rustig niet gezien.
- Reverse Lunge staat als dumbbell-oefening in de catalogus; een variant met eigen gewicht ontbreekt.
- De terugknop van het toestel sluit het uitlegblad ook na Lichter of Zwaarder; alleen Terug naar gaat een stap terug. (nakijken: `ForgeWorkout.tsx` noemt de weg "dezelfde weg als Ruilen", maar of het blad dicht blijft is niet vastgesteld)
- Calisthenics (maximum van 20 trainingen live in ronde 4): de toets van de straddle front lever is hoog; Ongedaan maken verdwijnt na Akkoord op een andere training; een back-up uit een nieuwere versie met een onbekende ladder bewaart die vaardigheid verborgen; Liever niet bij een stapvoorstel staat alleen in localStorage; 17 nieuwe tekeningen niet allemaal bekeken; een stopwatch bij een houding. (nakijken: niet uit de code vast te stellen: de toets van de straddle front lever, Ongedaan maken na Akkoord op een andere training, Liever niet in localStorage, de 17 tekeningen; open op main: onbekende ladder uit een nieuwere back-up, stopwatch bij een houding)
- Tempo: de stippen in de tempografiek zijn niet tikbaar; het blad gebruikt 8 weken, de kaart 12. (nakijken: tempograf-component niet teruggevonden in de opruimronde van 26 november)

Overig:
- Een helling zonder bekende hoogte telt mee in het aantal maar niet voor de hoogste (Route voorstellen).
- De kaart Let op op Vandaag verschijnt na het ophalen en kan de ochtendkaart onder de missie schuiven; mogelijk dubbel onweer met het bergweer.
- De periode Zonder sportschool geeft de 3 dagen na een tocht dezelfde lengteregel als de 72 uur rust.
- Overzicht Gewicht: met precies twee wegingen in twee weken kan het eind van de lijn een paar tienden afwijken van het grote getal. (nakijken: `weightTrend.ts` niet nagelopen)
- Nagekomen uit ronde 2b: een eigen sport telt niet in de weekcheck; "Laten staan" bij een vakantie en "laten rusten?" rond een Top-race voor vaste sporten; de waarde "Alles normaal" valt af in de rij Hoeveel per soort op 360 px; een test die alle Android-XML vooraf leest (een dubbel streepje in commentaar brak de APK-bouw). (nakijken: een eigen sport in de weekcheck en "Alles normaal" op 360 px niet vastgesteld; open op main: Laten staan bij een vakantie, en een test die alle Android-XML vooraf leest)
- Weekvoorschrift: `consecutiveKeepWeeks` telt openingen in plaats van weken (`engine/weeklyPrescriptionBuilder.ts` r. 470, onveranderd: de opgeslagen teller van de week ervoor plus één; de engine kiest in `weeklyPrescriptionEngine.ts` een opgeslagen waarde voor een verse). De eerste tien tot vijftien openingen na een verandering schrijft de stap daardoor elke keer voorschriften weg en leest de app een keer extra. Geen melding; de teller wordt nergens gelezen (Sherpa Weekplan, 12 november).

## Nakijken

- Route-start na main, rest (Warden 12 november, mag; de dode `hereStart`, `hereStartLine` en `startFailureLine` zijn weg, de reden bij een mislukte plek staat in `engine/routeStart.ts#planStart`): het raakvlak van de naamsvermelding (RouteMap r. 270) vangt mogelijk een tik voor Start hier in de hoek, op 360 px nakijken (nakijken: `routeStart.scan.test.ts` toetst alleen de afmetingen); een scantoets voor Rustig en Uit zonder overgang in RouteSearching (de code is goed, `transition: 'none'` op r. 73, de toets ontbreekt).

- Forge RIR (Warden, 11 november, mag): `firstAtTop` vraagt bij de eerste set op de bovenkant, `topSetOf` leest de zwaarste set; bij een lichtere eerste set of een bijgesteld gewicht kan de stap zwaarder een keer gemist worden. Test met ongelijke gewichten en zo nodig dezelfde set kiezen.

- Leg press zonder opgeslagen standen (Sherpa Forge verloop, 11 november): Forge leert de stappen uit gebruikte gewichten, laat 91,6 vallen omdat het op 202 pond lijkt, en vult het gat met 94,4, 99,4 en 104,4 kg die niet op het toestel staan. Bestaand gedrag. Nagaan met de back-up (skill naspelen) of dat toestel standen heeft; zo niet, mag Forge dan gewichten voorstellen die niet op het toestel staan? (op main: `legPressStands.test.ts` legt het gedrag vast, instelling `stackWeights` met standaard 'learned'; nakijken: of het toestel van de eigenaar standen heeft kan alleen met zijn back-up)

Twijfel of het af is; eerst kijken, dan schrappen of bouwen.
- Rustdag terug, rest: `catchUpFits` in `engine/restDayBack.ts` kijkt niet naar een afgewezen inhaalvoorstel, zodat dat de rustdag tot zeven dagen kan tegenhouden (het deel over `trainedOn` en `dayLoads` is af).
- Tempo bij zone 2, kleine rest: een oude `aerobicProgressCelebrated` na 14 dagen negeren (`aerobicTrend.ts#progressMoment` weegt een oude vermelding nog mee); de regel voor benen die niet uitgerust zijn (hoofdstuk 5 van het verslag), niet in de code teruggevonden. Het dauwpunt per loop is gebouwd (`heatPace.ts`, `WeatherLine.tsx`).
- Jaaroverzicht: "Testloop 5 km: 14 jan en 15 jan", twee dagen voor één test. Fout in de gegevens of in de telling?
- De vaste doorloop van Lookout gaf Stand helemaal leeg; een eigen afdruk was vol. Drukt de kit te vroeg af?
- Startvragen: standaard is "Een tocht of wedstrijd"; is "Fit blijven" logischer voor iemand zonder plan?
- Op een toestel of in een echte browser nog niet gezien: de echte Overpass- en hoogteaanroep, live Open-Meteo-waarschuwing en EAWS, opslaan in Documenten/ASCEND, een GPX als koers in Garmin Connect en op het horloge, de keuzelijst van Android, lussen boven ongeveer 18 km (de heuvelcache is 3 km), de locatievraag bij Precies, plakken in de echte Strava-app, de tempoband met 8 of meer lopen over 4 weken, het bolletje gewicht en aandeel met een echte weging, 34 van de 40 uitlegteksten van batch 3 en 4.
- Routeplanner: in de afdruk waren beide lussen korter dan de training (4,2 en 4,6 km bij 6 km); nakijken met echte lussen van de eigenaar. (nakijken: `routePlanner.ts` heeft `SHORT_LIMIT = 0.1` en een korter-regel, maar zonder echte lussen niet te beoordelen)
- Feiten om te toetsen (Scout): de factor 0,98 voor de drempelhartslag na een 5 km; Sporten lezen echte intervals.icu-types (Swim, Padel, Soccer, Yoga) alleen met nagemaakte data getest; de drempels van vermoeidheid tussen oefeningen niet op echte trainingen getoetst.

## Wacht op de eigenaar

- (Ontvangen 14 november, back-up van 18:00 in de scratchpad) Een verse back-up in de scratchpad van de coördinator, voor de punten die naspelen vragen (bodem van 20 m, audit 13 november).

## Voor later (eigenaar, toekomst)

- GR5: hutten via refuges.info (eigenaar 14 november: overslaan voor nu, hij gebruikt Komoot). Grenzen ver van het spoor nakijken blijft open.
- MacroFactor gaat uit de app zodra ASCEND op eigen benen staat (voornemen van de eigenaar, 14 november); nu niets aan bouwen of afbreken.

- Los van MacroFactor Workouts (doel eigenaar 9 november; de voedingsapp blijft): criteria en stand in `docs/visie/Los van MacroFactor.md`, de weekbriefing meldt elke maandag hoe het ervoor staat. De MacroFactor-code pas weg als het moment er is.
- Helemaal aan het eind, als alles klaar is (toestemming eigenaar, 1 november): de vakantiedata van de eigenaar uit de geschiedenis van git halen (oude commits van `docs/onderhoud/2026-11-01-aanpak-backlog.md` en c305cb1). Herschrijft geschiedenis op main en de werkbranch; eerst alle helpers stoppen, daarna de deploy controleren.
- Gebruikerstest met vier nagemaakte personen en de herstelronde erna, in een eigen sessie (eigenaar, 2 november).
- Kansen: de bestandsroute voor FIT-bestanden als vangnet (stap 0c van het onderzoek).
- Ochtendkaart: de kaart leert van jou (hoe ging de training na "moe" of "slecht geslapen"); een melding op de telefoon met de vier keuzes, zodat je de app niet hoeft te openen.
- Oefeningendatabase wger (CC-BY-SA) als bron bij het schrijven van uitleg en vervangers; nooit letterlijk, met bron in `ATTRIBUTION.md`. Geen koppeling in de app.
- Na de Android-app, nog niet (eigenaar, 1 november): trainingen in je agenda inplannen met kaders voor ochtend, middag en avond; gesproken signalen, vergrendelen met vingerafdruk, 's nachts horlogegegevens ophalen, delen met één tik.
- Repo privé en zuiniger bouwen (eigenaar 11 november: "zet dat echt ver op de backlog, pas na afstemming en toestemming"). Niets aan doen zonder dat de eigenaar het zelf opnieuw aankaart en akkoord geeft. Wat er ligt: privé is gratis, GitHub Pages vanuit privé vraagt GitHub Pro (ongeveer $4 per maand), en de bouwminuten gaan van onbeperkt naar 3.000 per maand terwijl we er nu naar schatting ruim 10.000 gebruiken; eerst de bouwtaken zuiniger (geen controle bij alleen docs, de Android-app alleen bij een nieuwe versie). Verkopen is een aparte vraag voor later. Alternatief bij privé (coördinator 11 november): de website via Cloudflare Pages (gratis bouwbeurten, ook privé), de APK alleen bij een nieuwe versie, de controles alleen bij een codewijziging; een eigen runner op een eigen pc kan ook, maar die moet aan staan en de Android SDK hebben.

## Bewust niet

- Voeding naast gewicht en kracht (kans E): de eigenaar laat dit liggen (1 november).
- Hartslagband via Bluetooth (eigenaar).
- Camera en een gps-route of spoor van tochten, tenzij de eigenaar het vraagt (afgeraden om batterij en privacy).
- Spraakloggen en een getal op het icoon (afgeraden).
- Meteoalarm: niet leesbaar vanuit een webapp (geen CORS); de waarschuwingen draaien op drempels van Open-Meteo.

## Geparkeerd

- Spierindex stap 3.

## Werkwijze, voor de coördinator

- Een controle op echte data: een script dat een back-up van de eigenaar (alleen in de scratchpad, nooit in de repo) door de engine haalt en dezelfde invarianten toetst. Draaien zodra de eigenaar een back-up stuurt.
- Afspraken die nu alleen in het gesprek staan: de eigenaar stuurt elke zondag een verse back-up; de coördinator wisselt dagelijks (skill `coordinator-wissel`), de overdracht staat in `.claude/coordinator/overdracht.md`.
- Bij een opruiming als deze: een punt is pas af als de code het doet, niet omdat een tekst het zegt; twijfel gaat onder Nakijken.

## Werkwijze, overig

- Het wekelijkse onderhoud en de appscan op Sonnet laten draaien en na een paar weken kijken wat ze vinden en kosten.
