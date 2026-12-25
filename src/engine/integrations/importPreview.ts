// The preview stands before "Akkoord", so its words are in the future tense.

export interface ImportDiffCounts {
  toAdd: number;
  toReplace: number;
  toSkipDuplicate: number;
}

export function importDiffLine(entry: ImportDiffCounts): string {
  const parts = [
    entry.toAdd > 0 && `${entry.toAdd} ${entry.toAdd === 1 ? 'komt' : 'komen'} erbij`,
    entry.toReplace > 0 && `${entry.toReplace} ${entry.toReplace === 1 ? 'wordt' : 'worden'} bijgewerkt`,
    entry.toSkipDuplicate > 0 && `${entry.toSkipDuplicate} ${entry.toSkipDuplicate === 1 ? 'staat' : 'staan'} er al`,
  ].filter(Boolean);
  return parts.join(' · ') || 'Geen wijzigingen';
}

/** What of the file cannot be read. Of a run with damaged watch series only those series are missing. */
export function skippedLines(skippedInvalid: number, skippedStreams = 0): string[] {
  const other = skippedInvalid - skippedStreams;
  return [
    ...(other > 0 ? [`${other} ${other === 1 ? 'onderdeel is' : 'onderdelen zijn'} onvolledig of beschadigd en ${other === 1 ? 'wordt' : 'worden'} overgeslagen.`] : []),
    ...(skippedStreams > 0 ? [`Bij ${skippedStreams} ${skippedStreams === 1 ? 'training' : 'trainingen'} is de meetreeks beschadigd. Alleen die reeks ontbreekt straks.`] : []),
  ];
}
