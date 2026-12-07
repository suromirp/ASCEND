# Oudere lopen ophalen

Datum: 2026-12-07
Status: aangenomen

## Besluit

Lopen van je horloge van voor de laatste week kun je één keer, als jij erom vraagt, in je logboek zetten: de rij Oudere lopen ophalen bij Koppelingen (I-327). Eerst zoeken en een voorbeeld, pas met Toevoegen komen er logs bij; daarna haalt de app per nieuwe loop de details op, waarmee de borstbanddetectie bepaalt of een loop voor je drempel telt.

De keuzes:

- Periode instelbaar (Hoe ver terug): 3, 6, 12 of 24 maanden, advies een jaar. De drempel uit tests kijkt 12 maanden terug (`engine/thresholdEstimate.ts`); ouder zegt weinig over nu.
- Bereik: van die dag tot en met de dag voor de gewone ronde begint (vandaag min 8). De laatste 7 dagen biedt de kaart Van je horloge aan, met de geplande training erbij.
- Alleen hardlopen: soort `run`, geen eigen sport. Een loop in wandeltempo valt weg (Soort van een loop toetsen); een harde losse loop krijgt de tempoloop, de rest de rustige loop, zoals bij een losse activiteit.
- Geen geplande training en geen mijlpalen. Koppelen achteraf kan met Akkoord (`engine/missedTraining.ts`).
- Niets dubbel. Een loop staat er al bij hetzelfde bron-id (ook `sourceSync`), hetzelfde moment uit een andere bron (`isSameMoment`), een loop op dezelfde dag met ongeveer dezelfde afstand (200 m of 3 procent) of zonder afstand ongeveer even lang, ook met de hand ingevuld, de koppeling met handlogs (`pairWithManualLogs`), of als je er eerder Niet opslaan op zei. Een log met een bron-id dat meer dan een uur ernaast begon is een andere loop. Bij twijfel komt er niets bij.
- Toevoegen schrijft in één readwrite-transactie en kijkt daarin opnieuw tegen de logs van dat moment. Een bestaand log wordt nooit aangeraakt.
- Elke stap heeft een tijdsgrens (zoeken 60 s, toevoegen 20 s, details 45 s per loop) en een zin als uitkomst.

## Reden

De gewone ronde haalt 7 dagen op (`storage/externalActivities.ts`, `FETCH_DAYS`), en de oudere activiteiten voor Garmin is leidend worden nooit een log. Wie al liep voor hij ASCEND koppelde, had die lopen nergens, en de drempel uit je lopen met borstband had te weinig om mee te rekenen.

## Alternatieven

- Vanzelf bij het koppelen alles ophalen: schrijft zonder Akkoord historie bij die de planning raakt (belasting, tempo's). Niet gekozen.
- Ook wandelingen, fietstochten en andere sporten: niet gevraagd, en ze tellen niet voor de drempel. Kan later met dezelfde stappen.
- Oude lopen ook koppelen aan geplande trainingen van toen: raakt de status van oude weken; liever niet stil.
- Bij twijfel toch toevoegen: een dubbele loop telt overal twee keer, een gemiste vul je zelf in.

## Bron

Opdracht I-327 van de eigenaar via de coördinator (7 december). `docs/onderzoek/Drempel volgen door de tijd.md`. Code: `src/engine/oldRunsImport.ts`, `src/storage/oldRuns.ts`, `src/components/settings/groups/OldRunsPanel.tsx`.

## Vervangt

Niets.

## Terugdraaien

De rij weghalen uit `KoppelingenGroup.tsx` en `settingsDefs/koppelingen.ts`. Toegevoegde logs zijn gewone logs met een `externalId`; wie ze kwijt wil, verwijdert ze per log. De instelling `oldRunsMonths` mag blijven staan: een oudere app negeert hem.
