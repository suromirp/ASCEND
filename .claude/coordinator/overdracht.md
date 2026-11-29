# Overdracht coördinator ASCEND

## Start (bijgewerkt 29 november 22:15 Amsterdam, wissel vanuit de chat ASCEND)

Lees dit en CLAUDE.md. `eigenaar.md` en `docs/backlog.md` niet lezen, alleen grep op I-nummer. Vaste regels en lessen: `werkwijze.md` (weeklimiet zondag 19:00, squash met fetch-check). Oude standen: git-geschiedenis.

- Chat ASCEND (eigenaar) is session_01LnDpSjkesdr3Yd8mZZV9XL. Berichten aan sessies: create_trigger met persistent_session_id, run_once_at 1 à 2 min vooruit; nooit fire_trigger.
- Main fa3310b2 (deploy 873). Vanavond live: I-223 (rustige loop standaard alleen zone 2, b6ae96fa), I-221 (Vandaag drie soorten kaarten, back-up als rij, 1d562d42), eerder I-212, I-216, I-218.
- Lopend, elk apart squashen met fetch-check (de sessies mogen niet zelf naar main):
  - W Sherpa Plekken session_01LnDpSk6ZwhioS3KuT4mF36, claude/bouwronde-29nov-w: I-222, I-210 (opnieuw ophalen, spoor nooit bewaren), I-219. Warden en Lookout.
  - X Sherpa Trainingsscherm session_01LnDpSnQXFNvAoqLUbYNkvS, claude/bouwronde-29nov-x: I-213 deel 2 (vanaf q-mf2 a3f5c85b), Mag-punten van Q, I-220 (regel 4, 5, 2), kaartreferentie docs/app-kaart.
  - Ze melden nog bij de chat ASCEND; kijk zelf met get_session.
- Inbox nieuw, nog te plannen: I-224 (zonedoel alleen die zone, met het midden als mikpunt, alleen in de app), I-225 (loopinzicht ook bovenaan LogDetailSheet; log uit horlogesync krijgt bewust geen moment), I-226 (ochtendkaart verdwijnt na Alles normaal; eigenaar mist hem: laten staan na het antwoord, eerst naspelen). Hoogste code I-226.
- Y klaar en gearchiveerd. Open vragen van Y: weerwaarschuwing achter een tik (advies nee, zonder antwoord blijft het); coachregel en citaat als tip (advies apart kort werk met Lookout).
- Open bij de eigenaar: woordtelling Ascend (zonder antwoord zonder kop); woonplaats in src/data/trainingSpots.ts (advies weghalen); branch claude/bouwronde-29nov-t-a3 verwijdert hij zelf; telefoontest I-182 meldt hij zelf.
- Back-up van de eigenaar staat in de scratchpad van de chat ASCEND (backup-eigenaar-2), niet bij jou; vraag een nieuwe als je moet naspelen.
- Nooit: ECHO aanraken; f7e63c3 op main; --no-verify; golden A en C laten bewegen; plaatsnamen of coördinaten van de eigenaar in repo of overdracht; meer dan drie bouwers of twee aan dezelfde bestanden.
- Werkkaart niet bijgewerkt na vanavond (skill werkkaart).
- Werkkaart: blob f2a63a58f4cfd2b5a814484d24de828b, datasets 165, briefing 179. Oude blobs d21a0295 verwijderd; 9614c6a1 nog niet (volle id via list scope assets). Altijd eerst list: andere schrijvers.

## Bouwronde 29 november W (Sherpa Plekken, branch claude/bouwronde-29nov-w)

- Opdracht coördinator: I-222 (rest I-216), I-210 en I-219 in die volgorde, elk een commit met Klaar. Poorten per punt Warden en Lookout. Uit de bestanden van X (training, Forge, Stand) en Y (Vandaag, todayCards).
- I-222 klaar: d89ebef (In de buurt weg bij plekadvies home of fits, hint zonder terreintoestemming, regel 75/25 km in het werkbriefje; terugval naar 25 km bewust niet gebouwd tot een meting op de telefoon).
- I-210: advies geldt (eigenaar gaf geen antwoord). Spoor nooit bewaard, pas na een tik opnieuw opgehaald bij intervals.icu, alleen de route bewaard. Geen plek bij de start: knop Bewaar als plek maakt "Start van je loop, <datum>". Besluit 2026-11-29-route-uit-horlogeloop.md.
- I-210 gecommit: d83294a. I-219 gecommit: 5620c93 (terugval op kaart vlakbij als oude kaart, 90 dagen en 30 plekken via instelling kaart-bewaren, vooraf ophalen via kaart-vooraf, maxsize en =-regels, alleen sports_ground, 30 s geen vraag na een 429; avontuurlijke plekken houden 30 dagen en zes). Besluit 2026-11-29-kaart-van-de-omgeving-bewaren.md.
- Coördinator gewisseld (21:10 UTC): melden aan session_01LnDpSnViJ8UzvoDNSoakGR, niet meer aan de oude. Voor de melding origin/main (798bb5f5 of later, I-223 en I-221) inmergen.
- Uitslag pas na Warden en Lookout, met commits, controles, bevindingen en wat niet gecontroleerd is; coördinator squasht, zelf niet naar main.
- Warden Plekken: geen Moet. Opgelost: nepreden na een 429 (overgeslagen poging nu gemarkeerd, niet bewaard), gemiste plek tijdens een lopende ronde, note thuisplek. Open Mag: hint zonder toestemming zegt niet waar je die geeft; MAP_OLD_DAYS blijft 90 met de instelling uit; lijst flikkert kort zolang het advies laadt; na de grens van 20 s in WatchRouteRow kan de route toch bewaard zijn.
- Lookout: I-210 en I-219 groen; I-222 rood (Anders kiezen gaf nearby niet door), hersteld e3a467c, herkeuring groen op 360, 390 en 412 (hint via de chip niet na te bootsen: de chip komt pas na een tik die de toestemming geeft). Kaart bijgewerkt dd75eb7. Main 798bb5f ingemerged.

