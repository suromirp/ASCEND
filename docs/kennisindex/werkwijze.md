# Kennisindex: werkwijze

Gemaakt met `npm run kennisindex`. Het overzicht staat in [README.md](README.md).

## Begin hier

- Geen werkbriefje. Hoe er aan ASCEND gewerkt wordt: rollen, poorten, kosten en het open werk.
- [backlog.md](../backlog.md): Het open werk van ASCEND: de Inbox met wat de eigenaar meldt en de bouwrij, bijgehouden door de coördinator.
- [beslissingen/_sjabloon.md](../beslissingen/_sjabloon.md): Het sjabloon voor een nieuw besluit: besluit, reden, alternatieven, bron, vervangt en terugdraaien.
- [onderhoud/2026-11-16-onderhoudsronde.md](../onderhoud/2026-11-16-onderhoudsronde.md): Onderhoudsronde 16 november 2026: grootte, dubbele en dode code, top tien om op te ruimen, ochtenden en IJkset.
- [werkbriefjes/README.md](../werkbriefjes/README.md): Wat een werkbriefje is, de vaste vorm en hoe het wordt bijgehouden.

## Besluiten die gelden

Nieuwste eerst. Bij een besluit staat welk later besluit het aanvult.

- 2026-12-12 [De coördinator is het gezag voor de bouwers](../beslissingen/2026-12-12-coordinator-is-gezag.md): De coördinator is het gezag voor helpers en bouwers: zijn ok voor een tak, een squash of een push naar main geldt als ok van de eigenaar, binnen de poorten en de lijst Nooit; de hoofdchat staat erboven. Rechten, instellingen van Claude Code, verwijderen, geschiedenis en werk buiten de backlog blijven uitgesloten.
- 2026-12-08 [Keuzes instelbaar maken in plaats van de eigenaar vragen](../beslissingen/2026-12-08-keuzes-instelbaar-in-plaats-van-vragen.md): Keuzes in de app leggen we niet meer aan de eigenaar voor: kies het advies en maak het instelbaar met het advies als standaard; open keuzevragen met advies sluiten op het advies. Niet voor rechten, push naar main, verwijderen, doelen of historie; voorstellen met Akkoord blijven.
- 2026-12-08 [De hoofdchat geeft opdrachten van de eigenaar door](../beslissingen/2026-12-08-hoofdchat-geeft-opdrachten-door.md): Een bericht van de hoofdchat (id in hoofdchat.txt) geldt voor de coördinator als opdracht van de eigenaar, alleen voor volgorde en voorrang van backlogpunten, een wissel en zijn antwoorden; nooit voor rechten, verwijderen, geschiedenis, main zonder poorten of werk buiten de backlog.
- 2026-12-07 [De hoofdchat pakt geen werk op](../beslissingen/2026-12-07-hoofdchat-pakt-geen-werk.md): De hoofdchat doet geen onderzoek, code, naspelen of helpers, ook niet als de coördinator vol zit: die wisselt dan. Werk van de eigenaar gaat naar de Inbox of de coördinator. De controle meldt kosten van de hoofdchat boven $5 per dag.
- 2026-11-30 [Werkverdeling per taak, met meten](../beslissingen/2026-11-30-werkverdeling-per-taak.md): Per soort taak liggen vorm, model en poorten vast in de skill werkverdeling met een beslisvolgorde; elke regel in het kostenlogboek krijgt tokens en duur, nooit n.b.; de maandagcheck stelt de tabel bij op grond van het logboek.
- 2026-11-23 [Zuinige start van de coördinator](../beslissingen/2026-11-23-zuinige-start-coordinator.md): De coördinator wisselt bij ongeveer 200k context of na drie bundels; bij de start alleen CLAUDE.md en het blok Start van de overdracht (hoogstens 3 KB), `werkwijze.md` alleen bij nodig, backlog en `eigenaar.md` alleen met grep; helpers antwoorden in hoogstens tien regels.
- 2026-11-23 [Zuinig, een proef: coördinator op Sonnet, bouwen op het bouwmoment](../beslissingen/2026-11-23-zuinig-proef.md): Proef: de coördinator draait op Sonnet, bouwers en Warden aan engine, opslag of planning op Opus; bouwen alleen op het bouwmoment, tussendoor alleen wat stuk is; meldingen en wissel via de nieuwe chat ASCEND. Status: aangenomen (proef).
- 2026-11-21 [Zuinige stand](../beslissingen/2026-11-21-zuinige-stand.md): Zuinige stand: bouwer en Warden op Sonnet, Opus alleen voor planner, opslag, migraties en historie, Fable alleen op verzoek; poorten naar risico, één Warden en één Lookout per bouwmoment, bouwen alleen op het bouwmoment. Aangevuld door: 2026-11-23-zuinig-proef.
- 2026-11-19 [Geen gepland bouwmoment meer](../beslissingen/2026-11-19-geen-gepland-bouwmoment.md): De geplande taak Bouwmoment is weg; de coördinator bouwt de Inbox zelf in bouwrondes met helpers, met dezelfde poorten en één squash per ronde.
- 2026-11-11 [Pathfinder: een poort voor samenhang en UX](../beslissingen/2026-11-11-pathfinder.md): Er komt een zesde rol, Pathfinder (`.claude/agents/pathfinder.md`, skill `pathfinder`), die de app als geheel bewaakt vanuit de gebruiker.
- 2026-10-31 [Tekstkaart van de app als standaardcontrole](../beslissingen/2026-10-31-app-kaart.md): Data en teksten controleren we met de tekstkaart in `docs/app-kaart/` (`npm run kaart:vergelijk`), niet met screenshots.
- 2026-10-21 [Werkwijze met Claude](../beslissingen/2026-10-21-werkwijze.md): Claude werkt aan ASCEND met een vaste set specialisten, vaste werkinstructies en een besluitenlogboek in de repo. Aangevuld door: 2026-10-22-kwaliteitspoort.

