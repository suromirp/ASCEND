// Only loads in the settings or when you tap the i (data/settingsHelpKeys.ts), so it is no part of the start of the
// app.

import { offlineText } from '../../../../text/offline';
import { settingsText } from '../../../../text/settings';
import { creatineText } from '../../../../text/creatine';
import { forgeLockText } from '../../../../text/forgeLock';
import { doneText } from '../../../../text/doneScreen';
import { AERIAL_CACHE } from '../../../../integrations/aerialImagery';
import { inDutch } from '../../../../text/language';
import { routeWayText } from '../../../../text/routeWay';
import { AERIAL_LIMIT_MS, MAP_SOURCE_LIMIT_MS } from '../../../route/routeMap';
import type { SettingsHelp } from '../../../../data/settingsHelp';
import { LEGS_AFTER_TEST_NOTE } from '../today/todayCardDefs';
import { RUN_INSIGHT_NOTE } from '../today/todayInsightDefs';
import { ADVICE_SHEET_NOTE } from '../today/todayMissionDefs';

// These help texts are Dutch only, so the sentence about the photo is too.
const PHOTO_SOURCES_LINE = inDutch(() => routeWayText.photoSources);

export const TODAY_HELP: Record<string, SettingsHelp> = {
  kaarten: {
    title: 'Kaarten op Vandaag',
    lead: 'Een profiel zet de losse schakelaars in één keer. Je training staat altijd op Vandaag.',
    points: [
      { head: 'Alles laten zien', text: 'alle kaarten, zoals het advies.' },
      { head: 'Belangrijkste kaarten', text: 'je training, de ochtendcheck en het weer. Weekterugblik, citaat, ochtendkaart en geluid gaan uit.' },
      { head: 'Alleen je training', text: 'ook de ochtendcheck, het weer en de vraag hoe je lijf voelt gaan uit. Aangepast betekent dat je schakelaars bij geen profiel passen.' },
    ],
  },
  'boven-missie': {
    title: 'Kaarten boven de missie',
    lead: 'Je missie staat binnen twee seconden in beeld. Daarom staat er normaal hoogstens één kaart boven, en nooit meer dan twee.',
    points: [
      { head: 'Altijd boven', text: 'ziek gemeld, de vraag of je ziek wordt en een weerwaarschuwing.' },
      settingsText.aboveMissionPlan,
      { head: 'Direct onder de missie', text: 'de ochtendvraag: een vraag is een taak van vandaag.' },
      { head: 'Onder Je dag', text: 'elk ander advies over je planning, de vraag Niet gedaan?, de back-up en wat er boven geen plek had, in vaste volgorde.' },
    ],
  },
  'avond-ervoor': {
    title: 'De avond ervoor',
    lead: 'Vanaf de gekozen tijd (standaard 20:00) een kaart onder je missie met wat je voor morgen klaarlegt.',
    points: [
      { head: 'Wat erop staat', text: 'hoogstens vier regels: weer en kleding, een lampje, de rugzak, drinken, je horloge of de route.' },
      { head: 'Wanneer niet', text: 'op een rustdag, bij vakantie of ziek, en als er niets klaar te leggen valt.' },
      { head: 'Planning', text: 'de kaart is alleen tekst en verandert niets aan je planning.' },
      { head: 'Nieuwe plekken', text: 'vanaf deze tijd zet ASCEND niets nieuws meer op vandaag. Dat geldt ook als deze kaart uit staat.' },
    ],
  },
  ochtendcheck: {
    title: 'Ochtendcheck',
    lead: 'Een korte vraag over je benen, energie en slaap, voor je training.',
    points: [
      { head: 'Moe', text: 'dan kan er een rustiger dag als voorstel komen.' },
      { head: 'Pijn', text: 'een pijnplek van de laatste twee weken blijft altijd gevolgd, ook als dit uit staat.' },
      { head: 'Horloge', text: 'slaap en hartslag kun je erin laten meetellen bij Lijf en horloge.' },
    ],
  },
  'benen-na-test': {
    title: 'Benen vragen na een test',
    lead: LEGS_AFTER_TEST_NOTE,
    points: [
      { head: 'Waarom', text: 'de zwaarte van een test is bijna altijd 9 of 10 en zegt weinig over je herstel. Hoe je benen de ochtend erna voelen, zegt meer.' },
      { head: 'Wat je ziet', text: 'één zin over je test of wedstrijd van gisteren en de vier keuzes, zonder dat er een is voorgekozen.' },
      { head: 'Uit', text: 'een ochtend als alle andere, met het voorstel uit je beenindex.' },
    ],
  },
  'vragen-na-loop': {
    title: 'Vragen na je loop',
    lead: 'Vinkt je horloge een training af, dan staat bovenaan Je dag de rij Hoe ging het?. Die opent een blad met de vragen.',
    points: [
      { head: 'Kort', text: 'Beter, Normaal of Slechter, pijn en de zwaarte. Je gewicht na, inkorten en de tekst voor Strava staan achter Meer.' },
      { head: 'Alles', text: 'alles onder elkaar, zonder Meer.' },
      { head: 'Zwaarte', text: 'staat altijd in de eerste stap, met de waarde van je horloge als die er is. Zonder zwaarte telt je belasting de zwaarte van het plan.' },
      // The 72 hours equal engine/core/autoTick.ts#QUESTION_HOURS; afterRun.test.ts keeps them together.
      { head: 'Hoe lang', text: 'de rij staat er tot je antwoordt, hoogstens 72 uur na het afvinken. Sluiten met Niet nu laat hem staan. Daarna verdwijnt hij; je training blijft in je logboek.' },
    ],
  },
  lijfvraag: {
    title: 'Hoe voelt je lijf?',
    lead: 'Een kaart op Vandaag vraagt hoe je lijf voelt en zegt wat kan helpen. Je planning verandert er niet door.',
    points: [
      { head: 'Alleen als er reden is', text: 'een open pijnmelding, een zware week voor je benen, of twee dagen na een tocht of wedstrijd. Hoogstens een keer per week.' },
      { head: 'Elke week', text: 'ook zonder reden, op de dag van de weekterugblik.' },
      { head: 'Uit', text: 'geen kaart. Op Lichaam meld je altijd zelf wat je voelt. Pijn in je benen blijft een hint geven bij zware beentrainingen.' },
    ],
  },
  'reistaak-vandaag': {
    title: 'Reistaak op Vandaag',
    lead: 'De taken van je reis lopen over weken. Ze staan bij je doel op Ascend, met de taak van nu.',
    points: [
      { head: 'Alleen in de laatste week', text: 'de taak komt in Je dag in de week dat hij nog net kan. Niet nu laat hem open op Ascend.' },
      { head: 'Elke week', text: 'de taak van deze week staat elke week in Je dag, zoals eerder.' },
      { head: 'Nooit', text: 'Vandaag zegt niets over je reis.' },
    ],
  },
  'scherm-na-training': {
    title: doneText.setting.title,
    lead: doneText.setting.help.lead,
    points: [{ head: doneText.setting.help.offHead, text: doneText.setting.help.off }],
  },
  citaten: {
    title: 'Citaat na een training',
    lead: 'Een citaat op het rustige scherm als je een training afrondt.',
    points: [
      { head: 'Uit', text: 'haalt alleen het citaat weg, de rest van het scherm blijft.' },
      { head: 'Onderaan Vandaag', text: 'het citaat onderaan Vandaag heeft een eigen keuze.' },
    ],
  },
  dagcitaat: {
    title: 'Citaat op Vandaag',
    lead: 'Het citaat onderaan Vandaag, elke dag een ander. Het advies is de taal van de app. Een tik wisselt van taal.',
    points: [
      { head: 'Engels', text: 'de gangbare Engelse vertaling. Een paar spreuken blijven Latijn.' },
      { head: 'Nederlands', text: 'onze eigen vertaling, waar die er is.' },
      { head: 'Uit', text: 'geen citaat op Vandaag. Het citaat na een training heeft een eigen schakelaar en volgt deze taal.' },
    ],
  },
  geluid: {
    title: 'Geluid',
    lead: 'Je hoort een alarm als een afteltimer afloopt, bijvoorbeeld bij rekken.',
    points: [
      { head: 'Na een training', text: 'een klank als je een training afrondt.' },
      settingsText.openingSound,
      { head: 'Forge', text: 'het rustsignaal van Forge stel je in bij Forge.' },
    ],
  },
  lichterbenen: {
    title: 'Lichter bij vermoeide benen',
    lead: 'Na spierpijn of een zware loop krijg je een lichtere beendag of een dag later als voorstel. Jij kiest.',
    points: [
      { head: 'Met een voorstel', text: 'een kaart op Vandaag bij een zware beendag met spierpijn, een harde loop eerder die dag of een hoge beenindex. Lichter, een dag later of Liever niet. Bij een harde loop van vandaag alleen een dag later.' },
      { head: 'Wat Lichter is', text: 'minder gewicht, zeker 3 herhalingen over en een set minder (niet bij Alleen gewicht), alleen bij oefeningen die je benen belasten.' },
      { head: 'Alleen een regel of uit', text: 'de regel noemt wat er opvalt, zonder knoppen. Uit zet ook de regel bij het verplaatsen van een beendag uit.' },
    ],
  },
  'lichterbenen-hoe': {
    title: 'Hoe licht',
    lead: 'Wat Lichter doet met een beendag.',
    points: [
      { head: 'Standaard', text: 'zeker 3 herhalingen over. Van elke oefening met drie sets of meer vervalt de laatste.' },
      { head: 'Alleen gewicht', text: 'zeker 3 herhalingen over, alle sets blijven staan.' },
      { head: 'Extra licht', text: 'zeker 4 herhalingen over en een set minder.' },
    ],
  },
  'korter-vandaag': {
    title: 'Minder tijd vandaag',
    lead: 'Minder tijd vandaag? Kies in het menu van je missie 30, 45 of 60 minuten. Je krijgt dezelfde training korter als voorstel.',
    points: [
      { head: 'Kernsets', text: 'bij kracht alleen de kernoefeningen. Past de kern niet in je tijd, dan doe je per kernoefening een set minder. In Forge sla je de rest zelf over. Bij een tempoloop of intervallen worden inlopen en uitlopen korter.' },
      { head: 'Minder van alles', text: 'bij kracht een set minder per oefening. Bij een loop met blokken minder herhalingen in hetzelfde tempo.' },
      { head: 'Altijd', text: 'eerst een voorstel, pas na Akkoord verandert er iets. Ongedaan maken zet het terug. Een test of wedstrijd kan niet korter.' },
    ],
  },
  'bundel-meldingen': {
    title: 'Meldingen',
    lead: 'Welke meldingen je op je telefoon krijgt, en wanneer.',
    points: [
      { head: 'In de browser', text: 'alleen de ochtendvraag, en Chrome kiest het precieze moment.' },
      { head: 'In de Android-app', text: 'ook het einde van je rust, de weekmelding en de creatine-herinnering. Ze trillen zoals je Trillen hebt staan, behalve de creatine-herinnering: die is altijd stil. Het einde van de rust volgt het signaal van Forge.' },
      { head: 'Alles lokaal', text: 'de meldingen worden op je telefoon bedacht. Er gaat niets naar een server.' },
    ],
  },
  ochtendmelding: {
    title: 'Ochtendvraag',
    lead: 'Een melding in de ochtend met de vraag hoe je je voelt. Tik erop en het blad staat open.',
    points: [
      { head: 'Tijdstip', text: 'bij benadering. Chrome bepaalt het moment op de achtergrond. De melding komt na de tijd die jij kiest, en niet na elven.' },
      { head: 'Alleen geïnstalleerd', text: 'op Chrome voor Android, met ASCEND op je beginscherm. Kan het niet, dan krijg je de vraag als je de app opent.' },
      { head: 'Toestemming', text: 'je telefoon vraagt of ASCEND meldingen mag sturen. Er gaat niets naar een server.' },
    ],
  },
  'rust-melding': {
    title: 'Einde van de rust',
    lead: 'Een melding als je rust in Forge om is, ook met je scherm uit of met muziek aan.',
    points: [
      { head: 'Op de seconde', text: 'met de toestemming Exacte wekker. Zonder kan Android hem een paar minuten later laten komen.' },
      { head: 'Scherm aan', text: 'dan geeft Forge het signaal zelf en komt er geen melding bij.' },
      { head: 'Geluid en trillen', text: 'zoals je ze bij Forge onder Signaal hebt gekozen. Staat het signaal uit, dan komt er een stille melding.' },
    ],
  },
  'training-op-slot': {
    title: forgeLockText.setting.title,
    lead: forgeLockText.setting.note,
    points: [
      { head: forgeLockText.setting.freeHead, text: forgeLockText.setting.free },
      { head: forgeLockText.setting.codeHead, text: forgeLockText.setting.code },
      { head: forgeLockText.setting.barHead, text: forgeLockText.setting.bar },
    ],
  },
  weekmelding: {
    title: 'Weekmelding op zondag',
    lead: 'Op zondagavond een korte melding: wat je deed, wat er komt en één tip.',
    points: [
      { head: 'Waar het vandaan komt', text: 'dezelfde getallen als de weekterugblik op Vandaag, van de laatste keer dat je de app opende.' },
      { head: 'Geen week', text: 'stond er niets gepland en deed je niets, dan komt er geen melding.' },
    ],
  },
  'avond-melding': {
    title: 'Melding de avond ervoor',
    lead: 'Op de tijd van De avond ervoor een melding met dezelfde regels.',
    points: [
      { head: 'Waar het vandaan komt', text: 'wat de app wist toen je hem het laatst opende, ook het weer van toen.' },
      { head: 'Alleen in de Android-app', text: 'in de browser komt er geen melding.' },
    ],
  },
  creatine: {
    title: creatineText.title,
    lead: creatineText.lead,
    points: [
      { head: creatineText.weightHead, text: creatineText.weightText },
      { head: creatineText.doctorHead, text: creatineText.doctorText },
      { head: creatineText.bloodHead, text: creatineText.bloodText },
      { head: creatineText.noticeHead, text: creatineText.noticeText },
    ],
  },
  weerplaats: {
    title: 'Plaats voor het weer',
    lead: 'Het weer komt van Open-Meteo, voor één plek.',
    points: [
      { head: 'Volgt je locatie', text: 'je plek, afgerond op ongeveer een kilometer, wordt bijgewerkt als je de app opent. Hoogstens eens per uur.' },
      { head: 'Vaste plaats', text: 'de plek die je koos blijft zoals ze is.' },
      { head: 'Toestemming', text: 'zonder toestemming van je telefoon gebeurt er niets.' },
    ],
  },
  'bundel-weer': {
    title: 'Weer, routes en kleding',
    lead: 'Wat het weer bij je training laat zien: het weer zelf, het beste moment, waarschuwingen voor onweer, storm, hitte en lawines, regen in het komende uur, heuvels in de buurt, een route voor je loop, de maanstand, kleding, het weer op hoogte bij een bergtocht, het weer bij loopinzicht, en een regel bij hitte of slechte lucht.',
    points: [
      { head: 'Per onderdeel', text: 'elk onderdeel zet je apart aan of uit in het blad.' },
      { head: 'Je plaats', text: 'het weer volgt de plaats die je bij Plaats koos.' },
    ],
  },
  'zonder-internet': {
    title: offlineText.title,
    lead: offlineText.helpLead,
    points: [
      { head: offlineText.help.mapHead, text: offlineText.help.mapText },
      { head: offlineText.help.routesHead, text: offlineText.help.routesText },
      { head: offlineText.help.roomHead, text: offlineText.help.roomText },
    ],
  },
  'beste-moment': {
    title: 'Beste moment tonen',
    lead: 'Is het weer eerder of later op de dag beter dan op je gewone uur, dan staat er onder het weer één regel, zoals "Beste moment: 16:00 tot 17:30, droog".',
    points: [
      { head: 'Alleen als het echt scheelt', text: 'een klasse beter (slecht, let op, prima), of regen of wind onder de drempel van ASCEND.' },
      { head: 'Altijd in het licht', text: 'tussen zonsopkomst en zonsondergang, en niet in het verleden.' },
    ],
  },
  weeralarm: {
    title: 'Weerwaarschuwingen',
    lead: 'Op de dag van een tocht of een lange training buiten, en de dag ervoor, staat bovenaan Vandaag een regel als er onweer, zware windstoten of hitte verwacht wordt. Het advies is aan.',
    points: [
      { head: 'Wat je ziet', text: 'het feit, de tijd en de plek, zoals: onweer verwacht vanaf 15:00 in Chamonix. De regel staat er altijd helemaal, je hoeft niets open te tikken.' },
      { head: 'Wanneer', text: 'onweer, windstoten vanaf 75 km per uur of 30 graden en warmer, tussen 6 en 22 uur.' },
      { head: 'Waar het vandaan komt', text: 'het weermodel van Open-Meteo, hoogstens eens per uur. Het is geen officiële waarschuwing. Kijk voor je vertrekt ook op Meteoalarm. Je planning verandert er niet door.' },
    ],
  },
  lawinegevaar: {
    title: 'Lawinegevaar',
    lead: 'Bij een tocht in de bergen of de sneeuw zie je het lawinegevaar uit het bulletin rond de plek van je tocht, van november tot en met mei (bij terrein sneeuw het hele jaar). Het advies is aan.',
    points: [
      { head: 'Wat je ziet', text: 'een regel als: lawinegevaar aanzienlijk, 3 van 5, morgen rond Val d\'Isère. Op een dag van je tocht, of de dag ervoor als je tocht een eigen plek heeft.' },
      { head: 'Waar het vandaan komt', text: 'het open bulletin van de Europese lawinediensten (EAWS), voor de Alpen en de Pyreneeën. Alleen een datum en welke lawinedienst gaan naar buiten.' },
      { head: 'Alleen informatie', text: 'Geen oordeel of je moet gaan. Lees het hele bulletin bij de dienst van het land. Je planning verandert er niet door.' },
    ],
  },
  'route-voorstel': {
    title: 'Route voorstellen',
    lead: 'Bij een looptraining zie je twee routes die passen bij de afstand en de hoogtemeters. Het advies is aan, met het Rondje bovenaan. Vraagt de training hoogtemeters, dan kiest de soort training welke bovenaan staat.',
    points: [
      { head: 'Heen en weer', text: 'loopt over hetzelfde pad terug. Alleen bij een heuveltraining dezelfde helling op en af tot de hoogtemeters er zijn.' },
      { head: 'Rondje', text: 'één lange route langs verschillende hellingen en onverharde paden, liefst zonder stukken twee keer.' },
      { head: 'Naar je horloge', text: 'met Route delen kies je zelf een app die routes leest, zoals Garmin Connect; anders download je het GPX-bestand.' },
      { head: 'Wat de deur uit gaat', text: `standaard je plek van nu, precies, naar de routeplanner (BRouter, anders Valhalla van FOSSGIS), en op ongeveer 100 m naar OpenStreetMap voor heuvels, paden, water en bos; de hoogte van heuvels komt van Open-Meteo, om hetzelfde punt. Bij Startpunt van je route kies je ook Thuis, of Ongeveer: dan gaat alleen je plek, afgerond op ongeveer een kilometer, de deur uit. Geen naam, geen adres. De kaart haalt kaarttegels rond je plek op bij OpenFreeMap, anders bij OpenStreetMap. De hoogte langs de route komt uit hoogtetegels van Mapterhorn (een vak van ongeveer 3 km, zonder je plek zelf); in Nederland gaan twee punten van de route naar PDOK om na te meten. Na een loop met spoor haalt Hoogte ijken ook de hoogtetegels van dat gebied op; je spoor gaat niet mee. ${PHOTO_SOURCES_LINE} Start je Loop deze route, dan gaat ook de route zelf naar BRouter of Valhalla, voor de afslagen. De laatste vijf van die routes blijven hoogstens een maand op je telefoon, of tot je je startpunt wist.` },
    ],
  },
  'route-start': {
    title: 'Startpunt van je route',
    lead: 'Waar een voorgestelde route begint en eindigt.',
    points: [
      { head: 'Waar je nu bent', text: 'het advies. Bij elke zoektocht komt één keer de vraag om je plek, op 50 m nauwkeurig, en die gaat naar de routeplanner (BRouter, anders Valhalla van FOSSGIS). Hij wordt niet als startpunt bewaard. Lukt het niet, dan wordt er niet gezocht: één regel zegt waarom, en je kiest Opnieuw, Thuis (als je die hebt) of Andere plek. Nooit stil bij Thuis, dat kan ver weg liggen als je op reis bent. Op het routescherm tik je op een plek in de rij, of op het zoekicoon ervoor, en de route voor deze training begint daar.' },
      { head: 'Thuis', text: 'je kiest hieronder Gebruik waar ik nu ben, bij je deur, of je tikt een punt op de kaart van je route en kiest Bewaar als plek, Maak dit Thuis. Dat punt gaat naar de routeplanner en wordt op dit toestel bewaard; het gaat mee in je back-up. Start hier op de kaart geldt alleen voor die zoektocht en verandert Thuis niet. Wis startpunt haalt Thuis weg.' },
      { head: 'Ongeveer', text: 'je plaats, binnen een kilometer. De route begint tot ongeveer 700 m van huis.' },
      { head: 'OpenStreetMap', text: 'heuvels, paden, water en bos zoekt het om je plek van nu (op ongeveer 100 m), om Thuis, of bij Ongeveer om je afgeronde plek. De hoogte van heuvels komt van Open-Meteo, om hetzelfde punt. Wis startpunt haalt ook de bewaarde heuvels rond een precies punt weg.' },
      { head: 'Het dichtstbijzijnde pad', text: 'de routeplanner begint op het pad of de weg het dichtst bij je startpunt. Het stukje ernaartoe is een rechte lijn.' },
    ],
  },
  'route-zoeken': {
    title: 'Route zoeken',
    lead: 'De Briefing is het scherm vooraf voor een loop buiten. Dit kiest wanneer hij een route zoekt.',
    points: [
      { head: 'Bij het openen van de briefing', text: 'het advies. Voor een training van vandaag of morgen zoekt de Briefing meteen een route, zodat de kaart klaarstaat als je hem opent. Verder weg zoekt hij pas na een tik. Er gaat alleen iets de deur uit als je eerst koos waar je route begint.' },
      { head: 'Na een tik', text: 'de Briefing zoekt pas als je op Zoek een route tikt. Dat scheelt netwerk en je plek bij het openen.' },
      { head: 'Wat het kost', text: 'één zoektocht duurt hoogstens een halve minuut: één vraag aan OpenStreetMap en Open-Meteo en hoogstens drie aanroepen van de routeplanner per soort route, en voor de hoogtetegels zes seconden per route. Bij Waar je nu bent ook één keer je plek.' },
    ],
  },
  'loop-ondergrond': {
    title: settingsText.runGround.title,
    lead: settingsText.runGround.lead,
    points: settingsText.runGround.points,
  },
  'loop-waar': {
    title: settingsText.askGround.title,
    lead: settingsText.askGround.lead,
    points: settingsText.askGround.points,
  },
  'route-grote-wegen': {
    title: 'Grote wegen mijden',
    lead: 'Een voorgestelde route mijdt grote wegen en knooppunten van snelwegen. Het advies is aan.',
    points: [
      { head: 'Aan', text: 'BRouter maakt een weg duurder naarmate hij dichter bij verkeerslawaai ligt; Valhalla kiest liever een voetpad dan de weg ernaast. Een route kan daardoor iets langer omlopen.' },
      { head: 'Uit', text: 'de routeplanner kiest de kortste goede weg, ook langs een drukke weg.' },
      { head: 'Altijd', text: 'loopt er 300 m of meer langs een grote weg, dan zegt een regel bij de route dat.' },
    ],
  },
  'route-opnieuw': {
    title: settingsText.newWay.title,
    lead: settingsText.newWay.lead,
    points: settingsText.newWay.points,
  },
  'route-wind': {
    title: 'Wind bepaalt de richting',
    lead: 'Bij een route begin je tegen de wind in en heb je hem op de terugweg mee. Het advies is aan.',
    points: [
      { head: 'Aan', text: 'de app draait de route zo dat het eerste derde het meest tegen de wind in gaat. Het zijn dezelfde punten achterstevoren, dus de afstand blijft. Eén regel bij de route zegt wat je tegenkomt; loop je hem andersom, dan zegt die regel dat je met de wind mee begint.' },
      { head: 'Uit', text: 'de route blijft zoals de routeplanner hem maakt.' },
      { head: 'Altijd', text: 'bij wind onder 12 km/u (ongeveer 3 Beaufort), zonder windgegevens of als je start verder dan 25 km van de plek van het weer ligt, verandert er niets. De wind is die van het uur waarop je begint; is dat uur vandaag al voorbij, dan van het uur van nu. Hij komt uit het weer dat de app al ophaalt; er gaat niets nieuws de deur uit.' },
    ],
  },
  'route-donker': {
    title: 'Terug voor het donker',
    lead: 'Bij een route zegt een regel hoe laat je ongeveer terug bent, als dat binnen een uur voor zonsondergang of later is. Het advies is aan.',
    points: [
      { head: 'Aan', text: 'de terugkomst is nu plus de duur van de route, want ASCEND kent geen geplande starttijd. De regel staat er alleen bij een training van vandaag.' },
      { head: 'Uit', text: 'er staat geen regel over de zon bij de route.' },
      { head: 'Altijd', text: 'de zon rekent ASCEND zelf uit op je afgeronde startpunt; er gaat niets nieuws de deur uit.' },
    ],
  },
  'route-kaart': {
    title: 'Ondergrond van de kaart',
    lead: 'De kaart toont je routes, je startpunt en je plek. Dit kiest wat eronder ligt. Rechtsboven op de kaart wissel je ook snel tussen de kaart en de luchtfoto; wat je het laatst koos, blijft staan.',
    points: [
      { head: 'Donker en Licht', text: 'straten, paden en water van OpenFreeMap, in de kleuren van ASCEND of licht. Donker is het advies: daarop zie je paden en straten het best.' },
      { head: 'Luchtfoto', text: `bos, akker, rots en water van boven. ${PHOTO_SOURCES_LINE} Over een grens of aan de kust komt de foto van EOX (10 m, waziger), zodat hij nooit half wit is.` },
      { head: 'Geen', text: 'alleen de routes en je plek op een effen vlak. Er worden geen kaarttegels opgehaald en er staat geen schakelaar.' },
      { head: 'Valt het weg', text: `komt de luchtfoto niet binnen ${AERIAL_LIMIT_MS / 1000} seconden, dan laadt de kaart, met één regel; komt de kaart niet binnen ${MAP_SOURCE_LIMIT_MS / 1000} seconden, dan die van OpenStreetMap, en anders het effen vlak. Kaarttegels worden nooit vooraf opgehaald of bewaard. Luchtfototegels die je zag bewaart de app hoogstens ${AERIAL_CACHE.maxAgeDays} dagen, hoogstens ${AERIAL_CACHE.maxEntries} per bron.` },
    ],
  },
  'kleding-voorkeur': {
    title: 'Je kleding',
    lead: 'Na een buitentraining kun je tikken of je kleding goed zat.',
    points: [
      { head: 'Dan', text: 'schuift je voorkeur een graad op, daarna telkens een halve, hooguit vier graden per sport.' },
      { head: 'Terug', text: 'met Terug naar de standaard begin je weer bij nul.' },
    ],
  },
  beweging: {
    title: 'Beweging',
    lead: 'Hoeveel de app beweegt.',
    points: [
      { head: 'Normaal', text: 'alles, kort en rustig. De missiekaart ademt zacht en een nieuw voorstel knippert een of twee keer.' },
      { head: 'Rustig', text: 'alleen feedback op je tik en overgangen van bladen.' },
      { head: 'Uit', text: 'alles staat meteen op zijn plek. Heeft je telefoon beperkte beweging aan, dan geldt dit altijd.' },
    ],
  },
  trillen: {
    title: 'Trillen',
    lead: 'Een korte tik in je hand als je iets doet.',
    points: [
      { head: 'Wat', text: 'schakelaars en keuzes, een afgevinkte set, een training oppakken in Week, Akkoord, en twee stootjes bij een opgeslagen training of een mijlpaal.' },
      { head: 'Timers', text: 'het signaal na de rust in Forge of een rektimer staat hier los van.' },
      { head: 'iPhone', text: 'trillen bestaat daar niet in de browser. Dan doet deze schakelaar niets.' },
    ],
  },
  lucht: {
    title: 'Lucht bovenaan',
    lead: 'De lichte lucht bovenaan een tab kan in de avond fel zijn. Kies wanneer ze donker wordt.',
    points: [
      { head: 'Op tijd', text: 'standaard met de zon op je plek: donker na zonsondergang, licht bij zonsopkomst. Of een vast uur tot 07:00.' },
      { head: 'Altijd licht of donker', text: 'de klok doet er dan niet toe.' },
      { head: 'Donker', text: 'dezelfde kaarten en kleuren op diep marine, met zachte bergen en een paar zwakke sterren.' },
    ],
  },
  loopinzicht: {
    title: 'Inzicht na een training',
    lead: RUN_INSIGHT_NOTE,
    points: [
      { head: 'Vergelijkt', text: 'je loop met je eigen rustige lopen, nooit met anderen.' },
      { head: 'Reeksen', text: 'komen van je horloge. Zet dat aan bij Lijf en horloge (Details van lopen).' },
    ],
  },
  loopweer: {
    title: 'Weer bij loopinzicht',
    lead: 'Voor eerlijk vergelijken komt het weer van die dag van Open-Meteo.',
    points: [
      { head: 'Wat gaat mee', text: 'alleen een plek afgerond op ongeveer een kilometer.' },
      { head: 'Uit', text: 'er gaat niets naar de weerdienst voor loopinzicht.' },
    ],
  },
  borstband: {
    title: 'Hartslag van de borstband',
    lead: 'Zonder borstband kan de hartslag van een andere bron komen, en dan is de vergelijking niet eerlijk.',
    points: [
      { head: 'Aan', text: 'elke loop telt als gemeten met de band.' },
      { head: 'Uit', text: 'Geen vergelijking van lopen waarbij de bron kan zijn gewisseld.' },
    ],
  },
  'bundel-run-detail': {
    title: 'Run in detail',
    lead: 'Vanuit het logblad van een loop open je een scherm met je loop kilometer na kilometer.',
    points: [
      { head: 'Wat erin staat', text: 'het oordeel en drie getallen, het tempo per kilometer, tempo, hartslag en hoogte over de afstand, en de lijst per kilometer en per ronde.' },
      { head: 'Uit', text: 'de rij in het logblad verdwijnt. De kilometers blijven bewaard op je logs.' },
      { head: 'Gegevens', text: 'komen van je horloge via intervals.icu, met Details van lopen aan.' },
    ],
  },
  'run-detail-patronen': {
    title: 'Patronen in Run in detail',
    lead: 'De kaart Wat opvalt noemt hoogstens drie dingen uit je loop, de sterkste eerst.',
    points: [
      { head: 'Wat', text: 'een te snelle start, inzakken, een hartslag die oploopt, een klim of tegenwind, en bij een test wat er meespeelde.' },
      { head: 'Waarom', text: 'elke regel heeft een blad met wat er vergeleken is en hoe sterk het is. Het zegt wat het kan betekenen, nooit een oorzaak.' },
      { head: 'Uit', text: 'je ziet alleen de getallen en de grafieken.' },
    ],
  },
  'run-detail-advies': {
    title: 'Advies in Run in detail',
    lead: 'Een of twee suggesties voor de volgende keer, uit de verdeling van je loop of test.',
    points: [
      { head: 'Nooit', text: 'een tijd om te halen of een belofte. Na pijn of Slechter blijft het advies weg.' },
      { head: 'Je planning', text: 'verandert er niet door.' },
    ],
  },
  'loopvorm-balans': {
    title: 'Loopvorm in Run in detail',
    lead: 'Welke grootheden de kaart Loopvorm laat zien, als je horloge ze meet.',
    points: [
      { head: 'Advies', text: 'cadans, grondcontact, staplengte en op en neer aan, de balans uit.' },
      { head: 'Balans', text: 'zegt na één loop niets. Pas over meerdere lopen is een verdeling buiten ongeveer 52 tegen 48 het bekijken waard.' },
    ],
  },
  'advies-blad': {
    title: 'Belangrijk advies als blad',
    lead: ADVICE_SHEET_NOTE,
    points: [
      { head: 'Wanneer', text: 'een rustiger instap na een pauze, golven zonder doel of de ladder van heel licht. Niet tijdens een training en niet als er al een ander blad openstaat.' },
      { head: 'Niet nu', text: 'het blad komt de volgende dag terug, hoogstens drie keer. Het advies blijft op de kaart staan.' },
      { head: 'Uit', text: 'Alleen de kaart op Vandaag.' },
    ],
  },
  'zweet-vragen': {
    title: 'Zweetverlies vragen',
    lead: 'Bij een loop, wandeling of tocht komt de vraag naar je gewicht voor en na, zodat je je eigen zweettempo leert kennen.',
    points: [
      { head: 'Vooraf', text: 'een regel op de missiekaart. Een gewicht uit je voedingsapp van vandaag of gisteren staat er als voorstel en wordt nooit zonder tik overgenomen.' },
      { head: 'Na afloop', text: 'bij Hoe ging het en op het scherm Gedaan een rij voor je gewicht na. Achteraf invullen kan in het Logboek, ook met de schatting van je horloge.' },
      { head: 'Uit', text: 'Geen vraag. Je wegingen blijven bewaard.' },
    ],
  },
  ochtendkaart: {
    title: 'Ochtendkaart',
    lead: 'In de ochtend staat bovenaan Vandaag de vraag hoe je je voelt.',
    points: [
      { head: 'Alvast ingevuld', text: 'je slaap uit je horloge en je benen volgens je beenindex, met de bron erbij.' },
      { head: 'Slaap', text: 'komt soms later binnen dan je rusthartslag. Tik dan op Opnieuw ophalen.' },
      { head: 'Wanneer', text: 'vanaf de tijd bij Ochtend begint om (standaard 05:00) tot twaalven, of tot je invult of je training gelogd is. Staat de kaart uit, dan blijft de vraag een regel bij Je dag.' },
    ],
  },
  'korte-nacht': {
    title: 'Vragen bij een korte nacht',
    lead: 'Zag je horloge maar een deel van de nacht, dan komt de vraag of dat klopt, in plaats van de aanname dat je slecht sliep. Twijfel je zelf bij een andere nacht, dan kun je dat ook zeggen.',
    points: [
      { head: 'Wanneer', text: 'minder dan 4 uur slaap, of minder dan de helft van jouw gemiddelde (na een week van je eigen nachten). Dat gebeurt als je horloge in de nacht van je pols gaat.' },
      { head: 'Zelf zeggen', text: 'bij elke gemeten nacht kun je zelf Slaap niet goed gemeten kiezen: met een tik op Slaap op de ochtendkaart of in het blad Energie, slaap of pijn. Je krijgt dezelfde vraag en dezelfde uurkeuze. De getallen van je horloge blijven staan.' },
      { head: 'Niet goed gemeten', text: 'die nacht telt niet mee voor een voorstel en niet in jouw gemiddelden van slaap en HRV. Je rusthartslag blijft meetellen. Je kunt zelf zeggen hoe lang je ongeveer sliep. Ongedaan maken zet alles terug.' },
      { head: 'Uit', text: 'een korte nacht is een let op, zoals altijd, en zelf zeggen dat een nacht niet goed gemeten is kan dan niet. Een nacht die je eerder Niet goed gemeten noemde telt dan weer gewoon mee. Je oordeel blijft bewaard: zet je dit weer aan, dan geldt het weer.' },
    ],
  },
  terugknop: {
    title: 'Terugknop op een tab',
    lead: 'Wat de terugknop van je telefoon doet op een andere tab dan Vandaag.',
    points: [
      { head: 'Een blad of menu', text: 'sluit altijd eerst, wat je ook kiest.' },
    ],
  },
  hervatten: {
    title: 'Na een herstart',
    lead: 'Open je ASCEND binnen deze tijd opnieuw, dan kom je terug waar je was.',
    points: [
      { head: 'Daarna', text: 'begin je op Vandaag.' },
    ],
  },
};
