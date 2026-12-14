# Rustdag uit het eigen gedrag: wat er gebouwd is

Datum: 2026-12-14
Status: aangenomen

## Besluit

De bouw van I-434 volgt het ontwerp `docs/visie/Ontwerp Planning wens bodem en rustdag 2026-12-14.md` en het besluit `2026-12-14-rustdag-uit-eigen-gedrag.md` en kiest hier waar het ontwerp openliet:

1. Een teruggezette rij krijgt geen slot, ook niet bij Akkoord op dit advies. De rijen van het rustdagvoorstel hebben `restore: true`, en `engine/proposalEngine.ts` zet een rij met `restore` niet op slot. De vaste plek van de verplaatste training is de dag in het weekpatroon (`slotDays`, `appliedRestDay`), een patroonslot. Een slot van jou blijft staan, en staat er zo een op de nieuwe rustdag, dan komt het advies niet.
2. Acht weken terug, minstens zes tellende weken, drie keer getraind op de rustdag van nu, en de nieuwe dag vrij in driekwart van de tellende weken: de constanten `RHYTHM_*` in `engine/restDayAdvice.ts`.
3. De maandag beschermt het weekend, tenzij hij vaak getraind is; dan de vrijdag. Zonder weekendblok (instelling Weekendblok uit) komt er geen advies.
4. Het advies gaat altijd door het rustdagvoorstel. Het komt niet als het voorstel een training laat vervallen, als er na het voorstel binnen twee weken nog een training op de nieuwe rustdag staat (een slot van jou, een test, een tocht), of als de weekcontrole er een regel vaker door vindt dan nu.
5. Het id is `rustdag-ritme:<dag>:<blok van acht weken>`: een Liever niet houdt het ongeveer acht weken weg zonder iets extra op te slaan.
6. Instelling Rustdag voorstellen uit je ritme, Aan als advies. Een vraag bij Rustdag schuift mee (`restDayFollows`) slaat zijn antwoord niet op, dus het advies kan daar niet op wachten; het zwijgt alleen op zijn eigen Liever niet.

## Reden

De Pathfinder-toets (`.claude/coordinator/samenhang-ontwerpen-14dec.md`) noemde de standaarden onder 2 tot 4. Het conflict tussen "Akkoord zet rijen op slot" en "een teruggezette rij krijgt geen slot" (`docs/werkbriefjes/planning.md`) is beslist op de regel in de code: `restore` laat de rij los, en alleen zo kan een latere planningsronde de training verzetten voor een test of tocht.

## Alternatieven

- Een slot van jou voor de verplaatste training: niet gekozen, het maakt hem onverzetbaar.
- Het antwoord van Rustdag schuift mee opslaan om hier op te wachten: een wijziging aan een ander voorstel, buiten I-434.

## Bron

`docs/beslissingen/2026-12-14-rustdag-uit-eigen-gedrag.md`, `docs/beslissingen/2026-12-14-afspraken-ontwerpen-ronde-1.md`, `docs/beslissingen/2026-10-22-rustdag-als-voorstel.md`, `docs/werkbriefjes/planning.md`.

## Vervangt

Niets.

## Terugdraaien

De instelling Rustdag voorstellen uit je ritme op Uit. Een aangenomen voorstel gaat met Ongedaan maken terug.
