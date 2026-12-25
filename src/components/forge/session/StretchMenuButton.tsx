import { useNavigate } from 'react-router-dom';
import { Pictogram } from '../../core/pictograms';

/**
 * Opens the body screen from "Vandaag". It is mint, so that it does not look like the gear of the settings beside it.
 */
export function StretchMenuButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate('/lichaam')}
      aria-label="Lichaam: rekken en klachten"
      className="flex h-11 w-11 shrink-0 items-center justify-center"
      style={{ color: 'var(--color-action)' }}
    >
      <Pictogram name="lichaam" size={24} />
    </button>
  );
}
