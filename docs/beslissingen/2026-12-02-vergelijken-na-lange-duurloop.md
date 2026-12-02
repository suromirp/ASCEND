# Vergelijken na een lange duurloop

Datum: 2026-12-02
Status: aangenomen

## Besluit

De regel dat elke loop van meer dan 60 minuten in de twee dagen ervoor de vergelijking uitzet, vervalt. Wat blijft: een zware beendag, een dag met 300 meter of meer bergaf, een beenindex boven de grens "fris" en recente pijn in de benen. Zet een van die poorten de vergelijking uit, dan noemt de zin de echte oorzaak.

## Reden

Na een rustige duurloop stond "Niet te vergelijken met je laatste lopen: je benen waren niet uitgerust", terwijl dezelfde kaart zei dat de benen fris waren (beenindex 2,6). De onderbouwing van de 60 minuten (Bontemps 2020: na bergaf lopen kost hetzelfde tempo tot drie dagen later 4 tot 7 procent meer zuurstof) gaat alleen over bergaf lopen. Een lange vlakke duurloop is daarmee geen reden; wat zij met de benen doet, vangt de beenindex.

## Alternatieven

De grens verhogen (bijvoorbeeld naar 90 minuten): nog steeds zonder bron. De regel houden en alleen de zin veranderen: laat de vergelijking onnodig dichtgaan.

## Bron

I-267 (de eigenaar), `docs/onderzoek/Loopgegevens en vooruitgang.md`, `src/engine/runComparison.ts`.

## Vervangt

Niets als besluit; het deel van de beenregel in `runComparison.ts` dat "een loop van meer dan 60 minuten" telde als zware benen.

## Terugdraaien

In `hardLegsCause` de regel terugzetten die een hardloop langer dan 60 minuten als reden telde.
