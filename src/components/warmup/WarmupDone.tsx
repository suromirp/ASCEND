import { PrimaryButton } from '../ui';

// De afsluiting als alles gedaan is: één regel en de enige gevulde knop van het blad.
export function WarmupDone({ onDone }: { onDone: () => void }) {
  return (
    <div className="mx-row-in flex flex-col gap-3">
      <p className="text-sm" style={{ color: 'var(--color-ink)' }}>Opgewarmd. De eerste echte set kan.</p>
      <PrimaryButton onClick={onDone}>Klaar</PrimaryButton>
    </div>
  );
}
