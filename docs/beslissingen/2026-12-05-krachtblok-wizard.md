# Krachtblok-wizard: doelen, nadruk, niveau en herstart

Datum: 2026-12-05
Status: aangenomen

## Besluit

Het Krachtblok krijgt een eigen pagina `/forge/krachtblok/:stap` met vijf schermen (doel, trainingen, tijd en lengte, nadruk, overzicht). Het ontwerp staat in `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md` en wordt in de fases 1 tot 8 daarvan gebouwd. Wat vastligt:

- Vier doelen: Spiermassa, Maximale kracht, Sterk voor de berg, Algemene fitheid. De opgeslagen waarden van de eerste drie veranderen niet.
- Sterk voor de berg krijgt nieuwe waarden met de romp als doelspier: benen 8, bil 4, kuit 6, romp 2, rug, borst en schouders 6, armen 4.
- Nadruk met plekken en drie niveaus per spiergroep (Meer, Normaal, Onderhouden), geen punten.
- Alleen het aantal trainingen, geen weekdagen. De app stelt de trainingen samen ("Je trainingen"). Herhalingen volgen het doel, als instelling. Bloklengte 4, 6 of 8 weken, advies 8.
- Het niveau komt uit een vraag bij de start en groeit mee met eigen vooruitgang, alleen via een voorstel met Akkoord. Standaard één niveau; per onderdeel (Bovenlichaam, Benen en bil) als stand, motor in fase 4, schermen in fase 4b.
- Mijlpaaltreden voor man of vrouw via de bestaande instelling Figuur. Toestellen tellen niet mee voor de tilmijlpalen.
- Geen lager niveau na een pauze, wel "Rustig terug beginnen" als voorstel na 28 dagen zonder training.
- De lichte week komt eerst alleen aan het blokeinde (maximaal 8 weken, stap 4 van I-309), met lopen als apart voorstel. Signalen komen later, na naspelen met echte logs.
- Loopdagen (minder plek bij drie of meer loopdagen): standaard nee, wel als instelling.

## Reden

De eigenaar vond doel en focus onduidelijk, trainingssoort en dagen los instellen onlogisch en Doel en Focus zonder gevolg bij Vast. Eén stap voor stap flow die ook bij Vast werkt lost dat op.

## Alternatieven

Punten per spier (te vals nauwkeurig, niemand weet wat 7 punten zijn). Weekdagen kiezen (de eigenaar wilde alleen een aantal). Een lager niveau na een pauze (ontmoedigt, en de historie blijft toch staan).

## Bron

Antwoorden van de eigenaar op 4 en 5 december 2026, en de Scout-verslagen die privé blijven.

## Vervangt

Niets. Vult `2026-12-03-krachtblok-een-plek.md` en `2026-12-04-krachtblok-feitregel.md` aan.

## Terugdraaien

Elke fase is een eigen commit op `claude/krachtblok-wizard`; de pagina staat los van het huidige blad. Geen opgeslagen vorm verandert voor fase 1 (daar komt een migratiestap bij, met oude back-ups importeerbaar).
