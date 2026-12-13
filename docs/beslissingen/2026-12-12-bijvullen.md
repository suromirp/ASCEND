# Bijvullen: gemiste sets later in dezelfde week

Datum: 2026-12-12
Status: aangenomen

## Besluit

Een gemiste krachttraining kan sets achterlaten die Forge, als voorstel met Akkoord, bijvult in één latere krachttraining van dezelfde week (I-387). Het rekent in `src/engine/forgeShortfall.ts`, schrijft met de bestaande weg van I-382 (`forgeAdd` soort `topup` op de ontvangende rij, `action: 'keep'`, met slot en Ongedaan maken) en raakt geen log.

Regels, in deze volgorde, elk deterministisch:

1. Alleen gemist, niet afgekapt (besluit `2026-12-12-samenvoegen-basis.md`, vraag 4). Een rij die je zelf oversloeg of die samengevoegd is, telt niet. Dezelfde toets als Inhalen in het blad (`catchUpEligibility`).
2. Niet bij het krachtdoel Kracht: daar telt de frequentie, niet extra sets (onderzoek hoofdstuk 5).
3. Verlies per spier is wat Forge op die dag getoond zou hebben (`forgeShown`, tijdsgrens inbegrepen). Tekort is het kleinste van verlies en weekdoel min week (gedaan plus gepland plus de ontvangende training zelf, via `weekSoFarFor` en `weekAimTargets`). Halve sets van andere oefeningen tellen dus al mee.
4. Terug: het deel onder de kern (4 sets, of het weekdoel als dat lager is) helemaal, het deel erboven voor de helft, naar beneden afgerond. Alleen een spier met minstens één hele set terug doet mee.
5. Geen spier die op de dag ervoor, de dag erna of in een andere training op dezelfde dag al minstens één harde set krijgt (gedaan of gepland): ongeveer 48 uur herstel, op dagen gerekend zoals de planner.
6. Beensets: de beenregel rond een harde loop of tocht de dag erna (`leavesNextHardFresh`) en niet in de afbouw voor een race.
7. De ontvangende training: een open gymkrachttraining van dezelfde week, vandaag of later, zonder log, zonder lopend concept en zonder eerdere toevoeging. Hoogstens 20 procent extra sets, naar beneden afgerond (23 sets geeft hoogstens 4 erbij), per spier nooit boven 10 in die training, en alles moet blijven staan na de tijdsgrens van Forge (`forgeShown`); anders minder sets of geen voorstel. Zonder tijdsgrens geldt alleen de grens in procent, geen terugval van 90 minuten zoals bij samenvoegen: bijvullen voegt hoogstens een vijfde toe en de training was al zonder grens. De tekst noemt de tijdsgrens alleen als er een is.
8. De sets kiest `muscleBudget.ts#fillByBudget` (eerst een set erbij op een oefening die geen kern is, anders twee sets isolatie). Een uitkomst die elders sets weghaalt wordt nooit voorgesteld.
9. Van de mogelijke trainingen: de rij die de meeste sets terugkrijgt, bij gelijk de vroegste.

Het voorstel vervalt vanzelf als de gemiste training alsnog een log krijgt of samengevoegd wordt; dan toont Forge de gewone lijst. Een gemiste training die bijgevuld is, wordt niet ook nog samengevoegd of ingehaald (`catchUpEligibility` met `pause.toppedUp`, reden `topup`; ook de weg via een voorstel en het inhaaladvies): anders telt hij dubbel. Dat geldt ook voor de instap na een pauze (`reentryCatchUp`), en het inhaaladvies op Vandaag noemt zo'n training niet als gemist. Vervalt het bijvullen (ontvanger overgeslagen, of voorbij zonder log), dan mogen inhalen, samenvoegen en opnieuw bijvullen weer. Is de gemiste training ingehaald, of zet je hem zelf naar vandaag of later, dan vervalt het bijvullen, ook als de ontvanger later terugkomt met Toch doen. Die regel staat op één plek: `engine/sessionMerge.ts#topUpLapsedFor`. Zet je de gemiste training na Akkoord zelf op Overslaan, dan blijft het bijvullen staan: overslaan zegt dat de training niet komt, en juist daarvoor zijn de sets bijgevuld.

Plaats (besluit samenvoegen-basis, Plaats in de app, punt 4): geen kaart op Vandaag. De rij Bijvullen staat in het blad van de gemiste training in Week, naast Samenvoegen, en opent het voorstel in het bestaande blad met Akkoord en Liever niet. Na Akkoord krijgt de ontvangende rij in Week een korte regel.

Instelbaar (Planning, Training die niet doorging): Gemiste sets bijvullen aan (advies) of uit; Hoogstens erbij 10, 20 (advies) of 30 procent; Boven je kern niets, de helft (advies) of alles. De 48 uur en de grens van 10 per spier per training zijn geen instelling: dat zijn bestaande regels.

## Reden

- Voor spiergroei telt het weekvolume; de eerste sets onder de kern leveren het meest op, daarboven minder (onderzoek `Setrendement en volumeprofiel 2026-12-11.md`, hoofdstuk 5).
- Hergebruik: `forgeAdd` en de schrijfweg bestaan sinds I-382, `fillByBudget` deed dit al in de schaduwregel. Geen nieuwe opslagvorm, dus geen migratiestap.
- Alleen verlies van deze week mag terug; anders wordt een blok dat structureel onder zijn doel zit elke week bijgevuld.

## Alternatieven

- Een kaart op Vandaag: te veel naast koppelen, inhalen en samenvoegen. Niet gekozen.
- Bijvullen tijdens de training in Forge: verandert de training stil. Niet gekozen.
- Over de weekgrens: geen onderzoek, en het maakt de volgende week zwaarder dan gepland. Niet gekozen.
- Uren rekenen voor de 48 uur: de planner kent dagen. Niet gekozen.

## Bron

Backlog I-387, onderzoek hoofdstuk 5, ontwerp `docs/onderzoek/Ontwerp samenvoegen en bijvullen 2026-12-12.md` (hoofdstuk 3 en 6), besluit `2026-12-12-samenvoegen-basis.md`.

## Vervangt

Niets.

## Terugdraaien

De instelling uit zet het voorstel stil. Ongedaan maken zet de ontvangende rij terug zolang hij niet gelogd is. In de code: de rij in het blad en `forgeShortfall.ts` weghalen; een `forgeAdd` soort topup op een rij doet dan niets meer en blijft importeerbaar.
