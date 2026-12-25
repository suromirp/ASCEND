import { useContext } from 'react';
import { AppDataContext } from '../../../state/useAppData';
import { resolveForgeWords, type ForgeWords } from '../../../engine/forge/session/forgeWords';

/** Without the context (a sheet on its own) the ordinary words hold. */
export function useForgeWords(): ForgeWords {
  const data = useContext(AppDataContext);
  return resolveForgeWords(data?.settings.strengthModel?.words);
}
