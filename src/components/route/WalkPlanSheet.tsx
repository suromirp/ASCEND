// "Wandeling plannen": a distance, optionally a climb wish and a start, then a search with the
// same useRouteSearch (`walk`), with no second search. A walk is no training: no planned
// session, proposal or log.

import { useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useSheetClose } from '../../utils/useSheetClose';
import { todayISO } from '../../utils/dates';
import {
  WALK_ASCENT_RANGE_LINE, WALK_CLIMB_CHOICES, WALK_CLIMB_LABEL, WALK_KM_CHOICES, WALK_KM_RANGE_LINE, WALK_LOG_LINE,
  resolveWalkKm, validWalkAscent, validWalkKm, walkDurationLine, walkPlanTarget, type WalkClimb, type WalkWish,
} from '../../engine/route/walkPlan';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { Card, Chip, Eyebrow, InfoButton, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';
import { NumberField } from '../core/NumberField';
import { RoutePanelView, StartChips } from './RoutePanel';
import { RouteInfoSheet } from './RouteProposalLine';
import { useRouteSearch } from './search/useRouteSearch';
import type { RouteTarget } from '../../models/route';
import { useMotionMode } from '../core/motion';
import { NO_PLACE_LINE } from '../../engine/route/routeSheet';

type KmPick = number | 'other';
type ClimbPick = WalkClimb | 'other';

// The wish from the form, or undefined while a custom number is not valid.
function wishOf(km: KmPick, ownKm: number | undefined, climb: ClimbPick, ownM: number | undefined): WalkWish | undefined {
  const distance = km === 'other' ? ownKm : km;
  if (!validWalkKm(distance)) return undefined;
  if (climb !== 'other') return { km: distance, climb };
  return validWalkAscent(ownM) ? { km: distance, climb: 'none', ascentM: ownM } : undefined;
}

export function WalkPlanSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const motion = useMotionMode();
  const [info, setInfo] = useState(false);
  // The distance starts at the walk distance setting; a choice here holds for this sheet only.
  const [km, setKm] = useState<KmPick>(() => resolveWalkKm(settings.walkPlanKm));
  const [ownKm, setOwnKm] = useState<number | undefined>();
  const [climb, setClimb] = useState<ClimbPick>('none');
  const [ownM, setOwnM] = useState<number | undefined>();
  // The wish searched with, only after a tap on "Stel route voor".
  const [searched, setSearched] = useState<WalkWish | undefined>();
  const result = useRef<HTMLDivElement>(null);
  const date = useMemo(() => todayISO(), []);

  const wish = wishOf(km, ownKm, climb, ownM);
  const formTarget = wish ? walkPlanTarget(wish) : undefined;
  const searchedSig = searched ? JSON.stringify(walkPlanTarget(searched)) : '';
  // Stable by content: a new object with the same wish starts no new search.
  const walkSig = JSON.stringify(walkPlanTarget(searched ?? wish ?? { km: resolveWalkKm(settings.walkPlanKm), climb: 'none' }));
  const walk = useMemo(() => JSON.parse(walkSig) as RouteTarget, [walkSig]);
  const model = useRouteSearch({ walk, date, closing, enabled: searched !== undefined });
  const same = !!formTarget && JSON.stringify(formTarget) === searchedSig;
  const avoidBigRoads = settings.routeAvoidBigRoads !== false;
  // The start chips show only once ASCEND may search; before that the first question asks the
  // same choice after the tap.
  const startShown = model.stage !== 'no-place' && model.stage !== 'reading' && model.stage !== 'first-question';
  // Without a place nothing can be searched: say so before the tap, so the button does not wait
  // for nothing.
  const noPlace = model.stage === 'no-place';

  function propose() {
    if (!wish) return;
    setSearched(wish);
    // After the tap scroll the route into view, without gliding in calm and off.
    requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'start', behavior: motion === 'full' ? 'smooth' : 'auto' }));
  }

  const dim = { color: 'var(--color-ink-dim)' };
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        {/* A fixed height, so the sheet does not jump once the loops arrive. */}
        <div ref={sheetRef} className={`relative h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex min-h-full flex-col gap-4 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow="Wandelen" title="Wandeling plannen" info={<InfoButton label="Zo werkt de kaart" onClick={() => setInfo(true)} />} onClose={requestClose} /></div>

            <div className="flex flex-col gap-1">
              <Eyebrow tone="var(--color-ink-dim)">Afstand</Eyebrow>
              <div role="group" aria-label="Afstand" className="flex flex-wrap gap-2">
                {WALK_KM_CHOICES.map((n) => <Chip key={n} tone="quiet" selected={km === n} onClick={() => setKm(n)}>{`${n} km`}</Chip>)}
                <Chip tone="quiet" selected={km === 'other'} onClick={() => setKm('other')}>Anders</Chip>
              </div>
              {km === 'other' && <div className="max-w-[10rem] pt-1"><NumberField label="Eigen afstand" value={ownKm} onChange={setOwnKm} unit="km" decimals={1} tall /></div>}
              <p role="status" className="text-sm leading-snug" style={dim}>{formTarget ? walkDurationLine(formTarget) : km === 'other' && !validWalkKm(ownKm) ? WALK_KM_RANGE_LINE : ''}</p>
            </div>

            <div className="flex flex-col gap-1">
              <Eyebrow tone="var(--color-ink-dim)">Hoogtemeters</Eyebrow>
              <div role="group" aria-label="Hoogtemeters" className="flex flex-wrap gap-2">
                {WALK_CLIMB_CHOICES.map((c) => <Chip key={c} tone="quiet" selected={climb === c} onClick={() => setClimb(c)}>{WALK_CLIMB_LABEL[c]}</Chip>)}
                <Chip tone="quiet" selected={climb === 'other'} onClick={() => setClimb('other')}>Anders</Chip>
              </div>
              {climb === 'other' && (
                <div className="max-w-[10rem] pt-1"><NumberField label="Eigen hoogtemeters" value={ownM} onChange={setOwnM} unit="m" tall helper={validWalkAscent(ownM) ? undefined : WALK_ASCENT_RANGE_LINE} /></div>
              )}
            </div>

            {startShown && <StartChips model={model} />}
            <div className="flex flex-wrap gap-2">
              <Chip tone="quiet" selected={avoidBigRoads} onClick={() => void updateSettings({ routeAvoidBigRoads: !avoidBigRoads }).catch(() => undefined)}>Grote wegen mijden</Chip>
            </div>

            {noPlace && <p role="status" className="text-sm leading-snug" style={dim}>{NO_PLACE_LINE}</p>}
            {/* One mint button: "Stel route voor" before searching, then the button of the chosen
                loop. */}
            <div className="flex flex-col gap-2">
              {searched
                ? <SecondaryButton disabled={!wish || same || noPlace} onClick={propose}>Stel route voor</SecondaryButton>
                : <PrimaryButton disabled={!wish || noPlace} onClick={propose}>Stel route voor</PrimaryButton>}
              <SecondaryButton onClick={requestClose}>Annuleren</SecondaryButton>
            </div>

            <div ref={result} className="flex scroll-mt-4 flex-col gap-3">
              {searched && (
                <>
                  <RoutePanelView model={model} date={date} onDecline={requestClose} startAbove={startShown} />
                  <p className="text-sm leading-snug" style={dim}>{WALK_LOG_LINE}</p>
                </>
              )}
            </div>
          </Card>
        </div>
      </div>
      {info && <RouteInfoSheet onClose={() => setInfo(false)} />}
    </Portal>
  );
}
