# Werkverdeling per taak, met meten

Datum: 2026-11-30
Status: aangenomen

## Besluit

Per soort taak liggen de vorm (coördinator zelf, helper in de chat of losse chat), het model en de poorten vast in de skill `werkverdeling`, met een beslisvolgorde bovenaan. Elke coördinator houdt zich eraan en stelt de tabel bij op de maandagcheck, alleen op grond van het kostenlogboek. Elke regel in dat logboek krijgt tokens en duur uit de melding; "n.b." mag niet meer.

## Reden

De eigenaar vroeg op 30 november om per taak de meest efficiënte aanpak vast te leggen, zodat nieuwe coördinators zich eraan houden en hem verbeteren waar nodig.

De regels bestonden al (zuinige stand, 21 november). Het probleem zat in naleven en meten:

- Het logboek had op 30 november 91 regels met "n.b." of "niet gemeten", vooral de grote bouwers. Juist de duurste posten waren dus niet te vergelijken.
- Op 29 november liepen Warden, Lookout en Pathfinder op opus, terwijl hun rol op sonnet staat (`.claude/agents/*.md`). Een Lookout op opus kostte 50k tot 114k tokens voor werk dat de vaste kit doet.
- Bouwrondes van 1 tot 3 uur op opus voor werk dat geen planner, opslag of historie raakte.
- De coördinator bouwde tussendoor zonder het te benoemen (I-232), buiten het bouwmoment.

## Wat geldt, per soort taak

- Tekst, label, één regel of kleine bug: de coördinator zelf, zonder helper, met de controles en één screenshot.
- Afgebakende UI- of engine-wijziging: één Sherpa (`ontwikkelaar`) in de chat op sonnet, in een eigen worktree; daarna Lookout op sonnet, en Warden op sonnet als de engine geraakt wordt.
- Planner, opslag, migraties of historie: Sherpa op opus, plan eerst langs Warden op opus, in een losse chat alleen bij opslag of migraties.
- Nieuw scherm of nieuwe flow: Pathfinder vooraf op sonnet, verder niet.
- Native code (Android): proefbouw via de Android-workflow op de branch voordat er gesquasht wordt.
- Herstel na review: terug naar dezelfde bouwer als die net klaar is, anders een verse Sherpa met alleen de lijst.
- Tussendoor bouwen alleen wat stuk is of wat de eigenaar nu nodig heeft, en dat altijd benoemen; de rest naar het bouwmoment.
- Squash per afgeronde bouwer; kleine punten bundelen in één squash.
- Geef het model nooit hoger mee dan de rol in `.claude/agents/` zegt, tenzij de regel hierboven het noemt.

## Wat het kost of oplevert

Lagere kosten per functie als helpers op hun eigen model blijven. Wat het echt oplevert is pas te zien als het logboek per regel meet; de eerste maandagcheck (7 december) vergelijkt de week met 29 november.

## Terugdraaien

Een volgende coördinator past de tabel in de skill aan met de reden in de commit, op grond van het logboek. Dit besluit blijft staan als uitgangspunt.
