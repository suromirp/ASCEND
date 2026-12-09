# Test taal en telefoon

Datum: 2026-12-10 (tak `claude/test-taal`, uitgangspunt main op `d8860fc`)
Rol: testpersoon, geen bouwer. Er is niets gerepareerd; dit rapport is het enige dat is toegevoegd.

## Wat is gedaan en wat niet

- [Zeker] Statisch doorzocht: alle zichtbare teksten in `src/` op gedachtestreepjes, `uppercase`, `slice(` en `MAX_`, knoppen zonder werkwoord, `animation ... infinite`, en elke `async` knop zonder `withTimeout`.
- [Zeker] In de browser (Chromium, touch, vaste klok 31 oktober 2026, geen CPU-vertraging) doorlopen: de vijf tabs (Vandaag, Week, Stand, Ascend, Logboek) en tot 14 bladen per tab (rijen met `data-sheet-from`), met de nagemaakte standen kracht, horloge, ziek, voorstel, tocht en zonder-doel op 360 en 412 px, en algemeen op 390 px. Van 208 weergaven is tekst, knoppen, tikdoel, lettergrootte, overloop, afkapping en `text-transform` gemeten.
- [Zeker] Beweging in Volledig, Rustig en Uit gemeten op Vandaag (kracht, 390 px) met `document.getAnimations()`.
- Niet gedaan: 390 px voor de meeste standen (de crawl bleef hangen en is door mij gestopt), de standen vakantie, herstel en heuvel, de onboarding, het trainingsscherm van Forge, het splashscherm, en bladen die niet via `data-sheet-from` openen. Een schoon resultaat hieronder (bijvoorbeeld "geen tikdoel te klein") geldt dus alleen voor wat is bezocht.
- Eigen keuzes: tabs en bladen alleen geopend, niets ingevuld of gelogd; geen knop met schrijfactie ingedrukt.

## Samenvatting

- Stuk of misleidend: 1 (stil afkappen in de melding Planning aangepast).
- Verwarrend: 6.
- Klein: 6.
- Schoon bevonden: geen gedachtestreepje in zichtbare tekst behalve één (zie klein), geen overloop, geen tikdoel onder 44 px, geen tekst onder 12 px, geen knop met `uppercase`, Rustig en Uit zetten elke lus stil.

## Bevindingen, stuk of misleidend

### 1. De melding Planning aangepast kapt zijn lijst stil af op 6
- Scherm: melding onderin (`ChangeNotice`), opengeklapt.
- Stappen: laat een planningswijziging met meer dan 6 regels gebeuren (bijvoorbeeld een week opnieuw plannen met 11 wijzigingen), tik de melding open.
- Verwacht: alle regels, of "en nog 5". Hetzelfde patroon staat elders goed (`ImpactSheet`: "en nog n andere", `CommittedRangeOffer`: "En nog n.").
- Gezien in de code: `recentChange.lines.slice(0, 6)` zonder melding. Dit is hetzelfde soort fout als "6 van 11" dat de eigenaar vond. [Waarschijnlijk] dit is de bron; niet nagespeeld in de browser omdat ik geen stand met 7 of meer regels had.
- Ernst: stuk (de gebruiker denkt dat dit alles was).
- Bestand: `src/components/ChangeNotice.tsx:119`.

## Bevindingen, verwarrend

