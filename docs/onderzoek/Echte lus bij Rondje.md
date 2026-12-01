# Echte lus bij Rondje

Datum: 1 december 2026. Onderzoek bij het ontwerp `docs/visie/Echte lus bij Rondje.md` en het besluitvoorstel `docs/beslissingen/2026-12-01-echte-lus.md`.

## De vraag

De eigenaar meldt dat Rondje al weken geen rondje geeft: de lus is duidelijk korter dan gevraagd, heeft uitstulpingen waar je heen en weer terug loopt, en eronder staat een lange oranje zin over de kaart. Hij wil een echte lus zonder heen en weer. De lengte mag daarvoor iets meer of minder zijn, met een korte melding. Dit stuk zoekt de oorzaak, meet hem na en kijkt hoe andere lusmakers het oplossen.

## Hoe het nu werkt

Rondje is `style 'adventure'` in `src/engine/routePlanner.ts#proposeAdventure`. ASCEND rekent zelf geen route uit over een wegennet. Het kiest tussenpunten en vraagt een externe router (BRouter, profiel `hiking-mountain`; reserve Valhalla) om daar een wandelroute doorheen te leggen.

- Met een kaart van de omgeving (Overpass, `models/nearbyTerrain.ts`) zijn de tussenpunten heuveltoppen, hellingen en middens van paden. Zijn het er te weinig, dan vult `padVias` aan met punten op een cirkel (`ring()`).
- Zonder kaart zijn het drie punten op een cirkel, altijd beginnend in het noorden.
- Er zijn hooguit drie aanroepen (`MAX_ROUTE_CALLS`), met een seconde ertussen, binnen dertig seconden in totaal.
- Na elke aanroep telt `routeGeometry.ts#deadEnds` de takken (een stuk van minstens 80 m dat je in en weer uit loopt). Ligt een tussenpunt binnen 300 m van zo'n tak (`viaAtDeadEnd`), dan laat de planner dat punt vallen en vraagt hij opnieuw.
- De lengte moet binnen min 10 en plus 3 procent vallen (`SHORT_LIMIT`, `overLimit`); binnen 12 procent heet het dichtbij genoeg (`CLOSE_ENOUGH`).
- `better()` kiest tussen pogingen: eerst minder takken, dan dichter bij de afstand.

## De oorzaak

Vier dingen samen, in volgorde van gewicht.

1. **Een tussenpunt is een willekeurige plek, geen plek op een doorgaande weg.** De router zet het punt op de dichtstbijzijnde weg. Is dat een doodlopend pad, een oprit of een steeg, dan loopt de route erin en er weer uit. Dat is de uitstulping. Het geldt voor cirkelpunten, voor heuveltoppen en voor middens van paden.
2. **De reparatie maakt de lus korter en platter.** Wie een punt laat vallen houdt een lus over twee punten over, en daarna over één. Een lus over één punt is heen en terug. De lengte zakt bij elke stap en de twee armen komen op elkaar te liggen.
3. **Er is maar één richting.** De cirkel begint altijd in het noorden. Ligt daar water, spoor of een bedrijventerrein, dan is er geen tweede kans.
4. **Smalle band, weinig pogingen.** Plus 3 procent is krap. Een lus die 5 procent te lang is en schoon, verliest nu van niets, en de drie aanroepen gaan op aan bijsturen van de lengte.

## Nagemeten

Gemeten op acht afgeronde punten in Nederlandse steden en dorpen (A tot H; geen plek van de eigenaar), elk met 5,5 en 10 km, dus zestien gevallen. Zonder kaart van de omgeving, tenzij vermeld. De router is de openbare BRouter-server.

- **Zoals het nu gaat:** 13 van de 16 eerste aanroepen hebben minstens één tak. Het eindvoorstel heeft in 8 van de 16 gevallen nog een tak en ligt in 6 van de 16 buiten de band.
- **Het beeld van de eigenaar, nagespeeld op punt A met 5,5 km:** eerste aanroep 6,00 km met een tak; punt laten vallen, 5,53 km met een tak; nog een punt laten vallen, 4,15 km waarvan 49 procent dubbel gelopen. Dat is precies wat hij ziet: ruim een kwart te kort en twee armen op elkaar.
- **Met kaart (alleen punt B kon; zie Niet gecontroleerd):** 5,5 km gevraagd, 4,18 km gekregen, een tak, 13 procent dubbel, zeven tussenpunten. Meer punten uit de kaart geeft dus niet vanzelf een betere lus.

Wat helpt, apart gemeten:

