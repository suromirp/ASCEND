# Ontwerp: langer en rijd

Cartographer, 29 november 2026. Hoort bij I-185. Alleen een voorstel; er verandert niets in `src/`. Bouwt voort op `docs/visie/Ontwerp advies eerst.md`, `docs/beslissingen/2026-11-29-advies-eerst.md` en het onderzoek `docs/onderzoek/Echte heuvels of thuis.md` (regel 0). Geen redesign: één blok onder de bestaande adviesregel.

## Wat het is

De plekregel (`engine/placeAdvice.ts`) zegt bij regel 0 nu alleen "X minuten training is te kort voor Y minuten rijden: de rit loont vanaf Z minuten" en adviseert een heuvel dichterbij of thuis. Het onderzoek wil daarbij een voorstel. Met Akkoord krijgt deze ene geplande training een vaste lengte van Z minuten (Z = factor keer de enkele rijtijd, naar boven afgerond op 5) en wordt het advies rijden. Zonder Akkoord verandert niets. Liever niet onthoudt de keuze per training.

Wanneer het voorstel komt:

- Alleen als een andere regel buiten wilde (daling boven het thuisplafond van 150 m, de buitenklok, of een sleuteltocht) en alleen regel 0 het tegenhield.
- Nooit bij pijn (regel E), korte herhalingen (regel A), de afbouw (de laatste 10 dagen van de klok) of de instelling Nooit.
- Nooit als er binnen je rijtijd geen echte heuvel ligt: dan is er niets om naartoe te rijden.
- Niet zolang de lus nog gezocht wordt of als het advies ontbreekt: dan staat er geen regel, dus ook geen voorstel.

De engine geeft bij regel 0 dus een extra veld mee: de lengte Z, de plek met rijtijd, en de reden van de regel die buiten wilde (de zin die nu in `why` zit). Dat is de enige engine-wijziging; de component rekent niets.

## 1. De plek

In de Briefing (`TrainingBriefing.tsx`), direct onder de adviesregel en haar gedempte gemis (`PlaceAdviceLine.tsx`), boven de stille kaart. Geen eigen kaart eromheen en geen eigen kop: het hoort bij de regel. Van boven naar beneden:

- De adviesregel (16 px, ongewijzigd) met de i, en het gemis.
- Het voorstel: twee korte alinea's en één rij met twee tekstknoppen (`TextButton`).
- De stille kaart en Anders kiezen, ongewijzigd.

In het routeblad (Groter) staat het voorstel niet. Het routeblad toont de adviesregel (hij wordt daar als onderdeel meegegeven) maar is het blad voor kaart, hoofdknop en bronnen; één plek om het voorstel te beantwoorden voorkomt twee ingangen voor dezelfde keuze. Na Akkoord volgt de regel in het routeblad vanzelf het nieuwe advies, want het is dezelfde engine-uitkomst.

Het voorstel staat in de stand `home` en `nearer` waar regel 0 de doorslag gaf. In de reden achter de i (blad Waarom dit advies) komt een alinea bij; zie hieronder.

Tikdoelen voor plek en route in de Briefing: het werkbriefje zegt hoogstens vijf. Het voorstel voegt er twee toe zolang het er staat (zeven). Dat is een tijdelijke stand die alleen onder de bovenstaande voorwaarden voorkomt; het werkbriefje `bediening-en-beweging` moet dat noemen ("zeven als het voorstel Langer en rijd er staat").

## 2. De teksten

Voorbeeld met Z = 90, nu 60 minuten, plek Heuveltop Zandrug op 30 minuten rijden, factor 3.

Het voorstel:

- Zin (14 px, `--color-ink`): "Maak hem 90 minuten en rijd naar Heuveltop Zandrug, dan loont de rit."
- Eronder (14 px, `--color-ink-dim`): "Nu duurt hij 60 minuten. Zonder Akkoord blijft hij zo en train je thuis."
- Knoppen: "Akkoord" en "Liever niet".

Nog vaster, met de woorden die wisselen: "Maak hem {Z} minuten en rijd naar {plek}, dan loont de rit." en "Nu duurt hij {X} minuten. Zonder Akkoord blijft hij zo en train je thuis." Bij `nearer` zegt de tweede zin "... blijft hij zo en train je bij {dichtbije heuvel}." Zodat de zin klopt met wat de regel erboven adviseert.

Na Akkoord:

- De melding onderin (`ChangeNotice`): "Hij duurt nu 90 minuten." met de tekstknop "Zet terug". Het voorstel verdwijnt. De adviesregel wordt: "Rijden waard: Heuveltop Zandrug, 30 minuten rijden." (bestaande tekst), met het gemis zoals nu.
- Mislukt het opslaan (grens in tijd, `withTimeout`): onder het voorstel in amber, 14 px: "Het opslaan lukte niet. Probeer het nog eens." Het voorstel blijft staan. Amber is hier let op, geen tweede accent.

Na Liever niet:

- De melding onderin: "Begrepen, hij blijft 60 minuten." Het voorstel verdwijnt en komt voor deze training niet terug. De adviesregel blijft zoals hij was (thuis of een heuvel dichterbij).
- Geen terugknop; wie later toch wil, maakt de training zelf langer zoals nu.

De reden achter de i, een alinea extra in het blad Waarom dit advies, in gedempte tekst na de bestaande reden: "De rit naar Heuveltop Zandrug is 30 minuten enkele reis. Je stelde in dat de rit loont vanaf 3 keer de rijtijd, dat is 90 minuten. Deze training duurt 60." Het getal Z staat overal gelijk: ook in de bestaande regel-0-zin moet het afgeronde getal staan (nu `factor keer rijtijd` zonder afronden), anders staat er twee keer een ander getal. Verder blijft de link naar de instelling Wanneer adviseert de app de rit en komt er een tweede naar de nieuwe instelling.