### 2. Nog meer lijsten die stil afkappen
Alle [Zeker] uit de code; de zichtbare gevolgen zijn niet in de browser aangetoond.
- `src/components/forge/ExtraSheets.tsx:43`: Oefening erbij toont zonder zoekwoord de eerste 40 (`MAX_REST`), zonder tekst dat er meer zijn of dat zoeken er meer vindt. Verwacht: een regel "Zoek voor meer".
- `src/components/ExerciseCorrectionSheet.tsx:42`: zoekresultaten gekapt op 30 (`MAX_FOUND`), zonder melding. Wie "Niets gevonden" niet ziet en 30 rijen ziet, denkt dat dit alles is.
- `src/components/WatchActivityCard.tsx:309`: kandidaten voor Andere training gekapt op 8, zonder melding. Een geplande training die er hoort te staan kan ontbreken.
- `src/components/stand/IndexCheckCard.tsx:30`: de laatste 5 controles, zonder melding terwijl de zin erboven telt over alle (`checks.length`). De tekst "3 van 7 keer klopte" met 5 regels eronder leest als een fout.
- `src/components/LegFatigueCard.tsx:97` (3) en `src/components/ascend/GoalLabelSheet.tsx:69` (3): top drie zonder woord als er meer zijn. Lager risico omdat het kop-drie lijsten zijn, maar "Werkt nog door" suggereert volledigheid.
- Ernst: verwarrend (bij 7 stil gekapt, bij 40 en 30 mogelijk een gemiste oefening).

### 3. Knoppen die wachten zonder tijdsgrens of zonder uitkomst bij een fout
De regel in `CLAUDE.md` en `bediening-en-beweging.md`: elke knop die wacht heeft een tijdsgrens en een zichtbare uitkomst. Deze hebben dat niet. Alle [Zeker] uit de code; ik heb geen mislukking uitgelokt.
- `src/components/settings/groups/GegevensSheets.tsx:262` Controleren op update: `checkForUpdate()` roept `registration.update()` aan zonder grens (`src/utils/appUpdate.ts:18`). Zonder verbinding die half werkt blijft "Controleren" staan; `setChecking(false)` staat na de await, dus bij een throw ook.
- `GegevensSheets.tsx:312` Nu berekenen en `:347` Ja, alles verwijderen: `setBusy(true)`, `await`, `setBusy(false)` zonder `try/finally` en zonder `withTimeout`. Een fout laat de knop eeuwig op "Bezig" staan, en bij verwijderen blijft het blad open zonder bericht.
- `src/components/settings/groups/DoelSheets.tsx:170` Bevestigen: zelfde patroon (`setBusy`, `await restartProgram`, geen `finally`, geen grens); `:56` `await plan.changeSetting` zonder grens.
- `src/components/forge/ProgramProposal.tsx:155` Akkoord: `setSaving(true)`, `await onAccept(stored)`, `close()` zonder `try/catch`; bij een fout blijft "Opslaan…" staan en niemand ziet waarom.
- `GegevensSheets.tsx:41` Back-up maken en `:81` Map kiezen: wel `finally`, maar geen `withTimeout`; `exportData` en `chooseBackupFolder` kunnen aan de kiezer van het systeem hangen.
- `src/components/WeekReplanRow.tsx:60`: `applyWeekReplan(plan)` zonder grens (de berekening heeft er wel een).
- Ernst: verwarrend tot stuk, afhankelijk van of het opslaan echt kan haperen. Dit is geen cosmetica; de app zegt zelf dat dit nooit mag.

