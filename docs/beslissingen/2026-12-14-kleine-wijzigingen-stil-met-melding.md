# Kleine verschuivingen in je eigen planning gaan zelf, met melding en één tik terug

Datum: 2026-12-14
Status: voorgesteld (de eigenaar beslist; geldt pas als het gebouwd is)

## Besluit

Een kleine verschuiving mag zonder Akkoord, met één regel achteraf en Ongedaan maken, als alles hieronder waar is: elke geraakte rij is van het systeem (geen slot, status planned, geen log); niets van vandaag; binnen dezelfde ISO-week en sport; geen training erbij of eraf; één uitkomst; niet eerder met Liever niet afgewezen voor die training; de regel staat op de lijst; hoogstens drie per dag; dezelfde training hoogstens één keer per week (de tweede keer is een voorstel). Verplaatsen of een klein aantal sets erbij (grens 3 per training, 6 per week; gok, te kalibreren). Nooit: een doel, een test, een wedstrijd, wat jij vastzette of verplaatste, historie, veiligheid, een instelling.

De eerste lijst: Sets bijvullen (`MISSED-TOPUP`) en verschuiven na een zware dag of dezelfde spieren achter elkaar (`HARD-THEN-SPACE`, `SAME-MUSCLE-SPACING`). Een regel erbij is een eigen besluit.

De weg is dezelfde als bij Akkoord (`commitPlanChange`, snapshot, `undoGuard`). Er komt geen nieuwe instelling: de bestaande instelling Wijzigingen (`changeApplyMode`) geldt voortaan ook voor de adviezen, via een niveau `shift` in `engine/changeImpact.ts`. Vraag eerst vraagt, Deels zelf (standaard) en Alles zelf doen het zelf. De eigen schakelaar van een voorstel wint.

CLAUDE.md krijgt na Akkoord van de eigenaar een tweede uitzondering naast drempel en max: "Een kleine verschuiving van wat het systeem zelf plande gaat zelf, met melding en één tik terug (`2026-12-14-kleine-wijzigingen-stil-met-melding.md`)."

## Reden

I-432: vrijwel alles krijgt Akkoord. De code laat het systeem zijn eigen planning al zelf rechtzetten (weekcontrole), en de eigenaar gaf al uitzonderingen voor Forge zwaarder (12 december) en drempel en max (13 december). De instelling Wijzigingen werkt alleen voor de planningsronde en de weekprescriptie, niet voor adviezen; dit sluit dat gat. De fout van 23 oktober (284 trainingen stil weg) wordt afgedekt door de poort: alleen systeemrijen, nooit vastgezet, snapshot, alles of niets, spoor in het wijzigingslog.

## Alternatieven

- Alles blijft Akkoord: veilig, de eigenaar tikt op stempels.
- Alles stil: afgewezen, doel, test en jouw keuzes blijven van jou.
- Een nieuwe instelling Kleine wijzigingen: afgewezen, I-411 wil er minder.
- Weerruil op de eerste lijst: afgewezen, een weerbericht over drie dagen flapt; pas na bewijs.

## Bron

I-432; `docs/visie/Ontwerp Wizard en voorstellen 2026-12-14.md`; `2026-12-13-drempel-en-max-stellen-zich-bij.md`; `2026-12-12-forge-zet-zwaarder-zelf.md`; `2026-10-23-planning-nooit-stil.md`; `2026-10-23-wijzigingen-doet-wat-het-zegt.md`; `docs/onderzoek/Drempel volgen door de tijd.md` (zwak bewijs: Stryd, Coros, TrainingPeaks stil, Garmin per keer).

## Vervangt

Niets geheel. Haalt deels in: de grens "deze en volgende week vraagt altijd eerst" in `2026-10-23-wijzigingen-doet-wat-het-zegt.md` (alleen voor shift), en "nooit stil" in `2026-12-12-bijvullen.md` (alleen Sets bijvullen). Samenvoegen (`2026-12-12-samenvoegen-basis.md`) blijft Akkoord. `2026-10-23-planning-nooit-stil.md` blijft gelden voor alles wat geen shift is.

## Terugdraaien

Wijzigingen op Vraag eerst, of `shift` in `classifyChangeImpact` altijd laten vragen.
