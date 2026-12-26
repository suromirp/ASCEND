// What ASCEND says because of the phone it runs on, mostly an iPhone.

export const nl = {
  homeScreenTitle: 'Zet ASCEND eerst op je beginscherm',
  homeScreenShare: 'Tik op Deel. Zie je die niet, tik eerst op de drie puntjes.',
  homeScreenAdd: 'Tik op Zet op beginscherm.',
  homeScreenOpen: 'Open ASCEND met dat icoon en begin daar.',
  homeScreenWhy: 'Wat je nu in de browser invult, gaat waarschijnlijk niet mee naar het icoon.',
  noVibration: 'Deze telefoon trilt niet',
  silentRest: 'Deze telefoon trilt niet: je hoort niets',
  cannotVibrate: 'Deze telefoon kan niet trillen',
  cannotStayAwake: 'Deze telefoon kan dat niet',
  noBackButton: 'Niet op een iPhone: die heeft geen terugknop',
  backupShared: 'Back-up doorgegeven.',
  backupReady: 'Je back-up staat klaar. Tik nog een keer op Back-up maken.',
  backupReadyRow: 'Back-up staat klaar',
  backupUnread: 'Je back-up is weggeschreven, maar ASCEND kan niet nakijken of hij heel is. Maak er voor de zekerheid nog een.',
  backupUnreadRow: 'Back-up niet nagekeken',
  backupUnreadSub: 'De laatste is weggeschreven, niet nagekeken',
  autoBackupUnread: 'De automatische back-up is weggeschreven, maar ASCEND kan niet nakijken of hij heel is. Maak voor de zekerheid zelf een back-up.',
  backupWhere: 'ASCEND bewaart je back-ups in Documents, in de map ASCEND. De datum staat in de naam.',
  backupPick: 'Bestand kiezen',
  backupStays: {
    own: 'Deels beschadigd in de back-up. Wat je hebt, blijft staan.',
    with: 'Dit hoort bij een deel dat beschadigd is. Wat je hebt, blijft staan.',
    alone: 'Wat je hebt, blijft staan, want in deze back-up zit geen planning.',
  },
  backupLinks: 'De koppeling met je horloge zit niet in een back-up. Koppel opnieuw, anders komen je nieuwe trainingen niet vanzelf binnen.',
  backupLinkButton: 'Opnieuw koppelen',
  backupInFiles: (downloaded: string) => `${downloaded} Kijk in Bestanden, map Downloads, of hij er staat.`,
  whereDownload: 'Gedownload, kijk in Bestanden',
  whereShared: 'Doorgegeven via Deel',
};

export type PhoneText = typeof nl;
