# Overdracht coördinator ASCEND

## Start (bijgewerkt 29 november 23:00 Amsterdam, coördinator session_01LnDpSnViJ8UzvoDNSoakGR)

Lees dit en CLAUDE.md. `eigenaar.md` en `docs/backlog.md` niet lezen, alleen grep op I-nummer. Vaste regels en lessen: `werkwijze.md` (weeklimiet zondag 19:00, squash met fetch-check). Oude standen: git-geschiedenis.

- 29 nov 22:20 eigenaar: hij praat voortaan in de coördinator-chat (session_01LnDpSnViJ8UzvoDNSoakGR); meldingen en vragen voor hem gaan daar. De chat ASCEND (session_01LnDpSjkesdr3Yd8mZZV9XL) is gearchiveerd; de skill coordinator-wissel wijst er nog naar, dus bij de volgende wissel de opvolger zelf starten of de eigenaar vragen. Berichten aan sessies: create_trigger met persistent_session_id, run_once_at 1 à 2 min vooruit; nooit fire_trigger.
- Main: na I-224 zie git log (deploy 874 liep). Eerder fa3310b2 (deploy 873). Vanavond live: I-223 (rustige loop standaard alleen zone 2, b6ae96fa), I-221 (Vandaag drie soorten kaarten, back-up als rij, 1d562d42), eerder I-212, I-216, I-218.
- Lopend, elk apart squashen met fetch-check (de sessies mogen niet zelf naar main):
  - W Sherpa Plekken session_01LnDpSk6ZwhioS3KuT4mF36, claude/bouwronde-29nov-w: I-222, I-210 (opnieuw ophalen, spoor nooit bewaren), I-219. Warden en Lookout.
  - X Sherpa Trainingsscherm session_01LnDpSnQXFNvAoqLUbYNkvS, claude/bouwronde-29nov-x: I-213 deel 2 (vanaf q-mf2 a3f5c85b), Mag-punten van Q, I-220 (regel 4, 5, 2), kaartreferentie docs/app-kaart.
  - Z Sherpa Lopen en tests session_01LnDpSiHGaCJBCkKEQbkeVH: I-224 (zonedoel, mik op het midden), gewardend en gelookout, gesquasht.
  - W en X melden bij de coördinator (deze chat); kijk ook zelf met get_session. Squash elk apart na hun melding.
- Inbox nieuw, nog te plannen: I-224 (zonedoel alleen die zone, met het midden als mikpunt, alleen in de app), I-225 (wacht tot W en X klaar zijn, raakt LogDetailSheet en RunInsightCard; loopinzicht ook bovenaan LogDetailSheet; log uit horlogesync krijgt bewust geen moment), I-226 (wacht op verse back-up en op X, raakt Today.tsx; ochtendkaart verdwijnt na Alles normaal; eigenaar mist hem: laten staan na het antwoord, eerst naspelen). Hoogste code I-226.
- Y klaar en gearchiveerd. Open vragen van Y: weerwaarschuwing achter een tik (advies nee, zonder antwoord blijft het); coachregel en citaat als tip (advies apart kort werk met Lookout).
- Open bij de eigenaar: woordtelling Ascend (zonder antwoord zonder kop); woonplaats in src/data/trainingSpots.ts (advies weghalen); branch claude/bouwronde-29nov-t-a3 verwijdert hij zelf; telefoontest I-182 meldt hij zelf.
- Back-up van de eigenaar staat in de scratchpad van de chat ASCEND (backup-eigenaar-2), niet bij jou; vraag een nieuwe als je moet naspelen.
- Nooit: ECHO aanraken; f7e63c3 op main; --no-verify; golden A en C laten bewegen; plaatsnamen of coördinaten van de eigenaar in repo of overdracht; meer dan drie bouwers of twee aan dezelfde bestanden.
- Werkkaart: blob 890913ef4e24708816518fc788f660af, datasets 166, briefing 180; oude blobs weg. Altijd eerst list: andere schrijvers. Na elke push naar main verversen.
- kaart:vergelijk bij Z liet twee instellingenbladen zien (Gewicht inlezen, Hoogte bij plekken in de buurt): de referentie op main liep achter; W en X leveren hun referentie mee, daarna moet hij gelijk zijn.
- W (I-222, I-210, I-219) is gemeld door de bouwer en wordt gesquasht; Mag-punten van W staan op zijn branch (hint zonder toestemming, MAP_OLD_DAYS bij kaart-bewaren uit, flikkerende lijst, WatchRouteRow na 20 s); Pathfinder niet gedraaid voor Bewaar deze route.
