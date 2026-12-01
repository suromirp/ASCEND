# Test Forge als complete beginner

Profiel: eind twintig, nooit getraind, wil sterker en steviger worden, twee tot drie dagen per week in een gewone sportschool, geen blessures, kent geen RIR of RPE, 70 kg (nagemaakt). Gespeeld in Chromium op 390 bij 844 px met touch, tijdzone Amsterdam, de klok van Playwright van 1 december 2026 tot 25 januari 2027 (8 weken, dagelijks een nieuwe opening van de app). Onboarding gekozen: Sterker worden, 3 dagen, 3 keer kracht, "Ja, ik begin weer". Twee rondes: ronde A vinkt alles af zoals gepland (Alle sets afvinken, geen eigen herhalingen of Over). Ronde B voert elke set in, haalt het bovenste herhalingsgetal en kiest 3+ over. Alleen de eerste 4 weken van ronde B zijn schoon gelopen. Er is niets in de code veranderd.

## Top 5 bevindingen

1. Stuk of gevaarlijk (verwarrend): wie alleen afvinkt wordt nooit sterker. In ronde A bleef de bankdruk 8 weken op 20 kg met 7 herhalingen, de roeioefening op 20 kg, de squat op 30 kg. Er kwam geen melding dat het gewicht niet stijgt en geen tip om Over in te vullen. Wel groeiden de sets (2, 3, dan 4 per oefening). Een beginner die "Techniek eerst" volgt en afvinkt krijgt dus alleen meer volume en nooit meer gewicht. In ronde B (bovenkant van het bereik, 3+ over) stegen de gewichten wel logisch: bank 20, 22,5, 22,5, 22,5, dan 25 kg; schouderpers 20, 22,5, 25 kg; squat 30, 32,5, 35 kg; Lat pulldown 30, 35, 40 kg.
2. Het volume en de duur groeien zonder lichte week. Een krachttraining gaat van 35 minuten (week 1) naar 45, 55, 65 en 75 minuten (week 5), en blijft daarna op 75. Sets per oefening: 2, 3, 4. Er kwamen een zesde en zevende oefening bij (triceps, curl, kuiten, plank) tot 7 per training. Een lichtere week zag ik in 8 weken niet; alleen de maandag is een rustdag. Voor iemand die nooit trainde is een training van 75 minuten met 7 oefeningen en 4 sets in week 5 veel. De instelling Trainingsduur (Forge, Geavanceerd) staat op 75 min en is de grens waar de groei stopt.
3. Onboarding sluit niet aan op wat je koos. Ik koos 3 dagen en 3 keer kracht. Het plan geeft 2 keer kracht en 1 keer wandelen en dribbelen, met de tekst "Je week: 120 minuten en 2 keer kracht; je richting vraagt 3, met een vierde dag past het. Met 120 minuten zit je onder de richtlijn, en dat mag een keuze zijn." Dat is voor een beginner onbegrijpelijk en spreekt zijn eigen keuze tegen. "Ja, ik begin weer" past ook niet bij iemand die nooit trainde. In het voorstel staat "Wat je al deed en wat je zelf vastzette blijft staan" terwijl er niets is.
4. Verwarring door vaktaal en Engelse namen. Oefeningen heten "Barbell Bench Press", "Bent-Over Underhand Grip Barbell Row", "Pin-Loaded Leg Press Calf Raise" (geen Nederlands, en een stang-oefening als eerste voor een beginner). In het scherm staan Kern, Bijwerk, Over, Herh., Werkset, Opwarmset, IJkset, golf, en op de Forge-pagina 1RM, Werkgewicht en rekengetallen. Er is wel een goed blad "Zo lees je dit" (Over = herhalingen in reserve), maar je moet het zelf vinden. De eerste training geeft geen startgewicht: alle kg-velden zijn leeg met "Kies een gewicht dat licht voelt". Mooi bedoeld, maar een beginner weet niet of 20 kg bank of 5 kg te licht is. Het gewicht van de opwarmset werd bij mij hetzelfde als de werkset (20 kg bij 20 kg).
5. Mooi om te houden: Forge doet veel goed. Tikken en afvinken werken direct, het getallenpaneel past het invullen aan (gewicht vult de volgende sets), rusttimer start vanzelf met −15, +30, Overslaan, de opwarmsets volgen het werkgewicht, Ruilen heeft Doet hetzelfde en Zelfde spier, anders met uitleg per optie, de uitleg per oefening heeft een tekening, spieren, "Lees verder" en een veiligheidszin, en de training overleeft sluiten. Geen console-errors, geen leeg startscherm, geen tikdoel onder 44 px en geen tekst onder 12 px op de geteste schermen.

