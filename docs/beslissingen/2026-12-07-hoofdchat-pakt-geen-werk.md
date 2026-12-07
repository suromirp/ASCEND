# De hoofdchat pakt geen werk op

Datum: 2026-12-07
Status: aangenomen

## Besluit

De hoofdchat doet geen onderzoek, schrijft geen code, speelt niets na en start geen helpers, ook niet als de coördinator vol zit of traag is. Zit de coördinator vol, dan laat de hoofdchat hem wisselen. Vraagt de eigenaar in de hoofdchat om werk, dan gaat het als regel in de Inbox of als zin naar de coördinator. De hoofdchat werkt alleen zijn eigen bestanden bij: `scheidsrechter.md`, `hoofdchat.txt`, de wisselskills, de haken en besluiten over deze rol. De controle bekijkt nu ook de kosten van de hoofdchat zelf: boven $5 per dag krijgt de eigenaar een pushmelding.

## Reden

Op 7 december zat de coördinator vol. De hoofdchat deed het onderzoek toen zelf en kwam in één dag op $20,96, tegen $4,44 voor de coördinator die het werk deed. Daarna liep ook de hoofdchat vol. Het besluit van 3 december zei al dat de hoofdchat niet bouwt. Onderzoek viel daar niet duidelijk onder, en de regel stond alleen in tekst die verdwijnt als een chat wordt samengevat.

Wat het vastzet:
- een eigen kop in `.claude/coordinator/scheidsrechter.md`, met een regel vanaf wanneer iets werk is;
- een regel in `.claude/hooks/na-samenvatten.sh`, zodat het na het samenvatten terugkomt;
- stap 5 in de controle (3x per dag): de kosten per dag van de hoofdchat, met de grens van $5 als eerste schatting, bij te stellen na een week;
- een regel in de overdracht van de coördinator.

## Alternatieven

- Een haak die bewerken blokkeert in de hoofdchat: die raakt elke sessie in de repo, en uit wat een haak binnenkrijgt is de hoofdchat niet zeker te herkennen.
- Alleen een regel in de tekst: dat liep eerder mis bij samenvatten en bij nieuwe chats.

## Bron

Gesprek met de eigenaar in de hoofdchat, 7 december.

## Vervangt

Niets. Vult `2026-12-03-hoofdchat-en-scheidsrechter.md` aan.

## Terugdraaien

Haal de kop "Wat de hoofdchat niet doet" en stap 5 uit `scheidsrechter.md`, de regel over de hoofdchat uit `na-samenvatten.sh` en de toevoeging in de overdracht.
