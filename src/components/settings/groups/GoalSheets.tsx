import { useState, type ReactNode } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { mergeSameName } from '../../../engine/planning/phaseNames';
import { phaseGoalAhead } from '../../../engine/planning/trekPhases';
import { PHASE_BASE, PHASE_LENGTH_LIMITS, PHASE_BUILD, type AdjustablePhaseId, type PhaseLengthOverrides } from '../../../engine/planning/programLayout';
import { formatDayMonthNL, addDays, mondayOfWeek, todayISO } from '../../../utils/dates';
import { readSaidRaceTime } from '../../../engine/running/saidRaceTime';
import { startText } from '../../../text/start';
import { formatNumberNL } from '../../../utils/number';
import { RaceTimeField } from '../../goals/ascend/RaceTimeField';
import { goalTitle } from '../../../engine/settings/settingsStatus';
import { Icon } from '../../core/icons';
import { ChoiceList, Sheet } from '../Sheet';
import { SettingsList } from '../SettingsList';
import { runGuarded } from '../../../utils/guardedAction';
import { haptics } from '../../../utils/haptics';
import { usePlanSettingChange } from '../usePlanSettingChange';

// The colour of each phase in the bar, without the accent of the screen.
const PHASE_COLOR_SOFT: Record<string, string> = {
  phase_1: 'var(--color-ink-dim)',
  phase_2: 'var(--color-status)',
  phase_3: 'var(--color-sage)',
  phase_4: 'var(--color-action)',
  phase_taper: 'var(--color-ink)',
  phase_onderhoud: 'var(--color-ink-dim)',
  phase_golf: 'var(--color-status)',
  phase_golf_start: 'var(--color-sage)',
};

const weeks = (n: number) => `${n} ${n === 1 ? 'week' : 'weken'}`;

/** The time you gave at the start: correct it or take it away. Only your paces and the expected time read it. */
// The field shows its own message. Always the same function, or the field starts over at every change.
const NOTHING = () => undefined;

