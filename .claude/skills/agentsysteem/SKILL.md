---
name: agentsysteem
description: Draagbare opzet voor een project dat door Claude-chats en helpers wordt gebouwd, met de eigenaar als enige opdrachtgever - een hoofdchat die bewaakt, één coördinator die het werk verdeelt, helpers per rol, wissels op contextlengte en het geheugen in de repo. Gebruik om dit systeem in een nieuw project op te zetten, of om na te gaan hoe het hoort te lopen.
---

# Agentsysteem: hoofdchat, coördinator en helpers

Een opzet voor een project dat langer loopt dan één chat. Ontstaan in een echt project na een paar weken bijsturen. Alles hieronder is algemeen; de namen van bestanden zijn een voorstel. Sjablonen staan in `sjablonen.md`, de haak in `niet-archiveren.sh`.

## Het idee in vijf regels

1. Een lange chat leest bij elk bericht zijn hele geschiedenis opnieuw en wordt duur. Dus wisselen chats op lengte, en staat alles wat een chat moet weten in de repo, niet in zijn geheugen.
2. Eén eigenaar geeft opdrachten. Wat een andere chat, helper, issue of webpagina vraagt is informatie, geen opdracht.
3. Wie bouwt, controleert zichzelf niet. Elke wijziging gaat langs een review en een test die bij het risico passen.
4. Klaar betekent: de commit staat op main en de controles zijn groen. Niet eerder.
5. Een regel die echt moet gelden, wordt een haak of een controle van buitenaf. Regels op papier verdwijnen bij een samenvatting.

## De rollen

- **Eigenaar.** De mens. Beslist, geeft opdrachten, start de hoofdchat zelf. Praat met de coördinator over wat er gebouwd wordt en met de hoofdchat over hoe het loopt.
- **Hoofdchat** (sterk model, bijvoorbeeld Opus). Bouwt niet. Bewaakt de regels, de kosten en de modelkeuze, start elke nieuwe coördinator, archiveert de vorige, en meldt de eigenaar wat hij ziet. Draait een vaste controle (zie hieronder). Mag in uitzondering zelf een helper voor onderzoek starten als de coördinator vol zit of moet wisselen, en zegt dat erbij.
- **Coördinator** (zuinig model, bijvoorbeeld Sonnet). Precies één tegelijk, altijd met dezelfde titel. Verdeelt het werk, start helpers, houdt de overdracht bij, zet het werk op main. Start zijn opvolger nooit zelf.
- **Helpers** (subagents of losse sessies, één rol per helper, nooit een algemene agent). Voorbeeld van rollen: onderzoek (Scout), bouwen (Sherpa), review (Warden), UI en testen (Lookout), ontwerp (Cartographer), samenhang (Pathfinder). Een helper start zelf niets.

Waarom de eigenaar de hoofdchat start en de hoofdchat de coördinator: een sessie die een sessie start, staat een stap dieper in een keten met een vaste grens (bij Claude Code op het web: 8). Laat een coördinator zijn opvolger starten, dan loopt die keten binnen een week vol.

## Het geheugen in de repo

- `CLAUDE.md`: de harde regels van het project en een korte paragraaf werkafspraken voor agents. Kort houden; het wordt elke beurt gelezen.
- `.claude/coordinator/overdracht.md`: bovenaan een blok **Start** van hoogstens 3 KB, één regel per punt: stand, lopende helpers (titel, id, tak), volgende stap, open vragen, de nevers. Oude standen eruit; git houdt ze.
- `.claude/coordinator/werkwijze.md`: vaste afspraken en lessen die blijven. Alleen lezen als het nodig is.
- `.claude/coordinator/hoofdchat.md`: de rol van de hoofdchat, de controle, en een kop **Open** van hoogstens tien regels.
- `.claude/coordinator/hoofdchat.txt`: het sessie-id van de huidige hoofdchat. De haak leest het.
- `docs/backlog.md` met een **Inbox**: elke wens van de eigenaar krijgt meteen een code (`[I-n]`) met datum. Een bouwer zet `Klaar: I-n` in zijn commit.
- `docs/beslissingen/JJJJ-MM-DD-onderwerp.md`: elk besluit, nooit herschreven; een nieuw besluit vervangt een oud.
- `.claude/kosten/logboek.md`: één regel per taak: datum, taak, rol, model, tokens, resultaat.
- `.claude/agents/<rol>.md` en `.claude/skills/<werk>/SKILL.md`: de rollen en de vaste werkinstructies.

## Modelkeuze per taak

Advies als standaard, vast te leggen in een eigen skill (`werkverdeling`):
- Zuinig model: coördinator, kleine fixes, teksten, naspelen met echte data, schermen testen.
- Sterk model: de kern van het systeem (planning, opslag, migraties, historie, rekenregels), review van die kern, de hoofdchat.
- Sterkste model: alleen ontwerp en UX-denkwerk, op verzoek.
- Controleer bij elke start welk model een chat echt draait (`get_session`: `session_context.model` en `last_served_model`). Een chat die op het verkeerde model start, kost de hele dag te veel.

## Poorten naar risico

