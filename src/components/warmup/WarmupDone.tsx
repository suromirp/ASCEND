import { PrimaryButton } from '../ui';

// De afsluiting als alles gedaan is: alleen de knop; de meter op 2 van 2 zegt de rest.
export function WarmupDone({ onDone }: { onDone: () => void }) {
  return (
    <div className="mx-row-in">
      <PrimaryButton onClick={onDone}>Klaar</PrimaryButton>
    </div>
  );
}
