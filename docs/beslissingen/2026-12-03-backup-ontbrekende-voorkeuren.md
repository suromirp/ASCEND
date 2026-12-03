# Back-up terugzetten: een ontbrekende voorkeur wordt het advies

Datum: 2026-12-03
Status: aangenomen

## Besluit

Bij Instellingen = Vervangen (volledig herstellen, ook bij Aangepast) krijgt een voorkeur die in de back-up ontbreekt het advies, niet de waarde van dit toestel. Een voorkeur is een veld dat de Instelbaar-registry verklaart (`engine/settingsDiff.ts#ADVICE_SPECS`, met een verklaring in `engine/settingsDefs/` en een eigen terugzetknop). Uitzondering: `beginnerStart`, `beginnerBuild` en `strengthTraining` blijven ook staan, want ze worden met Akkoord gezet en sturen een lopend plan; stil terugzetten zou een lichte start of krachtstand ongemerkt veranderen. Al het andere blijft staan: ingevoerde of geleerde gegevens (hartslag, kledingcorrectie, het krachtmodel met profielen), antwoorden op voorstellen en de historielijsten.

## Reden

Een oude back-up kent nieuwere voorkeuren nog niet. Met `{...nu, ...back-up}` bleef de huidige waarde staan en was de teruggezette stand niet die van de back-up (I-305). Een lijst met velden die blijven bleef gegevens vergeten, dus de lijst van wat teruggaat komt uit de registry en elk nieuw veld is standaard data.

## Alternatieven

- Elk ontbrekend veld terug op het advies: verloor hartslagwaarden, kledingcorrectie en het krachtmodel met profielen.
- Een handlijst van velden die blijven: vergeet nieuwe gegevensvelden.

## Bron

I-305, Warden ronde 9.

## Vervangt

Vult `2026-11-20-backup-terugzetten.md` aan: "een ontbrekend veld raakt het toestel niet" geldt nog voor lijsten, plekken en routes, niet meer voor een voorkeur bij Vervangen.

## Terugdraaien

Ongedaan maken na de import zet de kopie van voor de import terug. Zonder dat: `settingsAfterFullRestore` weer `{...nu, ...back-up}` laten zijn.
