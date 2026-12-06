# Krachtblok-wizard fase 4: motor en opslag van je niveau, waar de bouw afwijkt of invult

Datum: 2026-12-06
Status: voorgesteld; invulling door de bouwer, nog zonder review; terug te draaien

## Besluit

Fase 4 is gebouwd zonder schermen: de mijlpalen, je niveau, de opslag en de back-up, `focusPlan` met Beginner 8 en 12, en de vragen in de start als motor. Waar het ontwerp openliet of de code iets anders vroeg, geldt dit.

- **Welke oefeningen tellen voor een tilmijlpaal.** Squat: back squat. Deadlift: deadlift en sumo-deadlift. Bankdrukken: bench press. Drukken: overhead press. Roeien: barbell row en dumbbell row, met het gewicht zoals gelogd (per halter). Optrekken: pull-up, chin-up en weighted pull-up; met een band of als hold telt het niet.
- **Wat een krachttraining is.** Een log met minstens één werkset (`isWorkSet` op `effectiveStrengthData`), niet `isStrengthTemplateId`. Zo tellen MacroFactor en eigen trainingen ook mee.
- **Lichaamsgewicht.** De laatste weging op of voor de dag, anders de eerste erna; een trede rekent met hoogstens 113 kg, en onder 50 of boven 113 kg zegt een zin dat de treden daar niet voor gemaakt zijn. Zonder weging telt een tilmijlpaal niet, optrekken wel. Met een onbekend figuur (de terugval) telt geen tilmijlpaal.
- **Eigen vooruitgang.** Het doel is een kwart boven de start, naar boven afgerond op 0,5 kg, en telt pas na de eerste drie trainingen op die oefening. Eigen gewicht en assisted tellen niet. De naam komt uit het log.
- **Eerste blok afgemaakt.** Het vroegste blok met een einddatum op of voor vandaag en een training erin; de rij wijst naar de laatste training in dat blok.
- **Het niveau omhoog.** Tilmijlpalen tellen alleen in de kolom van het figuur van nu. Gevorderd vraagt ook 36 trainingen verspreid over minstens 84 dagen. Volhouden 300 telt bij Per onderdeel per onderdeel.
- **Het voorstel.** Na Liever niet acht weken rust (56 dagen) vanaf de laatste keer gevraagd of de laatste regel met bron voorstel; daarna is een mijlpaal nodig die strikt na de laatste regel en na de laatste Liever niet gehaald is. Bij gevorderd naar ervaren zegt het blad "Je sets per week blijven gelijk."
- **De start.** `startSteps` kent de stappen `strengthExperience` en `figure` alleen met een nieuwe vierde parameter; zonder verandert de start niet. `buildFirstPlan` geeft de niveauregel als apart veld `levelEntry` en niet in `settings`, omdat `settings` als patch op `AppSettings` gaat en dan het hele `strengthModel` zou vervangen. De regel heeft geen `reason`: dat veld draagt bij een voorstel de id van de mijlpaal.
- **Opslag.** De mijlpalen staan onder een eigen sleutel `strengthMilestones` in de meta-opslag, met een seriële schrijfketen zoals `skillGoals`. In de back-up gaan ze mee met de categorie trainingshistorie en worden ze altijd samengevoegd, ook bij Vervangen: het toestel wint, alleen erbij. `levelHistory` en `levelAsked` worden bij herstellen samengevoegd (toestel wint), `levelMode` volgt de back-up. Geen hogere schemaversie: alles is optioneel.
- **Niet aangesloten.** `focusPlan` krijgt de niveaus per groep als invoer, maar geen aanroeper geeft ze al mee: de planning verandert niet (golden A en C). De instelling "Krachttraining ervaring" bestaat als verklaring met waarde, maar staat verborgen achter `PHASE4_SETTINGS_SHOWN` tot het blad Je niveau er is.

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
