# Ontwerp Slaap en doeltijd

14 december 2026. Ontwerpronde in opdracht van de coördinator, op verzoek van de eigenaar ("denk ze goed uit en zorg dat het logisch is en past bij onderzoek"). Er is niets gebouwd en niets in `src/` aangeraakt. Twee punten: I-433 (slaap als patroon, en slaap als eigen doel) en I-435 (een eerlijke regel over de verwachte tijd bij een doeltijd, zonder te zeuren).

Basis: de tak `claude/ontwerp-slaap-doeltijd` vanaf `956c7cc1382a09779ec9d84b91ba59040885df08`. De punten I-433 en I-435 staan op die commit nog niet in `docs/backlog.md`; de tekst hieronder komt uit de opdracht van de coördinator, die ze van de eigenaar kreeg. Het nieuwe onderzoek staat in `docs/onderzoek/Slaappatroon en doeltijd 2026-12-14.md`. Bij elke keuze hieronder staat de sterkte van het bewijs zoals in de andere onderzoeksrapporten: sterk, matig, zwak, expert of afgeleid. Waar een getal een eigen keuze is, staat dat erbij.

Voorbeeldgetallen zijn nagemaakt. De doeltijd van 45:00 op een 10 km en de datum 20 maart staan al in de besluiten van 28 oktober en in de testdata; de testtijden hieronder zijn verzonnen.

## Het onaangename eerst

1. De korte-nachtregels van nu zijn blind voor wie structureel kort slaapt. De vraag "Klopt dat?" komt bij een nacht onder 4 uur of onder de helft van je eigen gemiddelde van 28 dagen. Wie weken lang 5 uur 45 slaapt, krijgt een eigen gemiddelde van 5 uur 45: dan is elke nacht "normaal". Alleen de vaste grens van 6 uur ziet dat nog, en die ziet één nacht tegelijk, nooit een reeks. De eigenaar heeft dus gelijk dat de app alleen naar een losse korte nacht kijkt.
2. De stilte na Liever niet bij een doeltijd is geen fout maar het besluit van 28 oktober, op verzoek van de eigenaar zelf: "Het doel blijft het doel, hoe onrealistisch de app dat ook vindt." Eén Liever niet geldt voor dat getal voor altijd, ook als de wedstrijd nog maar tien weken weg is en de test een gat van tien minuten laat zien. Wat nu vraagt om een besluit is dus een afweging tussen twee dingen die de eigenaar allebei wil: nooit stil bijsturen en toch eerlijk blijven. De oplossing hieronder verandert het voorstel niet, maar voegt een vraagloze feitenregel op vaste momenten toe.
3. Ik kon niet zien wat de eigenaar precies ziet na twee keer Liever niet. Een back-up van de eigenaar staat niet in deze sessie. Uit de code volgt: het voorstel TARGET-TIME zwijgt na één Liever niet voor dat getal, en de kaart op Ascend toont "Verwacht nu ..., doel ..." alleen als er een testloop meetelt. Zonder tellende test staat er "Nog geen testloop". Waarom het twee keer was (een tweede Liever niet kan alleen bij een andere doeltijd) weet ik niet; dat staat als vraag onderaan.

## Deel A. Slaap als patroon en als eigen doel (I-433)

### A1. Wat de eigenaar nu ervaart en wat de code nu doet

De eigenaar wil structureel kort slapen zien, laten meewegen in hoeveel er gepland wordt en slaap als doel kunnen kiezen. Nu gebeurt dit:

