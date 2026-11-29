# Hoogtemeters bij twijfel

Datum: 2026-11-29
Status: aangenomen

## Besluit

Een nieuwe instelling Hoogtemeters bij twijfel, in Vandaag en meldingen naast Langer voor hoogtemeters, met drie
keuzes: Liever iets meer (het advies), Zo precies mogelijk en Liever iets minder. Ze verandert alleen welke lus de
planner kiest en hoe vaak Heen en weer de helling op gaat; nooit de training, het doel of de planning.

Zo werkt het (`engine/routePlanner.ts`):

- bij het kiezen tussen lussen (`missScore` via `ascentMiss`) telt bij Liever iets meer een lus tot 10 procent
  boven je hoogtemeters als raak, bij Liever iets minder tot 10 procent eronder; daarbuiten telt de hele afwijking,
  zodat 11 procent erboven niet wint van 10 procent eronder. Zo precies mogelijk weegt beide kanten gelijk, zoals
  het voor dit besluit was;
- bij het aantal keer de helling op (`repeatsForAscent`) rondt Liever iets meer naar boven af zolang de lus
  hoogstens 10 procent boven het doel komt, Liever iets minder naar beneden zolang hij hoogstens 10 procent eronder
  blijft, en anders kiezen beide het dichtstbijzijnde aantal. Zo precies mogelijk kiest altijd het dichtstbij;
- een lus die onder het doel blijft omdat je Liever iets minder koos, krijgt geen regel dat de grens hem afkapte;
- zonder `PlanInput.loop` (de oude weg en `engine/places.ts`) blijft de gelijke weging.

Het veld `routeAscentLean` is optioneel en erbij; geen migratiestap, een vreemde waarde valt weg bij het importeren
(`storage/backupClean.ts`) en dan geldt het advies.

## Reden

De eigenaar vroeg om een instelling met deze drie keuzes, Liever iets meer als standaard en hoogstens 10 procent
boven het doel. Voor dit besluit rondde Hoogtemeters halen altijd naar boven af, ook als dat 30 procent of meer
boven het doel uitkwam.

De grens van 10 procent is geen harde muur: bij een helling van 120 m en een training van 300 m geeft een keer
minder 240 m (20 procent eronder) en een keer meer 360 m (20 procent erboven). Een harde grens zou dan 240 m kiezen,
verder van je training dan nodig. Dan kiest de planner het dichtstbij, en precies in het midden een keer meer.

## Alternatieven

- Een harde grens van 110 procent: gaf in de test met een helling van 120 m 80 procent van de hoogtemeters.
- De keuze in de training zelf zetten: zou de planning raken, en dat mag alleen met een voorstel en Akkoord.
- Een schuif met een eigen percentage: meer keuze dan nodig; drie woorden zeggen wat je wilt.

## Bron

De opdracht van de eigenaar van 29 november via de coördinator (Bouwrij, Hoogtemeters met precisie, rest), en
`docs/onderzoek/Hoogtemeters met precisie.md`.

## Vervangt

Niets. De afronding naar boven in `chosenRepeats` (I-160) geldt nu alleen nog binnen de band van Liever iets meer.

## Terugdraaien

Zet `ADVISED_ASCENT_LEAN` op 'exact' voor de gelijke weging, of haal `ascentLean` uit de lus in
`components/useRouteSearch.ts`; het veld in de instellingen mag blijven staan.
