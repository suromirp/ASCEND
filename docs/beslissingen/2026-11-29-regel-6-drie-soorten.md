# Regel 6: rond de missie drie soorten, elk één vorm

Datum: 2026-11-29
Status: voorgesteld

## Besluit

Alles rond de missie op Vandaag is een beslissing, een melding of een tip. Beslissing: kaart met één regel wat verandert, omlijnd Akkoord of Bekijken, Liever niet als tekstknop, boven de missie. Melding: één rij zonder knoppen met een pijltje naar een blad met Begrepen, amber stip bij let op, boven de missie als het over vandaag gaat, anders onder Je dag. Tip: tekst zonder kaart, één of twee regels, altijd onder de missie. Nooit meer dan twee boven de missie. Een vraag is een rij in Je dag. Spoor 10, regel 6; de plek en de knoppen zijn al gedaan in `2026-11-12-missiekaart.md`, dit doet de vorm.

Wat verandert:
- Back-up (`src/components/ExportReminderBanner.tsx`) wordt een melding: één rij met pijltje, het blad erachter heeft Back-up maken en Niet nu.
- De coachregel (`src/components/CoachCard.tsx`) en het citaat worden een tip zonder kaart, onder de missie en Je dag.
- `src/components/WeatherWarningCard.tsx`: melding als rij met amber stip; de regels staan in het blad.
- Advies, planning (de kaart met "nog 2" en Bekijk): blijft een beslissing.
- `engine/todayCards.ts#placeTodayCards` krijgt per kaart een soort (`'beslissing' | 'melding' | 'tip'`); de rangorde `TODAY_CARD_RANK` en besluit `2026-11-01-vandaag-volgorde.md` blijven, de soort legt er alleen vorm en plek overheen.

Woorden op Vandaag, voor en na:
- Back-up. Voor: kop "BACK-UP", "Tijd voor je back-up.", "Je hebt nog geen back-up. Je 13 trainingen staan alleen op deze telefoon.", knoppen Niet nu en Back-up maken. Na, op de rij: "Back-up" links, "13 trainingen alleen hier" rechts, pijltje. In het blad: "Je hebt nog geen back-up." met Back-up maken en Niet nu; de rest achter de i.
- Coachregel. Voor: kaart met kop per soort en de regel. Na: de regel alleen, gedempt, met hoogstens Meer als gedempte tekstknop.
- Weer. Voor: kaart met "LET OP" en de regels. Na: rij met stip "Weer" en de eerste regel, bijvoorbeeld "Gladheid na 18:00", pijltje.

Tests:
- `src/engine/todayCards.test.ts`: elke kaart heeft een soort; een tip staat nooit boven de missie; hoogstens twee boven de missie; beslissing voor melding.
- De invariant "Hoogstens het afgesproken aantal kaarten boven de missie" blijft; een nieuwe invariant: een melding op Vandaag heeft geen knop op het scherm.
- `src/pages/todayOneMint.scan.test.ts` blijft groen; `npm run kaart:vergelijk` met elk verschil verklaard; Lookout: de missie en de knop boven de vouw op 360 bij 640.

Wat nooit mag: een tip boven de missie; een melding met knoppen op Vandaag; een voorstel dat zonder Akkoord iets verandert; de rangorde of `arrangeToday` stil omgooien; de back-upherinnering wegstoppen achter Nog.

## Reden

Kaarten rond de missie hadden elk hun eigen vorm; de missie zakte onder de vouw. De soort zegt in één blik of je iets moet beslissen, weten of mag lezen.

## Alternatieven

De back-up als kaart houden: is een melding, geen beslissing. De tip in Je dag: Je dag is voor taken.

## Bron

`docs/visie/Ontwerp trainingsscherm minimaal.md` (regel 6, spoor 10), besluit `2026-11-12-missiekaart.md`, `docs/app-kaart/vandaag.md`, Pathfinder vooraf op 29 november.

## Vervangt

Niets; vult `2026-11-12-missiekaart.md` aan.

## Terugdraaien

De soort uit `placeTodayCards` halen en de drie onderdelen terugzetten. Planning, logs en instellingen veranderen niet.