### 4. Engelse namen en woorden in Nederlandse tekst
- [Zeker] Een krachtblok maakt sessies "Full body A", "Upper B", "Lower A" (`src/engine/krachtblokDraft.ts:136-141`, dagnaam in `src/engine/weekFromRules.ts:104-109`: "Full body, zware benen", "Upper", "Lower licht", en `src/engine/krachtblokWizard.ts:273` "Full body, {n} keer", `src/utils/splitLabel.ts:4-9`: "Upper / lower", "Push / pull / legs"). Naast de vaste sjablonen "Bovenlichaam A" en "Benen A" levert dit precies de mix die de eigenaar zag. Verwacht: Bovenlichaam, Benen, Hele lichaam of een afspraak dat het vak Engels blijft. De stemgids (regel 5) noemt alleen 1RM, RIR, tempo, fartlek, zone 2 en step-down als Engels.
- [Zeker] "Sets en herhalingen: 3 keer 5 per been" in een voorstelblad (algemeen, Ascend) en "{n} sets per week" in `src/engine/krachtblokDraft.ts:126`. "Sets" naast "herhalingen" en "keer" is drie woorden voor één ding (stemgids 5).
- [Zeker, bedoeld] Oefeningnamen blijven Engels per besluit `2026-10-22-oefeningnamen-engels.md`. Maar de ladders (Ascend, vaardigheid) mengen: "Squat op één been" als titel, "Assisted Pistol Squat" als stap, "Pull-Up With Added Weight" naast "Optrekken". Als zin: "Zet Assisted Pistol Squat in Benen A (zwaar)?" heeft drie talen in een zin. Alleen een signaal, geen fout tegen het besluit.
- [Zeker] "Calisthenics" als eyebrow en categorie ("Calisthenics · Algemeen") in Ascend (stand algemeen, 390 px).
- [Zeker] Het citaat op Vandaag is Engels: "If you want to improve, be content to be thought foolish and stupid with regard to external things." Het is een citaat, maar de stemgids kent geen uitzondering; vermoedelijk bedoeld. [Gok] een Nederlandse vertaling of een uitzondering in de gids.
- Ernst: verwarrend (de eerste), klein (de rest).

### 5. Dubbelzinnige knop "Bekijk"
- Scherm: Vandaag, kaart van de coach, en de eerste adviesstap. Stand kracht, 360 px.
- Gezien: een knop met alleen "Bekijk" (`src/components/CoachCard.tsx:113` en `:161`, `src/components/FirstAdviceHost.tsx:190`). Er staat een aanhef boven, maar de knop op zich zegt niet wat je bekijkt. Verwacht: werkwoord plus onderwerp ("Bekijk het voorstel"), of de reden vastleggen in een stemregel; vaste woorden kent de gids niet voor Bekijk.
- Ernst: verwarrend. Ook vaag: "Anders" (Vandaag), "Alle taken", "Meer uitleg". Die laatste twee zijn in de context acceptabel.

### 6. Beweging in Volledig: twee lussen buiten de uitzondering
De regel: geen lus, behalve de adem van de missiekaart (`bediening-en-beweging.md`, Nooit).
- [Zeker] `src/index.css:975` en `src/components/forge/SessionPill.tsx:109`: `.mx-pill-dot` pulseert eindeloos (3 s) in de trainingspil van Forge in Volledig.
- [Zeker] `src/index.css:471-491`: het splashlogo (`ambient`, `AscendSplashLogo.tsx`) pulseert, ademt en laat een lichtpunt reizen, eindeloos, zolang het scherm staat. Het splash is kort, maar de regel geeft hier geen uitzondering voor.
- [Zeker] Gemeten op Vandaag: Volledig heeft precies één oneindige animatie, de missiekaart (`mx-breathe`, 4 s), en dat is de toegestane. Rustig en Uit hebben op Vandaag geen enkele lopende of eindeloze animatie. [Waarschijnlijk] de twee lussen hierboven stoppen in Rustig en Uit via `data-motion` (CSS erop gelezen, niet in de browser geprobeerd).
- Ernst: klein tot verwarrend (tegen een harde regel; zichtbaar effect gering).

## Bevindingen, klein

### 7. Een gedachtestreepje in zichtbare tekst
- `src/data/modalities.ts:375`: `durationHint` met een enkel gedachtestreepje (U+2013) als duur van "Volledige rust". Verwacht: leeg of "Geen duur". Elders in `src/` staan alleen streepjes in commentaar en in reguliere expressies die ze juist herkennen. Zichtbaar waar `durationHint` wordt getoond; niet getoond in een weergave die ik bezocht heb, dus [Waarschijnlijk] zichtbaar.

