OORDEEL: GROEN

Warden, I-233 dagweer, tak `claude/i233-dagweer` (0f0daf4) tegen origin/main. Geen moet-bevindingen; twee zou en een paar kleine. Code niet aangeraakt.

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen (alleen de bestaande waarschuwing in `LegFatigueCard.tsx:28`).
- `npx vitest run`: groen, 13533 tests. De drie weertestbestanden ook groen met `TZ=America/New_York` (68 tests).
- `npm run build`: groen. In `dist/sw.js`: `importScripts("share-target-sw.js","day-weather.js","morning-notice-sw.js")`, dus de volgorde klopt, en `day-weather.js` staat niet in de precache.
- `npm run kaart:vergelijk`: groen (111 schermen gelijk, geen verschil met docs/app-kaart/, invarianten zonder schendingen). `npm run kennisindex:vergelijk`: "Geen verschil met docs/kennisindex/."

## Wat klopt

- `public/day-weather.js`: dagvenster 7 tot en met 22 uur, na 7 uur alleen de rest van de dag (`:88`). Een uur is nat vanaf 0,2 mm en vorst begint bij 0 °C of lager. De kledingregel volgt de gevoelstemperatuur, met regenjas, grip, gladheid en zonnebrand. Een leeg of onleesbaar Open-Meteo-antwoord geeft `[]`. Een uur zonder temperatuur valt weg. Ontbrekende kolommen worden een lege kolom, en dan geldt "niets", geen crash. Puur script, zonder netwerk en zonder opslag.
- Tijdzone: de uren zijn tekst in de tijd van de plek (`timezone=auto`) en worden nooit als `Date` geparsed, dus zomer- en wintertijd doen niets met het venster van 7 tot 22 uur. De omschakeling valt buiten dat venster. De dag rond middernacht: `localDate(now)` met de datumtekst van het uur, en de melding komt alleen tussen de gekozen tijd en 11:00.
- Service worker: tijdsgrens van 8 s met `AbortController` en `clearTimeout` in `finally`. Terugval alleen bij dezelfde plek, op twee decimalen afgerond (`morning-notice-sw.js:147-151`). Alleen `readKey` op `weatherForecast`, geen `writeKey`, dus niets gaat in de weercache van de app. De weerfout zit in een eigen try (geen weer is beter dan geen melding). `LAST_KEY` wordt pas na `showNotification` geschreven, net als voorheen, dus geen dubbele en geen ontbrekende melding. Zonder weer blijven `BODY` en `#/?actie=ochtend` staan.
- Android: `noticeWeatherFor` neemt alleen een voorspelling die bij de melding hoogstens 36 uur oud is (`dayWeather.ts`). `morningKey` bevat `forecast?.fetchedAt`, dus een nieuwe voorspelling plant opnieuw via dezelfde ids van `syncTimedNotices`. Geen dubbele meldingen en geen native code.
- Instellingen: `overviews.dayWeather` en `morningNotice.weather` zijn optioneel en standaard aan (`!== false`, `flag()`). Geen migratie nodig. `cleanMorningNotice` telt een ongeldig weerveld. Elk met een verklaring, een samenvatting en een rij in de groep, met `settingsDiff` voor dagweer.
- Instellingen-foto (644 regels): als je de volgnummers weghaalt, blijft alleen over wat de twee nieuwe ids veroorzaken. Dat zijn de tellingen (+2 instellingen, +2 ids, +1 voorwaarde, +1 advies), `bundel-weer` van 20 naar 21, en zoekresultaten waarin `dagweer` en `ochtendmelding-weer` nu meetellen. De rest is hernummering, en er is niets stil veranderd.
- Geen Forge-bestanden geraakt en geen wijziging in planner of engine-planning. De golden tests zitten in de groene run. Geen `.skip` of `.only`. De weggehaalde `expect`s zijn vervangen door dezelfde verwachting met het nieuwe veld (`weather: true`, "21 van 21").
- Privacy: in de diff staan geen echte coördinaten. Alleen het nagemaakte `50.12345, 4.98765` in `dayWeather.test.ts`. De plek gaat afgerond op twee decimalen naar Open-Meteo, net als `integrations/openMeteo.ts`.
- Ontwerp: alleen tokens (`--color-ink`, `--color-ink-dim`), tekst van minstens 12 px (`text-xs`), een tikdoel van minstens 44 px, en geen gedachtestreepjes (er is een test voor).

## Bevindingen

1. **zou**, `public/morning-notice-sw.js:147-151`: de terugval op het bewaarde weer kent geen leeftijdsgrens, de vooraf geplande Android-melding wel (36 uur, `NOTICE_WEATHER_MAX_AGE_HOURS`). De app haalt 7 dagen op, dus de service worker kan een voorspelling van 5 of 6 dagen oud als het weer van vandaag melden ("Weer van wo 21:10"). Hetzelfde weer zegt dan op twee platforms iets anders. Advies: dezelfde grens van 36 uur in de service worker (een constante in `day-weather.js` die beide lezen), met een test.
2. **zou**, `public/morning-notice-sw.js:140-145` tegen `src/engine/overviewSettings.ts:172-176`: staan alle vier de weeronderdelen uit, dan haalt de app geen weer meer op ("dan gaat er niets naar de weerdienst"). De service worker haalt elke ochtend toch weer voor `homeLocation` bij Open-Meteo, omdat `morningNotice.weather` standaard aan staat. Dat breekt de belofte in het commentaar, en Android zegt in dat geval niets (geen voorspelling). Advies: `morningNotice.weather` laten meetellen in `needsWeather` en het commentaar bijwerken, of in de service worker ook op `needsWeather` letten.
3. **klein**, `public/day-weather.js:127` tegen het besluit `2026-12-01-dagweer.md:21`: de code zegt "minstens de helft" (`>=`), het besluit "meer dan de helft". Eén van de twee gelijktrekken (het besluit niet herschrijven, eventueel in een aanvulling).
4. **klein**, `src/components/icons.tsx:286`: de weerpictogrammen staan tussen het commentaar van `zonderKaart` en zijn pad in, waardoor dat commentaar nu boven `weerZon` staat.
5. **klein**, de tests: er is geen test voor de tijdsgrens van 8 s (een fetch die blijft hangen) en geen test voor een half antwoord, bijvoorbeeld `hourly.time` zonder `temperature_2m` of met kortere kolommen. De code vangt beide op, maar niets legt dat vast.
6. **klein**, ter kennisname: `timezone=auto` geeft de uren in de tijd van de plek, en `now.getHours()` en `localDate(now)` gebruiken de tijd van het toestel. Met Weer volgt je locatie in een andere tijdzone schuift de "rest van de dag" dus een of meer uren. In Nederland speelt dat niet.
7. **klein**, ontwerpkeuze: neerslag loopt van het eerste tot na het laatste natte uur. Een bui om 8 uur en een om 20 uur wordt "Regen 8 tot 21 uur, 2 mm". Dat is verdedigbaar, maar het kan meer regen suggereren dan er valt.

## Niet gecontroleerd

- Echte periodieke sync op een geïnstalleerde PWA en echte vooraf geplande meldingen op een Android-toestel. Beide kan ik hier niet draaien, ze zijn alleen via de tests gecontroleerd.
- Geen screenshot of Lookout-doorloop van de strook. Dat is de rol van Lookout.
- Het native plan `docs/onderzoek/dagweer-native.md` alleen op bestaan gecontroleerd, niet inhoudelijk.

OORDEEL: GROEN
