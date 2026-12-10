# Een tweede Krachtblok vlak na het eerste werkt dat blok bij

Datum: 2026-12-10
Status: aangenomen

## Besluit

Slaat het Krachtblok een nieuw blok op binnen tien minuten na het aanmaken of laatst bijwerken van het lopende blok (het latere van `createdAt` en `updatedAt`), dan werkt het dat lopende blok bij en maakt het geen tweede blok. Het eerste blok gaat nooit op `completed`. De nadruk van het voorstel (`forgePlan`) verhuist mee naar het id van het blok dat blijft; de historie in dat blok (`lightWeeks`, `lightAsked`, `restartAsked`) blijft zoals ze was. Op Klaar staat één regel: "Je blok van daarnet is bijgewerkt."

## Reden

I-350: de wizard maakte op 9 december twee blokken binnen drie minuten, het eerste meteen `completed` met 95 overgeslagen sessies. Een tweede doorloop kort na het eerste Akkoord (een achterlopende state, of Nieuw blok) kreeg een nieuw id. Tien minuten dekt een tweede doorloop, en een blok dat je nog niet gebruikt hebt is niet iets om af te sluiten.

## Alternatieven

- Instelbaar maken: nee, het is een vangnet tegen een dubbele opslag, geen keuze over je training. Wie na tien minuten een nieuw blok wil, krijgt dat gewoon.
- Altijd vragen: een extra vraag voor iets wat bijna altijd een vergissing is.

## Bron

I-350 in `docs/backlog.md`, test `src/storage/strengthBlockWrite.test.ts`.

## Vervangt

Niets.

## Terugdraaien

`SAME_BLOCK_WINDOW_MS` in `src/engine/strengthProgram.ts` op 0 zetten.
