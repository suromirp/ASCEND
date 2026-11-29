# Na een loop één moment

Datum: 2026-11-29
Status: aangenomen

## Besluit

Na een training is er één moment in plaats van een moment en daarna een Terugblik (I-34). Het moment (`components/CompletionMoment.tsx`) toont nu ook wat het blad Terugblik toonde: een test die op Telt mee wacht staat direct onder de feiten (`TestVerdictCard`, `ZoneUpdateCard`), en de kaart met doel, week en benen krijgt de rijen van je test, één rij Telt mee voor en het advies bij dit log als laatste. De pure functie `engine/afterRunMoment.ts` zegt wat erin staat; `DebriefSheet.tsx`, `debriefLogId` en `dismissDebrief` zijn weg.

Daarbij, volgens het advies bij de vijf keuzes van het ontwerp (de eigenaar antwoordde niet sinds 23 november, dus geldt het advies):

1. Na Opslaan in Hoe ging het? opent het rustige moment: de hoogtelijnen staan meteen in de eindstand, geen geluid, geen trilling, geen citaat, wel wat het betekent (`showCalmMoment` in `state/logActions.ts`).
2. Een test die op Telt mee wacht staat bovenaan het moment.
3. Het Logboek opent bij een dag met precies één training meteen het logblad; het dagblad blijft voor meer of geen trainingen.
4. De Kennisbank staat op Ascend als rij in de tochtmodule (`JourneyRows`), dus alleen bij een tocht als doel, met de les van de week als regel. Zonder tocht blijft de Kennisbank bij Instellingen, Gidsen, tot die groep naar ingangen op hun moment gaat (rest van I-34). Het Logboek opent het logblad alleen als er verder niets op de dag staat: met een los genoteerde invloed opent eerst de dag. Het rustige moment komt alleen na de horlogekaart Hoe ging het?, niet na andere antwoorden op die vraag.
5. Het menu van de training heeft een rij Instellen met acht Forge-keuzes in een blad (`components/forge/ForgeSettingsSheet.tsx`): rusttimer vanzelf, signaal, volume van de rustbel, schijven bij de set, geschatte 1RM, bijsturen, uitleg uitgeklapt en plaatjes. Elke rij is de `SummaryRow` van de pagina, dus dezelfde verklaring uit `engine/settingsDefs/forge.ts`; de rijen staan in het blad zelf en `forgeSettingsSheet.test.ts` leest ze daaruit, niet als veld in de verklaring, zodat de Forge-verklaringen niet veranderen terwijl daar parallel aan gewerkt wordt.

## Reden

Pathfinder telde zes tot acht lagen voor "het is klaar, wat zie ik". Wie zijn horloge laat afvinken zag Beter en Let op nergens direct. Een tweede blad na Verder vroeg nog een tik voor de enige vraag die ertoe doet (telt je test mee).

## Alternatieven

Alle acht stappen van het ontwerp in één ronde: te groot. Wat niet gebouwd is staat als rest in [I-34] in `docs/backlog.md`: de kaart Wat het betekent bovenaan het logblad, Run in detail als stille knop op het moment, Training bekijken op Vandaag, Beter en Let op in dezelfde kaart als doel en week, de laadstand met tijdsgrens van `useRunInsight`, Gidsen uit het tandwiel, instellingen per onderwerp en Alleen onderweg samen met Als het misgaat.

## Bron

`docs/visie/Ontwerp Na een loop één moment.md`; `docs/onderhoud/2026-11-12-pathfinder-verborgen-schermen.md`; backlog [I-34].

## Vervangt

Niets. Het blad Terugblik uit Fase 3 vervalt; het moment uit `docs/visie/Run in detail.md` en het besluit `2026-10-22-loopinzicht.md` blijven gelden.

## Terugdraaien

`DebriefSheet.tsx` terughalen uit de geschiedenis en `meaningLogId` weer `debriefLogId` laten heten; het rustige moment weghalen door `showCalmMoment` niet meer aan te roepen in `components/vandaag/useWatchQuestion.ts`. Er is niets opgeslagen dat anders is: geen migratie.
