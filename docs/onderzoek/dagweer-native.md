# Vers weer in de Android-app en op de widget (dagweer native)

Datum: 2026-12-01. Hoort bij `docs/beslissingen/2026-12-01-dagweer.md` (I-233, deel B).

## Wat er nu is

- In de browser (geïnstalleerde PWA) haalt de service worker bij de periodieke sync vers weer voor de ochtendmelding, met `public/day-weather.js`.
- In de Android-app (Capacitor) plant de app de ochtendmeldingen vooraf als local notifications. Het weer erin komt uit de bewaarde voorspelling van de laatste keer dat de app open was (hoogstens 36 uur oud). Opent de eigenaar de app een paar dagen niet, dan komt de gewone vraag zonder weer.
- De widget (`TodayWidgetProvider.java`, gevuld via `WidgetBridgePlugin`) toont geen weer.

## Waarom niet nu gebouwd

`@capacitor/background-runner` draait een JavaScript-bestand in een eigen omgeving (geen DOM, geen IndexedDB, wel `fetch`, een eigen sleutelopslag en meldingen) op een interval dat Android zelf bepaalt (WorkManager, minstens 15 minuten, vaak veel later bij Doze en batterijbesparing). Dat betekent:

- een nieuwe native plugin, dus native niveau 10 (`android/native-level.txt`, `native-plugins.json`) en een nieuwe APK;
- de runner kan IndexedDB van de webview niet lezen: de plaats en de schakelaars moeten de app bij elke wijziging in de sleutelopslag van de runner zetten;
- of de taak op tijd draait, met Doze, een fabrikantschil en batterijbesparing, valt alleen op een echt toestel te zien.

Zonder toestel-test is dat niet verantwoord: een fout zie je pas als de melding een ochtend wegblijft of dubbel komt.

## Het plan

1. Plugin `@capacitor/background-runner` erbij, native niveau 10. In `capacitor.config` een runner met `src: 'runners/day-weather-runner.js'`, `event: 'dagweer'`, `repeat: true`, `interval: 60` (minuten), `autoStart: true`.
2. `day-weather-runner.js` laadt dezelfde regels als `public/day-weather.js`. De runner kent geen `importScripts`: de bouwstap plakt `day-weather.js` vóór de runnercode (een regel in `vite.config.ts` of een klein script in `scripts/`), zodat er één bron blijft.
3. De app zet bij elke wijziging van plaats of schakelaars de afgeronde plaats (2 decimalen), `morningNotice` en `overviews.dayWeather` in de sleutelopslag van de runner (`BackgroundRunner.dispatchEvent` of `CapacitorKV`).
4. De runner haalt tussen 5 en 10 uur één keer vers weer (`dayForecastUrl`, `hoursFromOpenMeteo`), zet de zin (`noticeText`) in de sleutelopslag en vervangt de geplande ochtendmelding van vandaag door een met verse tekst, met hetzelfde nummer als `deviceNotices.morningNoticeSchedule`.
5. Widget: een veld `weather` in de SharedPreferences "ascend_widget" (via `WidgetBridgePlugin.update`), één regel onder de missie, bijvoorbeeld "-1 tot 8°, regen 14 tot 17 uur". De runner schrijft hetzelfde veld met de verse zin; de widget leest het bij zijn volgende verversing. De tijd van ophalen staat erbij.
6. Terugval blijft wat nu is: lukt de runner niet, dan heeft de melding het bewaarde weer of de gewone tekst.

## Wat de eigenaar op het toestel test

1. De nieuwe APK installeren (native niveau 10) en de app één keer openen met een plaats gekozen.
2. De app twee dagen niet openen. Komt de ochtendmelding met weer, en met een tijd van die ochtend (niet van twee dagen terug)?
3. Vliegtuigstand de avond ervoor aan, 's ochtends uit: komt de melding, met het bewaarde weer en zijn tijd, of zonder weer?
4. Batterijbesparing aan: komt de melding nog, en hoe laat?
5. De widget: staat er een weerregel, en klopt hij met Vandaag?
6. De ochtendvraag uitzetten: komt er daarna echt geen melding meer, ook niet van de runner?

## Advies

Pas bouwen bij een volgende APK-ronde, met deze zes stappen als test. Tot dan doet de vooraf geplande melding met het bewaarde weer het meeste werk.
