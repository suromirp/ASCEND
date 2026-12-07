# Oudere lopen ophalen

Datum: 2026-12-07
Status: aangenomen

## Besluit

Lopen van je horloge van voor de laatste week kun je één keer, als jij erom vraagt, in je logboek zetten: de rij Oudere lopen ophalen bij Koppelingen (I-327). Eerst zoeken en een voorbeeld, pas met Toevoegen komen er logs bij; daarna haalt de app per nieuwe loop de details op en zegt bij hoeveel lopen hij je borstband zag (`detail.quality.chestStrapSeen`).

De keuzes:

- Periode instelbaar (Hoe ver terug): 3, 6, 12 of 24 maanden, advies een jaar: genoeg lopen voor je trends, en ouder zegt weinig over nu. Bij een jaar of langer zegt het voorbeeld dat de reeksen ruimte kosten.
- Bereik: van die dag tot en met de dag voor de gewone ronde begint (vandaag min 8). De laatste 7 dagen biedt de kaart Van je horloge aan, met de geplande training erbij.
- Alleen hardlopen: soort `run`, geen eigen sport. Een loop in wandeltempo valt weg (Soort van een loop toetsen); een harde losse loop krijgt de tempoloop, de rest de rustige loop, zoals bij een losse activiteit.
- Geen geplande training en geen mijlpalen. Koppelen achteraf (`engine/missedTraining.ts`) kijkt maar 7 dagen terug: een oude loop blijft los.
- Niets dubbel. Een loop staat er al bij hetzelfde bron-id (ook `sourceSync`), hetzelfde moment uit een andere bron (`isSameMoment`), een loop op dezelfde dag met ongeveer dezelfde afstand (200 m of 3 procent) of zonder afstand ongeveer even lang, ook met de hand ingevuld, de koppeling met handlogs (`pairWithManualLogs`), of als je er eerder Niet opslaan op zei. Een log uit dezelfde bron dat meer dan een uur ernaast begon is een andere loop; een log uit een andere bron vergelijk je op dag en afstand, want `start_date_local` heeft geen tijdzone. Bij twijfel komt er niets bij.
- Toevoegen schrijft in één readwrite-transactie en kijkt daarin opnieuw tegen de logs van dat moment, ook met de koppeling met handlogs en Niet opslaan. Een bestaand log wordt nooit aangeraakt.
- Details ophalen is hervatbaar: Zoeken biedt lopen met een log maar zonder details (en zonder eerdere poging die niets gaf) opnieuw aan. De lus stopt bij de eerste 'wacht even' van de bron, en de zin noemt wat niet aan de beurt kwam.
- Ongedaan maken haalt precies de logs van de laatste keer weg (hun ids staan in de notitie op dit toestel), zolang ze niet gekoppeld of bewerkt zijn. Er is geen tombstone: een loop die je eerder weghaalde, komt bij een volgende keer terug, en dat zegt het voorbeeld.
- Elke stap heeft een tijdsgrens (zoeken boven de grens van de adapter, toevoegen en ongedaan maken 20 s, details 45 s per loop) en een zin als uitkomst.

## Reden

De gewone ronde haalt 7 dagen op (`storage/externalActivities.ts`, `FETCH_DAYS`), en de oudere activiteiten voor Garmin is leidend worden nooit een log. Wie al liep voor hij ASCEND koppelde, had die lopen nergens: niet in je logboek, je trends of je stand. De drempel zelf rekent alleen met tests (`engine/thresholdEstimate.ts`); deze import verandert daar niets aan.

## Alternatieven

- Vanzelf bij het koppelen alles ophalen: schrijft zonder Akkoord historie bij die de planning raakt (belasting, tempo's). Niet gekozen.
- Ook wandelingen, fietstochten en andere sporten: niet gevraagd. Kan later met dezelfde stappen.
- Oude lopen ook koppelen aan geplande trainingen van toen: raakt de status van oude weken; liever niet stil.
- Een tombstone bij Ongedaan maken: dan kun je een loop nooit meer terughalen zonder een nieuwe knop. Niet gekozen; het voorbeeld zegt het.
- Bij twijfel toch toevoegen: een dubbele loop telt overal twee keer, een gemiste vul je zelf in.

## Bron

Opdracht I-327 van de eigenaar via de coördinator (7 december). `docs/onderzoek/Drempel volgen door de tijd.md`. Code: `src/engine/oldRunsImport.ts`, `src/storage/oldRuns.ts`, `src/components/settings/groups/OldRunsPanel.tsx`.

## Vervangt

Niets.

## Terugdraaien

De rij weghalen uit `KoppelingenGroup.tsx` en `settingsDefs/koppelingen.ts`. Toegevoegde logs zijn gewone logs met een `externalId`; de laatste keer haal je weg met Ongedaan maken, oudere per log. De instelling `oldRunsMonths` mag blijven staan: een oudere app negeert hem.
