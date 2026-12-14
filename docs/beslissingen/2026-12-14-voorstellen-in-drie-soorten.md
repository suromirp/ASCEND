# Voorstellen zijn een echte keuze, een kleine verschuiving of een melding

Datum: 2026-12-14
Status: voorgesteld

## Besluit

Elk voorstel is een van drie soorten, uitgerekend uit zijn inhoud (`engine/proposalKind.ts`, nieuw, puur, niet opgeslagen). Een echte keuze (doel, test, wedstrijd, iets met jouw slot, iets van vandaag, een training erbij of eraf, veiligheid, meer dan één uitkomst) houdt Akkoord en Liever niet. Een kleine verschuiving (alleen een getal binnen een training of bij je lichaam, nooit trainingen of doel) gaat zelf met melding (zie `2026-12-14-kleine-wijzigingen-stil-met-melding.md`). Een melding zonder planningswijziging krijgt alleen Begrepen. Een voorstel zonder soort bestaat niet: een scantest weigert een nieuwe regel of trigger zonder soort, en tot een voorstel een soort heeft is het een echte keuze.

Voor de echte keuzes: hoogstens één kaart tegelijk op Vandaag, de rest wacht in Week met één regel ("2 voorstellen wachten op je"); veiligheid (pijn, ziek) staat er altijd en telt niet mee. Voorstellen met dezelfde oorzaak worden één kaart met opties (`Advice.options`).

## Reden

I-432 (14 december, eigenaar): vrijwel alles krijgt Akkoord, dat is te veel. `oneAnswerPerDay.ts` laat alleen botsende voorstellen op elkaar wachten, er is geen plafond. Dit is vraag 4 uit `docs/onderzoek/Visie en richting 2026-12-13.md`, nu concreet.

## Alternatieven

- Alles houden zoals het is: de eigenaar tikt op stempels.
- Een schakelaar per voorstel: er zijn er al meer dan vijftien; dat is het probleem van I-411.
- De soort in de regel vastleggen in plaats van in de inhoud: een regel kan een keer iets raken wat jij vastzette; de inhoud beslist.

## Bron

I-432 (opdracht van de coördinator, 14 december), `docs/visie/Ontwerp Wizard en voorstellen 2026-12-14.md`, bouwerinventaris van 35 voorstellen (in dat document), `2026-11-26-belangrijk-advies-als-blad.md`.

## Vervangt

Niets. Het plafond per dag vult `2026-11-26-belangrijk-advies-als-blad.md` aan (daar alleen botsingen).

## Terugdraaien

Het plafond uit `oneAnswerPerDay.ts` halen; `proposalKind` leest dan nergens meer.
