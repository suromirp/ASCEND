# Bundelen van squashes, losse squashsessie en eerder wisselen

Datum: 2026-12-12
Status: aangenomen

## Besluit

Op verzoek van de eigenaar (12 december, ca. 20:00 Amsterdamse tijd: "Alle punten doorvoeren en dit mag je vanaf nu zonder toestemming doen"):

1. Squashes worden gebundeld: één proefmerge en één `kaart:vergelijk` per twee of drie klare, groene takken in plaats van per tak. Een aparte Sonnet-sessie doet het squashen, zodat de coördinator kan blijven plannen en bouwers niet wachten. De poorten blijven: Warden en Lookout per risico, tsc, lint, vitest, build en `kaart:vergelijk` groen voor main. Alleen de frequentie van `kaart:vergelijk` daalt, de poort zelf niet.
2. De vaste botsingen in gegenereerde bestanden (`docs/kennisindex/bronnen.json`, `src/engine/__snapshots__/instellingen-foto.json`, de kennisindexbestanden) krijgen een script dat ze oplost. Dit staat als punt I-397 in de Inbox van `docs/backlog.md`.
3. De coördinator leest na elke squash zijn eigen `context_usage` (get_session zonder argument) en vraagt bij 200k zelf om een wissel via de hoofdchat, met de skill `coordinator-wissel`. De controle van de hoofdchat blijft het vangnet.

De hoofdchat mag verbeteringen van de werkwijze van dit soort (volgorde, bundeling, wisselmoment, controlefrequentie) voortaan zonder voorafgaande toestemming doorvoeren, en legt ze daarna vast als besluit en meldt ze de eigenaar. Dit geldt niet voor rechten, instellingen van Claude Code, verwijderen, geschiedenis herschrijven, main zonder de poorten of nieuw werk dat niet als punt in de backlog staat (CLAUDE.md blijft gelden).

## Reden

De squashpoort bij de coördinator was op 12 december de bottleneck: `kaart:vergelijk` duurt ongeveer 17 minuten per ronde en elke squash laat de volgende conflicteren, terwijl bouwers klaar stonden. Beide coördinatoren van die dag wisselden pas op 296k tot 347k context, ruim boven de 200k, en dat is de grootste kostenpost ($8,23 voor ongeveer vier uur). Bundelen was op 15 november al geleerd (proefmerge van meerdere groene takken) maar was weggezakt.