- Het horloge geeft een nacht door als `RecoveryMetric.sleepMinutes` (`src/models/metrics.ts`), met een `source`. Intervals.icu (`integrations/intervalsIcu.ts`) en Health Connect (`integrations/healthConnect.ts#asleepMinutes`) vullen hetzelfde veld. Er is dus al een generieke vorm; er is geen leveranciersveld.
- `engine/shortNight.ts#isDoubtfulShortNight` maakt van een nacht een vraag onder 240 minuten of onder de helft van je eigen gemiddelde (minstens 7 dagen). De vraag heet "Klopt dat?" met Klopt en Niet goed gemeten (`2026-10-25-korte-nacht-vragen.md`, `2026-11-18-slaap-zelf-niet-goed-gemeten.md`). Een oordeel Niet goed gemeten laat die nacht uit je gemiddelden vallen (`judgmentsInUse`, `ignoredNightDates`).
- `engine/wellnessCheck.ts#sleepLine` zet een let op bij een nacht onder `SHORT_NIGHT_MINUTES` (360). Het eigen gemiddelde is `BASELINE_DAYS` (28 dagen) met minstens `MIN_BASELINE_DAYS` (7).
- `engine/morningRule.ts` (twee van drie) telt slaap als afwijkend onder 6 uur of minstens een uur korter dan je gemiddelde, en vraagt dan "Ben je moe?".
- `engine/influence.ts#derivedFactEntries` telt een nacht onder 6 uur als feit "Kort geslapen" in Wat doet dit met je.
- De ochtendcheck bewaart een gevoel (`SleepFeeling`: goed, gewoon, matig, slecht), geen uren.
- De planner leest slaap nergens. Alleen de ochtend zelf kan een voorstel geven (`engine/adviceMorning.ts`, regel MORNING-CHECK, per dag). Er is geen regel die over weken kijkt.
- Er is geen doel voor slaap. De doelsoorten (`GOAL_KIND_IDS` in `models/goals.ts`) zijn trainingsdoelen met een datum; het enige doel zonder datum dat niets plant is de Vaardigheid (`models/skillGoals.ts`, eigen opslag, de planner leest het nergens).

Wat dat de eigenaar oplevert: een losse korte nacht wordt gezien en bevraagd; twee weken van 6 uur 10 gebeurt zonder dat iemand het zegt, en het plan blijft even vol.

### A2. Wat onderzoek en bestaande besluiten zeggen

Bestaand, en dit ontwerp spreekt het niet tegen:

- Eén nacht van 6 uur of minder verlaagt de prestatie de volgende dag gemiddeld 7,56%, vooral bij te vroeg opstaan en bij sessies later op de dag (Craven e.a. 2022; bewijs: sterk voor het effect, matig voor de 0,4% per uur). De BJSM-consensus wil een individuele slaapbehoefte, geen vaste 7 tot 9 uur (Walsh e.a. 2021; bewijs: expert). Bij 95 duursporters hing minder dan 7 uur in de week ervoor samen met meer blessurerisico (Johnston e.a. 2020; bewijs: zwak tot matig). Bij adolescente sporters ging minder dan 8 uur samen met 1,7 keer zoveel blessures (Milewski e.a. 2014; bewijs: matig, alleen adolescenten). Alles uit `docs/onderzoek/Aanvullend onderzoek GR5 voorbereiding.md`.
- Regel C1 uit datzelfde rapport: onder 6 uur blijft rustig werk staan en gaan intervallen en zware topsets omlaag; **gemiddeld minder dan 7 uur over 7 dagen geldt als oranje signaal** (bewijs: sterk voor het effect, afgeleid voor de regel). Dit is het ankerpunt voor het patroon hieronder: ik bouw voort op die 7 uur en 7 dagen, ik verzin geen nieuwe grens.
- Voor één persoon werkt een korte vraag over slaap tegenover normaal beter dan een lange vragenlijst, en het bewijs voor korte losse vragen is zwak (`docs/onderzoek/Pijn spierpijn en vermoeidheid melden.md`; Jeffries e.a. 2020, Saw e.a. 2016).
- De horlogenacht is een schatting: Garmin telt een nacht met het horloge van de pols als kort, en de fasen van een consumentenhorloge zijn "een richting, geen meting" (`Alcohol en herstel.md`; bewijs: expert). Daarom bestaat Niet goed gemeten, en dat blijft de uitgang.
- "Slaap sparen" in de week voor een tocht heeft geen eigen regel (`Kansen 11 november training.md`; bewijs: zwak).
- Alcohol, wiet of een andere reden wordt nooit zelf genoemd of afgeleid (`werkbriefje lichaam-en-herstel`, Nooit). Een slaappatroon mag dus nooit een oorzaak raden.

Nieuw onderzoek door de sportwetenschapper (zie het rapport): zie A2b hieronder.

A2b wordt aangevuld na het rapport van de sportwetenschapper.

