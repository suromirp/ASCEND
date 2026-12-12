# I-397: script voor de vaste botsingen bij een squash

Datum: 2026-12-12. Besluit: `docs/beslissingen/2026-12-12-bundelen-squash-en-eerder-wisselen.md`.

## Gebruik

Tijdens een lopende `git merge origin/main` die botst: `npm run squash:botsingen`. Daarna `git commit` voor de merge.
Exit 0 als er geen botsing meer openstaat, exit 1 als er nog iets open staat of er geen merge loopt. Het script commit niet.

## Wat het oplost

- `docs/kennisindex/bronnen.json`: een drieweg-samenvoeging op de JSON van beide kanten (de stages `:1:`, `:2:`, `:3:` van git), niet op de tekst. De tekst botst omdat beide kanten midden in een entry eindigen; de JSON van elke kant is wel heel. Beide kanten blijven, de volgorde is die van main met de nieuwe regels van de tak erachter. Verschillen beide kanten dezelfde regel verschillend, dan blijft het bestand gebotst en meldt het script welke regel.
- De gegenereerde kennisindexbestanden (`README.md` en de bestanden per onderwerp): kant van main, daarna `npm run kennisindex`. Dat wacht tot `bronnen.json` is opgelost.
- `src/engine/__snapshots__/instellingen-foto.json`: kant van main, daarna `npx vitest run src/engine/settingsFoto.test.ts -u`.

Elke andere botsing blijft ongemoeid en komt in de melding.

## Wat niet kan

- De kennisindexbestanden worden alleen opnieuw gemaakt als ze botsten of `bronnen.json` botste. Een bestand dat schoon meeging maar door de samenvoeging verouderd is, vangt `npm run kennisindex:vergelijk` (en de test) alsnog.
- Het echte `npm run kennisindex` en de echte snapshotstap draaien in de test niet, daar staan kleine stand-ins voor; de bedrading (juiste bestand, juiste volgorde, `git add`) is wel getest.

## Test

`scripts/squash/botsingen.test.mjs` bouwt in een tijdelijke map een repo met een echt gebotste merge: beide kanten oplossen, een vreemde botsing blijft staan, een echte botsing in `bronnen.json` blijft staan, geen merge, en de samenvoeging zelf.