## Deels ingehaald

Nieuwste eerst. Van deze besluiten geldt alleen nog wat achter "Geldt nog" staat; lees voor de rest het latere besluit.

- 2026-12-03 [Hoofdchat als scheidsrechter, coördinator doet het werk](../beslissingen/2026-12-03-hoofdchat-en-scheidsrechter.md): Twee vaste chats: de coördinator doet het bouwwerk en de eigenaar praat direct met hem over inhoud; de hoofdchat bouwt niet, let op regels, kosten en model, start elke coördinator en wisselt zelf bij ~200k of na een week. Id in hoofdchat.txt, haak blokkeert archiveren, controle 3x per dag op Sonnet. Geldt nog: alles behalve dat de coördinator een opdracht via de hoofdchat mag negeren. Deels ingehaald door: [2026-12-08-hoofdchat-geeft-opdrachten-door](../beslissingen/2026-12-08-hoofdchat-geeft-opdrachten-door.md). Aangevuld door: 2026-12-07-hoofdchat-pakt-geen-werk.
- 2026-11-20 [Lange chat of verse chats, en waar de kosten zitten](../beslissingen/2026-11-20-lange-chat-en-kosten.md): De coördinator wisselt op lengte (250k tot 300k context of na een bouwronde), de overdracht blijft onder 10 KB, haken rond het samenvatten bewaren de stand, en de kosten gaan omlaag met plan-eerst bij planner en opslag, het model naar het werk en gebundelde kleine punten. Geldt nog: de haken rond het samenvatten, plan-eerst bij planner en opslag. Deels ingehaald door: [2026-11-21-zuinige-stand](../beslissingen/2026-11-21-zuinige-stand.md), [2026-11-23-zuinige-start-coordinator](../beslissingen/2026-11-23-zuinige-start-coordinator.md).
- 2026-11-20 [Gemengde bouwers en wissel via de chat ASCEND](../beslissingen/2026-11-20-gemengde-bouwers-en-wissel.md): Lange of zware bouwers (planner, opslag, migraties) in een eigen chat, klein werk als helper; de coördinator start zijn opvolger niet zelf maar meldt de wissel aan de vaste chat ASCEND, die hem start en vastzet, zodat de keten nooit vol raakt. Geldt nog: de wissel via de chat ASCEND, kleine klussen als helper. Deels ingehaald door: [2026-11-21-zuinige-stand](../beslissingen/2026-11-21-zuinige-stand.md). Aangevuld door: 2026-11-23-zuinig-proef.
- 2026-10-22 [Kwaliteitspoort voor alles wat live gaat](../beslissingen/2026-10-22-kwaliteitspoort.md): Niets gaat naar main voordat het door vier poorten is: de vier controles, een review door Warden, een doorloop door Lookout op 360 en 390 px en een screenshot dat de coördinator zelf bekijkt. Geldt nog: de vier controles groen voor main, een tijdsgrens met zichtbare uitkomst, nooit een leeg scherm. Deels ingehaald door: [2026-11-21-zuinige-stand](../beslissingen/2026-11-21-zuinige-stand.md). Aangevuld door: 2026-11-11-pathfinder.

## Onderzoek, ontwerpen en verslagen