- **De router de punten zelf laten rechtzetten.** BRouter kent de profielparameter `correctMisplacedViaPoints` (met `correctMisplacedViaPointsDistance`, standaard 400 m). Staat hij aan, dan slaat de router het uitstapje naar een tussenpunt over als de route er toch langs komt. Eerste aanroep schoon in 11 van de 16 in plaats van 3 van de 16. Aan het eind blijft in 2 van de 16 een tak over: takken langer dan 400 m.
- **Zelf snoeien.** `withoutDeadEnds` knipt elke tak uit de lijn. Altijd nul takken, maar de lus wordt korter met de lengte van de takken.
- **Meer richtingen en nooit een punt laten vallen.** Cirkel in drie richtingen (0, 120 en 240 graden), correctie aan, snoeien, en de lengte bijsturen door de straal te schalen met gevraagd gedeeld door gekregen: 16 van de 16 zonder tak, hooguit 7 procent dubbel, 15 van de 16 binnen 10 procent van de gevraagde afstand, gemiddeld 1,7 aanroepen. De ene uitschieter (punt H, 10 km) springt tussen 8,5 en 11,6 km: daar ligt een barrière en bestaat geen lus van 10 km in die richting.
- **Met kaart, punt B:** cirkelpunten die elk naar het dichtstbijzijnde pad of de dichtstbijzijnde helling schuiven (binnen 0,35 keer de straal): 6 van de 6 proeven schoon en binnen ongeveer 10 procent.

Wat niet werkte: tussenpunten wegstrepen nadat de lus al was aangevuld. Dat gaf scheve, korte lussen. De les: eerst de vorm (de cirkel), dan pas de kaart laten trekken.

## Hoe anderen het doen

- **BRouter rondrit (`engineMode=4`).** Bestaat sinds versie 1.7.8, met `roundTripDistance` (een straal, geen lengte), `direction`, `roundTripPoints` en `allowSamewayback`. Binnenin doet het hetzelfde als wij: punten op een halve cirkel en daar doorheen routeren. De lengte is onvoorspelbaar: in de proef gaf dezelfde straal op twee plekken 27,4 en 5,4 km. Niet bruikbaar als basis; de parameter voor het rechtzetten van punten wel. Bron: `docs/developers/android_service.md` en `RoutingEngine.java` in github.com/abrensch/brouter, online nagelezen.
- **GraphHopper `round_trip`.** Vraagt een afstand en een zaadje. Kiest punten op een cirkel en legt de route in stukken, waarbij een al gebruikte weg zwaarder weegt, zodat de terugweg vanzelf een andere wordt. Dat is de nette oplossing, maar hij zit in de router zelf en de openbare dienst vraagt een sleutel. Uit kennis, niet opnieuw nagelezen.
- **openrouteservice `round_trip`.** Zelfde opzet (lengte, aantal punten, zaadje), ook met sleutel. Uit kennis.
- **Gemsa, Pajor, Wagner en Zündorf, "Efficient Computation of Jogging Routes" (2013).** Het vakartikel. Twee dingen zijn bruikbaar: de maat (het aandeel dat je twee keer loopt, daar "sharing") en de eis dat de lengte binnen een band rond het doel valt, niet erop. Een goede lus is daar: binnen de band, weinig dubbel, liefst rond. Uit kennis.
- **RouteLoops en vergelijkbare hobbyprojecten.** Punten op een cirkel, routeren, en daarna de "staartjes" eruit knippen. Dat is ons snoeien. Uit kennis.
- **Valhalla en OSRM** kennen geen rondrit. Valhalla heeft ook geen correctie van tussenpunten; daar blijft alleen het eigen snoeien.

Wat ze gemeen hebben: de vorm komt uit een cirkel, de lengte is een band en geen punt, er zijn meerdere kandidaten (richting of zaadje) en dubbel lopen is een meetbare maat. Niemand repareert een tak door een punt weg te gooien.

## Conclusie

De uitstulpingen komen niet van een trage kaart of van de router. Ze komen van onze eigen keuze van tussenpunten en van een reparatie die de lus afbreekt. Het is op te lossen zonder andere router, zonder sleutel en zonder meer aanroepen dan nu: router laten rechtzetten, zelf snoeien, nooit een punt laten vallen, meer richtingen proberen en de lengte een ruimere band geven.

## Niet gecontroleerd

- De kaart van de omgeving was vanuit de werkomgeving niet op te halen (Overpass onbereikbaar). Alleen voor punt B lag er een kaart klaar. De cijfers met kaart rusten dus op één plek.
- Bergen: alle punten liggen in Nederland. Op een bergrug is een tak naar een top soms juist de bedoeling; het ontwerp houdt daar rekening mee, de meting niet.
- De bronnen buiten BRouter zijn uit kennis beschreven en niet opnieuw online nagelezen.
- De plek van de eigenaar is niet gebruikt. De proef op punt A geeft hetzelfde beeld, maar is niet zijn route.
