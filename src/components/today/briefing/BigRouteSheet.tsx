// The sheet behind "Alle opties" of the route start screen, with the control of the Briefing.

import type { SessionTemplate } from '../../../models/training';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { Card, SheetGrip } from '../../core/ui';
import { RoutePanelView, type RouteAdviceUi } from '../../route/RoutePanel';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';

export function BigRouteSheet({ template, model, date, onClose, onDecline, advice }: { template: SessionTemplate; model: RouteSearchModel; date: string; onClose: () => void; onDecline: () => void; advice?: RouteAdviceUi }) {
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    // Closing the sheet while choosing a point must not leave "Andere lus" half open.
    model.other.cancelVia();
    onClose();
  });
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex min-h-full flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow={template.name} title="Route" onClose={requestClose} /></div>
            <RoutePanelView model={model} date={date} onDecline={() => { onDecline(); requestClose(); }} advice={advice} />
          </Card>
        </div>
      </div>
    </Portal>
  );
}
