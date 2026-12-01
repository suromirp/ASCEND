# Lookout: I-242, I-243 en I-244

Tak `claude/proef-i243-i244` (commit 69f9685), gebouwd met `vite build`, Chromium op 390 px breed, 4 keer vertraagde processor, echte touch, `deviceScaleFactor` 1. Alle gegevens zijn nagemaakt. Afdrukken staan in `docs/onderhoud/lookout-i242-i243-i244/`. In `src` is niets aangepast.

## Uitslag

- I-244 (geen Bergtocht bij een loopdoel): goed.
- I-242 (rustige instap met een doel): goed, met twee opmerkingen.
- I-243 (pijn stuurt de planning bij): goed, met één afwijking van de opdracht (schouder bij 3 tot 5 geeft geen voorstel, zie hieronder) en één fout op tikdoelen.

## I-244: loopdoel houdt de lange duurloop

Nieuwe gebruiker via Nieuw beginnen: Een tocht of wedstrijd, Een hardloopwedstrijd, 10 kilometer, nog geen datum, 4 dagen, met krachttraining, sport geregeld.

- Goed. Het voorstel en de Week-tab tonen op elke zondag Lange duurloop (zone 2, 50 min in week 1). Ik las acht weken door (Basisfase en Opbouw): in geen enkele week staat een Bergtocht, en nergens komt het woord rugzak voor. Afdrukken: `01-race10k-voorstel.png`, `01-race10k-week.png`.
- Goed. Dezelfde start met Een meerdaagse tocht met rugzak (met tent, geen datum): de zondagen zijn Lange duurloop in de eerste acht weken en vanaf week 9 (twintig weken doorgelezen) staat er elke zondag een Bergtocht. Dit is dus geen regressie, maar wie het tochtdoel kiest ziet de bergtocht pas na twee blokken.
- Goed. De stand met een Huttentocht als doel (`voorstel`) toont in het tweede blok (week 5 vanaf nu) Bergtocht op zondag. Afdruk: `01c-berg-huttentocht-week5.png`.

## I-242: rustige instap voor beginner of terugkeerder

Dezelfde race-gebruiker, nu met Ja, ik begin weer. Vergeleken met Nee, ik sport geregeld.

- Goed. De start vraagt als laatste vraag (8 van 8) "Ben je de laatste tijd weinig aan het sporten geweest?", ook bij een wedstrijd en bij een tocht zonder geschiedenis. Ja zegt: "De eerste twee weken rustig: geen intervallen en geen testloop". Afdruk: `02-race-ja-beginnersvraag.png`.
- Goed. Met Ja is de lange duurloop in week 1 en 2 gelijk aan 30 en 35 minuten (Nee: 50 en 60). Er staat geen interval, tempo of testloop in die weken. Bij de tocht met Ja zijn de eerste twee weken een herstelloop van 25 minuten en een lange duurloop van 30 en 35 minuten, geen heuvelintervallen. In week 3 komen de heuvelintervallen (45 min) terug. Afdrukken: `02-race-ja-week1.png`, `02-race-nee-week1.png`, `02-tocht-ja-week1.png`.
- Opmerking, [Waarschijnlijk] een gat: in week 3 springt de lange duurloop van 35 naar 70 minuten (bijna verdubbeld). Bij Nee is dat 60 naar 70. De rustige instap eindigt dus met een grote stap, niet met een ladder.
- Opmerking, [Waarschijnlijk] een gat: de krachttrainingen staan in de rustige weken op 75 minuten, met Benen A (zwaar) op dag 2. De rustige instap raakt alleen het loopdeel. Of dat zo bedoeld is, staat niet in de opdracht; ik meld het.

## I-243: pijn bij een geloggde loop

Loop gelogd via Gedaan in Hoe ging het, met een kracht-demostand (kracht, klok 1 november 18:00, Bovenlichaam A staat op 3 november). De eerste proef met alleen een loopstand (algemeen) gaf geen voorstel; daar staat geen krachttraining voor de schouder en dat is volgens de regel terecht.

