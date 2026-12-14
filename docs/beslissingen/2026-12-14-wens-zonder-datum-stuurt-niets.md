# Een wens zonder datum stuurt de planning niet

Datum: 2026-12-14
Status: voorgesteld

## Besluit

Een doel zonder datum (een wens: status gepauzeerd, geen doeldatum, soort niet Fit blijven of Sterker worden) stuurt de planning niet. De planning leest alleen doelen met een datum en de richtingsdoelen. Een lijst met alleen wensen telt als zonder doel: de richting geldt en een plan dat nog niet in golven loopt blijft staan tot Akkoord. Pas met een datum telt het plan terug, via het bestaande voorstel. Instelling Doel zonder datum, met Wacht op een datum als advies en Stuurt je plan al als het oude gedrag.

## Reden

Nu zet een tocht zonder datum de zondag op Bergtocht en de zaterdag op Wandeldag, en houdt het de oude vaste blokken (Basisfase tot Expeditieklaar) staan (`mountainMuscles.ts#plansHikes`, `direction.ts#activeDirection`, `programLayout.ts#layoutPhases`). Dat is een plan naar een doel dat geen dag heeft. De besluiten van 31 oktober zeggen: een doel met een datum gaat altijd voor, en zonder doel komt er geen bergtocht of wandeldag. De wens past in geen van beide. Eén definitie op één plek voorkomt dat een volgende regel het weer anders leest.

## Alternatieven

- Alleen `plansHikes` aanpassen. Niet gekozen: `activeDirection` en `layoutPhases` houden dan de oude blokken en de kaart Je week blijft weg.
- Het oude gedrag laten en alleen de tekst verduidelijken. Niet gekozen: het plan zegt dan iets wat het doel niet kan waarmaken.
- Een wens helemaal uit de lijst halen. Niet gekozen: de eigenaar wil hem zien en later een datum geven.

## Bron

Het verzoek van de eigenaar (I-427), `docs/visie/Ontwerp Planning wens bodem en rustdag 2026-12-14.md`, `docs/beslissingen/2026-10-31-richting-en-weekbudget.md`, `docs/visie/Zonder doel.md`.

## Vervangt

Niets. Het spreekt op één punt de opmerking in `plansHikes` en `activeDirection` tegen dat het hoofddoel ook zonder datum beslist (I-244, `2026-12-01-loopdoel-geen-bergtocht.md`). Dat besluit wordt hier niet herschreven; zijn regel voor het hoofddoel zonder datum vervalt zodra dit wordt aangenomen. Raakt ook "Het doel blijft het doel" in CLAUDE.md: het doel verandert niet, alleen wat de planning ermee doet.

## Terugdraaien

De instelling Doel zonder datum op Stuurt je plan al. Het optionele instellingsveld is additief en blijft in een oude back-up onschadelijk.