export function SaidTimeSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  // What stood here when the sheet opened: the field keeps its place while you clear it.
  const [said] = useState(() => readSaidRaceTime(settings.saidRaceTime));
  // Empty while you type.
  const [typed, setTyped] = useState(said?.minutes);
  if (!said) return null;
  const text = startText.time;
  return (
    <Sheet eyebrow={text.setting.group} title={text.setting.title} line={text.setting.note} onClose={onClose}>
      {(close) => (
        <>
          <RaceTimeField
            label={text.field(startText.run.km(formatNumberNL(said.km)))} km={said.km} value={typed} onProblem={NOTHING}
            onChange={(minutes) => { setTyped(minutes); if (minutes !== undefined) void updateSettings({ saidRaceTime: { ...said, minutes } }); }}
          />
          <div className="st-btns">
            <button type="button" className="st-btn" onClick={() => { haptics.tap(); void updateSettings({ saidRaceTime: undefined }); close(); }}>{text.setting.remove}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// The length per phase. The base fills what is left, and what you set yourself is fixed
// (storage/core/database.ts#syncProgramHorizon lays the program out again). `extra` holds rows that belong in this
// sheet, below the phases.
export function ProgramSheet({ onClose, onRestart, extra }: { onClose: () => void; onRestart: () => void; extra?: ReactNode }) {
  const { program, settings, trainingGoals, goalMilestones } = useAppData();
  // Other phase lengths change the plan: a proposal first (usePlanSettingChange).
  const plan = usePlanSettingChange();
  const today = todayISO();
  const ahead = phaseGoalAhead(trainingGoals, goalMilestones, today, settings);
  const goalDate = ahead?.date;
  if (!program) return null;

  const overrides = settings.programPhaseOverrides ?? {};
  const total = program.phases.reduce((n, p) => n + p.weekCount, 0);
  const start = mondayOfWeek(program.startDate);
  const weekNow = Math.floor((new Date(today).getTime() - new Date(start).getTime()) / (7 * 86400000));
  const rows = mergeSameName(program.phases.map((p, i) => {
    const startWeek = program.phases.slice(0, i).reduce((n, q) => n + q.weekCount, 0);
    return { name: p.name, phase: p, startWeek, from: addDays(start, startWeek * 7), merged: false };
  }), (a, b) => ({ ...a, phase: { ...a.phase, weekCount: a.phase.weekCount + b.phase.weekCount }, merged: true }));
  const line = ahead
    ? `Week ${weekNow + 1} van ${total} van je hele programma, teruggerekend vanaf ${goalTitle(ahead.name)}, ${formatDayMonthNL(ahead.date)}.`
    : `Week ${weekNow + 1} van ${total} van je hele programma. Zonder doel staan de fases vast.`;

  async function save(next: PhaseLengthOverrides | undefined) {
    if (plan.busy) return;
    await plan.changeSetting('Fases van je programma', { programPhaseOverrides: next }, 'Volgt de nieuwe lengte van je fases.');
  }

  function change(id: AdjustablePhaseId, current: number, direction: 1 | -1) {
    haptics.tap();
    const { step, min, max } = PHASE_LENGTH_LIMITS[id];
    // To the next whole block: a base of 14 weeks goes to 12 or 16.
    const snapped = direction < 0 ? Math.ceil(current / step) * step - step : Math.floor(current / step) * step + step;
    const value = Math.min(max, Math.max(min, snapped));
    // The base and the Opbouw phase share what is left: what you set is fixed, the other one fills.
    const next: PhaseLengthOverrides = { ...overrides, [id]: value };
    if (id === PHASE_BASE) delete next[PHASE_BUILD];
    if (id === PHASE_BUILD) delete next[PHASE_BASE];
    void save(next);
  }

  const adjustableId = (id: string) => id in PHASE_LENGTH_LIMITS && goalDate;

  return (
    <Sheet eyebrow="Mijn doel" title="Programma" line={line} onClose={onClose}>
      {plan.note && <p className="st-hint st-hint-note" role="status">{plan.note}</p>}
      {plan.impact}
      <div className="st-phases" role="img" aria-label="Je fases tot aan het doel">
        {rows.map((r) => <span key={r.phase.id} style={{ flex: r.phase.weekCount, background: PHASE_COLOR_SOFT[r.phase.id] ?? 'var(--color-ink-dim)' }} />)}
      </div>
      {weekNow >= 0 && weekNow < total && (
        <div className="st-now" aria-hidden="true"><b style={{ left: `${((weekNow + 0.5) / total) * 100}%` }} /></div>
      )}
      <SettingsList className="mt-2">
        {rows.map((r) => {
          const adjustable = !r.merged && adjustableId(r.phase.id) ? (r.phase.id as AdjustablePhaseId) : undefined;
          const isNow = weekNow >= r.startWeek && weekNow < r.startWeek + r.phase.weekCount;
          return (
            <div key={r.phase.id} className="st-row field">
              <span className="t">
                <span className="st-dot" style={{ background: PHASE_COLOR_SOFT[r.phase.id], borderRadius: 2 }} aria-hidden="true" />
                <span className="st-title-text">{r.phase.name.charAt(0) + r.phase.name.slice(1).toLowerCase()}</span>
              </span>
              <span className="v">
                {adjustable ? (
                  <span className="flex items-center" style={{ gap: 0 }}>
                    <button type="button" className="st-close" style={{ width: 44, height: 44 }} aria-label={`${r.phase.name} korter`} onClick={() => change(adjustable, r.phase.weekCount, -1)}><Icon name="min" size={18} /></button>
                    <span className="st-num" style={{ minWidth: 72, textAlign: 'center', color: 'var(--color-ink)' }}>{weeks(r.phase.weekCount)}</span>
                    <button type="button" className="st-close" style={{ width: 44, height: 44 }} aria-label={`${r.phase.name} langer`} onClick={() => change(adjustable, r.phase.weekCount, 1)}><Icon name="plus" size={18} /></button>
                  </span>
                ) : (
                  <span className="st-num" style={{ color: 'var(--color-ink-dim)' }}>{weeks(r.phase.weekCount)}{isNow ? ', nu' : ''}</span>
                )}
              </span>
            </div>
          );
        })}
      </SettingsList>
      {extra && <SettingsList className="mt-2">{extra}</SettingsList>}
      {goalDate && Object.keys(overrides).length > 0 && (
        <div className="st-btns">
          <button type="button" className="st-btn" onClick={() => void save(undefined)}>Terug naar automatisch</button>
        </div>
      )}
      <div className="st-btns">
        <button type="button" className="st-btn" onClick={onRestart}>Opnieuw bij week 1</button>
      </div>
    </Sheet>
  );
}

// Starts again at week 1: a clean start or only the count of the weeks, and from which week.
export function RestartSheet({ onClose }: { onClose: () => void }) {
  const { restartProgram } = useAppData();
  const [mode, setMode] = useState<'clean' | 'count_only'>('clean');
  const [from, setFrom] = useState<'this_week' | 'next_week'>('this_week');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  return (
    <Sheet eyebrow="Mijn doel" title="Opnieuw bij week 1" onClose={onClose}>
      {(close) => done ? (
        <>
          <p className="st-lead">{done}</p>
          <div className="st-btns"><button type="button" className="st-btn" onClick={close}>Begrepen</button></div>
        </>
      ) : (
        <>
          <p className="st-lab">Wat er gebeurt</p>
          <ChoiceList<'clean' | 'count_only'>
            label="Wat er gebeurt"
            value={mode}
            onPick={setMode}
            options={[
              { value: 'clean', label: 'Schone start', note: 'Planning opnieuw vanaf week 1' },
              { value: 'count_only', label: 'Alleen de weektelling', note: 'Wat gepland staat blijft zoals het is' },
            ]}
          />
          <p className="st-lab" style={{ marginTop: 24 }}>Vanaf</p>
          <ChoiceList<'this_week' | 'next_week'>
            label="Vanaf"
            value={from}
            onPick={setFrom}
            options={[
              { value: 'this_week', label: 'Deze week', note: 'Vanaf vandaag' },
              { value: 'next_week', label: 'Volgende week', note: 'Vanaf aankomende maandag' },
            ]}
          />
          <p className="st-hint" style={{ marginLeft: 0 }}>
            {mode === 'clean' ? 'Eigen verplaatsingen vanaf dat moment vervallen. Je geschiedenis blijft.' : 'Alleen het weeknummer en de opbouw per week schuiven.'}
          </p>
          {failed && <p className="st-hint warn" style={{ marginLeft: 0 }} role="alert">{failed}</p>}
          <div className="st-btns">
            <button type="button" className="st-btn" disabled={busy} onClick={close}>Annuleren</button>
            <button
              type="button"
              className="st-btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setFailed(null);
                const out = await runGuarded(() => restartProgram(from, mode), { ms: 60000, failText: 'Opnieuw beginnen lukte niet. Probeer het nog eens.', slowText: 'Opnieuw beginnen duurde te lang. Sluit de app en open haar opnieuw om te zien wat er is gebeurd.' });
                setBusy(false);
                if (out.ok) setDone(out.value);
                else setFailed(out.text);
              }}
            >
              {busy ? 'Bezig' : 'Bevestigen'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
