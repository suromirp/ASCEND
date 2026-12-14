# Andere soort: zelf een looptraining van soort veranderen

Datum: 2026-12-14
Status: aangenomen

## Besluit

Een open looptraining kan in Week zelf van soort veranderen, op dezelfde dag: de rij Andere soort in het actieblad, onder Andere keuzes direct na Ruilen. Niets botst, dan gaat het meteen met Ongedaan maken in de melding; botst het, dan eerst één droge vraag met Liever niet als hoofdknop en Toch doen als tweede. De rij krijgt jouw slot en bewaart wat hij had in `PlannedSession.kindFrom`, voor Terug naar het plan.

## Reden

De eigenaar kon de zaterdag niet zelf omzetten en vertrouwde het schema daardoor niet (I-451). Wat je zelf verplaatst is van jou, en wat je zelf van soort verandert ook. Zoals Verplaatsen is het een eigen handeling van de gebruiker, dus geen voorstel met Akkoord; wel een melding en één tik terug.

Afspraken:

- Keuzes uit één pure functie, `src/engine/kindChoice.ts#kindChoices`, in twee groepen. Rustig: Rustige duurloop, Herstelloop, Duurloop met versnellingen. Stevig: Tempoloop, Intervallen, Heuvelintervallen, Fartlek, Progressieve duurloop. Eén regel uitleg per rij uit de trainingsgids.
- Alleen op een open looptraining: niet voorbij, geen log, niet overgeslagen, niet samengevoegd of bijgevuld, geen vaste afspraak. Nooit op een testloop, wedstrijd, ijktocht, lange training of kracht.
- Botsingen komen uit de weekcontrole (`weekConcerns`, met `dayRules` erin) en voor een stevige keuze uit `raceWeekGuard`, gelezen vanaf de dag van de training (`src/engine/kindAsks.ts`). Geen eigen toets.
- Het slot laat de ronde, het wedstrijdblok en het weekvoorschrift de rij staan. Een stevige soort die je zelf koos telt in het wedstrijdblok als de stevige training van de week, ook een Fartlek of Progressieve duurloop: er komt geen tweede naast.
- Ruilen en Inhalen nemen slot en `kindFrom` mee.
- Week toont op de tweede regel stil "was tempoloop", in de rang van "verplaatst van", zonder kleur of tweede icoon.
- Dit is planning, geen historie. Een log wordt nooit geraakt; Dit was eigenlijk (achteraf, een laag over het log) blijft in LogDetailSheet. Daarom is dit geen uitzondering op append-only en staat het niet in de lijst van CLAUDE.md.

Opslag: `kindFrom` is optioneel en additief (sjabloon, tijdstip, en wat bij de oude soort hoorde: vaste lengte, merkteken van het wedstrijdblok of het herstel, het slot van ervoor). Het schemanummer blijft. Bij importeren valt een kapotte waarde weg en blijft de rij (`src/storage/migrationsPlanning.ts#migratePlannedKindFrom`); een oudere back-up importeert zoals eerst.

## Alternatieven

- Altijd eerst een blad met Akkoord: trager voor een keuze die van jou is, en anders dan Verplaatsen. Niet gekozen (vraag 2 van het ontwerp, advies).
- De soort via Ruilen met een sjabloon van een andere dag: ruilen verschuift de dag van twee trainingen, niet de soort. Niet gekozen.
- Een eigen botstoets voor Andere soort: twee regels voor hetzelfde. Niet gekozen.

## Bron

`docs/visie/Ontwerp Weg naar een wedstrijd met doeltijd 2026-12-14.md`, deel A en hoofdstuk 6 stap 1. Pathfinder vooraf voor de plek van de rij. Backlog I-451.

## Vervangt

Niets.

## Terugdraaien

Per rij: Terug naar het plan, of Ongedaan maken in de melding. Helemaal: de rij Andere soort weghalen (`canKind` in `src/engine/sessionActions.ts`); rijen met `kindFrom` houden hun slot en soort tot je ze terugzet, en een oudere ASCEND leest het veld niet en laat de rij staan zoals hij is.
