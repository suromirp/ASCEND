// ASCEND: de uitleg achter de i bij de instellingen van de groep Forge, op id van de verklaring
// (docs/visie/Ontwerp instellingen op een plek.md, stap 3). Alleen geladen in Instellingen of als je op de i tikt
// (data/settingsHelpKeys.ts), zodat deze tekst niet bij de start van de app laadt. De verklaring zegt `help: true`.
// Ingekort volgens de stemgids in R10 (docs/beslissingen/2026-11-26-teksten-forge.md).

import type { SettingsHelp } from '../../../data/settingsHelp';

export const FORGE_UITLEG: Record<string, SettingsHelp> = {
  forge: {
    title: 'Kracht meerekenen',
    lead: 'Forge rekent met je krachttrainingen en stelt per oefening voor wat je de volgende keer doet. Uit: je ziet alleen wat je deed.',
    points: [
      { head: 'Je krijgt', text: 'per oefening een voorstel voor de volgende keer.' },
      { head: 'Je planning', text: 'verandert er niet door.' },
    ],
  },
  'forge-volgorde': {
    title: 'Wat eerst omhoog',
    lead: 'Gaat een oefening goed, dan verhoogt Forge eerst dit. Het andere volgt als het bovenaan je bereik zit.',
    points: [
      { head: 'Alleen voorstellen', text: 'Forge stelt voor, jij beslist.' },
    ],
  },
  'forge-opwarmen': {
    title: 'Opwarmen',
    lead: 'Opwarmsets komen voor je eerste zware oefening van een lichaamsdeel. Nooit bij lichte gewichten, curls, schouderheffingen, beencurls, kuiten, romp en vooral eigen gewicht.',
    points: [
      { head: 'Eerste oefening', text: 'ongeveer 50% voor 8 en 80% voor 3 tot 4 van je werkgewicht. Slim rekent uit je geschatte kracht, Schema met vaste percentages.' },
      { head: 'Daarna', text: 'op warme spieren één aanloopset van 65 tot 70% voor 4 of 5, zoals een leg press na squats. Een oefening met één gewricht krijgt dan niets.' },
      { head: 'Per oefening', text: 'dan krijgt elke samengestelde oefening de volle opbouw. De rust erna staat op 90 of 60 seconden.' },
    ],
  },
  'forge-1rm': {
    title: 'Geschatte 1RM',
    lead: 'Per oefening staat op Forge je geschatte 1RM, met een kleine trend door de tijd.',
    points: [
      { head: 'Een schatting', text: 'uit je laatste sets, geen test. Forge rekent met precies dit getal.' },
      { head: 'Uit', text: 'dan laat Forge alleen het werkgewicht zien, zonder schakelaar. Je voorstel voor de volgende keer blijft staan.' },
    ],
  },
  'forge-kent-je': {
    title: 'Hoe goed kent Forge je',
    lead: 'Een blok op de Forge-pagina: schat Forge je goed in, gemeten aan je eigen trainingen van de laatste vier weken. Het verandert je plan en je logs nooit.',
    points: [
      { head: 'Voorspelling', text: 'hoeveel sets binnen één herhaling lagen van wat Forge verwachtte. Alleen als je het voorgestelde gewicht pakte en zelf invulde hoeveel je over had.' },
      { head: 'Wat niet telt', text: 'een set waar het doel in het bolletje bleef staan. Forge kan niet zien of je keek, dus hij telt niet mee in de voorspelling. Met Hoeveel over op Als het anders ging zet één tik na een te korte set je antwoord vast.' },
      { head: 'Bijgestuurd', text: 'hoe vaak je het gewicht of de afgevinkte herhalingen zelf veranderde voor je afvinkte.' },
      { head: 'Sterker', text: 'stijgt, blijft of daalt je geschatte maximum op je hoofdoefeningen over zes tot acht weken.' },
      { head: 'Te weinig sets', text: 'dan staat er "nog te weinig" in plaats van een getal.' },
    ],
  },
  'forge-weergave': {
    title: 'Forge toont',
    lead: 'Elke oefening op Forge heeft twee kanten: je geschatte 1RM en het werkgewicht. De keuze geldt voor alle kaarten, ook als je op een kaart wisselt.',
    points: [
      { head: '1RM', text: 'het getal van nu, de verandering over vier weken en een lijn door de tijd.' },
      { head: 'Werkgewicht', text: 'wat je volgens de schatting aankunt bij de herhalingen van die oefening, met de lijn van eerder.' },
    ],
  },
  'forge-vergelijken': {
    title: 'Vergelijken met',
    lead: 'Tik je op een oefening, dan staat je geschatte 1RM van nu naast die van een paar weken terug.',
    points: [
      { head: 'Een voorbeeld', text: 'nu 80 kg, vier weken terug 77,5 en acht weken terug 75: dan staat er +2,5 en +5. Je beste ooit staat ernaast.' },
      { head: '4 en 8 weken', text: 'het advies. Kies 2 en 4 als je vaak traint, of 12 en 26 voor het lange werk.' },
      { head: 'Geen oordeel', text: 'gelijk of lager is geen mislukking. Een hogere 1RM is niet het enige doel.' },
    ],
  },
  'forge-extras': {
    title: 'Wat er verder veranderde',
    lead: 'Vooruitgang is niet altijd een hogere 1RM. Forge laat ook de rest zien.',
    points: [
      { head: 'Herhalingen', text: 'meer herhalingen bij hetzelfde gewicht als eerder.' },
      { head: 'Zwaarste gewicht', text: 'het zwaarste gewicht van je beste set.' },
      { head: 'Volume', text: 'gewicht maal herhalingen over de werksets van een training. Opwarmsets tellen niet mee.' },
    ],
  },
  'forge-lijntjes': {
    title: 'Lijntjes in de lijst',
    lead: 'Een klein lijntje naast elke oefening toont hoe de laatste trainingen gingen.',
    points: [
      { head: 'Het lijntje', text: 'de laatste tien trainingen, met hetzelfde getal als rechts in de rij. Het puntje is je laatste training.' },
      { head: 'Openklappen', text: 'klap je een oefening open, dan staat de hele grafiek erboven.' },
      { head: 'Uit', text: 'alleen de getallen. De grafiek staat nog in de geschiedenis.' },
    ],
  },
  'forge-plaatjes': {
    title: 'Plaatjes bij oefeningen',
    lead: 'Naast een oefening in Forge staat een kaartje met de spieren die werken. Een tik toont de beweging, de spieren en waar je op let.',
    points: [
      { head: 'Spierkaart en tekening', text: 'het advies. Tekeningen van Workout Guide, door Everkinetic en Bryl Lim (CC BY-SA 4.0). Die van de calisthenicsladders maakte ASCEND, onder dezelfde licentie. Ze laden als je een oefening opent. Zonder netwerk zie je alleen het spierkaartje.' },
      { head: 'Alleen spierkaart', text: 'zonder tekening, er wordt niets geladen.' },
      { head: 'Uit', text: 'geen kaartje. Het menu van een oefening houdt de uitleg.' },
    ],
  },
  'forge-uitleg-open': {
    title: 'Uitleg standaard uitgeklapt',
    lead: 'In het blad van een oefening staat eerst In het kort, drie regels. Hier kies je of Lees verder al open staat.',
    points: [
      { head: 'Uit', text: 'het advies. Tik op Lees verder als je meer wilt weten.' },
      { head: 'Aan', text: 'de beginstand, de beweging, het tempo en de veelgemaakte fouten staan open. Dichtklappen kan nog.' },
      { head: 'Niet elke oefening', text: 'heeft al een uitleg. Dan zie je de oude drie regels.' },
    ],
  },
  'bundel-rusttimer': {
    title: 'Rusttimer',
    lead: 'Na elke werkset en je laatste opwarmset start de rust, met een tijd per oefening.',
    points: [
      { head: 'Signaal', text: 'of en hoe de rusttimer je laat weten dat de rust om is, kies je in het blad.' },
    ],
  },
  'forge-scherm': {
    title: 'Scherm aan tijdens je training',
    lead: 'Je scherm blijft aan zolang je training open is, ook als je alleen meekijkt.',
    points: [
      { head: 'Uit', text: 'dan volgt je scherm de instelling van je telefoon.' },
    ],
  },
  'forge-bijsturen': {
    title: 'Bijsturen in de training',
    lead: 'Was een set zwaarder dan bedoeld, dan stelt Forge voor de volgende sets een lichter gewicht voor.',
    points: [
      { head: 'Wanneer', text: 'herhalingen plus RIR blijven onder de onderkant van het bereik plus de gevraagde RIR. Zonder eigen RIR beslissen de herhalingen.' },
      { head: 'Zo rekent het', text: 'uit die set je kracht van vandaag, iets minder per volgende set. Forge kiest het zwaarste gewicht waarmee je de onderkant nog haalt. Past er niets, dan geen voorstel.' },
      { head: 'Jij beslist', text: 'Lichter zet het gewicht in de open sets die je niet zelf aanpaste. Liever niet laat alles staan.' },
    ],
  },
  'forge-zwaarder': {
    title: 'Zwaarder voorstellen in de training',
    lead: 'Ging een set beter dan gevraagd, dan zet Forge de volgende sets zwaarder. Of het vraagt eerst, of het doet niets.',
    points: [
      { head: 'Zelf zetten', text: 'het advies. In de rijen staat het nieuwe gewicht met een pijl omhoog en het oude doorgestreept. Ongedaan maken zet alles terug. Tik op de markering bij de oefening voor de reden.' },
      { head: 'Eerst vragen', text: 'Forge stelt het voor. Zwaarder zet het, Liever niet laat alles staan.' },
      { head: 'Zo rekent het', text: 'uit die set je kracht van vandaag, iets minder per volgende set. Forge kiest het zwaarste gewicht waarmee je de onderkant nog haalt, zoals bij je voorschrift.' },
      { head: 'Minstens', text: 'een set boven de grens van Sets die meetellen telt als die grens. Je kon dus minstens zoveel.' },
      { head: 'Nooit', text: 'een set die je zelf aanpaste, of een set die al bezig is. Haal je met het zwaardere gewicht de onderkant niet, dan gaat de rest terug naar het vorige gewicht.' },
      { head: 'Alleen deze training', text: 'je plan verandert hierdoor niet. Wat je tilt telt zoals altijd mee voor de volgende keer.' },
    ],
  },
  'forge-spotter': {
    title: 'Zonder spotter',
    lead: 'Een stang op je borst of je schouders kan je klem zetten als je tot het uiterste gaat. Daarom schrijft Forge hier minstens 1 herhaling in reserve voor.',
    points: [
      { head: 'Welke oefeningen', text: 'bankdrukken en schuin bankdrukken met een stang, en squatten met de stang op je rug of voor je. Toestellen, kabels en dumbbells niet.' },
      { head: 'Nooit een slot', text: 'een klein teken bij de eerste set legt het uit. Ging het tot 0, vul dan 0 in: dat wordt bewaard zoals je het deed. Een bewuste 1 waar 0 voorgeschreven stond, telt niet als misser.' },
      { head: 'Veiligheidsarmen', text: 'heeft je sportschool die of een rek met vangers, zet dat aan bij Je sportschool. Dan mag het 0 zijn.' },
    ],
  },
  'bundel-sportschool': {
    title: 'Sportschool',
    lead: 'Train je in twee sportscholen, kies dan hier waar je nu bent.',
    points: [
      { head: 'Wat erbij hoort', text: 'de stangen, schijven en dumbbells, de gewichten per toestel en wat bekend is over de gewichten die je gebruikte.' },
      { head: 'Je log', text: 'een nieuwe krachttraining onthoudt zijn sportschool. Oudere trainingen hebben dat niet en tellen overal mee.' },
    ],
  },
  spotterrek: {
    title: 'Veiligheidsarmen',
    lead: 'Zijn er in deze sportschool veiligheidsarmen of een rek met vangers, dan kun je een stang laten zakken als het niet lukt.',
    points: [
      { head: 'Dan mag het 0 zijn', text: 'Forge schrijft bij een stangoefening dan geen extra reserve voor, ook niet met Zonder spotter aan.' },
      { head: 'Per sportschool', text: 'dit hoort bij de sportschool die je koos. In een andere sportschool zonder rek staat het weer uit.' },
    ],
  },
  'opwarm-gereedschap': {
    title: 'Warming-up',
    lead: 'De warming-up kiest per stap een oefening die kan met wat er in je sportschool staat.',
    points: [
      { head: 'Zonder elastiek', text: 'dat is de standaard. Dan doe je bijvoorbeeld face pulls aan de kabel in plaats van band pull-aparts.' },
      { head: 'Per sportschool', text: 'wat je hier aanzet en wat je met Ruilen kiest, hoort bij deze sportschool.' },
      { head: 'Afgeleid', text: 'de vervangers doen hetzelfde werk met ander gereedschap. Ze zijn niet los onderzocht.' },
    ],
  },
  'opwarm-timer': {
    title: 'Timer bij de warming-up',
    lead: 'Elke oefening van de warming-up heeft een vaste tijd. De timer telt die af.',
    points: [
      { head: 'Zelf starten', text: 'het advies. Je tikt op de timer als je begint. Loopt hij af, dan vinkt de stap zichzelf af; een tik haalt het vinkje weg.' },
      { head: 'Vanzelf de volgende', text: 'na een vinkje start de timer van de volgende stap. De eerste start je zelf.' },
      { head: 'Uit', text: 'geen timerknop, alleen vinkjes.' },
    ],
  },
  'forge-dumbbells': {
    title: 'Dumbbells in je log',
    lead: 'Sommigen loggen bij een duwoefening het totaal van twee dumbbells, anderen het gewicht per dumbbell.',
    points: [
      { head: 'Vanzelf herkennen', text: 'staat er in het logboek van een oefening een training uit MacroFactor, dan telt die oefening als totaal, ook als het gewicht licht is: MacroFactor logt twee dumbbells samen. Eén training uit MacroFactor is genoeg voor de hele oefening, je eigen lichte logs tellen dan dubbel mee. Voor trainingen die je zelf logde geldt: staat er een gewicht boven je zwaarste dumbbell, dan telt die oefening als totaal. Log je ook bij lichtere oefeningen het totaal, kies dan Totaal van twee.' },
      { head: 'Totaal', text: 'de gewichten zijn sommen van twee gelijke dumbbells uit je rek, zoals "60 kg (2 x 30)".' },
      { head: 'Eén dumbbell', text: 'een oefening met één dumbbell, zoals de goblet squat, wordt nooit verdubbeld.' },
    ],
  },
  toestelgewichten: {
    title: 'Standen per toestel',
    lead: 'Een stand is een gewicht dat een kabel of toestel in jouw sportschool heeft. Forge onthoudt ze zelf. Hier pas je ze aan.',
    points: [
      { head: 'Weghalen', text: 'tik op een stand om hem door te strepen, zoals een typefout. Nog een tik zet hem terug.' },
      { head: 'Veel tegelijk', text: 'vaste stappen vul je in één keer in, als lijst of bereik: 4,5 tot 113 per 7.' },
      { head: 'Alleen deze standen', text: 'dan stelt Forge nooit een gewicht voor dat je niet zelf intikte, anders schat het ook ertussen en erboven. Standen horen bij een sportschool. Wissen laat je logboek staan.' },
    ],
  },
  'standen-onthouden': {
    title: 'Standen onthouden',
    lead: 'Forge onthoudt de gewichten die je op een kabel of toestel met blok afvinkt. Minder en Meer springen dan van stand naar stand.',
    points: [
      { head: 'Zonder vraag', text: 'na het afvinken staat er een regel met Terugdraaien. Die haalt alleen de stand weg, niet je set.' },
      { head: 'Eerste keer', text: 'bij een nieuw toestel neemt Forge de gewichten over uit je eerdere trainingen in deze sportschool. Een oude typefout streep je weg bij Standen per toestel.' },
      { head: 'Uit', text: 'er komen geen standen bij. Wat er staat blijft werken, anders gaan Minder en Meer met de stap van je sportschool.' },
    ],
  },
  tussengewichten: {
    title: 'Tussengewichten',
    lead: 'Een los plaatje of magneet bij het blok van een toestel vul je één keer in. Het telt op bij elk gewicht van het blok.',
    points: [
      { head: 'Voorbeeld', text: 'een blok per 5 kg met 2,3 kg los geeft 65, 67,3, 70 en verder. Forge toont het als 70 + 2,3.' },
      { head: 'Waar het geldt', text: 'alle toestellen met een gewichtstapel in deze sportschool. Per toestel kies je een eigen tussengewicht of geen.' },
      { head: 'Meer dan één', text: 'hoogstens drie, zoals 1,25 en 2,5. Ze tellen alleen of samen, elk één keer.' },
    ],
  },
  trainingsduur: {
    title: 'Trainingsduur',
    lead: 'Hoe lang een krachttraining duurt, volgt uit de echte duur van je trainingen.',
    points: [
      { head: 'Na drie trainingen', text: 'geldt wat je meestal nodig hebt.' },
      { head: 'Eerder', text: 'helpt een eigen schatting, onder Geavanceerd.' },
    ],
  },
  'forge-tijdsgrens': {
    title: 'Hoogstens per krachttraining',
    lead: 'Het advies is Tonen, niet inkorten: de hele training staat er, met bij elke oefening kern, bijwerk of extra.',
    points: [
      { head: 'Tonen', text: 'na 60 minuten (beendag 75) met de kern af, zegt een regel onder de klok dat de rest bijwerk of extra is. Stoppen kan, pauzes tellen niet. Afronden met open bijwerk telt als gedaan.' },
      { head: 'Een grens', text: 'bij 45 tot 90 minuten rekent Forge met je eigen tijd per set. Eerst gaan sets extra en bijwerk weg, tot twee per oefening, dan hele oefeningen. De kern blijft, en bij de oefening staat wat wegviel.' },
      { head: 'Alleen vandaag', text: 'je planning en je logboek blijven zoals ze zijn.' },
    ],
  },
  'bundel-rekenmodel': {
    title: 'Rekenmodel',
    lead: 'Zeven keuzes over hoe Forge rekent. Het advies past bij de meeste mensen, je hoeft hier niets te doen.',
    points: [
      { head: 'Staat er Advies', text: 'dan staat alles op het advies. Anders staat er hoeveel keuzes anders staan. Terugzetten kan per keuze, of met Terug naar het advies bovenaan Instellingen.' },
      { head: 'Alleen voorstellen', text: 'het model verandert nooit stil je planning of je trainingen. Het stelt gewichten voor, jij beslist.' },
    ],
  },
  'forge-rekent-mee': {
    title: 'Forge rekent mee',
    lead: 'Forge rekent tijdens je training mee, met de regel van het voorschrift. Wat je zelf typt of al deed, verandert nooit.',
    points: [
      { head: 'Een ander gewicht', text: 'typ je een gewicht, dan zet Forge bij Herh. wat je daarbij waarschijnlijk haalt.' },
      { head: 'Na een set', text: 'ging het anders dan gevraagd, dan past Forge de volgende open set aan, zo nodig ook het gewicht. Na een topset met bekende RIR volgen de terugsets je kracht van die dag.' },
      { head: 'De volgende keer', text: 'haalde je de bovenkant met de gevraagde RIR, dan staat een stap zwaarder klaar. Zonder eigen RIR pas bij 3 of meer boven de bovenkant (10 bij 7+). Terugzetten kan met één tik.' },
      { head: 'Uit', text: 'de vakken blijven zoals voorgesteld en het gewicht volgt alleen je geschatte kracht.' },
    ],
  },
  'forge-afvinken-doel': {
    title: 'Afvinken telt als het doel',
    lead: 'Vink je een set af zonder te kiezen, dan telt het doel als wat je over had, behalve bij twijfel.',
    points: [
      { head: 'Wanneer het telt', text: 'je deed minstens de gevraagde herhalingen met minstens het gewicht van het voorschrift, en de set erna viel niet 2 of meer tekort. Dat houdt je kracht vast, meer herhalingen tellen half. Een stap zwaarder pas als al je werksets de bovenkant halen, of je topset twee keer op rij. Oudere trainingen tellen met de onderkant van het bereik.' },
      { head: 'Bij twijfel', text: 'vraagt Forge hoeveel je over had: onder het doel, 2 of meer boven het bereik, de eerste set op een zwaarder gewicht en je eerste drie trainingen van een oefening.' },
      { head: 'Uit', text: 'een set zonder eigen RIR telt zoals voorheen. Je log verandert nooit.' },
    ],
  },
  'forge-gelaten-doel': {
    title: 'Gelaten doel telt als antwoord',
    lead: 'Liet je bij een set die anders ging het doel staan, dan rekent Forge dat als wat je over had.',
    points: [
      { head: 'Wanneer het telt', text: 'je vinkte de set af, de herhalingen of het gewicht weken af van wat Forge vroeg, en je liet het bolletje staan. Het bolletje klopt dan: klopt het niet, tik het aan en kies zelf.' },
      { head: 'Waar het in meetelt', text: 'in hoeveel kracht je per set verliest, in de voorspelling van Hoe goed kent Forge je en in de stap zwaarder. Je gewichten kunnen daardoor iets zakken na een training die te zwaar was.' },
      { head: 'Wat niet telt', text: 'een set waar alles Forges eigen getallen waren houdt je kracht vast, maar geldt niet als nieuwe meting. Oudere trainingen zonder wat Forge vroeg en ingelezen trainingen blijven zoals ze waren.' },
      { head: 'Uit', text: 'een doel dat je laat staan telt niet als jouw antwoord als een set anders ging. Je log verandert nooit, ook niet bij Aan.' },
    ],
  },
  'forge-vermoeidheid': {
    title: 'Vermoeidheid per set',
    lead: 'Elke werkset kost de volgende een beetje kracht. Hoeveel verschilt per oefening.',
    points: [
      { head: 'Leren per oefening', text: 'je eigen sets laten zien hoeveel geschatte kracht je per set verliest. Daarmee rekent Forge de latere sets, de verwachte herhalingen en het bijsturen. Met weinig sets blijft het dicht bij 3%.' },
      { head: 'Vast 3%', text: 'elke oefening krijgt dezelfde daling, wat je ook deed.' },
      { head: 'Waarom', text: 'hoeveel herhalingen je per set verliest hangt af van de oefening, het gewicht en de rust (matig bewijs).' },
    ],
  },
  'forge-tussen-oefeningen': {
    title: 'Vermoeidheid tussen oefeningen',
    lead: 'Staan er meer harde sets voor dezelfde spieren voor een oefening dan normaal, dan begint de eerste set iets lichter.',
    points: [
      { head: 'Wat telt', text: 'werksets met 3 of minder over. Een gedeelde hoofdspier telt een hele set, een hulpspier een halve.' },
      { head: 'Hoeveel', text: 'ongeveer 2% kracht per harde set meer dan normaal, nooit meer dan 10%. Eerst in herhalingen, anders een stap lichter. Met Vermoeidheid per set op Geleerd leert Forge het per oefening, vanaf zes keer.' },
      { head: 'Uit', text: 'alleen de vermoeidheid binnen een oefening telt. Je log verandert nooit.' },
    ],
  },
  'forge-pauze': {
    title: 'Na een pauze lichter beginnen',
    lead: 'Na meer dan vier weken zonder krachttraining rekent het voorstel met 5% minder kracht. Na die training kijkt het opnieuw.',
    points: [
      { head: 'Waarom', text: 'tot ongeveer vier weken verlies je weinig kracht, daarna meer (matig bewijs).' },
      { head: 'Alleen een echte pauze', text: 'rustte alleen deze oefening terwijl je wel krachttraining deed, dan begint hij op je laatste niveau.' },
      { head: 'Uit', text: 'ook na een lange pauze begint het voorstel op je laatste niveau.' },
    ],
  },
  'forge-leren': {
    title: 'Gewichten van toestellen',
    lead: 'Bij een toestel of kabel met een gewichtstapel kies je hoe streng de voorgestelde gewichten zijn.',
    points: [
      { head: 'Geleerd en geschat', text: 'Forge onthoudt wat je op het toestel pakte en vult aan met de stap die je er zag, of die van je sportschool. Er kan dus een gewicht tussen zitten dat het toestel niet heeft.' },
      { head: 'Alleen wat je gebruikte', text: 'nooit een gewicht dat je er nog niet pakte. Kan het zwaarder, dan gaan de herhalingen omhoog en kies je zelf het volgende gewicht. Zonder gebruikte gewichten gelden de stappen van je profiel.' },
      { head: 'Stappen van je profiel', text: 'de stap van Kabels en toestellen. Een eigen lijst per toestel gaat altijd voor.' },
    ],
  },
  'bundel-invullen': {
    title: 'Bij het invullen',
    lead: 'Drie keuzes over wat het workoutscherm voor je doet terwijl je sets invult.',
    points: [
      { head: 'Terugzetten', text: 'kan per keuze, of met Terug naar het advies bovenaan Instellingen.' },
    ],
  },
  'forge-oefeningen': {
    title: 'Oefeningen in een training',
    lead: 'Een oefening per scherm: je veegt opzij naar de volgende, Bovenaan staat een strook met een kaartje per oefening.',
    points: [
      { head: 'Een per scherm', text: 'het advies. Een tik op een kaartje springt naar die oefening. Een afgeronde heeft een vinkje.' },
      { head: 'Een set verwijderen', text: 'veeg op het nummer of het voorschrift van de set naar links. Elders op het scherm wisselt vegen van oefening.' },
      { head: 'Onder elkaar', text: 'alle oefeningen op een pagina. Dit kan ook in het menu van de training.' },
    ],
  },
  'forge-verloop': {
    title: 'Verloop toont',
    lead: 'Het blad Verloop van de training zet per set een regel: gewicht, herhalingen en RIR zoals de set uiteindelijk is, met de redenen in één zin.',
    points: [
      { head: 'Alleen wijzigingen', text: 'het advies. Alleen de sets die jij of Forge veranderde, of die onder het bereik bleven.' },
      { head: 'Alle sets', text: 'ook de sets volgens schema, met de zwaarste set per oefening. Een gedempt bolletje is een RIR die je niet zelf koos.' },
      { head: 'In het blad', text: 'wisselen kan ook in het blad zelf. Die keuze blijft staan.' },
    ],
  },
  'forge-onderbreking': {
    title: 'Lange onderbreking vragen na',
    lead: 'Kom je na een lange stilte terug in een open training, dan vraagt Forge één keer of die tijd meetelt.',
    points: [
      { head: 'Nee, als pauze', text: 'het advies. De tijd sinds je laatste handeling wordt een pauze, zodat de duur eerlijk blijft.' },
      { head: 'Ja, telt mee', text: 'de klok loopt door alsof je er was, zoals bij een lange rust tussen twee blokken.' },
      { head: 'Uit', text: 'Forge vraagt niets en telt alles mee. Pauzeren kan altijd zelf in het menu van de training.' },
    ],
  },
  'forge-concept': {
    title: 'Training bewaren als concept na',
    lead: 'Een training die je vergat af te ronden, loopt niet dagen door. Na middernacht of na deze grens zonder handeling staat hij als concept klaar. Er gaat niets weg en je planning verandert niet.',
    points: [
      { head: 'Afronden', text: 'met je sets en de tijd tot je laatste handeling. Minder dan de helft heet een korte training.' },
      { head: 'Verder of Verwijderen', text: 'Verder maakt van de stille tijd een pauze. Verwijderen pas na een bevestiging, en je logboek verandert niet.' },
      { head: 'Na 12 uur', text: 'het advies. Middernacht geldt altijd, met een uur stilte, zodat een late training gewoon doorloopt.' },
    ],
  },
  'forge-vegen': {
    title: 'Vegen om te verwijderen',
    lead: 'In een training haal je een set weg door de rij naar links te vegen. Uit, dan beweegt de rij niet meer mee met je vinger.',
    points: [
      { head: 'Uit', text: 'een set verwijderen kan nog altijd: houd de rij ingedrukt en kies Set verwijderen.' },
      { head: 'Aan', text: 'een korte veeg laat een rode knop zien, een lange veeg verwijdert meteen. Je kunt het direct terugdraaien.' },
    ],
  },
  'forge-rir-vooraf': {
    title: 'RIR vooraf invullen',
    lead: 'Herhalingen in reserve (RIR) zijn alleen iets waard als jij ze zelf zei.',
    points: [
      { head: 'Als hint', text: 'het veld is leeg en het doel staat gedimd. Vul je niets in, dan wordt het doel bewaard met een merkje dat je het niet zelf invulde.' },
      { head: 'Met het doel', text: 'het doel staat er al als waarde, zoals voorheen. Raak je de set niet aan, dan krijgt hij hetzelfde merkje.' },
      { head: 'Waarom', text: 'een aangenomen RIR telt als zwakke aanname, zodat zichtbaar blijft welke sets gemeten zijn. De rekenregels veranderen niet.' },
    ],
  },
  'forge-rir-snel': {
    title: 'Hoeveel over na een set',
    lead: 'Afvinken geeft het doel als RIR. Alleen als het anders ging, vraagt Forge in de rij hoeveel je over had: 0, 1, 2 of 3+.',
    points: [
      { head: 'Als het anders ging', text: 'het advies: na 0 of 1 over of tot falen, minder herhalingen dan gevraagd, ruim boven het bereik, de eerste set op een zwaarder gewicht en je eerste drie trainingen van een oefening. Met Afvinken telt als het doel uit ook bij de eerste set op de bovenkant.' },
      { head: 'Vaker vragen', text: 'ook na je eerste en je laatste werkset als alles volgens schema ging.' },
      { head: 'Uit', text: 'Forge vraagt nooit. Een doel dat je laat staan telt dan niet als jouw antwoord als een set anders ging.' },
      { head: 'Het bolletje', text: 'Tik je op het bolletje, dan is dat je antwoord. Laat je het doel staan bij een set die anders ging, dan telt dat met Gelaten doel telt als antwoord ook als je antwoord, en vraagt Forge na een te korte set niet meer.' },
      { head: 'Waarom', text: 'van een RIR die je zelf kiest leert Forge hoe snel je moe wordt, en die telt voor de stap zwaarder en klaar voor je doel. Kies je niets, dan telt het doel alleen mee in je geschatte kracht.' },
    ],
  },
  'forge-stappen': {
    title: 'Stappen bij calisthenics',
    lead: 'Forge toont bij een oefening op een ladder de stap, de toets en een tik naar een lichtere of zwaardere stap.',
    points: [
      { head: 'De toets', text: 'drie sets op de bovenkant met nette vorm, zoals 3 keer 8. Haal je dat, dan kan de volgende stap.' },
      { head: 'Stap lichter of zwaarder', text: 'wisselt de oefening alleen in deze training, zoals Ruilen. Je planning en je training blijven zoals ze zijn.' },
      { head: 'Uit', text: 'geen regels en geen tik. Seconden voor een houding blijven werken.' },
    ],
  },
  'forge-netjes': {
    title: 'Ging het netjes?',
    lead: 'Na een set op een ladderstap vraagt Forge of je vorm netjes was. Een Nee telt die set niet voor de stap.',
    points: [
      { head: 'Wanneer', text: 'alleen als de set de onderkant haalt: 5 herhalingen of 10 seconden. Eronder verandert het antwoord niets.' },
      { head: 'Niets kiezen', text: 'dan blijft het onbekend, en dat telt als netjes. Achteraf wijzigen kan door de set lang in te drukken.' },
    ],
  },
  'forge-band': {
    title: 'Band bij optrekken en dip',
    lead: 'Bij Pull-Up en Dip kies je de band die je gebruikt: geen, licht, middel of zwaar.',
    points: [
      { head: 'Telt niet voor de stap', text: 'met hulp haal je de stap nog niet. Je werkt door tot je de onderkant zonder band haalt.' },
      { head: 'Je vorige keer', text: 'Forge zet de band van je vorige keer klaar. Een keuze geldt voor de open sets.' },
    ],
  },
  'forge-stapvoorstel': {
    title: 'Stap voorstellen',
    lead: 'Haal je de toets van een ladderstap, dan stelt Forge de volgende stap voor. Haal je drie trainingen op rij de onderkant niet, dan de lichtere.',
    points: [
      { head: 'Akkoord', text: 'vanaf je volgende training staat de nieuwe stap erin. Sets en herhalingen blijven. Ongedaan maken kan op de kaart of in het blad van de oefening.' },
      { head: 'Liever niet', text: 'je plan blijft en dit voorstel komt niet terug. Een voorstel voor een andere stap wel.' },
      { head: 'Calisthenics algemeen', text: 'staat de squat op één been of de L-sit in geen training, dan stelt Ascend voor om je stap in een krachttraining te zetten.' },
    ],
  },
  'forge-ijkset': {
    title: 'IJkset',
    lead: 'Je schatting van wat je over hebt klopt alleen als je hem af en toe toetst. Eens per vier weken zet Forge daarom bij één hoofdoefening een set erbij, zo ver als netjes gaat.',
    points: [
      { head: 'Vragen', text: 'het advies: een kaart met Niet nu en Akkoord. Pas na Akkoord komt de set erbij. Na Niet nu vraagt Forge het de volgende keer.' },
      { head: 'Automatisch erbij', text: 'de set staat al in je training. Haal hem weg zoals elke set. De vier weken tellen pas als je afrondt met die set afgevinkt.' },
      { head: 'Wanneer niet', text: 'als je ziek bent of opbouwt, op een dag zonder sportschool, op vakantie of een tocht, in een week met een tocht, test of wedstrijd, in een rustige week, met krachttraining uit en als Forge de training lichter maakt.' },
    ],
  },
  'forge-slim': {
    title: 'Slim of vast',
    lead: 'Heb je een grens bij Hoogstens per krachttraining, dan maakt Forge een te lange training korter. Hier kies je hoe.',
    points: [
      { head: 'Vast', text: 'het advies: eerst gaan sets van bijwerk en extra weg, de kern blijft.' },
      { head: 'Slim', text: 'eerst gaan sets weg van spieren die deze week al genoeg kregen. Elke oefening houdt minstens twee sets, een spier zakt niet onder zijn minimum als het past, en geen spier krijgt meer dan tien sets in één training. De korte versie houdt evenveel sets als zonder extra, en kiest ook op vulgraad welke.' },
      { head: 'Alleen vandaag', text: 'Forge kort alleen in binnen je eigen grens. Je planning en je logboek blijven zoals ze zijn.' },
    ],
  },
  'forge-doel': {
    title: 'Waar train je kracht voor',
    lead: 'Forge rekent met een aantal sets per spier per week, bij Slim en bij Vast. Je doel bepaalt hoeveel.',
    points: [
      { head: 'Hypertrofie (spieropbouw)', text: 'het advies: meer sets per spier, 6 tot 15 herhalingen.' },
      { head: 'Maximale kracht', text: 'zwaarder en minder herhalingen op de grote oefeningen, elke spier twee keer per week. Voor kracht tellen 2 tot 4 zware sets per oefening per week; wat daarboven komt is vooral groei.' },
      { head: 'Sterk voor de berg', text: 'benen, kuiten en romp voorop, de rest op peil, zodat er tijd en fris been overblijft voor lopen.' },
      { head: 'Algemene fitheid', text: 'alles een beetje, korte trainingen voor het hele lichaam.' },
    ],
  },
  'forge-plekken': {
    title: 'Plekken voor nadruk',
    lead: 'In je krachtblok zet je spiergroepen op Onderhouden, Normaal of Meer. Meer kost ruimte, dus het aantal plekken is beperkt.',
    points: [
      { head: 'Automatisch', text: 'het advies: uit je aantal trainingen en je tijd, hoogstens drie, en hoogstens een minder dan je aantal trainingen.' },
      { head: 'Een vast getal', text: 'zoveel groepen mogen op Meer, zonder bovengrens. Past het niet in je week, dan zakt eerst de rest. Minder nadruk bij veel lopen geldt dan niet.' },
      { head: 'Benen en bil', text: 'samen op Meer tellen als een plek.' },
    ],
  },
  'forge-sets-per-training': {
    title: 'Sets per training',
    lead: 'Zoveel sets zet een nieuw krachtblok hoogstens klaar in een training van een uur, geteld zoals je ze doet: een set is een set, ook als hij twee spieren raakt.',
    points: [
      { head: '16', text: 'het advies: wat met gewone pauzes in een uur past. Op 16 krijg je dus trainingen van 16 sets in een uur.' },
      { head: 'Andere duur', text: '45 en 75 minuten tellen naar verhouding.' },
      { head: 'Niet opvullen', text: 'blijft er ruimte over, dan vult Forge die niet op. Past het weekdoel niet, dan zegt het voorbeeld dat meer niet past.' },
      { head: 'Minuten en duur', text: 'de minuten die je kiest zijn een plafond. De duur van de training is wat het plan kost, een schatting. Alleen nieuwe blokken rekenen zo; een blok dat loopt blijft zoals het is.' },
    ],
  },
  'forge-benen-sparen': {
    title: 'Benen sparen bij veel lopen',
    lead: 'Bij twee of meer zware loopdagen in de week kunnen benen en bil niet op Meer.',
    points: [
      { head: 'Waarom', text: 'zware benen in de sportschool en zware loopdagen vechten om hetzelfde herstel.' },
      { head: 'Uit', text: 'benen en bil mogen ook dan op Meer. Bij drie of meer zware loopdagen blijven ze wel begrensd.' },
    ],
  },
  'forge-lichte-week': {
    title: 'Lichte week',
    lead: 'Een week met minder sets om te herstellen. Aan het eind van een blok van 6 of 8 weken stelt de app voor zo te beginnen.',
    points: [
      { head: 'Hoe', text: 'zelfde gewicht, minder sets, en bij elke set 2 herhalingen meer over.' },
      { head: 'Beginner', text: 'dan staat de keuze in het voorstel standaard uit.' },
      { head: 'Uit', text: 'de app stelt nooit een lichte week voor.' },
    ],
  },
  'forge-lichte-week-max': {
    title: 'Hoogstens zoveel weken ertussen',
    lead: 'Loopt je blok langer door en had je zo lang geen lichte week, dan stelt de app er een voor.',
    points: [
      { head: '8 weken', text: 'het advies, gelijk aan een blok.' },
      { head: 'Liever niet', text: 'dan vraagt de app het vier weken niet opnieuw.' },
    ],
  },
  'forge-lichte-week-sets': {
    title: 'Hoeveel lichter',
    lead: 'Welk deel van je sets je in een lichte week doet, per oefening naar boven afgerond en minstens 1.',
    points: [
      { head: 'De helft', text: 'het advies.' },
      { head: 'Gewicht', text: 'blijft gelijk; je houdt 2 herhalingen meer over.' },
    ],
  },
  'forge-rustig-terug': {
    title: 'Minder sets na een pauze',
    lead: 'Trainde je een tijd geen kracht, dan stelt de app voor rustig terug te beginnen: een week de helft van je sets, een week driekwart, daarna je gewone blok.',
    points: [
      { head: 'Gewicht', text: 'dat regelt Na een pauze lichter beginnen. Dit gaat alleen over het aantal sets.' },
      { head: 'Niveau', text: 'je niveau en je mijlpalen blijven zoals ze zijn.' },
      { head: 'Uit', text: 'de app stelt na een pauze geen minder sets voor.' },
    ],
  },
  'forge-opbouw': {
    title: 'Rustig opbouwen bij een nieuw blok',
    lead: 'Een nieuw blok begint bij wat je de laatste vier weken echt deed, per spier. Elke week komt er hooguit een stukje bij, tot het volle volume van je blok.',
    points: [
      { head: 'Akkoord', text: 'je kiest het in het overzicht van je blok: Rustig opbouwen of Meteen vol.' },
      { head: 'Echt gedaan', text: 'de stap rekent op wat je de week ervoor deed, nooit op wat er stond.' },
      { head: 'Minimum', text: 'tijdens de opbouw geldt het minimum van 4 sets per spier niet.' },
      { head: 'Deze week vol', text: 'boven de training tik je Deze week volle volume; dat geldt alleen die week.' },
      { head: 'Lopend blok', text: 'deed je drie weken met krachttrainingen minder dan 70 procent van je sets, dan stelt Forge Opbouw starten voor, of tijdens de opbouw Vastzetten. Altijd met Akkoord, hoogstens eens per vier weken. Wat het plan zelf weghaalde telt niet als minder.' },
      { head: 'Uit', text: 'elk blok begint meteen op het volle volume, en Forge stelt niets voor.' },
    ],
  },
  'forge-opbouw-stap': {
    title: 'Hoeveel erbij per week',
    lead: 'Tijdens de opbouw groeit een spier per week hooguit zoveel, of 1 set als dat meer is, en een training hooguit zoveel, of 2 sets als dat meer is. Het advies is 20 procent.',
    points: [
      { head: '20 procent', text: 'het advies: snel genoeg om binnen een blok vol te zitten, rustig genoeg voor je pezen.' },
      { head: '10 procent', text: 'voor wie vaak stijf of moe is; de opbouw duurt dan langer.' },
    ],
  },
  'forge-rustig-terug-dagen': {
    title: 'Na hoeveel dagen',
    lead: 'Na zoveel dagen zonder krachttraining stelt de app minder sets voor. Het advies is 4 weken.',
    points: [
      { head: '4 weken', text: 'het advies: tot dan verlies je weinig kracht.' },
      { head: 'Liever niet', text: 'dan vraagt de app het pas na een volgende pauze opnieuw.' },
    ],
  },
  'forge-minder-nadruk': {
    title: 'Minder nadruk bij veel lopen',
    lead: 'Aan: bij drie of meer zware loopdagen in de week een plek minder voor Meer.',
    points: [
      { head: 'Uit', text: 'het advies: lopen telt niet mee voor het aantal plekken.' },
      { head: 'Aan', text: 'voor wie veel loopt en de krachttraining wat lichter wil houden.' },
    ],
  },
  'forge-herhalingen-doel': {
    title: 'Herhalingen volgen je doel',
    lead: 'Vanaf je volgende Krachtblok passen de herhalingen bij je doel, bij trainingen die de app samenstelt.',
    points: [
      { head: 'Aan', text: 'het advies: maximale kracht krijgt minder herhalingen op de grote oefeningen, spiermassa 6 tot 15.' },
      { head: 'Uit', text: 'de vaste herhalingen van nu.' },
      { head: 'Je eigen trainingen', text: 'een training die je zelf maakte verandert niet.' },
    ],
  },
  'forge-niveau-stand': {
    title: 'Niveau bijhouden',
    lead: 'Je niveau wordt bijgehouden uit je trainingen en mijlpalen. Een nieuw blok rekent met je niveau van dat moment.',
    points: [
      { head: 'Eén niveau', text: 'het advies. Eén regel voor alles, zoals je het bij de start koos.' },
      { head: 'Per onderdeel', text: 'Bovenlichaam (rug, borst, schouders, armen) en Benen en bil, ook kuiten, houden elk hun eigen niveau bij, uit hun eigen trainingen en mijlpalen.' },
      { head: 'Romp', text: 'heeft geen eigen niveau. Daar verandert het niets.' },
      { head: 'Terug', text: 'zet je het terug op Eén niveau, dan geldt weer het niveau van daarvoor. Wat je per onderdeel koos blijft bewaard en doet dan niets.' },
      { head: 'Wanneer', text: 'een andere stand verandert je lopende blok en je planning niet.' },
    ],
  },
  'forge-niveau': {
    title: 'Krachttraining ervaring',
    lead: 'Je niveau wordt bijgehouden uit je trainingen en mijlpalen. Een nieuw blok rekent met je niveau van dat moment.',
    points: [
      { head: 'Beginner, Gevorderd en Ervaren', text: 'je eigen inschatting, die je altijd kunt aanpassen.' },
      { head: 'Meegroeien', text: 'haal je een mijlpaal, dan stelt de app een hoger niveau voor. Zonder je Akkoord verandert er niets.' },
      { head: 'Beginner', text: 'rug, borst en benen krijgen in een nieuw blok een lager doel per week. Gevorderd en Ervaren rekenen hetzelfde.' },
      { head: 'Niet', text: 'je doel, je aantal trainingen en je gewichten blijven zoals ze zijn; een lopend blok houdt het niveau van zijn start.' },
    ],
  },
  'forge-niet-past': {
    title: 'Als het niet past',
    lead: 'Soms passen je grens bij Hoogstens per krachttraining en het minimum per spier niet samen. Hier kies je wat voorgaat.',
    points: [
      { head: 'Tijd gaat voor', text: 'het advies: je grens blijft. Past het anders niet, dan mag een spier deze week onder zijn minimum en zie je welke.' },
      { head: 'Minimum gaat voor', text: 'elke spier houdt zijn minimum aan sets per week. De training mag dan langer duren dan je grens.' },
      { head: 'Alleen bij Slim', text: 'bij Vast kort Forge in op kern, bijwerk en extra, en speelt dit niet.' },
    ],
  },
  'forge-inkorten': {
    title: 'Wat eerst weggaat',
    lead: 'Moet een training bij Slim korter, dan kiest Forge per set wat wegvalt. Elke set levert iets minder op dan de vorige.',
    points: [
      { head: 'Wat het minst oplevert', text: 'het advies: eerst wat boven het doel van een spier zit, daarna een set bij de spier die deze week al het meest krijgt. De eerste sets van een spier leveren het meest op.' },
      { head: 'Wie het volst zit', text: 'eerst een set bij de spier die naar verhouding van zijn doel het meest heeft.' },
      { head: 'Nooit stil', text: 'je doel blijft je doel. Dit kiest alleen welke set wegvalt als een training korter moet.' },
    ],
  },
  'forge-soort': {
    title: 'Calisthenics per training',
    lead: 'Per krachttraining kies je kracht met gewicht, calisthenics met je eigen gewicht, of samen.',
    points: [
      { head: 'Calisthenics', text: 'duwen, optrekken en schouderdrukken gaan op hun ladder, elke ladder één keer. De rest en je benen blijven met gewicht.' },
      { head: 'Samen', text: 'van de plekken die een ladder kunnen worden blijft de eerste helft met gewicht, de rest gaat op een ladder.' },
      { head: 'Akkoord', text: 'eerst een voorstel, pas na Akkoord verandert er iets. Je ziet het als je de training weer opent. Je planning en je dagen blijven.' },
    ],
  },
  'forge-doorvoeren': {
    title: 'Wijzigingen doorvoeren',
    lead: 'Pas je het gewicht of de herhalingen van een set aan, dan kunnen de latere sets meegaan.',
    points: [
      { head: 'Gelijke sets', text: 'sets met hetzelfde gewicht en dezelfde herhalingen als deze set voor je wijziging nemen de nieuwe waarde over. Gewicht en herhalingen apart.' },
      { head: 'Zelfde verschil', text: 'ga je 2,5 kg omhoog, dan gaan de sets erna ook 2,5 kg omhoog. De herhalingen blijven.' },
      { head: 'Wat blijft staan', text: 'gedane sets, opwarmsets en sets die je zelf aanpaste. De RIR volgt nooit, die voel je per set.' },
    ],
  },
  'forge-schijven': {
    title: 'Schijven bij de set',
    lead: 'Onder een werkset met een stang staat welke schijven je per kant nodig hebt. Standaard uit: het cijferblok toont ze als je het gewicht intikt.',
    points: [
      { head: 'Altijd', text: 'past een gewicht niet precies met je schijven, dan staat dat onder de set, ook met deze instelling uit.' },
      { head: 'Tik erop', text: 'dan opent het invoerpaneel met de stang erbij getekend.' },
      { head: 'Je sportschool', text: 'de schijven en stangen komen uit je sportschoolprofiel.' },
    ],
  },
  'forge-opwarmset-later': {
    title: 'Opwarmset later dempen',
    lead: 'Een opwarmset op een beweging die al warm is, zoals de leg press na de squat, is vaak niet nodig.',
    points: [
      { head: 'Aan', text: 'de set blijft staan, gedempt, met één zin waarom. Afvinken telt als opwarmset, laten liggen telt niet als gemist.' },
      { head: 'Gewoon', text: 'bij een nieuwe spiergroep of een nieuwe beweging, en bij de stappen naar een zware topset.' },
      { head: 'Uit', text: 'elke opwarmset staat er zoals altijd.' },
    ],
  },
  'forge-bergspieren': {
    title: 'Spieren voor de berg',
    lead: 'Bergop en bergaf met een rugzak vragen veel van je kuiten, scheenspier en bilspieren, en een gewoon krachtschema slaat die vaak over.',
    points: [
      { head: 'De melding', text: 'minder dan 4 harde sets per week over de laatste vier weken staat één keer in de weekterugblik, en rustig bovenaan de training tot je een set afvinkt. Rustweken en weken met vakantie, een tocht of zonder sportschool tellen niet.' },
      { head: 'Pas na Akkoord', text: 'komt één oefening als laatste in je training met het meeste beenwerk, vanaf de volgende keer. Weghalen kan in het blad van de oefening. Liever niet laat die spier acht weken met rust.' },
      { head: 'Wat telt', text: 'werksets met hoogstens 4 over, ook zonder RIR. Bij Ruilen staat zo’n oefening bij gelijke keuze voorop. Forge ruilt nooit zelf.' },
      { head: 'Uit', text: 'geen melding en de gewone volgorde bij Ruilen.' },
    ],
  },
  'forge-enkel': {
    title: 'Enkel en evenwicht',
    lead: 'Bij bergwandelaars die vallen is de enkel de vaakst getroffen plek. Evenwichtstraining verlaagde in zeven studies het aantal verzwikkingen met ongeveer een derde, het duidelijkst bij wie al eens verzwikte.',
    points: [
      { head: 'De melding', text: 'minder dan 2 sets evenwicht per week over de laatste vier weken (lunges en split squats tellen niet) staat in de weekterugblik, na de spieren, met als voorstel op één been staan in je training met het meeste beenwerk. Rustweken en weken met vakantie, een tocht of zonder sportschool tellen niet.' },
      { head: 'Zwaarder', text: 'staat in de uitleg van de oefening: ogen dicht, op een kussen of reiken op één been.' },
      { head: 'Pijn aan je enkel of voet', text: 'staat er in Lichaam een open klacht, dan geen voorstel. Een enkel na een verzwikking oefen je met een fysiotherapeut.' },
      { head: 'Uit', text: 'alleen de drie spieren. Liever niet laat het acht weken met rust.' },
    ],
  },
};
