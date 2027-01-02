// The first question of the route screen: one sentence, the three places a loop can start, "Zonder route" and "Liever niet". What goes
// where is behind the "i". The Briefing and the walk sheet ask it in their own way (RoutePanel.tsx).

import { useState } from 'react';
import { briefingText } from '../../../text/briefing';
import { routeStartText as text } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { TextButton } from '../../core/TextButton';
import { Card, InfoButton, SecondaryButton, SheetGrip } from '../../core/ui';
import type { RouteSearchModel } from '../search/routeSearchModel';

const ink = { color: 'var(--color-ink)' };
const dim = { color: 'var(--color-ink-dim)' };

export function FirstQuestion({ model, onDecline, onWithout }: { model: RouteSearchModel; onDecline: () => void; onWithout?: () => void }) {
  const [info, setInfo] = useState(false);
  const say = routeWayText.panel;
  // Who already chose a place is not asked again where to start: only the yes to the map services is left.
  const chosen = !!model.chosenStart;
  const choices = chosen ? [['here', routeWayText.briefing.search]] as const : [['here', say.here], ['exact', say.home], ['approx', say.approx]] as const;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm leading-snug" style={ink}>{text.firstAsk}</p>
        <InfoButton label={text.firstInfo} onClick={() => setInfo(true)} />
      </div>
      {/* At large letters the third goes to a line of its own; no label spills over its edge. */}
      <div className="flex flex-wrap gap-2">
        {choices.map(([mode, label]) => (
          <SecondaryButton key={mode} tone="ink" className="flex-1 whitespace-nowrap" onClick={() => void (chosen ? model.agree() : model.choose(mode))}>{label}</SecondaryButton>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        {onWithout && <TextButton tone="ink" onClick={onWithout}>{briefingText.without.name}</TextButton>}
        <TextButton tone="dim" onClick={onDecline}>{say.notNow}</TextButton>
      </div>
      {info && <FirstQuestionSheet onClose={() => setInfo(false)} />}
    </div>
  );
}

function FirstQuestionSheet({ onClose }: { onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const say = routeWayText.panel;
  const rows = [[say.here, text.sent.here], [say.home, text.sent.home], [say.approx, text.sent.approx]] as const;
  return (
    <Portal>
      <div className={`fixed inset-0 z-[60] flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow={text.screen} title={text.firstInfo} onClose={requestClose} /></div>
            {rows.map(([title, line]) => (
              <div key={title}>
                <p className="text-sm font-medium leading-snug" style={ink}>{title}</p>
                <p className="text-sm leading-snug" style={dim}>{line}</p>
              </div>
            ))}
            <div>
              <p className="text-sm font-medium leading-snug" style={ink}>{text.sent.services}</p>
              <ul className="flex flex-col gap-1">
                {[...text.sent.list, routeWayText.photoSources].map((line) => <li key={line} className="text-xs leading-snug" style={dim}>{line}</li>)}
              </ul>
            </div>
          </Card>
        </div>
      </div>
    </Portal>
  );
}
