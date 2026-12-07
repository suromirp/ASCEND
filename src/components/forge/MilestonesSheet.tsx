// ASCEND: het blad Mijlpalen (Krachtblok-wizard fase 4, ontwerp 4.4). Van boven naar beneden: alleen als het figuur nog
// niet bekend is de rij om man of vrouw te kiezen, dan wat je haalde (een vinkje in ijsblauw, want het is status) en wat
// er als eerste volgt. Standen: laden (kop en drie grijze rijen), fout (met Opnieuw proberen) en leeg. Geen medailles,
// geen balk, geen woord als level, rang of punten. Dit blad rekent niets zelf (engine/milestonesSheet.ts).
import { useMemo, useState } from 'react';
import { milestoneInputFrom, milestonesView, MILESTONES_EMPTY, MILESTONES_FAILED, MILESTONES_TITLE } from '../../engine/milestonesSheet';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { Icon } from '../icons';
import { SheetRow, SheetRows } from '../SheetRows';
import { Sheet } from '../settings/Sheet';
import { Eyebrow, SecondaryButton } from '../ui';
import { FigureSheet } from './FigureSheet';
import type { MilestonesState } from './useStrengthMilestones';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };

function Heading({ children }: { children: string }) {
  return <h3 className="mt-4 font-display text-base leading-snug first:mt-0" style={INK}>{children}</h3>;
}

function Loading() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Je mijlpalen laden">
      <div className="h-5 w-1/2 rounded-lg" style={{ background: 'var(--color-track)' }} />
      {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-2xl" style={{ background: 'var(--color-track)' }} />)}
    </div>
  );
}

export function MilestonesSheet({ state, onRetry, onClose }: { state: MilestonesState; onRetry: () => void; onClose: () => void }) {
  const { sessionLogs, settings, strengthProgramStrategies } = useAppData();
  const [figureOpen, setFigureOpen] = useState(false);
  const today = todayISO();
  const view = useMemo(() => {
    if (state.phase !== 'ready') return undefined;
    const input = milestoneInputFrom({ logs: sessionLogs, settings, strategies: strengthProgramStrategies, today });
    return milestonesView({ rows: state.rows, logs: sessionLogs, weights: input.weights, figure: input.figure, today, levelMode: settings.strengthModel?.levelMode });
  }, [state, sessionLogs, settings, strengthProgramStrategies, today]);

  return (
    <>
      <Sheet eyebrow="Kracht" title={MILESTONES_TITLE} onClose={onClose}>
        {() => (
          <div className="flex flex-col gap-3">
            {state.phase === 'loading' && <Loading />}
            {state.phase === 'failed' && (
              <div className="flex flex-col items-start gap-3">
                <p className="text-base leading-snug" role="alert" style={INK}>{MILESTONES_FAILED}</p>
                <SecondaryButton onClick={onRetry}>Opnieuw proberen</SecondaryButton>
              </div>
            )}
            {view && (
              <>
                {view.figureAsk && (
                  <SheetRows>
                    <SheetRow title={view.figureAsk} onClick={() => setFigureOpen(true)} sheetFrom />
                  </SheetRows>
                )}
                {view.bodyNote && <p className="text-sm leading-snug" style={DIM}>{view.bodyNote}</p>}
                {view.empty ? (
                  <p className="text-base leading-snug" style={INK}>{MILESTONES_EMPTY}</p>
                ) : view.groups ? null : (
                  <div>
                    <Heading>Gehaald</Heading>
                    <ul className="mt-2 flex flex-col gap-2">
                      {view.cleared.map((c) => (
                        <li key={c.id} className="flex items-start gap-3">
                          <span className="mt-0.5 shrink-0" style={{ color: 'var(--color-status)' }}><Icon name="vinkje" size={18} /></span>
                          <span className="text-sm leading-snug" style={INK}>{c.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {view.groups && view.groups.map((g) => (
                  <div key={g.heading} className="flex flex-col gap-2">
                    <Eyebrow>{g.heading}</Eyebrow>
                    {g.cleared.length > 0 && (
                      <ul className="flex flex-col gap-2">
                        {g.cleared.map((c) => (
                          <li key={c.id} className="flex items-start gap-3">
                            <span className="mt-0.5 shrink-0" style={{ color: 'var(--color-status)' }}><Icon name="vinkje" size={18} /></span>
                            <span className="text-sm leading-snug" style={INK}>{c.text}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {g.upcoming.length > 0 && (
                      <ul className="flex flex-col gap-2">
                        {g.upcoming.map((u) => <li key={u} className="text-sm leading-snug" style={DIM}>{u}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
                {!view.groups && view.upcoming.length > 0 && (
                  <div>
                    <Heading>Hierna</Heading>
                    <ul className="mt-2 flex flex-col gap-2">
                      {view.upcoming.map((u) => <li key={u} className="text-sm leading-snug" style={DIM}>{u}</li>)}
                    </ul>
                  </div>
                )}
                <p className="text-sm leading-snug" style={DIM}>{view.toolNote}</p>
              </>
            )}
          </div>
        )}
      </Sheet>
      {figureOpen && <FigureSheet onClose={() => setFigureOpen(false)} />}
    </>
  );
}
