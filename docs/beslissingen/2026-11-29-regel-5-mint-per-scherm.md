# Regel 5: mint alleen voor de hoofdactie, op elk scherm

Datum: 2026-11-29
Status: voorgesteld

## Besluit

Op elk scherm en in elk blad is er hoogstens één gevulde mint knop (`PrimaryButton`). Mint blijft voor voortgang die af is (vinkje, ring, meter). Geen mint woord in een zin. Een gekozen keuze is stil (`Chip tone="quiet"`) als er al een mint knop staat. Spoor 10, regel 5. Vandaag is al gedaan in `2026-11-12-missiekaart.md`; dit trekt het door naar de rest.

Wat verandert:
- De bewaking per laag in plaats van per bestand: een scan naar het model van `src/pages/todayOneMint.scan.test.ts` voor Week, Stand, Ascend, Logboek en de Briefing. Een wizard of blad met stappen (`StrengthProgramWizard`, `ImportWizard`, `SessionActionSheet`) telt per stap.
- Mint woorden in een zin worden gewone inkt, halfvet: `src/components/WatchActivityCard.tsx` (de naam van de training in "Hoort bij ... gepland voor ...").
- De mint punt als scheiding in `TrainingGuideSheet.tsx` en `MilestoneDetailSheet.tsx` wordt gedempt.
- Na te lopen door de bouwer, met de tekstkaart: `Forge.tsx`, `AlleenOnderweg.tsx` en `PermissionWelcome.tsx` (twee keer `PrimaryButton` in een bestand; waarschijnlijk per stand), en `TrainingBriefing.tsx` (twee; de onderbalk heeft er één).

Woorden per scherm, voor en na. De woorden blijven gelijk.
- Vandaag, activiteit van je horloge. Voor: "Hoort bij Lange duurloop, gepland voor zondag." met de naam in mint. Na: dezelfde zin, de naam halfvet in gewone inkt.
- Elk ander scherm: geen tekstverschil; de tekstkaart houdt `[gevulde mint knoppen: n]` weg.

Tests:
- De invariant "Hoogstens één gevulde mint knop per scherm" in `scripts/app-kaart/invarianten.mjs` blijft, op alle schermen van de kaart.
- Nieuwe scan `src/components/oneMintPerLayer.scan.test.ts`: per pagina in `src/pages/` en per blad een reden voor elke tweede `PrimaryButton` (andere stand, andere stap, of stil).
- Scan: geen `var(--color-action)` op een `span` midden in een `p` met tekst.

Wat nooit mag: een tweede gevulde knop "omdat beide belangrijk zijn"; een gekleurd woord voor nadruk (dat is halfvet); ijsblauw als woordkleur (status is een pil of een stip); de tabkleur op Vandaag als reden voor een mint woord.

## Reden

Het eerste scherm had tot zes keer mint. Eén mint per scherm is de harde regel uit CLAUDE.md; dit maakt hem toetsbaar buiten Vandaag.

## Alternatieven

Per bestand tellen: een wizard met vijf stappen faalt dan zonder reden. Alleen de tekstkaart: ziet geen bladen die geen stand openen.

## Bron

`docs/visie/Ontwerp trainingsscherm minimaal.md` (regel 5, spoor 10), besluit `2026-11-12-missiekaart.md`, Pathfinder vooraf op 29 november.

## Vervangt

Niets. Scherpt "een gekozen keuze is ook mint" in `ontwerp-en-tokens.md` aan zonder het om te draaien.

## Terugdraaien

Per bestand de kleur terug; de scans verwijderen. Geen gegevens geraakt.