Overige bevindingen die ik noteerde:
- Binnen een training verschilt het gewicht per set: schouderpers 22,5, 20, 20 kg, Lat pulldown 35, 30, 30 kg, squat 32,5, 30, 30. Dat is het vermoeidheidsmodel, maar een beginner moet midden in de set de pen verzetten en snapt het niet.
- De zijwaartse zijheffing ging in ronde B van 4 naar 6 naar 8 kg in drie weken, en de beencurl van 6 naar 11 naar 16 kg. Dat is veel relatief aan wat een beginner trekt.
- De snelle Over-vraag onder de set biedt 0, 1, 2, 3+; het blad biedt 0 tot en met 5+. Twee verschillende bovenkanten.
- Op de Week-tab staat "Dinsdag is je zwaarste dag. Eén zware beendag: Benen A", maar Benen A is woensdag. Tegenstrijdig.
- De Forge-pagina na 4 trainingen: voorspelling, Bijgestuurd en Sterker staan op "nog te weinig gegevens". De roeioefening en de Bulgarian Split Squat hebben "Nog geen schatting" ook na 2 trainingen.
- Opstart in de ontwikkelserver duurde 2 tot 4 seconden met "De klim wordt voorbereid…". Niet gemeten op een gebouwde versie.
- Training afronden met 1 minuut duur was mogelijk zonder waarschuwing (mijn test was razendsnel; voor een echte beginner geen probleem, wel een signaal dat Afronden niets controleert).

## Tijdlijn per week

Week 1 (1 tot 7 december). Dinsdag Bovenlichaam A, 35 minuten, 5 oefeningen, 2 sets per oefening plus opwarmsets. Eerst waren alle gewichten leeg; ik vulde 20 kg bank, 20 kg roeien, 20 kg schouderpers, 30 kg lat pulldown, 4 kg zijwaartse heffing. Woensdag Benen A (zwaar): squat 30 kg, Romanian deadlift 30 kg, curl 6 kg. Donderdag wandelen en dribbelen, 20 minuten (niet gespeeld). Daarna geen training vrijdag tot zondag. Forge hielp: duidelijk, een training per dag. Forge verwarde: Over, en de opwarmsets die meeschuiven met het gewicht.

Week 2 (8 tot 14 december). 45 minuten, 3 sets per oefening. Ronde A: gewichten gelijk. Ronde B: bank 22,5 kg, schouderpers 22,5 kg, squat 32,5 kg, lat pulldown 35 kg set 1 en 30 kg set 2. Een eerste GEMIST-kaart voor de overgeslagen wandeling: "Niet gedaan? Je hebt hier nog niets voor gelogd." Goed en rustig.

Week 3 (15 tot 21 december). 55 minuten, 4 sets op bank en roeien. Ronde B: bank 22,5 kg, schouderpers set 1 22,5 en set 2 en 3 20 kg, squat set 1 32,5 en daarna 30. Gewichten stonden stil of zakten in de latere sets.

Week 4 (22 tot 28 december). 65 minuten. Ronde B: schouderpers 25 kg, squat 35 kg, lat pulldown 40 kg, zijwaartse heffing 8 kg; triceps pushdown en kuitheffing komen erbij als zesde oefening. Geen lichtere week, hoewel de Vandaag-kaart "Week 4 van 4 van je golf" zegt.

Week 5 (29 december tot 4 januari). Weer "Week 1 van 4 van je golf", maar 75 minuten en 7 oefeningen (plank erbij op de beendag). Donderdag verschijnt een Rustige duurloop of Hardlopen "Opbouw" van 40 minuten in plaats van wandelen. Bank 25 kg in ronde B. Het volume is niet teruggezet bij de nieuwe golf.

