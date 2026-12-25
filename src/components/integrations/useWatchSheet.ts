import type { PlannedSession, SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { resolveWatchModel, watchFieldsShown } from '../../engine/integrations/watchFields';
import { watchSheet, type WatchSheetView } from '../../engine/integrations/watchSheet';
import { useWatchBrand } from './useWatchBrand';
import { useWatchStatuses } from './useWatchStatus';
import { watchStatusLine } from '../../engine/integrations/watchStatus';
import { todayISO } from '../../utils/dates';

/** While the status loads it counts as unknown and does not hold up the rest. */
export function useWatchSheet({
  template,
  garmin,
  session,
  hasZonesNote,
  place,
}: {
  template: SessionTemplate;
  garmin?: { sport: string; lines: string[]; tag?: string };
  session?: PlannedSession;
  hasZonesNote: boolean;
  place?: unknown;
}): WatchSheetView {
  const { settings } = useAppData();
  const brand = useWatchBrand();
  const { statusOf, ready } = useWatchStatuses();
  const status = session && ready ? statusOf(session, template) : undefined;
  return watchSheet({
    template,
    place,
    garmin,
    status: status?.kind,
    statusText: status ? watchStatusLine(status, todayISO())?.text : undefined,
    showStatus: settings.showWatchStatus !== false,
    fieldsShown: watchFieldsShown(settings),
    model: resolveWatchModel(settings.watchModel),
    brand,
    store: settings.watchFieldVersions,
    hasZonesNote,
  });
}
