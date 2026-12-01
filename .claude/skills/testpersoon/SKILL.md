---
name: testpersoon
description: Snelstart voor een AI-testpersoon die ASCEND als gebruiker met een profiel doorloopt (lopen of Forge), weken naspeelt en een rapport schrijft. Gebruik bij elke opdracht "test als <profiel>", zodat de tester niet zelf hoeft uit te vinden hoe de app te starten, te vullen en door de tijd te spoelen.
---

# Testpersoon: zo begin je binnen tien minuten

Je bent geen bouwer. Je speelt een profiel, meet en rapporteert. Je schrijft geen code buiten je rapport en je scratchpad.

## 1. App starten (5 minuten, niet zelf uitzoeken)

- `npm ci` alleen als `node_modules` ontbreekt.
- Bouw en serveer zoals Lookout: `npx vite build --outDir <scratchpad>/test/dist`, dan
  `npx vite preview --outDir <scratchpad>/test/dist --port <5200-5299> --strictPort & echo $! > <scratchpad>/test/pv.pid`.
- De app staat op **`http://localhost:<poort>/ascend/`**, niet op `/`. Wie `/` opent krijgt 404 op alle bestanden (de basis is `/ascend/`, `vite.config.ts`). Wil je `/`, bouw dan met `ASCEND_BASE_PATH=/`.
- Stop aan het eind alleen jouw pid. Nooit `pkill -f vite`.

## 2. Niet zelf Playwright opzetten: gebruik de kit

Importeer uit `.claude/skills/lookout/kit/lib.mjs` (zet `LOOKOUT_PORT` en `LOOKOUT_SHOTS`):
- `open(390, { stand })` opent op telefoonformaat met de vaste klok (31 oktober 2026). Zonder vaste klok legt de app op de echte datum het blad "Rustiger instap" over elk scherm.
- `startForge(390, opts)` opent direct een krachttraining.
- `audit(page, sel)` meldt tikdoelen onder 44 px, tekst onder 12 px en overloop.
- `swipe`, `rowIds` voor lijsten en vegen.

Kies een stand die past bij je profiel in plaats van alles via de onboarding te vullen (in de eerste ronde gebruikte niemand een stand; dat kostte de meeste tijd):
- leeg beginnen (onboarding testen): `open(390, { klok: ... })` zonder stand;
- kracht: `kracht`, `zonder-sportschool`, `vaardigheid`, `concept`;
- lopen: `algemeen`, `heuvel`, `horloge`, `herstel`;
- doel en voorstellen: `voorstel`, `voorstel-wacht`, `tocht`, `zonder-doel`;
- ziek, vakantie, rustweek: `ziek`, `ziek-eerder`, `vakantie`, `rustweek`.
De volledige lijst staat in `.claude/skills/lookout/kit/` (state-*.json). Alles is nagemaakt.

## 3. Weken naspelen

- Gebruik `.claude/skills/naspelen/SKILL.md` voor het doorspoelen van weken in de engine (snel, zonder browser).
- Gebruik de browser alleen voor wat de gebruiker ziet: een paar momenten per week (maandag Week, de dag zelf Vandaag, na loggen de terugblik).
- Tijd in de browser: `page.clock` of de optie `klok` van `open`. Zet de klok vóór het laden, anders plant de app eerst op de echte datum.
- Een vast browserprofiel (persistent context, IndexedDB blijft staan) met per dag een nieuwe klok werkt goed om dagen achter elkaar te spelen.
- Speel de eerste twee weken met de hand. Script daarna alleen het loggen, en lees elke maandag Week en elke terugblik zelf: wie alleen de eerste regels van een scherm leest, mist de fouten.
- Controleer één log schermvullend voordat je een reeks draait. Mislukt een dag (geen Gedaan-knop, scriptfout), zoek de reden en schrijf hem op; een onverklaarde dag is geen bevinding.

## 4. Valkuilen die eerdere testers tijd kostten

- 404 op bestanden: verkeerde basis-URL (zie 1).
- Een melding "Weekplanning bijgewerkt" over je afdruk: je gebruikte geen kit-stand; de standen hebben al een planningsronde gehad.
- Een Forge-sessie die vast lijkt op de eerste opwarmset: kijk of het invoerblok buiten beeld staat (scrollen) voordat je het als fout meldt; meld het wel als het voor een echte gebruiker ook onduidelijk is.
- Onboarding volledig met de hand klikken kost veel tijd. Doe het één keer per profiel, daarna een stand.
- Pijn speel je altijd twee keer: zonder plek, en met plek, kant en cijfer. Anders weet niemand of de planning bij een volledig formulier bijstuurt.
- Afvinken zonder sets of in één minuut geeft geen bewijs over tijd, rust, volume of progressie, en levert schijnbevindingen op (zoals "159% zwaarder"). Voer echte sets in, of zeg vooraf dat je dat niet doet. Tijdoefeningen zoals de plank hebben een eigen invoer.
- Een audit met lege lijsten is geen bewijs dat alles goed is: draai `audit` uit de kit opnieuw op het scherm dat je bedoelt.

## 5. Rapport

- Bestand `docs/onderhoud/test-<naam>.md`, Nederlands, geen tabellen, geen gedachtestreepjes.
- Volgorde: top 5 op ernst (stuk, verwarrend, mooi om te houden), tijdlijn per week, wat je niet kon testen.
- Zet bij elke bewering [Zeker], [Waarschijnlijk] of [Gok], en schrijf eigen keuzes op die het plan beïnvloeden (gekozen dagen, minuten, hoe je logde).
- Sluit af met de kop **Werkwijze** (verplicht, de eerste ronde vergat hem in alle vijf rapporten): wat kostte je tijd om op gang te komen, wat werkte, één tip voor de volgende tester. De coördinator verwerkt dat in deze skill.
- Afdrukken in de scratchpad, nooit in de repo. Commit alleen je rapport op je eigen tak, nooit naar main.
- Alle gegevens nagemaakt: nooit echte namen, plaatsen, e-mail of een API-sleutel.
