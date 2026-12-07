# Oordeel te hard met een marge: Rond je grens

Datum: 2026-12-07
Status: aangenomen

## Besluit

Op Je stand (kaart Intensiteit) krijgt het oordeel bij een rustige loop drie uitkomsten: rustig, Rond je grens en te hard (I-328, `src/engine/easyRunVerdict.ts`).

- Te hard: meer dan 55 procent van de loop boven de bovenkant van zone 2 plus de marge, of zwaarte 7 of meer.
- Rond je grens: meer dan 55 procent boven de bovenkant van zone 2 zelf, maar niet boven de marge. Een feit zonder oordeel; het telt op Je stand nooit als te hard.
- Rustig: al het andere. Precies 55 procent is nog rustig, net als eerst.
- De marge is 3 slagen (advies). Instelbaar: 3, 5 of Geen marge.
- Zwaarte 4 of minder, en niet slechter dan normaal, geeft 2 slagen extra.
- Een vlakke hartslag in een loop van een uur of langer geeft 2 slagen extra. Vlak is een drift onder 3 procent (de ruis van de maat), ook een dalende hartslag (negatieve drift). Vanaf 5 procent liep de hartslag op; dan telt het gevoel niet mee. Tussen 3 en 5 procent doet de drift niets.
- De drift komt eerst uit de opgeslagen kilometers (`driftFromKms` op `runDetail`), anders uit het profiel (`driftOf`).
- Zonder profiel telt de gemiddelde hartslag met dezelfde marge.
- Geen marge is het oude oordeel: dan wegen zwaarte en drift ook niet mee.
- De instellingen (`easyJudgeMargin`, `easyJudgeFeel`, `easyJudgeDrift`) zijn optioneel, zonder migratie, en staan in het blad Hartslag onder Lichaam.

## Wat niet verandert

- De grens zelf blijft de bovenkant van zone 2; je horloge stuurt daar op zoals altijd.
- Het oordeel is alleen tekst: het plant niets en verandert de planning niet. Golden scenario's A en C bewegen niet.
- Harder dan rustig en Harder dan gepland op de kaart van je horloge (`activityFit.ts#hardEffort`) houden hun eigen grens van 5 slagen op de gemiddelde hartslag, zonder zwaarte of drift. Een loop kan daar Harder dan rustig heten en op Je stand Rond je grens. Bewust eerst zo gelaten; gelijktrekken is een eigen besluit.
- Zones, drempel en tellen naar hartslag of zwaarte veranderen niet.

## Reden

Een drempel uit een test heeft een onzekerheid van een paar slagen. Een uur net boven zone 2 met zwaarte 3 en zonder drift heette te hard, terwijl het lichaam iets anders zei. De marge van 3 slagen komt uit het onderzoek; de bonussen van 2 slagen en de driftgrenzen zijn een eerste keuze die op echte lopen nagekeken moet worden.

## Alternatieven

- Een marge die groeit sinds de laatste meting (onderzoek, hoofdstuk 4): wacht op I-326, het verloop van je drempel.
- Ook `hardEffort` meteen meenemen: raakt de kaart van je horloge en het koppelen; niet in deze stap.
- De grens verschuiven in plaats van een derde uitkomst: dan verandert wat het horloge en de zones zeggen.

## Bron

`docs/onderzoek/Drempel volgen door de tijd.md`, backlog I-328, review van Warden op 7 december.

## Vervangt

Niets.

## Terugdraaien

Kies Geen marge bij Marge bij te hard: dan is het oordeel het oude. In de code: `easyRunVerdict` terug naar het oude oordeel in `standing.ts#intensityMix`; de instellingen blijven onschadelijk staan.
