# Forge toont wat het blad telt en het geleerde verlies per set, alleen lezen

Datum: 2026-12-13
Status: aangenomen

## Besluit

Het blok en het blad Hoe goed kent Forge je noemen welke oefening(en) meetellen, wat de drempel is en waarom voorspelling en bijsturen een ander aantal sets tellen. Met Leren per oefening toont het blad per oefening met genoeg sets het geleerde verlies per set naast de standaard van 3 procent, alleen lezen. De uitleg van Sets per training zegt dat de waarde ook uit rusttijd en trainingsduur volgt.

## Reden

De kopregels ("6 van de 7 sets raak") lazen als een oordeel over alle krachttraining, terwijl alleen oefeningen met minstens 6 sets in vier weken meetellen. Het getal dat Forge per oefening leert (`learnFatigue`) bepaalde het voorschrift maar was nergens te zien. Sets per training overlapt in tempo met rusttijd en trainingsduur; één zin voorkomt dat je aan beide draait zonder het te weten.

## Alternatieven

Een geleerde standaard voor Sets per training, afgeleid uit rusttijd en trainingsduur. Niet gebouwd: het verandert de planning van de gebruiker en is een keuze van de eigenaar. Eerst zijn antwoord.

## Bron

Meldingen van de eigenaar van 10 december (I-376, I-378).

## Vervangt

Niets.

## Terugdraaien

De regels staan in `forgeCalibration.ts#scopeLines` en `#fatigueLine` en in `ForgeKnowsYou.tsx`; weghalen verandert niets aan een plan of log. De uitlegzin staat in `settingsDefs/uitleg/forge.ts`.