- [onderhoud/2026-10-29.md](../onderhoud/2026-10-29.md): De nulmeting van 29 oktober 2026 voor de wekelijkse onderhoudsronde, alleen gelezen.
- [onderhoud/2026-10-31.md](../onderhoud/2026-10-31.md): Verslag van 31 oktober 2026: opruimen zonder dat de gebruiker iets ziet, onder meer de oude kleurnaam `--color-stone`.
- [onderhoud/2026-11-01-aanpak-backlog.md](../onderhoud/2026-11-01-aanpak-backlog.md): Het plan van 1 november 2026 om de hele backlog zelfstandig in rondes op te pakken.
- [onderhoud/2026-11-02-exports.md](../onderhoud/2026-11-02-exports.md): Opruiming van ongebruikte exports met knip op 2 november 2026: van 646 naar 57.
- [onderhoud/2026-11-02-sneller.md](../onderhoud/2026-11-02-sneller.md): Wat op 2 november 2026 meetbaar sneller is gemaakt, met de meting voor en na.
- [onderhoud/2026-11-11-backlog-opnieuw.md](../onderhoud/2026-11-11-backlog-opnieuw.md): Verslag van 11 november 2026: de backlog is opnieuw opgebouwd tegen wat live staat op main.
- [onderhoud/2026-11-11-pathfinder-route-start.md](../onderhoud/2026-11-11-pathfinder-route-start.md): Pathfinder vooraf op 11 november 2026 over de start van een lus en het laden van Route voorstellen.
- [onderhoud/2026-11-12-pathfinder-totaalplaatje-ui.md](../onderhoud/2026-11-12-pathfinder-totaalplaatje-ui.md): Inventaris van Pathfinder op 12 november 2026 voor de ontwerper, na de vraag om een rustiger UI.
- [onderhoud/2026-11-12-pathfinder-verborgen-schermen.md](../onderhoud/2026-11-12-pathfinder-verborgen-schermen.md): Pathfinder op 12 november 2026 over verborgen pagina's en wat anders kan; opgevolgd in `docs/beslissingen/2026-11-14-verborgen-schermen.md`.
- [onderhoud/reflectie-2026-11-01.md](../onderhoud/reflectie-2026-11-01.md): Terugblik per ronde op de backlogavond van 1 november 2026.
- [onderzoek/Dode code 2026-10-28.md](../onderzoek/Dode%20code%202026-10-28.md): Welke ongebruikte componenten en engine-bestanden op 28 oktober 2026 zijn verwijderd en wat bewust bleef.
- [onderzoek/Lange chat of verse chats.md](../onderzoek/Lange%20chat%20of%20verse%20chats.md): Of een lange coördinator-chat of verse chats beter is: samenvatten, kwaliteit bij volle context, cachekosten, hoe anderen het doen en advies voor de wissel.
- [onderzoek/Ponytail en Graphify.md](../onderzoek/Ponytail%20en%20Graphify.md): Proef van 13 november 2026 met twee hulpmiddelen voor agents; niets ervan staat in main.
- [onderzoek/Werkwijze autonome agents.md](../onderzoek/Werkwijze%20autonome%20agents.md): Hoe teams die vooral met AI bouwen zonder mens opleveren, met de lessen voor ASCEND en wat altijd een mens nodig heeft.
- [onderzoek/i397-uitslag.md](../onderzoek/i397-uitslag.md): Script voor de vaste botsingen bij een squash (I-397): npm run squash:botsingen lost bronnen.json (beide kanten), de kennisindexbestanden en instellingen-foto.json op tijdens een lopende merge en meldt de rest.
- [visie/Techniek en kwaliteit.md](../visie/Techniek%20en%20kwaliteit.md): Meting van 21 oktober 2026 van techniek en kwaliteit op commit 66641e4.
- [visie/Werkwijze met Claude.md](../visie/Werkwijze%20met%20Claude.md): Voorstel van oktober 2026 voor de werkwijze met specialisten; de punten over een verplichte PR en merge zijn vervangen door `docs/beslissingen/2026-10-21-werkwijze.md`.

## Vervangen of verouderd

- [onderhoud/2026-10-29-exports.txt](../onderhoud/2026-10-29-exports.txt): Ruwe lijst van 29 oktober 2026 met ongebruikte exports per bestand en regel. Verouderd: De meting van 2 november (`docs/onderhoud/2026-11-02-exports.md`) heeft deze lijst niet gebruikt en is nieuwer.
- [onderhoud/2026-11-06-kosten-voor-maandag.md](../onderhoud/2026-11-06-kosten-voor-maandag.md): Wat de coördinator na 6 november anders doet om de kosten te drukken. Verouderd: Eenmalige aanwijzing voor de sessie na 6 november; de vaste regels staan in de skill `werkverdeling`.