- Goed. Pijn Ja zonder plek: de app toont "Waar? Tik de plek aan.", Opslaan staat uit tot er een plek of Nee is. Schouder staat in de lijst (naast Elleboog, Pols, Nek, Bovenrug) en is aan te tikken. Afdrukken: `04f-kracht-schouder-7-waar.png`, `04f-kracht-schouder-7-plek.png`.
- Goed. Schouder met pijn 7 (boven 5): in Advies verschijnt "Pijn aan je schouder: rust voor die plek" met Bovenlichaam A di 3 nov (vervalt), Liever niet en Akkoord. Na Akkoord staat in Week de regel "Bovenlichaam A op di 3 november vervalt". Het log zelf blijft staan. Afdrukken: `04f-kracht-schouder-7-advies.png`, `04f-kracht-schouder-7-week-na.png`.
- Goed. Knie met pijn 4: voorstel "Pijn aan je knie: lichter" met Akkoord; na Akkoord staat in Week "Rustige duurloop op do 5 november: 35 naar 20 minuten". Afdruk: `04g-kracht-knie-4-advies.png`.
- Afwijking van de opdracht: Schouder met pijn 3 tot 5 geeft geen voorstel. Ik zag het bij pijn 4 (`04b-kracht-schouder-4-advies.png`, het open klachtenlijstje op Lichaam toont wel "Schouder, Matig, Gemeld bij een training: 4 van 10"). De oorzaak staat in `engine/painProposal.ts`: bij Matig is er geen lichtere krachtvariant, dus er is niets om voor te stellen (alleen een loop of tocht wordt korter of rustig); kracht voor die plek valt pas weg boven 5. Een schouder van 3 of 4 na een loop geeft de gebruiker dus een open klacht en een vraag de volgende ochtend ("Eerst nog één vraag over je schouder"), maar geen voorstel met Akkoord. Klopt dit met wat de eigenaar bedoelde met "pijn 3 of meer"? Dat is hun keuze.
- Goed. Pijn 2 op de schouder (`04c-kracht-schouder-2-advies.png`) en Nee (`04d-kracht-pijn-nee-advies.png`): in Advies staat alleen wat er al stond (doeltijd, gemiste testloop), geen voorstel over pijn. Pijn 0 bestaat niet als keuze in het formulier (de schaal begint bij 1); Nee is de nul.
- Fout op tikdoelen: op de kaart van een gekozen plek is de knop "ja" van "Werd het erger naarmate je doorging?" 32 bij 44 px en "nee" 43 bij 44 px (de audit van de kit). Alle andere knoppen in het blad (Ja, Nee, plekken, cijfers, Opslaan, Annuleren) zijn minstens 44 px. De component `Toggle` in `src/components/PainReportFields.tsx` heeft een minimale hoogte van 44 maar geen minimale breedte. [Waarschijnlijk] stond dit er al voor I-243; ik heb het niet gerepareerd.
- Opmerking: na Akkoord op de kniemelding komt er een tweede melding over dezelfde klacht ("Blessure: knie, Zware beensessies de komende week: Lange duurloop (zo 1 november) ..."). Daarin staat de loop van vandaag, die net gelogd is. Het commit zegt dat INJURY-LEGS voor dezelfde klacht wijkt; na beantwoorden van het pijnvoorstel verschijnt hij alsnog. [Gok] dat dit niet de bedoeling is.

## Wat niet gecontroleerd kon worden

- Pijn met Schouder via Lichaam, Een klacht melden (alleen het logblad is doorlopen).
- Alleen 390 px breed, niet 360 en 412.
- Geen schermvullende doorloop van de zes vaste tabs; alleen wat deze drie fixes raakt.
- Het weekoverzicht liet mijn vergelijking voor en na niet netjes naast elkaar leggen (de Week-tab onthoudt de gekozen week); de bewijsregels voor "planning aangepast" zijn daarom de notities in Week en het voorstel zelf, niet een diff van het hele plan.
