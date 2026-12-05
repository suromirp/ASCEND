// ASCEND: Liever niet links, Akkoord rechts. Akkoord is de enige gevulde knop van het blad of het scherm waar dit staat.
// Eerst in KrachtblokSheet, nu ook op de pagina Krachtblok (stap 5 en het gevolg op Klaar).
import { PrimaryButton } from '../ui';
import { TextButton } from '../TextButton';

export function AskButtons({ onNo, onYes, busy, yesOff }: { onNo: () => void; onYes: () => void; busy?: boolean; yesOff?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <TextButton tone="dim" onClick={onNo} disabled={busy}>Liever niet</TextButton>
      <PrimaryButton fullWidth={false} onClick={onYes} disabled={busy || yesOff}>{busy ? 'Bezig…' : 'Akkoord'}</PrimaryButton>
    </div>
  );
}