Week 6 tot 8 (5 tot 25 januari). Hetzelfde patroon: 75 minuten, 7 oefeningen, 4 sets op de eerste oefeningen. Ronde A: gewichten zijn in 8 weken niet veranderd. Op de beendag verschijnt de plank (tijdoefening) zonder gewichtsveld; mijn script kon die niet automatisch afvinken, dus daarna stopte ronde B.

## Antwoorden

Kun je oefeningen toevoegen? Niet tijdens een training. In het menu van de training staat alleen: Pauzeren, Een oefening per scherm, Instellen, Waarom deze training, Training verwijderen. Bij een oefening staat wel Set toevoegen, Opwarmset toevoegen, Alle sets afvinken, Ruilen en Notitie. Nieuwe oefeningen komen alleen via een voorstel met Akkoord (Spieren voor de berg, of het stapvoorstel op een ladderstap), hoogstens 3 per training. Ruilen kan wel: "Doet hetzelfde" (bij bank: Dumbbell Bench Press als aanbeveling, dan toestel en schijven) en "Zelfde spier, anders" (Dips, Push-Up). Een eigen oefening kiezen uit een lijst zag ik niet. Voor een beginner die een toestel wil dat het programma niet noemt is dat een gemis.

Hoe wisselen oefeningen en wanneer? Ruilen is voor één training ("Alleen voor deze training"), de ruil staat als "voor Barbell Bench Press" in de kop. Programma-oefeningen veranderen niet door wat je logt; de planning kiest ze. Nieuwe oefeningen kwamen in mijn 8 weken vanzelf bij (triceps pushdown in week 4, preacher curl en plank in week 5), zonder dat ik een voorstel met Akkoord zag; ik heb die plekken niet los gecontroleerd en kan dus niet zeggen of het een voorstel was.

Hoe lang loopt het schema? De planning was bij start ongeveer 9 weken vooruit (63 trainingen). Een golf is 4 weken en begint dan weer bij "Week 1 van 4". Het schema had in mijn 8 weken geen einde. De Week-tab heeft "Jaaroverzicht, alle weken tot je doel"; ik heb dat scherm niet kunnen lezen.

Waar stel je dat in? Forge-instellingen: Instellingen van Forge (Kracht meerekenen, Eerst ophogen, Opwarmen, Weergave, IJkset, Rusttimer, Bijsturen, Zonder spotter, Afvinken telt als het doel, Je sportschool) en Geavanceerd (Trainingsduur 75 min, Hoogstens per krachttraining, Rekenmodel, Spieren voor de berg). Planning heeft Dagen en tijd, Sporten, Hoeveel per soort, Ambitie en Wijzigingen. Er is geen instelling voor het aantal weken van het schema of voor een lichte week; de trainingsduur is de enige rem.

Hoe zit progressie? Gewicht gaat omhoog als je het bovenste herhalingsgetal haalt en 3+ over invult (dubbele progressie). Sets gaan omhoog per week van de golf (2, 3, 4). Afvinken zonder invullen telt als het doel en zorgt niet voor meer gewicht. Warm-up en werkgewicht lopen mee. De Forge-pagina toont 1RM en Werkgewicht per oefening met het verschil sinds 4 en 8 weken geleden.

## Wat ik niet kon testen

- Rustweek of lichte week: niet gezien in 8 weken, kan ik niet uitsluiten voor langere duur of een andere richting.
- IJkset en de kaart "Hoe goed kent Forge je" met echte voorspellingen: na 4 trainingen stond alles op "nog te weinig gegevens", en ik heb de IJkset-kaart niet in beeld gekregen.
- De plank (tijdoefening) en de zesde en zevende oefeningen met eigen invoer in ronde B (script stopte).
- Jaaroverzicht, Waarom deze training, een gebouwde (productie) versie, echte timing van een rusttimer en trilling, geluid, en een telefoon met echte touch buiten de emulatie.
- Wandelen en dribbelen en de hardlooptrainingen (alleen de komst zichtbaar, niet uitgevoerd).
- Controles: tsc, lint, vitest en build niet gedraaid (geen code veranderd); kaart:vergelijk niet gedraaid.
