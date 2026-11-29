# Nieuwe plek vooraf op Je plekken

Datum: 2026-11-29
Status: aangenomen

## Besluit

Op Je plekken staat de knop Nieuwe plek. Hij opent een blad met een zoekveld, de kaart met één pin, een naamveld en Bewaar plek. Een treffer zet de kaart en de pin op die plaats; een tik op de kaart verplaatst de pin. De plek wordt bewaard zonder kenmerken, met bron `search` als de pin op de treffer staat en anders `map`.

## Reden

Een plek bewaren kon alleen vanaf de kaart van Route voorstellen, dus pas als je een training had. Weet je vooraf waar je wilt lopen, dan leg je de plek nu meteen vast. Laten zien boven uitleggen: één regel onder de kaart ("Tik waar je begint."), verder alleen het veld en de knop.

Standen. Zonder pin of naam is Bewaar plek uitgegrijsd. Ligt de pin binnen 300 m van een bewaarde plek, dan staat er "Hier ligt al {naam}." in plaats van de knop, zodat niets dubbel komt. Mislukt het bewaren (grens 4 s), dan staat er "Bewaren lukte niet. Je plek staat er nog niet." en blijft de pin staan. Lukt het, dan sluit het blad en staat op de pagina "Bewaard: {naam}.". Zoeken heeft de bestaande grens van 8 s.

De kaart opent op de treffer of op Thuis en vraagt nooit om je locatie. Zonder Thuis staat er alleen het zoekveld tot de eerste treffer: het ontwerp noemde "het beeld van de laatste kaart", maar dat beeld wordt nergens bewaard en een kaart zonder plek opent op zee.

De kaart is `RouteMap` met de nieuwe stand `pinPick`: de pin komt van buiten, een tik meldt het punt en de rij met Start hier en Bewaar als plek staat er niet. Er is geen aparte kaartcomponent bijgekomen.

## Alternatieven

Kenmerken vragen bij het maken (vraag 3 van het ontwerp): niet gedaan, met het advies; het is een stap die niemand mist. Een eigen `PlacePickMap`: niet nodig, de stand past in `RouteMap`.

## Bron

`docs/visie/Ontwerp Plekken rest.md`, Stuk 3. Opdracht van de coördinator van 29 november voor bouwronde N.

## Vervangt

Niets. Vult aan: `docs/beslissingen/2026-11-11-plekken-en-routes.md` en `docs/beslissingen/2026-11-29-plekken-routes-bij-de-plek.md`.

## Terugdraaien

Haal de knop Nieuwe plek en `src/components/PlacePickSheet.tsx` weg; de stand `pinPick` in `RouteMap` doet dan niets meer. Bewaarde plekken blijven gewone plekken.
