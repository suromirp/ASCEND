// ASCEND: de back-up op Vandaag als melding (regel 6, docs/beslissingen/2026-11-29-regel-6-drie-soorten.md). Op het
// scherm één rij met een pijltje: links "Back-up", de korte regel ernaast; in het blad het droge feit, de rest achter de
// i, en daar pas de knoppen. Puur: alleen de woorden.

export interface BackupNoticeInput {
  logsSinceBackup: number;
  neverBackedUp: boolean;
  // Het moment van de automatische back-up (engine/autoBackup.ts), in plaats van de herinnering na 7 dagen.
  due: boolean;
  // De automatische back-up mislukte net.
  failure?: string;
  busy: boolean;
  result?: { text: string; ok: boolean };
}

export interface BackupNotice {
  // De korte regel op de rij.
  row: string;
  // Amber stip: er ging iets mis.
  alert: boolean;
  // Het droge feit bovenaan het blad.
  lead: string;
  // De uitleg achter de i.
  more: string;
}

const trainings = (n: number) => `${n} ${n === 1 ? 'training' : 'trainingen'}`;

export function backupNotice({ logsSinceBackup: n, neverBackedUp, due, failure, busy, result }: BackupNoticeInput): BackupNotice {
  const lead = neverBackedUp
    ? 'Je hebt nog geen back-up.'
    : due
      ? 'Tijd voor je back-up.'
      : n > 0
        ? `${trainings(n)} sinds je laatste back-up.`
        : 'Tijd voor een nieuwe back-up.';
  const more = neverBackedUp && n > 0
    ? `${n === 1 ? 'Je training staat' : `Je ${n} trainingen staan`} alleen op deze telefoon. Een back-up is een bestand dat je kunt terugzetten als je telefoon kwijt of leeg is.`
    : 'Alles staat alleen op deze telefoon. Een back-up is een bestand dat je kunt terugzetten als je telefoon kwijt of leeg is.';
  const row = busy
    ? 'Back-up maken…'
    : result
      ? result.ok ? 'Back-up gemaakt' : 'Back-up mislukt'
      : failure
        ? 'Back-up mislukt'
        : n > 0
          ? neverBackedUp ? `${trainings(n)} alleen hier` : `${trainings(n)} sinds je back-up`
          : neverBackedUp ? 'Nog geen back-up' : due ? 'Tijd voor je back-up' : 'Tijd voor een nieuwe';
  return { row, alert: !busy && (result ? !result.ok : !!failure), lead, more };
}
