import { resolveWatchBrand, type WatchBrand } from '../../engine/integrations/watchBrand';
import { useAppData } from '../../state/AppDataContext';
import { isAppleMobile } from '../../utils/applePhone';

export function useWatchBrand(): WatchBrand {
  const { settings } = useAppData();
  return resolveWatchBrand(settings.watchBrand, isAppleMobile());
}
