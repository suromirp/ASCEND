# Hoeveel over: de kosten zichtbaar en de te korte set eerlijk gelezen

Datum: 2026-12-14
Status: voorgesteld

## Besluit

De keuze Uit bij Hoeveel over na een set blijft bestaan en zegt wat hij kost: bij de instelling, in de uitleg en in het blok Hoe goed kent Forge je, dat voortaan toont hoeveel sets gemeten zijn. Een werkset zonder eigen RIR waarin je minder herhalingen haalde dan gevraagd, telt bij het lezen met de helft van het doel over in plaats van het hele doel.

Wat er vastligt als dit wordt aangenomen:

- Bij Uit staat: "Forge vraagt nooit. Elke afgevinkte set telt als gehaald, met het doel over." Is Uit gekozen, dan staat er in amber bij: "Forge meet dan niet of zijn gewichten kloppen. Een mindere dag ziet Forge alleen als je zelf het aantal verlaagt."
- De uitleg zegt wat een vinkje betekent: "Gedaan zoals het er staat. Haalde je minder, verlaag dan eerst het aantal."
- Hoe goed kent Forge je krijgt de regel Gemeten (hoeveel sets met wat je zelf over had), bij Uit de knop Weer vragen met een melding en Terugzetten, en een regel als Hoeveel over en de IJkset allebei uit staan. Het blok blijft tekst; de knop verandert alleen de instelling.
- De leesregel: het doel keer een half, naar beneden afgerond. Een regel bij het lezen, ook voor oude logs; een log wordt nooit herschreven. De drempel is een benoemde constante in `engine/assumedSets.ts`. Hij valt onder de bestaande instelling Afvinken telt als het doel; er komt geen instelling bij.
- Eén keer een melding dat de gewichten iets kunnen zakken, met Begrepen.
- De leesregel wordt pas gebouwd na een meting op de eigen logs (skill `naspelen`): de stille toets "raak" met de te korte set op het doel, op de helft en op 0.

## Reden

De eigenaar zette de vraag uit zonder te weten wat dat kostte (I-429) en merkte dat Forge te zwaar schat. De code rekent een te korte set zonder eigen RIR met het hele doel als reserve (`strengthModel.ts#sessionValue`, de weg van een niet bevestigde set); was de reserve in werkelijkheid op, dan ligt de geschatte kracht ruwweg 5 procent te hoog. Zonder eigen RIR valt ook de maat Voorspelling in Hoe goed kent Forge je stil, zodat het blok dat de fout had moeten tonen niets zegt.

Uit weghalen dicht het lek niet: ook met het advies komt de vraag bij een gewone set alleen als je zelf eerst het aantal verlaagt. De kosten tonen, zeggen wat er gemeten is en de te korte set voorzichtiger lezen werkt in elke stand.

## Alternatieven

- Uit weghalen. Niet gekozen: het raakt de regel dat elke keuze instelbaar is, geen enkele onderzochte app dwingt de vraag af, en het lost het echte lek niet op. De eigenaar kan dit bij I-411 alsnog kiezen.
- De te korte set met 0 over lezen. Strenger; kan te streng zijn voor wie netjes stopt op het doel met minder herhalingen. De meting kiest.
- Niets aan de leesregel doen, alleen tekst. Dan blijft Forge te gunstig rekenen voor wie geen RIR kiest.
- Een nieuwe instelling voor de leesregel. Niet gekozen: de eigenaar vroeg om minder instellingen (I-411).

## Bron

`docs/visie/Ontwerp Forge volume en eerlijkheid 2026-12-14.md`, hoofdstuk 1. `docs/onderzoek/RIR en RPE in krachtapps.md` (hoofdstuk 2 en 4). Melding van de eigenaar, I-429. De helft is een gok zonder eigen toetsing; geen bron zegt iets over de te korte set.

## Vervangt

Niets, zolang dit een voorstel is. Bij aannemen vervangt het één zin uit `2026-11-08-forge-afvinken-doel.md` ("Een aangenomen set die niet bevestigd is, telt zoals hij altijd telde"), alleen voor een set met minder herhalingen dan gevraagd, en vult het `2026-11-11-forge-kern-zichtbaar.md` (punt 6 en 7) en `2026-11-09-hoe-goed-kent-forge-je.md` aan.

## Terugdraaien

De teksten en de regel in het blok weghalen verandert geen plan en geen log. De leesregel: de constante op 1 zetten (het hele doel) geeft het gedrag van nu; de instelling Afvinken telt als het doel uit zetten ook.
