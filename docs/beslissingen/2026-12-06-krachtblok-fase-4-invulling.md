# Krachtblok-wizard fase 4: motor en opslag van je niveau, waar de bouw afwijkt of invult

Datum: 2026-12-06
Status: voorgesteld; invulling door de bouwer, hersteld na de eerste en tweede Warden (7 december); terug te draaien

## Besluit

Fase 4 is gebouwd zonder schermen: de mijlpalen, je niveau, de opslag en de back-up, `focusPlan` met Beginner 8 en 12, en de vragen in de start als motor. Waar het ontwerp openliet of de code iets anders vroeg, geldt dit.

- **Welke oefeningen tellen voor een tilmijlpaal.** Squat: back squat. Deadlift: deadlift en sumo-deadlift. Bankdrukken: bench press. Drukken: overhead press. Roeien: alleen barbell row. Dumbbell row telt niet: de treden zijn voor de stang, en een halter per hand zou een trede te makkelijk maken. Optrekken: pull-up, chin-up en weighted pull-up; met een band of als hold telt het niet.
- **Wat een krachttraining is.** Een log met minstens één werkset (`isWorkSet` op `effectiveStrengthData`), niet `isStrengthTemplateId`. Zo tellen MacroFactor en eigen trainingen ook mee. De werkset moet herhalingen hebben (reps boven 0); een log met alleen lege of houdsets telt niet, ook niet voor een onderdeel.
- **Lichaamsgewicht.** De laatste weging op of voor de dag, anders de eerste erna; een trede rekent met hoogstens 113 kg, en onder 50 of boven 113 kg zegt een zin dat de treden daar niet voor gemaakt zijn. Boven 113 kg noemt de tekst van een mijlpaal de trede ("de tweede trede") en niet "keer je gewicht", want die verhouding klopt dan niet. Zonder weging telt een tilmijlpaal niet, optrekken wel. Met een onbekend figuur (de terugval) telt geen tilmijlpaal. Een figuur dat deze versie niet kent blijft in de opslag staan en telt niet.
- **Eigen vooruitgang.** Het doel is een kwart boven de start, naar boven afgerond op 0,5 kg, en telt pas na de eerste drie trainingen op die oefening. Eigen gewicht en assisted tellen niet. De naam komt uit het log.
- **Eerste blok afgemaakt.** Het vroegste blok met een einddatum op of voor vandaag en een training erin; de rij wijst naar de laatste training in dat blok.
- **Het niveau omhoog.** Tilmijlpalen tellen alleen in de kolom van het figuur van nu. Gevorderd vraagt ook 36 trainingen verspreid over minstens 84 dagen. Volhouden 300 telt in beide standen als de rij er is of als de telling van nu 300 of meer is; bij Per onderdeel per onderdeel.
- **Het voorstel.** Na Liever niet acht weken rust (56 dagen) vanaf de laatste keer gevraagd of de laatste regel met bron voorstel; daarna is een aanleiding nodig: een rij die zelf meetelt voor het bereikte niveau (`strengthLevel.ts#rowCountsFor`: een tilrij in de kolom van nu met de trede van dat niveau, eigen vooruitgang bij Gevorderd, volhouden 300 bij Ervaren), gehaald op of na de dag van de laatste regel en de laatste Liever niet, en nog niet in een eerder voorstel (`levelAsked` of de reden van een regel). Dezelfde dag telt dus mee. Een log dat later binnenkomt telt mee voor het bereikte niveau, maar is zelf alleen een aanleiding als zijn datum na die grens ligt; zo komt er geen stil voorstel over iets van maanden terug. Op de dag van je laatste regel beslist het tijdstip: een regel krijgt bij het schrijven `at` en een mijlpaal `recordedAt` (beide optioneel, ISO); een mijlpaal die eerder die dag in de lijst kwam dan je keuze, is geen aanleiding. Een oude regel of rij zonder tijdstip valt terug op de dag zelf. Liever niet bewaart alleen een dag; daar blijft de dag zelf gelden, maar de mijlpalen van dat voorstel tellen nooit opnieuw. De tekst noemt altijd gewicht en herhalingen uit een echte set (E4.12). Besluit van de coördinator (7 december): zolang het niveau niet aan de planning hangt (niet in deze fase), noemt het voorstel alleen dat feit en "Je niveau wordt Gevorderd." (of het onderdeel), met de vraag "Wil je je niveau daarop aanpassen?". Geen setgetal, geen lichte week en geen "Je sets per week blijven gelijk": die beloftes kloppen pas als `focusPlan` het niveau krijgt.
- **De start.** `startSteps` kent de stappen `strengthExperience` en `figure` alleen met een nieuwe vierde parameter; zonder verandert de start niet. `buildFirstPlan` geeft de niveauregel als apart veld `levelEntry` en niet in `settings`, omdat `settings` als patch op `AppSettings` gaat en dan het hele `strengthModel` zou vervangen. De regel heeft geen `reason`: dat veld draagt bij een voorstel de id van de mijlpaal. `buildFirstPlan` schrijft `figure` alleen als het figuur nog de terugval is (`figureSource`); een gekozen figuur blijft staan. `withLevelEntry` slaat een regel over die precies gelijk is aan de laatste van dat onderdeel, zodat een dubbele start geen dubbele regel geeft.
- **Opslag.** De mijlpalen staan onder een eigen sleutel `strengthMilestones` in de meta-opslag, met een seriële schrijfketen zoals `skillGoals`; lezen, samenvoegen en schrijven gebeuren in één readwrite-transactie (`MetaRepo.update`), zodat een import tussendoor niets kwijtmaakt. De rijen worden één keer berekend, buiten de transactie; binnen de transactie wordt alleen gefilterd op ids die er dan al staan (deterministisch). Na Gedaan wacht de afronding hoogstens 1,5 seconde op de mijlpalen (`MILESTONES_AFTER_MS`); daarna gaat ze verder zonder mijlpaalregels en loopt het schrijven op de achtergrond af, en een fout breekt de afronding nooit. Wegingen worden één keer gesorteerd en binair gezocht; de schermen op Forge delen één ronde. Een rij houdt velden die deze versie niet kent. In de back-up gaan ze mee met de categorie trainingshistorie en worden ze altijd samengevoegd, ook bij Vervangen: het toestel wint, alleen erbij. `levelHistory` en `levelAsked` worden bij herstellen samengevoegd (toestel wint), `levelMode` volgt de back-up. Geen hogere schemaversie: alles is optioneel.
- **Je niveau schrijven.** Het blad Je niveau, het voorstel en de start schrijven via `storage/strengthLevelWrite.ts`: in één settings-transactie vers gelezen, en alleen wat erbij kwam in `levelHistory` (achteraan) en `levelAsked` gaat terug; de rest van het krachtmodel blijft zoals het in de opslag staat. De start geeft het krachtmodel niet meer in de patch van het voorstel mee en schrijft het niveau na Akkoord apart (`writeStartLevel`), met `figureSource` uit `resolveFigure`. Na de tijdsgrens van 8 seconden zegt het blad "Nog niet bevestigd. Kijk zo of het staat."; komt het schrijven alsnog klaar, dan gaat het blad dicht, mislukt het alsnog, dan pas "Dat lukte niet".
- **Voor fase 4b.** Het blad Je niveau schrijft altijd zonder `part`: in de stand Per onderdeel kies je daar nog geen niveau per onderdeel.
- **Niet aangesloten.** `focusPlan` krijgt de niveaus per groep als invoer, maar geen aanroeper geeft ze al mee: de planning verandert niet (golden A en C). De instelling "Krachttraining ervaring" bestaat als verklaring met waarde, en is met de schermen zichtbaar (`PHASE4_SETTINGS_SHOWN`); staat die vlag uit, dan zegt zoeken "Komt met een volgende versie van Forge". De start schrijft het niveau via de schermen (`startPlanSettings.ts`), niet via de motor; `recordStrengthMilestones` en `levelProposal` worden alleen door de schermen aangeroepen (`strengthMilestonesRun.ts`, `levelSheet.ts`). E4.19 geeft hoogstens één onderdeel per voorstel.

## Reden

Zo ligt de rekenkern er met tests per eis, verandert er niets aan de planning of de historie, en belooft geen scherm iets dat nog niet bestaat.

## Alternatieven

Het niveau via `settings.strengthModel` uit `buildFirstPlan` laten komen: dat zou bij de start de rest van het krachtmodel overschrijven. Mijlpalen in de instellingen bewaren: die lijst groeit en hoort bij de historie, niet bij een keuze.

## Bron

Het ontwerp `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md`, hoofdstuk 4 en de eisen E4.1 tot E4.21; het besluit `2026-12-05-krachtblok-wizard.md`.

## Vervangt

Niets.

## Terugdraaien

De nieuwe bestanden weghalen en de optionele velden niet meer lezen; oude en nieuwe back-ups blijven importeerbaar, want alles is optioneel.
