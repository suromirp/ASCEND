# Forge: spierbijdrage per oefening, synthese (1 december 2026)

Synthese van onderwerp A van het I-240-diepteonderzoek. De toekenning per oefening staat in zeven bijlagen: `Forge spierkaart knie`, `heupscharnier`, `kuit enkel en heup`, `borst en dips`, `schouders en triceps`, `trekken en armen` en `romp` (alle van 2026-12-01). Samen dekken ze de 161 oefeningen van `src/data/exercises.ts`. Muscle-up en negative muscle-up staan alleen als voorstel onder "Niet gevonden of twijfelachtig" in `trekken en armen`. Dit document is achtergrond en geen besluit. Er is geen code gewijzigd.

## Wat het onderzoek zegt

- Een open dataset met gemeten spierbijdrage per oefening bestaat niet. free-exercise-db, wger en Liftosaur kennen alleen primaire en secundaire spieren zonder bron. De bijlagen zijn daarom per oefening opgebouwd uit gemeten groei (MRI, echo) waar die er is, daarna uit EMG en verder uit anatomie. [Zeker]
- Gemeten regionale groei per oefening is zeldzaam. Het zijn ongeveer vijftien studies, bijna allemaal kort (5 tot 12 weken), klein en bij jonge, vaak ongetrainde mensen. De belangrijkste zijn de volgende. [Zeker dat ze bestaan; de DOI's zijn door de coördinator via Crossref gecontroleerd]
  - Maeo e.a. 2021 (MSSE, 10.1249/MSS.0000000000002523): zittend curlen gaf meer hamstringgroei dan liggend.
  - Kinoshita e.a. 2023 (Front Physiol, 10.3389/fphys.2023.1272106): staand kuitheffen liet de gastrocnemius groeien, zittend vrijwel niet.
  - Kinoshita, Maeo e.a. 2026 (MSSE, 10.1249/MSS.0000000000003957): leg extension liet de rectus femoris groeien, beenpers niet.
  - Larsen e.a. 2024 (J Sports Sci, 10.1080/02640414.2024.2444713): over de heuphoek bij leg extension.
  - Plotkin e.a. 2023 (Front Physiol, 10.3389/fphys.2023.1279170): hip thrust en squat gaven gelijke bilgroei en nauwelijks hamstringgroei.
  - Kassiano e.a. 2025 (IJSM, 10.1055/a-2517-0509): preacher curl gaf vooral distale groei, incline curl vooral proximale.
  - Larsen e.a. 2025 (Front Physiol, 10.3389/fphys.2025.1611468): lateral raise met dumbbell en met kabel gaf gelijke groei.
  - Chaves e.a. 2020 (IJES, 10.70252/FDNB1158): incline bench liet de bovenste borst meer groeien.
  - Gentil e.a. 2015 (10.5812/asjsm.24057): pulldown gaf evenveel elleboogbuigergroei als curls.
  - Maeo e.a. 2023 (triceps boven het hoofd): alleen de samenvatting is gezien.
- EMG zegt hoeveel een spier aan staat, niet hoeveel hij groeit (Vigotsky e.a. 2018). Waar alleen EMG is, krijgt de toekenning hoogstens [Waarschijnlijk]. [Zeker]
- Fractioneel tellen met 1 en 0,5 is het best onderbouwd: Pelland e.a. 2026 (Sports Med, 10.1007/s40279-025-02344-w) testte 1, 0,5 en 0, en 0,5 paste het best. Een gewicht van 0,25 is nergens getest. [Zeker voor 0,5 tegenover 1 en 0. Het is alleen in de samenvatting gezien.]

## Afwijkingen van de huidige indeling die vaker terugkomen

Deze patronen komen in meerdere bijlagen terug. Ze zijn voorstellen; het besluit ligt bij de eigenaar.

1. **Een kleine helper telt nu te zwaar.** Grip (forearms) bij trekken, roeien en heupscharnieren, de core bij persen en push-ups, de hamstrings bij squat, beenpers, lunge, step-up en hip thrust, en glutes en kuiten bij leg curls gaan van 0,5 naar 0,25 of 0. De sterkste grond: Kubo en Plotkin zagen geen hamstringgroei door squat of hip thrust. Voor de rest is de grond [Waarschijnlijk] tot [Gok].
2. **Waar een studie het meet, maakt de lengte uit.** Zittend tegenover liggend curlen, staand tegenover zittend kuitheffen en de rectus femoris bij leg extension tegenover beenpers verschillen gemeten. Seated calf raise gaat daarom van calves 1 naar 0,5; wie de kuit splitst geeft soleus 1 en gastrocnemius 0 tot 0,25. [Waarschijnlijk tot Zeker per geval]
3. **Een houding is meestal vaardigheid, geen volume.** Dat geldt voor vrije handstand, support hold, dead hang, scapular pull-up en de evenwichtsoefeningen. Voorstel: zo'n houding telt niet of hoogstens 0,25 mee voor het weekvolume. Dit sluit aan bij het besluit `2026-11-11-enkel-evenwicht.md`. Of een plank, dead bug of Pallof een halve set waard is, is [Gok].
4. **Een paar drijvers zijn te zwaar of te licht gezet.**
   - front_delts bij incline press gaat van 1 naar 0,5. Bij 45 graden is 1 verdedigbaar; dat is een keuze.
   - Triceps bij dips gaat van 0,5 naar 1. Daarvoor is geen groeistudie, dus [Gok].
   - Lats bij dumbbell pullover gaat van 1 naar 0,5, met chest 0,5 erbij.
   - Hamstrings bij back extension als heupscharnier gaan naar 1; het is de enige oefening met gemeten groei van de lange kop van de biceps femoris.
   - Hamstrings bij deadlift gaan van 1 naar 0,5.
   - side_delts 0,5 komt erbij bij pike en handstand push-up.
5. **Er ontbreken groepen of deelspieren.** Rectus femoris als deelspier van de quadriceps, de heupbuigers (nu dekt quadriceps ze bij L-sit, rollout en sit-up) en de soleus naast de gastrocnemius. `traps`, `upper_back` en `forearms` overlappen; zonder heldere grens tussen die groepen wordt er dubbel geteld.
6. **Groeiprikkel en vermoeidheid zijn twee aparte dingen.** Nordic, RDL, barbell row (onderrug) en eenbenig werk kosten herstel dat niet in de spiergewichten zit. Daarom komt er een apart veld voor vermoeidheid en een beenklasse (zie `Forge bewegingstaxonomie en beenvermoeidheid 2026-12-01.md`).

## Wat het betekent voor de app

- Per oefening is meer nodig dan primary en secondary. Voorstel voor de velden (dit is een ontwerpvraag voor de bouwer en Warden):
  - spiergewichten 1, 0,5 of 0,25;
  - een optionele deelspier;
  - per hoofdspier de lengte waarin hij het zwaarst werkt (lang, middel, kort);
  - de bewijssterkte (gemeten, EMG of anatomisch);
  - de bron-id's;
  - een vlag voor vaardigheid of houding.
- Een spiergewicht veranderen verandert het weekvolume dat de app toont. Logs veranderen niet, want het volume wordt afgeleid. Toch is het een zichtbare wijziging die apart aan de eigenaar voorgelegd wordt.
- De generator gebruikt de lengte en de regio alleen om bewust te kiezen: een tweede oefening voor dezelfde spier krijgt bij voorkeur een andere lengte. Willekeurig kiezen is niet de bedoeling.

## Wat onzeker is

- Voor de meeste oefeningen is geen groei gemeten. Machines, pec deck, kabelflys, hack squat, Spaanse squat, pistolvarianten, front lever, L-sit, tibialis, heupabductie en adductie zijn anatomisch afgeleid. Daar staat [Gok].
- Neumann en Kendall waren niet in te zien. De anatomische afleidingen hebben daarom geen paginaverwijzing.
- PubMed en een paar uitgevers waren vanuit de container niet te openen. Veel is via Europe PMC en samenvattingen gezien; per bijlage staat wat alleen een samenvatting was. Een aantal DOI's van EMG-studies is niet op doi.org bevestigd; dat staat in de bijlagen bij de betreffende bron.
- Fouten in de opdracht die de Scouts vonden:
  - "Maeo 2021 leg extension zittend tegen liggend" is in werkelijkheid Larsen 2024.
  - Campos 2020 is een EMG-studie en meet geen groei.
  - Chaves is van 2020 en niet van 2024.
  - Reiman 2012 staat in Physiother Theory Pract.
  - Vispute 2011 gaat over buikvet.

  Noemt een document deze bronnen nog verkeerd, verbeter het dan bij gebruik.
