// Above this share of what the browser gives, space is tight.
const STORAGE_TIGHT_SHARE = 0.8;
// The measuring may take this long.
export const STORAGE_ESTIMATE_MS = 3_000;

export type StorageEstimate =
  | { kind: 'measured'; usage: number; quota?: number }
  | { kind: 'unavailable' }
  | { kind: 'timeout' };

// "850 KB", "12 MB", "1,4 GB": decimal, as the browser and the phone show it.
export function formatSize(bytes: number): string {
  if (!(bytes >= 0)) return '0 B';
  if (bytes < 1000) return `${Math.round(bytes)} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  const comma = (n: number) => (n < 10 ? (Math.round(n * 10) / 10).toString().replace('.', ',') : String(Math.round(n)));
  if (bytes < 1_000_000_000) return `${comma(bytes / 1_000_000)} MB`;
  return `${comma(bytes / 1_000_000_000)} GB`;
}

export interface StorageUseText {
  value: string;
  sub?: string;
  // Not measured: dim.
  dim?: boolean;
  // Tight: an amber warning.
  tight?: boolean;
}

// The backup of Android skips an app above about 25 MB, so the app warns from 20 MB on (only in the Android app).
const ANDROID_BACKUP_WARN_BYTES = 20_000_000;
export const ANDROID_BACKUP_WARN_TEXT = 'De back-up van Android kan te groot worden; je eigen back-up blijft werken.';

export function storageUseText(estimate: StorageEstimate | undefined, androidBackup = false): StorageUseText | undefined {
  const base = storageUseBase(estimate);
  if (!base || base.tight || !androidBackup || estimate?.kind !== 'measured' || estimate.usage <= ANDROID_BACKUP_WARN_BYTES) return base;
  return { ...base, tight: true, sub: ANDROID_BACKUP_WARN_TEXT };
}

function storageUseBase(estimate: StorageEstimate | undefined): StorageUseText | undefined {
  if (!estimate) return undefined;
  if (estimate.kind === 'unavailable') return { value: 'Niet te zien', dim: true, sub: 'Deze browser zegt niet hoeveel ruimte de app gebruikt' };
  if (estimate.kind === 'timeout') return { value: 'Niet te zien', dim: true, sub: 'De browser gaf niet op tijd antwoord. Probeer het later nog eens' };
  const usage = Math.max(0, estimate.usage);
  const quota = estimate.quota && estimate.quota > 0 ? estimate.quota : undefined;
  if (!quota) return { value: formatSize(usage) };
  const share = usage / quota;
  if (share >= STORAGE_TIGHT_SHARE) {
    return { value: formatSize(usage), tight: true, sub: `Bijna vol: ${Math.min(100, Math.round(share * 100))} % van ${formatSize(quota)}. Maak een back-up en ruim reeksen op` };
  }
  return { value: formatSize(usage), sub: `Van de ${formatSize(quota)} die beschikbaar is` };
}
