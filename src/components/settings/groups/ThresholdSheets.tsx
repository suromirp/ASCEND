import { useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { INTENSITY } from '../../../data/workoutStructure';
import { applyLabTest, labTestIsNew, labTestNow, labTestProblem, labTestZones, removeFirstThreshold, thresholdCourse, type LabTest } from '../../../engine/body/labTest';
import type { AnchorPatch } from '../../../engine/body/heartAnchors';
import { LAB_METHODS, type LabMethod } from '../../../models/heartAnchor';
import type { AppSettings } from '../../../storage/settings/databaseSettings';
import { thresholdText } from '../../../text/threshold';
import { todayISO } from '../../../utils/dates';
import { NumberField } from '../../core/NumberField';
import { TextButton } from '../../core/TextButton';
import { SettingsFieldRow, SettingsList } from '../SettingsList';
import { ChoiceList, Sheet, SheetButtons } from '../Sheet';

// Below this a number is still being typed, so nothing is said about it yet.
const TYPED_FROM = 80;

type Save = (make: (s: AppSettings) => AnchorPatch | undefined) => Promise<void>;

/** A proposal: the zones of now and after, and nothing is stored before Akkoord. */
export function LabTestSheet({ save, onClose }: { save: Save; onClose: () => void }) {
  const { settings } = useAppData();
  const text = thresholdText.sheet;
  const today = todayISO();
  const [start] = useState(() => labTestNow(settings));
  const [day, setDay] = useState(start.day ?? '');
  const [second, setSecond] = useState(start.lthr);
  const [first, setFirst] = useState(start.lt1Hr);
  const [method, setMethod] = useState<LabMethod | undefined>(start.method);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; warn?: boolean; at: 'remove' | 'accept' } | null>(null);
  const lab: LabTest = { day, lthr: second, lt1Hr: first, method };
  const problem = labTestProblem(settings, lab, today);
  const typing = [second, first].some((n) => n !== undefined && n < TYPED_FROM);
  const filled = second !== undefined || first !== undefined;
  const isNew = labTestIsNew(settings, lab);
  const zones = problem || !isNew ? [] : labTestZones(settings, lab);
  const range = (r: [number, number]) => text.range(r[0], r[1]);

  async function run(make: (s: AppSettings) => AnchorPatch | undefined, at: 'remove' | 'accept', done: () => void) {
    setBusy(true);
    setNote(null);
    try {
      await save(make);
      done();
    } catch {
      setNote({ text: text.failed, warn: true, at });
    } finally {
      setBusy(false);
    }
  }

  // Beside the button that was tapped, so that it is in sight.
  const noteLine = note && <p className={`st-hint${note.warn ? ' warn' : ''}`} role={note.warn ? 'alert' : 'status'}>{note.text}</p>;

  return (
    <Sheet eyebrow={thresholdText.group} title={text.title} line={text.line} onClose={onClose} canClose={() => !busy} above>
      {(close) => (
        <>
          <SettingsList>
            <SettingsFieldRow id="labtest-dag" title={text.day}>
              <input
                type="date"
                aria-label={text.day}
                value={day}
                max={today}
                onChange={(e) => setDay(e.target.value)}
                className="min-h-[44px] rounded-lg border px-2.5 text-sm"
                style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)', colorScheme: 'dark' }}
              />
            </SettingsFieldRow>
          </SettingsList>
          <SettingsList className="mt-4">
            <SettingsFieldRow id="labtest-tweede" title={text.second}>
              <span style={{ width: 120 }}><NumberField tall unit="bpm" value={second} placeholder="--" onChange={setSecond} /></span>
            </SettingsFieldRow>
          </SettingsList>
          <p className="st-hint">{text.secondNote} {thresholdText.fixed2Note}</p>
          <SettingsList className="mt-4">
            <SettingsFieldRow id="labtest-eerste" title={text.first}>
              <span style={{ width: 120 }}><NumberField tall unit="bpm" value={first} placeholder="--" onChange={setFirst} /></span>
            </SettingsFieldRow>
          </SettingsList>
          <p className="st-hint">{text.firstNote}</p>
          {settings.heartRate?.lt1Hr !== undefined && (
            <TextButton tone="ink" disabled={busy} onClick={() => void run((s) => removeFirstThreshold(s, todayISO()), 'remove', () => { setFirst(undefined); setNote({ text: text.removed, at: 'remove' }); })}>{text.remove}</TextButton>
          )}
          {note?.at === 'remove' && noteLine}
          {second !== undefined && (
            <>
              <p className="st-lab" style={{ marginTop: 24 }}>{text.method}</p>
              <ChoiceList label={text.method} options={LAB_METHODS.map((m) => ({ value: m, label: thresholdText.methods[m].label }))} value={method} onPick={setMethod} />
              <p className="st-hint">{method === 'breathing' ? thresholdText.breathingNote : text.methodNote}</p>
            </>
          )}
          {zones.length > 0 && (
            <>
              <p className="st-lab" style={{ marginTop: 24 }}>{text.preview}</p>
              <ul className="flex flex-col gap-2.5">
                {zones.map((z) => (
                  <li key={z.zone} className="flex items-baseline justify-between gap-3 text-sm" style={{ color: 'var(--color-ink)' }}>
                    <span>{INTENSITY[z.zone].label}</span>
                    <span className="text-right tabular-nums">
                      {range(z.to)}
                      {z.from && range(z.from) !== range(z.to) && <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.was(range(z.from))}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="st-hint">{text.past}</p>
            </>
          )}
          {problem && filled && !typing && <p className="st-hint warn" role="status">{problem}</p>}
          {note?.at === 'accept' && noteLine}
          <SheetButtons>
            <button type="button" className="st-btn gold" disabled={busy || !!problem || !isNew} onClick={() => void run((s) => applyLabTest(s, lab, todayISO()), 'accept', close)}>{text.accept}</button>
          </SheetButtons>
        </>
      )}
    </Sheet>
  );
}

export function ThresholdCourseSheet({ onClose }: { onClose: () => void }) {
  const { settings } = useAppData();
  const text = thresholdText.course;
  return (
    <Sheet eyebrow={thresholdText.group} title={text.title} line={text.line} onClose={onClose} above>
      <ul className="flex flex-col gap-3">
        {thresholdCourse(settings).map((l, i) => (
          <li key={i} className="flex items-baseline justify-between gap-3 text-sm" style={{ color: 'var(--color-ink)' }}>
            <span className="min-w-0">
              {l.origin}
              <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{l.day}</span>
            </span>
            <span className="shrink-0 tabular-nums">{l.value} bpm</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