### 8. Eyebrow in hoofdletters en afwijkende dagnaam
- `src/components/ui.tsx:175` (`Eyebrow`): `uppercase`. Dit is een label, geen knop, dus het schendt de regel voor knoppen niet. Ik meldde geen enkele echte knop met uppercase (gemeten op alle 208 weergaven). Wel: "ZA 31 oktober" en "WO 28 oktober" in hoofdletters terwijl dezelfde dag in de lijst "Wo 28" heet; [Gok] bedoeld, maar het leest als twee stijlen.

### 9. Afgekapte tekst op 360 px
- [Zeker] Met een ellipsis: "Beenindex: fris" (Vandaag en Week, stand horloge, 85 px breed tegen 78 px ruimte), "Hardloopwedstrijd" (Ascend en Logboek, stand voorstel), "zo 1 nov · Lange duurloop" (Ascend), "Assisted Pistol Squat in Benen A (zwaar)" (Ascend, algemeen, op 390 px). De eerste is een feit dat je niet volledig leest; de andere zijn lange namen en acceptabel als de volle tekst een tik verder staat. Controle of de volle tekst bereikbaar is: niet gedaan.
- Ernst: klein.

### 10. Opvallende waarde: "0 min van 150 uur"
- Scherm: Ascend, stand tocht, 360 px, coachregel "Hier is nog het meeste te winnen: langste dag, 0 min van 150 uur."
- Gezien: een langste dag van 150 uur is geen dag. [Gok] de stand heeft een foutieve eis (`need` in minuten, 9000), of `goalReadiness.ts:314` rekent `dayMinutes * share` verkeerd; niet uitgezocht. Het kan een artefact van de nagemaakte stand zijn.
- Ernst: verwarrend als het ook in een echte stand voorkomt.
- Bestand: `src/engine/goalReadiness.ts:314-320`.

### 11. Zichtbare tekst die ik niet kon verifiëren
- Het opstartvenster en de onboarding (`StartWizard`) heb ik niet doorlopen; de knoppen Terug/Volgende/Verder zijn conform de vaste vorm maar "Verder" en "Volgende" naast elkaar (`StepFrame.tsx:54`, `StartWizard.tsx`, `ForgeHeader.tsx:75`) is dubbel voor één ding (stemgids 5). [Gok]

## Wat goed was

- [Zeker] Geen overloop op 360, 390 of 412 px in alle 208 weergaven.
- [Zeker] Geen tikdoel onder 44 bij 44 px en geen tekst onder 12 px in wat ik bezocht heb.
- [Zeker] Geen knop met hoofdletters; vaste woorden Akkoord, Liever niet, Niet nu, Annuleren, Begrepen kwamen voor zoals bedoeld.
- [Zeker] Lijsten in `ProposalSheet`, `ImpactSheet`, `WeekNotice`, `CommittedRangeOffer`, `DoneStep` en `WatchAlignCard` melden wel dat er meer is.

## Werkwijze

- Wat kostte tijd: `gh` en GraphQL werken niet; de repo moest via `add_repo` en een gewone clone. De kit importeert Playwright uit `/opt/node22/...`, wat hier klopt. De eigen crawl met `button[data-sheet-from]` was snel te schrijven maar elke weergave kost ongeveer een seconde, dus tien standen op drie breedtes past niet in een uur; ik koos 360 en 412 px en liet 390 px grotendeels weg.
- Wat werkte: eerst grep op `slice(`, `MAX_`, `uppercase` en `infinite`, dan pas de browser. Een eigen verzamelfunctie (tekst, `text-transform`, afkapping) per weergave en daarna een analyse over alle regels vond meer dan kijken.
- Eén tip voor de volgende tester: gebruik `document.getAnimations()` per `data-motion`-stand om lussen te meten, en draai de crawl per stand in een eigen proces (parallel gaat, met zes tegelijk bleef een deel hangen). Zet `data-motion` zelf op `<html>` om Rustig en Uit te testen zonder de instelling te openen.
