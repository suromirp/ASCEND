# Per taak kiezen: helper of losse chat

Datum: 2026-12-09
Status: aangenomen

## Besluit

Er is geen vaste grens op het aantal bouwers. De coördinator kiest per taak: een helper in zijn eigen chat voor korte, afgebakende klussen, een losse chat (`create_session`) voor lang werk, werk met eigen poorten of meer dan één bouwer tegelijk. Wie op een achtergrondproces wacht, zet een wekker met `send_later`.

## Reden

- Meting uit het logboek (8 op 9 december): vier bouwers in de eigen chat van de coördinator, met hun meldingen, gates en wachttijd, kostten ongeveer 18 dollar in 14 uur. De voorganger, met weinig bouwers, kostte ongeveer 5 dollar. De coördinatorchat betaalt elke melding en elke wachtbeurt opnieuw over zijn hele context; een losse chat betaalt alleen zijn eigen werk.
- Een achtergrondproces stopte bij een herstart van de machine en niets wekte de coördinator: tien uur stilstand.
- De eigenaar (via de hoofdchat): geen limiet, wel beter nagaan wat wanneer het beste is.

## Vuistregel

- Helper (Agent): korte klus, één scherm of één regel engine, hooguit enkele tientallen minuten, de coördinator kijkt toch zelf mee. Controles zoals Warden en Lookout ook als helper.
- Losse chat: een bouwer die lang bezig is (enkele uren), eigen poorten draait (kaart:vergelijk, volle vitest), of er zijn twee of meer bouwers tegelijk. De bouwer meldt zich bij de coördinator met `send_message` of een trigger en pusht alleen zijn eigen tak; de coördinator squasht en archiveert hem.
- Altijd: wie wacht op een achtergrondproces zet een wekker (`send_later`, na de verwachte duur, hooguit een uur), zodat een herstart hem niet laat hangen.
- Meten: na afloop een regel in het kostenlogboek; een losse chat met `get_session`, anders "schatting".

## Alternatieven

Alles als helper (goedkoop per start, maar de chat van de coördinator loopt vol en wordt duur). Alles als losse chat (geen vervuiling, maar veel overhead per kleine klus en meer sessies om te bewaken).

## Bron

Backlogpunt I-344; `2026-11-21-zuinige-stand.md` (losse chats alleen voor opslag of migraties) blijft staan voor wat het niet tegenspreekt; dit besluit vervangt alleen die ene regel.
