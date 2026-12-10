# Gymtermen in de bloknamen van een Krachtblok

Datum: 2026-12-10
Status: aangenomen

## Besluit

De bloknamen van een zelfgemaakt Krachtblok blijven gymtermen: Upper, Lower en Full body (Upper A, Lower B, Full body C), ook in de opzetten van de wizard (Upper/lower, Full body). Zo was het afgesproken op 8 december. I-352 had ze Nederlands gemaakt (Bovenlichaam, Benen, Hele lichaam); dat is teruggedraaid (I-373). De standaardsjablonen (Bovenlichaam A en B, Benen A en B) blijven Nederlands.

Antwoord van de eigenaar op 10 december: ook "Full body", dus niet "Hele lichaam", overal in de Krachtblok-namen.

## Reden

Gymtermen zijn wat de eigenaar in de sportschool zegt. De afspraak van 8 december gold nog; I-352 veranderde de namen ten onrechte.

## Alternatieven

Nederlandse bloknamen (I-352): sluiten aan op de standaardsjablonen, maar wijken af van wat de eigenaar zegt en van de afspraak. Niet gekozen.

## Bron

Gesprek met de eigenaar, 8 en 10 december. Commit `c342c11f` (Gymtermen: Upper/lower en Full body in de Krachtblok-wizard); main `5fd09460` (I-352).

## Vervangt

De naamkeuze van I-352 in de backlog. Geen eerder besluitdocument.

## Terugdraaien

De namen staan in `src/engine/krachtblokDraft.ts#FAMILY`, `src/engine/weekFromRules.ts#DAY_LABEL`, `src/engine/krachtblokWizard.ts` en `src/utils/splitLabel.ts`. Opgeslagen trainingen (`tpl_kb_`) die I-352 al had hernoemd, krijgen hun gymterm terug met de opstartstap `restoreKrachtblokGymNames` (`src/storage/krachtblokRename.ts`); alleen naam en omschrijving van het sjabloon, een eigen naam en elk log blijven staan. Wie het weer anders wil, vervangt die stap door een nieuwe met de omgekeerde richting.