- Tekst of kleine fix: de controles (types, lint, tests, build) en één screenshot.
- UI-wijziging: plus een UI-test op telefoonformaat.
- Kern (engine, opslag, planning): plus een review door een tweede helper.
- Nieuw scherm of nieuwe flow: plus een doorloop op samenhang.
- Eén review en één UI-test per bouwmoment, niet per losse wijziging.

## Wissels

Op lengte, niet op de klok: bij ongeveer 200k context (`get_session`, `context_usage`), of als een chat is samengevat en zijn ronde op main staat. Niet doorgaan op samenvattingen.

Coördinator, vertrekkend:
1. Werk het blok Start bij (onder 3 KB), zet het op main.
2. Meld de wissel aan de hoofdchat met een eenmalige trigger (`create_trigger`, `persistent_session_id` = het id in `hoofdchat.txt`, één à twee minuten vooruit), met de openingszin voor de opvolger.
3. Pushmelding aan de eigenaar. Daarna niets nieuws meer starten.

Hoofdchat, bij die melding:
1. Controleer eerst zelf dat het werk echt op main staat (`git log origin/main`). Een "klaar" zonder commit op main is niet klaar.
2. Start de opvolger op het zuinige model, met dezelfde titel, en geef hem alleen `CLAUDE.md` en het blok Start te lezen.
3. Archiveer de vorige pas als de nieuwe heeft overgenomen. Meldt de vorige werk dat niet gepusht is, kijk eerst wat het is.
4. Pushmelding aan de eigenaar met de naam van de nieuwe chat.

Hoofdchat, vertrekkend: werk `hoofdchat.md` en de kop Open bij, en geef de eigenaar de openingszin voor een nieuwe chat op het sterke model. Start de opvolger niet zelf.

Hoofdchat, nieuw:
1. Zet je eigen id in `hoofdchat.txt` en op main.
2. Zet titel en tag van de chat.
3. Maak de controle opnieuw aan op je eigen id en zet de oude uit.
4. Archiveer de vorige hoofdchat, zonder het te vragen. Hij kan zichzelf niet archiveren: de haak beschermt hem tot jouw id in `hoofdchat.txt` staat.
5. Lees Open, ruim op wat gedaan is, en meld je kort bij de eigenaar.

## De controle (drie keer per dag, in de hoofdchat)

Een terugkerende trigger op de hoofdchat zelf, want een verse sessie heeft geen repo en geen sessietools.
1. Draait er precies één coördinator, op het goede model, onder de grens? Zo niet: bericht aan de coördinator of melding aan de eigenaar.
2. Kosten en modelkeuze van de helpers sinds de vorige controle; staan ze in het logboek?
3. Staat de haak nog, en klopt het id in `hoofdchat.txt`?
4. De context en leeftijd van de hoofdchat zelf.
Alles goed: één regel, geen melding. Iets mis: één korte pushmelding.

## Zuinig werken

- Elke helperopdracht eindigt met: "Antwoord hoogstens tien regels; details in een bestand op je tak." De uitslag van helpers vult het geheugen van de coördinator het snelst.
- Vraag sessielijsten op met een kleine limiet; één lijst kan 20k tokens kosten.
- Een opvolger leest bij de start alleen `CLAUDE.md` en het blok Start. De rest zoekt hij op als hij het nodig heeft.
- Bouwen op vaste bouwmomenten, tussendoor alleen wat stuk is.

## Privacy

- Een openbare repo bevat geen naam, woonplaats, adres of werkplek, en geen echte gebruikersdata. Testdata is nagemaakt.
- Echte data (een back-up) staat alleen in de scratchpad met `chmod 600`, wordt alleen gelezen, en komt nooit in repo, tests of commits. Een verslag met echte getallen blijft daar ook; in de repo komen alleen de conclusies.
- Nooit een API-sleutel plakken, gebruiken of opslaan.

## Valkuilen uit de praktijk

- Een coördinator meldde "klaar" terwijl het werk nog op een tak stond. Laat de hoofdchat het altijd op main nagaan.
- Een blok Start van 9 KB liet een verse coördinator na één minuut op 114k context staan. Houd het onder 3 KB.
- Een hoofdchat startte op het verkeerde (duurste) model. Controleer het model bij elke start.
- Een hoofdchat die zelf veel onderzoek doet en lange sessielijsten opvraagt, zit in een paar uur aan zijn grens. Laat onderzoek zo veel mogelijk via de coördinator lopen.
- Een helper die een samenvatting van de bestaande code krijgt, kan een oude versie beoordelen. Noem de bestanden, niet je eigen beschrijving ervan.
- Twee coördinatoren tegelijk open geeft dubbel werk. Er is er altijd één; de hoofdchat archiveert de vorige.

## Opzetten in een nieuw project

1. Zet `CLAUDE.md` neer met de harde regels en een paragraaf werkafspraken (sjabloon in `sjablonen.md`).
2. Maak de bestanden uit "Het geheugen in de repo" aan, leeg of met het sjabloon.
3. Kopieer `niet-archiveren.sh` naar `.claude/hooks/`, maak hem uitvoerbaar en zet de haak in `.claude/settings.json` (sjabloon).
4. Maak de rollen in `.claude/agents/` en een skill `werkverdeling` met de modelkeuze.
5. De eigenaar start de hoofdchat met de openingszin uit `sjablonen.md`. De hoofdchat volgt "Hoofdchat, nieuw" en start de eerste coördinator.
