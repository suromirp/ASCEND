# Kleine verschuivingen gaan zelf, met melding en één tik terug; trainingen en doel niet

Datum: 2026-12-14
Status: aangenomen (eigenaar, 14 december, in principe: "Ja voor kleine verschuivingen, nee voor trainingen en doel"); de lijst en de grens hieronder moet de eigenaar nog zien; geldt pas als het gebouwd is

## Besluit

Een kleine verschuiving mag zonder Akkoord, met één regel achteraf en één tik terug (zoals drempel en max). Klein is alleen een getal binnen een bestaande training of bij je lichaam: een gewicht of herhalingen in een lopende training, een hartslaggetal of zone, en (alleen als de eigenaar dat bevestigt) het hoogtemeter- of afstandsdoel van één training op dit toestel. Elke kleine verschuiving moet terug kunnen, is begrensd in de regel zelf, raakt nooit een labwaarde of eigen invoer, en komt na Terugzetten voor dat ding niet terug als stil.

Wat trainingen inhoudelijk verandert (oefeningen, sets, dagen, soort, minuten) en het doel blijft een voorstel met Akkoord. Niet stil: Sets bijvullen, samenvoegen, verschuiven na een zware dag, weerruil, inhalen, langer of korter, Calisthenics-stappen.

De lijst: Forge zwaarder zelf (`2026-12-12-forge-zet-zwaarder-zelf.md`), hartslagmaximum en rusthartslag (gebouwd), drempel (`2026-12-13-drempel-en-max-stellen-zich-bij.md`, nog te bouwen), en hoogtemeters als de eigenaar vraag 2 uit het ontwerp met ja beantwoordt. Een regel erbij is een eigen besluit. Instelbaar via de instellingen die er al zijn (`horlogeGetallen`, `heavierMode`, Minder hoogtemeters voorstellen); geen nieuwe schakelaar.

Voorgestelde tekst voor CLAUDE.md (niet zelf gewijzigd): "Tweede uitzondering op verzoek van de eigenaar (besluit `2026-12-14-kleine-wijzigingen-stil-met-melding.md`): een kleine verschuiving, alleen een getal binnen een bestaande training of bij je lichaam (gewicht of herhalingen in een training, hartslagzones, het hoogtemeterdoel van één training), mag zonder Akkoord, met melding en één tik terug, nooit over een labwaarde of eigen invoer. Trainingen (oefeningen, sets, dagen, soort) en het doel blijven een voorstel met Akkoord."

## Reden

I-432: vrijwel alles krijgt Akkoord. De eigenaar trekt de grens zelf: getallen mogen stil, trainingen en doel niet. De code laat het systeem zijn eigen planning al zelf rechtzetten (weekcontrole) onder `2026-10-23-wijzigingen-doet-wat-het-zegt.md`; dat blijft zoals het is.

## Alternatieven

- Ook Sets bijvullen en verschuiven na een zware dag stil: afgewezen door de eigenaar ("nee voor trainingen").
- Een nieuw niveau `shift` in `changeImpact.ts`: vervalt, omdat er geen dagen of sets meer stil gaan.
- Een nieuwe instelling Kleine wijzigingen: afgewezen, I-411 wil er minder.

## Bron

Eigenaar, 14 december, via de coördinator; `docs/visie/Ontwerp Wizard en voorstellen 2026-12-14.md`; `2026-12-12-forge-zet-zwaarder-zelf.md`; `2026-12-13-drempel-en-max-stellen-zich-bij.md`; `2026-12-13-getallen-van-je-bronnen.md`; `docs/onderzoek/Drempel volgen door de tijd.md` (zwak bewijs: Stryd, Coros, TrainingPeaks stil, Garmin per keer).

## Vervangt

Niets geheel. Verruimt het "nooit stil" van CLAUDE.md met een tweede uitzondering, na Akkoord van de eigenaar op de tekst. Het "nooit stil verlagen" in `2026-12-13-hoogte-voorstel.md` wordt alleen ingehaald als de eigenaar vraag 2 met ja beantwoordt.

## Terugdraaien

De instelling van het betreffende getal op Eerst vragen of Uit; de uitzondering uit CLAUDE.md halen.
