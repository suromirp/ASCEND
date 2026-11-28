# De ijktocht telt alleen wat jij aanwijst

Datum: 2026-11-28
Status: aangenomen

## Besluit

Een ijktocht telt alleen als het log op het sjabloon IJktocht staat: een ijktocht die je logde, een tocht van je horloge die aan een geplande ijktocht van dezelfde dag gekoppeld is, of een tocht die je bij Andere training zelf als IJktocht opslaat. Een losse tocht die vanzelf op Wandeling of Bergtocht valt telt nooit, ook niet als hij erop lijkt, en houdt het voorstel niet tegen. De uitleg van het voorstel zegt hoe je zo'n tocht wel laat tellen.

Daarbij, uit dezelfde ronde (I-170):

- Koppelen aan een ijktocht (rol `calibration`) kan alleen op de dag zelf: bij de import (`engine/activityImport.ts#candidatePlanned`, ook Andere training) en bij koppelen achteraf (`engine/missedTraining.ts#linkCandidates`). Andere trainingen houden hun venster van zes en twee dagen.
- Kort (45) tegen volledig (60) krijgt een voorbehoud in amber: het laatste derde valt dan op een ander moment. De variant beslist, en bij een tocht van het horloge (variant `custom`) de duur: korter dan 52,5 minuten is kort.
- Klimtempo over de hele tocht vergelijkt gelijk met gelijk: twee tochten met profiel op de tijd in beweging, anders allebei op de duur met pauzes (`perTotal`). Nooit beweging tegen totaal.
- De instellingen IJktocht en Afdaalklok staan er zodra er een voorstel kan komen: bij een hoofddoel, een tocht, of een bergdoel dat geen hoofddoel is (`B.goalTrekOrMountain`, `RowContext.mountain` uit `descentClockContext('advies', ...)`).

## Reden

ASCEND raadt niet stil wat een meting was: een gewone wandeling van een uur is geen ijktocht, en een verkeerde nulmeting maakt elke vergelijking daarna fout. Een losse tocht laten meetellen als hij "erop lijkt" verandert stil wat er in Je stand staat; het voorstel stilhouden bij zo'n tocht zou bij iemand die vaak wandelt de ijktocht nooit meer laten komen. Het voorstel terugzien is geen verandering van de planning, en de uitleg wijst de weg.

## Alternatieven

- Een losse tocht die op de vorige ijktocht lijkt (afstand en stijging binnen de grenzen) laten tellen: stil, en bij de nulmeting is er niets om op te lijken.
- Het voorstel stilhouden zolang er een lijkende tocht is: een gewone wandeling houdt dan de meting voor altijd tegen.
- Een vraag op de kaart van het horloge ("Was dit je ijktocht?"): een nieuw scherm; kan later, het pad via Andere training bestaat al.

## Bron

Backlog I-170 (Warden en Lookout, rooster ronde 5, 26 november); bouwmoment 28 november, keuze volgens het advies omdat de eigenaar niet antwoordde.

## Vervangt

Niets; vult `2026-11-26-ijktocht.md` aan.

## Terugdraaien

De regel `distance !== 0 && hasRole(template, 'calibration')` in `candidatePlanned` en de nul in `linkCandidates` weghalen geeft het oude venster terug; het voorbehoud en de vergelijking staan in `engine/ijktocht.ts#calibrationView`; de zichtbaarheid terug naar `B.goalOrTrek` in `engine/settingsDefs/doel.ts`.
