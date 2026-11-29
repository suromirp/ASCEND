# Regel 2: één koptype, de Eyebrow streng

Datum: 2026-11-29
Status: voorgesteld

## Besluit

Drie lagen tekst die iets aankondigen: de paginatitel (Marcellus 28, één per scherm), de naam (Marcellus 20, hoogstens één per kaart of blad) en het kopje (`Eyebrow`, in hoofdletters, het enige koptype boven een groep). De Eyebrow blijft in hoofdletters (besluit `2026-11-12-trainingsscherm-en-ontwerpregels.md`, vraag 4) en wordt streng. Spoor 10, regel 2. De regel "knoppen in zinsletters" uit CLAUDE.md gaat over knoppen, niet over kopjes, en botst dus niet.

Streng betekent:
- Een Eyebrow staat alleen boven een groep, nooit in een rij en nooit als label van één waarde. In een rij is het vaste woord links gedempte gewone tekst.
- Hoogstens drie kopjes in beeld zonder scrollen; een groep die zichzelf uitlegt krijgt er geen.
- Op een tab in de tabkleur. Buiten de tabs (Briefing, blad) is alleen het kopje in de kop gekleurd; de andere zijn gedempt.
- Vet is nooit een kop. Een kopje is nooit amber (zie regel 4).

Wat verandert, per tab. Waar een ontwerp per scherm al besloten is, gaat dat voor en volgt deze regel eruit:
- Stand: `src/components/stand/RunTrendsCard.tsx` heeft een Eyebrow per rij (`r.title`); dat wordt gedempt gewoon woord links. De rest volgt `docs/visie/Ontwerp Stand minimaal.md`.
- Week: `WeekLoadCards` (Rustweek, Deze week nog een keer, Een stap achter) en `WeekRidge` (Belasting per dag) volgen `docs/visie/Ontwerp Week minimaal.md`; nooit meer dan drie tegelijk.
- Ascend en Logboek: volgen `2026-11-29-ascend-en-logboek-minimaal.md`.
- Buiten de tabs: `TrainingBriefing.tsx` (5 kopjes), `RunDetailScreen` (8), `StrengthProgramWizard` (4): alleen het kopje in de kop in kleur, de rest `tone="var(--color-ink-dim)"`, en per stand hoogstens drie in beeld.

Woorden per scherm, voor en na. De woorden van een kopje blijven; wat geen groep aankondigt verliest zijn hoofdletters.
- Stand, trends van je loop. Voor: per rij "TEMPO BIJ ZONE 2" in tabkleur. Na: "Tempo bij zone 2" gedempt, links in de rij.
- Run in detail. Voor: acht kopjes onder elkaar in mint. Na: het kopje in de kop in mint, de andere gedempt; welke vervallen (een groep die zichzelf uitlegt) kiest de bouwer met Lookout, hoogstens drie in beeld.

Tests:
- Scan `src/components/eyebrowStrict.scan.test.ts`: geen `<Eyebrow` binnen een `.map(` die rijen tekent; geen `tone` met `--color-warning`.
- Tekstkaart: een invariant telt de hoofdletterregels per scherm boven de vouw (hoogstens drie op 360 bij 640); Lookout meet de vouw.

Wat nooit mag: kopjes in zinsletters als bijwerking; een vette regel als vierde koptype; een tweede gekleurd kopje buiten de tabs.

## Reden

Er waren drie koptypen en kopjes als labels in rijen; dat maakte schermen onrustig. De Eyebrow draagt de tabkleur; minder kopjes, niet andere letters.

## Alternatieven

Kopjes in zinsletters (Pathfinder op 12 november): verliest de tabkleur en wordt vanzelf weer vet.

## Bron

`docs/visie/Ontwerp trainingsscherm minimaal.md` (regel 2, spoor 10), besluit `2026-11-12-trainingsscherm-en-ontwerpregels.md`, `docs/onderhoud/2026-11-12-pathfinder-totaalplaatje-ui.md`, Pathfinder vooraf op 29 november.

## Vervangt

Niets.

## Terugdraaien

Per scherm de `tone` en de Eyebrow terugzetten. Alleen weergave.