Stijl: je/jij, het droge feit eerst, geen gedachtestreepjes. Knoppen in zinsletters; vaste woorden Akkoord en Liever niet. Niets kleiner dan 14 px in dit blok; tikdoelen 44 bij 44 px (`TextButton` doet dat), met 16 px tussenruimte tussen de twee.

## 3. Accent

De Briefing heeft al één mint knop (de hoofdknop onderaan). Het voorstel krijgt geen tweede mint accent, dus niet `SecondaryButton` (die is mint omlijnd, zoals in `ShortTestBlock`) en niet `TextButton` met `tone="action"`.

- Akkoord: `TextButton` in `--color-ink` (via `style`, de bestaande vrijheid van het onderdeel), zodat het de duidelijkste van de twee is zonder kleur.
- Liever niet: `TextButton` met `tone="dim"`.

Geen nieuwe token. Het amber voor de fout is het bestaande `--color-warning`.

## 4. De instelling

- Naam: "Langer maken voor de rit".
- Waarden: Aan (advies) en Uit.
- Eén zin uitleg: "Als alleen de lengte de rit tegenhoudt, stelt ASCEND voor die ene training langer te maken; zonder Akkoord verandert er niets."
- Plek: groep Vandaag en meldingen, direct onder Wanneer adviseert de app de rit (`VandaagGroup.tsx`, verklaring in `engine/settingsDefs/vandaag.ts`, waarde in `engine/settingsSummary.ts`, uitleg in `settingsDefs/uitleg/vandaag.ts`). Alleen zichtbaar als Route voorstellen aan staat en Wanneer adviseert de app de rit niet op Nooit staat; dan heeft de rij geen werking.
- Uit betekent: het blok staat er niet en de regel zegt alleen de bestaande reden. De foto `instellingen-foto.json` wordt bewust vernieuwd.

## 5. Als de lengte al vastligt of de training gelogd is

- Gelogd (een `SessionLog` wijst naar de `PlannedSession`): geen voorstel. Historie is append-only; een gelogde training verandert nooit. Tikt iemand Akkoord terwijl de training intussen gelogd is (twee schermen, een horloge dat afvinkt), dan verandert er niets en staat er: "Deze training is al gedaan, er is niets veranderd."
- Heeft de training al een lengte van jou (`plannedMinutes` met een slot van jou): geen voorstel, want je beslist zelf over de lengte.
- Heeft de planner de lengte vastgezet (`plannedMinutes` uit een inhaalslag) en is die lager dan Z: het voorstel komt en Akkoord vervangt hem. Is die al Z of hoger, dan hield regel 0 de rit niet tegen en komt er geen voorstel.
- Verschuift de training naar een andere dag: het advies wordt opnieuw bepaald; Liever niet blijft bij de training staan, ook na verplaatsen.
- Niet langer maken dan Z: Akkoord maakt hem nooit korter dan hij was.
- Akkoord vraagt een bewaarde vorm: een extra optioneel veld op `PlannedSession` voor het gekozen Liever niet (naast het bestaande `plannedMinutes` voor de lengte). Dat is een migratiestap in `storage/migrations.ts` en `backupClean`; oude back-ups blijven importeerbaar.

## Standen

- Laden: er staat geen voorstel; de adviesregel staat op vaste hoogte met "Een lus zoeken vanaf je plek."
- Leeg: geen voorwaarde gehaald, geen voorstel, niets verandert.
- Fout: geen advies of geen kaart, dan ook geen voorstel (het advies zegt nooit iets wat het niet kon lezen). Fout bij opslaan: zie na Akkoord.
- Beweging: het blok verschijnt zonder animatie, en verdwijnt met de bestaande korte overgang van de kaartplek (`placeTransition`); in Rustig en Uit direct.

## Wat het bewust niet doet

- Geen training naar een andere dag verplaatsen of een buitendag inplannen; alleen de lengte van deze ene training, met Akkoord.
- Niet stil iets veranderen, geen herinnering, geen tweede keer vragen na Liever niet.
- Geen tweede mint accent, geen nieuwe kleur of token, geen uitklapblok.
- Geen voorstel bij pijn, korte herhalingen, de afbouw of Nooit.
- Het doel van de eigenaar blijft het doel; de lengte van één training is geen doel.
- Niets sturen naar het horloge zonder je tik; het horloge volgt de nieuwe lengte pas als de training zelf wordt gestart.

## Samenvatting

Onder de adviesregel in de Briefing, en alleen daar, staat bij regel 0 een voorstel met één zin, één gedempte zin en twee tekstknoppen, Akkoord en Liever niet, beide zonder mint. Akkoord zet `plannedMinutes` op Z (naar boven op 5) en maakt het advies rijden; Liever niet onthoudt de keuze per training. Een nieuwe instelling Langer maken voor de rit (aan, advies) staat onder Wanneer adviseert de app de rit.

## Vragen voor de eigenaar

1. Mag Akkoord een training ook flink langer maken? Met 3 keer 45 minuten rijden wordt Z 135 minuten. Advies: ja, maar geen voorstel als Z meer is dan twee keer de huidige lengte; zonder antwoord geldt dat.
2. Mag Akkoord de training vastzetten (slot), zodat de planner hem niet inkort of verplaatst? Advies: ja, zoals bij andere voorstellen die je accepteert; zonder antwoord zet Akkoord alleen de lengte en kan de planner hem nog verschuiven.
3. Mag de melding "Zet terug" na Akkoord blijven? Advies: ja; zonder antwoord staat die er.
