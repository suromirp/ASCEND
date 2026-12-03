# Hoofdchat als scheidsrechter, coördinator doet het werk

Datum: 2026-12-03
Status: aangenomen

## Besluit

Er zijn twee vaste chats. De coördinator ("Coördinator ASCEND") doet het bouwwerk; de eigenaar praat direct met hem over wat er gebouwd wordt. De hoofdchat ("ASCEND") bouwt niet: hij let op de regels, de kosten en de keuze van het model, start elke nieuwe coördinator, en de eigenaar praat met hem over hoe het loopt. Beide wisselen op lengte (~200k context); de hoofdchat ook na een week.

## Reden

De afspraken braken steeds opnieuw: ze stonden alleen in de overdracht, die elke coördinator herschrijft, en de haak na het samenvatten gaf sinds een kopwijziging niets terug. Zo werd de hoofdchat twee keer gearchiveerd en draaide een coördinator ruim een dag door op samenvattingen (ca. $243, op Opus in plaats van Sonnet), gestart door zijn voorganger in plaats van door de hoofdchat. Een opdracht die via de hoofdchat loopt mag de coördinator negeren (alleen de eigenaar geeft opdrachten), dus inhoud gaat direct.

Wat het vastzet:
- het id van de hoofdchat staat in `.claude/coordinator/hoofdchat.txt`; de haak `niet-archiveren.sh` blokkeert archive_session op dat id;
- de haak na samenvatten zet drie vaste regels terug (wissel als je vol bent, hoofdchat nooit archiveren, model per taak);
- een controle 3x per dag (11:47, 16:47, 21:47), elke keer een verse sessie op Sonnet, volgens `.claude/coordinator/scheidsrechter.md`; alleen bij een probleem een pushmelding;
- de skills `coordinator-wissel` en `hoofdchat-wissel`.

## Alternatieven

- Alles via de hoofdchat laten lopen: dubbele kosten, vertraging, en de coördinator mag doorgegeven opdrachten negeren.
- Alleen met de coördinator praten: niemand let op kosten en regels, en dat is precies wat misging.
- De hoofdchat nooit laten wisselen: hij wordt even duur als een coördinator die niet wisselt.

## Bron

Gesprek met de eigenaar in de hoofdchat, 3 december.

## Vervangt

De regel van 29 november dat de eigenaar voortaan alleen in de coördinatorchat praat en dat de chat ASCEND gearchiveerd is.

## Terugdraaien

Haal de haak `niet-archiveren` uit `.claude/settings.json`, zet de geplande taak "Scheidsrechter ASCEND" uit en verwijder `hoofdchat.txt` en `scheidsrechter.md`.
