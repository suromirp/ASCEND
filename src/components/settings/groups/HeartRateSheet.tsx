// Heart rate: what the app knows, as a picture with three numbers under it. A tap on a number shows what it rests on and who
// adjusts it. All rules are in engine/body.

import { useEffect, useMemo, useRef, useState } from 'react';
import { CHOICES, choiceShort } from '../../../data/settingsChoices';
import { ageMax, birthYearFits, birthYears } from '../../../engine/body/ageMax';
import { usableLt1 } from '../../../engine/body/heartRateZones';
import { backAnchor, previousAnchor, typeAnchor, type AnchorPatch } from '../../../engine/body/heartAnchors';
import { heartIsAuto, type AutoField } from '../../../engine/body/heartMode';
import { heartPicture } from '../../../engine/body/heartPicture';
import { basisTitle, heartHead, heartRowLine, noLongerFits, thresholdBasis } from '../../../engine/body/heartSheet';
import { labTestNow, thresholdCourse } from '../../../engine/body/labTest';
import { measuredMaxHr } from '../../../engine/body/ownMaxHr';
import { thresholdRunIds } from '../../../engine/body/thresholdFromRuns';
import { thresholdMargin } from '../../../engine/body/thresholdMargin';
import { heartRateProblem } from '../../../engine/forge/session/inputLimits';
import { resolveHrGapSec } from '../../../engine/history/hrTime';
import { backRest, SOURCE_ANCHOR_RULES, typeRest, type MorningRest } from '../../../engine/integrations/sourceAnchors';
import { resolveEasyJudge } from '../../../engine/running/easyRunVerdict';
import { judgmentOptions } from '../../../engine/running/testJudgment';
import { isOutOfSight } from '../../../engine/settings/fixedSettings';
import { rowHelpKey } from '../../../engine/settings/settingsDefs/derive';
import type { StreamSet } from '../../../models/activityDetail';
import { useAppData } from '../../../state/AppDataContext';
import { patchSettings, readMorningRest, setHeartMode } from '../../../storage/integrations/sourceAnchors';
import { streamsForLogs } from '../../../storage/integrations/testStreams';
import { syncWatchWorkouts } from '../../../storage/integrations/watchWorkouts';
import type { AppSettings } from '../../../storage/settings/databaseSettings';
import { heartStrapText } from '../../../text/heartStrap';
import { thresholdText } from '../../../text/threshold';
import { formatDateNL, todayISO } from '../../../utils/dates';
import { withTimeout } from '../../../utils/withTimeout';
import { NumberField } from '../../core/NumberField';
import { TextButton } from '../../core/TextButton';
import { SettingsFieldRow, SettingsList, SettingsRow } from '../SettingsList';
import { ChoiceList, Sheet } from '../Sheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { HeartChart } from './HeartChart';
import { HeartStrapSheet } from './HeartStrapSheet';
import { LabTestSheet, ThresholdCourseSheet } from './ThresholdSheets';

const SAVE_LIMIT_MS = 10_000;

/** `live`: this phone can read a chest strap itself. */
export function HeartRateSheet({ live: canLive, onClose }: { live: boolean; onClose: () => void }) {
  const { settings, sessionLogs, templates, updateSettings, refresh } = useAppData();
  const text = thresholdText.heart;
  const today = todayISO();
  const inSight = (id: string) => !isOutOfSight(id, settings);
  const [open, setOpen] = useState<AutoField | null>(null);
  const [strapOpen, setStrapOpen] = useState(false);
  const [gapPick, setGapPick] = useState(false);
  const [marginPick, setMarginPick] = useState(false);
  const [rest, setRest] = useState<MorningRest>({ days: 0 });
  const [streams, setStreams] = useState<Map<string, StreamSet>>(new Map());
  const options = useMemo(() => judgmentOptions(settings, templates), [settings, templates]);
  const ids = useMemo(() => thresholdRunIds(sessionLogs, options, today).join(','), [sessionLogs, options, today]);
  useEffect(() => {
    let live = true;
    const wanted = new Set(ids.split(','));
    void readMorningRest().then((v) => live && setRest(v));
    // Without the series in time the list falls back on the kilometres; no number changes here.
    void streamsForLogs(sessionLogs.filter((l) => wanted.has(l.id))).then(({ map }) => live && setStreams(map));
    return () => {
      live = false;
    };
  }, [ids, sessionLogs]);
  const args = { settings, logs: sessionLogs, options, today, streams };
  const margin = useMemo(() => thresholdMargin({ settings, logs: sessionLogs, options, today }), [settings, sessionLogs, options, today]);
  const picture = useMemo(() => heartPicture({ settings, logs: sessionLogs, options, today, streams }), [settings, sessionLogs, options, today, streams]);
  const basis = thresholdBasis(args);
  const guess = ageMax(settings, today);
  const head = heartHead(settings, margin, guess);
  const hr = settings.heartRate ?? {};

  // The heart rates on your watch follow the numbers: one round as the sheet closes, after a save that is still going.
  const pending = useRef<Promise<unknown> | null>(null);
  useEffect(() => () => {
    pending.current?.then(() => syncWatchWorkouts({ force: true })).catch(() => {
      // A background round: an error is in the status of the watch.
    });
  }, []);
  // Rejects when it was not stored, or not in time. A failed read afterwards is no failed save.
  const keep = async (saved: Promise<unknown>) => {
    const done = saved.then(() => refresh().catch(() => undefined));
    pending.current = done;
    await withTimeout(done, SAVE_LIMIT_MS);
  };
  // Built from what is in storage now and not from the copy of this sheet: a round may just have added a line.
  const save = (make: (s: AppSettings) => AnchorPatch | undefined) => keep(patchSettings(make).then((ok) => {
    if (!ok) throw new Error('not saved');
  }));
  const judge = resolveEasyJudge(settings);
  const row = (field: AutoField) => ({
    title: text.field[field],
    sub: field === 'maxHr' && guess !== undefined ? text.rowEstimate : heartRowLine(settings, field, basis),
    value: hr[field] === undefined ? (field === 'maxHr' && guess !== undefined ? text.around(guess) : '--') : <span className="st-heart-value"><b>{hr[field]}</b>{field === 'lthr' && margin?.sound && (margin.lab || heartIsAuto(settings, 'lthr')) && <span>{text.rowRange(margin.low, margin.high)}</span>}</span>,
    onClick: () => setOpen(field),
  });

  return (
    <>
    <Sheet eyebrow="Lijf en horloge" title={text.title} onClose={onClose}>
      <p className="st-heart-head">{head.title}</p>
      <p className="st-heart-lead">{head.lead}</p>
      {picture && <HeartChart picture={picture} lthr={hr.lthr} />}
      {usableLt1(hr) !== undefined ? <p className="st-hint">{thresholdText.zone2Top}</p> : hr.lt1Hr !== undefined && hr.lthr !== undefined && <p className="st-hint">{thresholdText.firstUnused(hr.lt1Hr)}</p>}
      <SettingsList className="mt-4">
        <SettingsRow id="hartslag-drempel" {...row('lthr')} />
        <SettingsRow id="hartslag-max" {...row('maxHr')} />
        <SettingsRow id="hartslag-rust" {...row('restingHr')} />
      </SettingsList>
      {canLive && (
        <SettingsList className="mt-6">
          <SettingsRow id="live-hartslag" title={heartStrapText.title} sub={heartStrapText.rowLine} info={rowHelpKey('live-hartslag')} onClick={() => setStrapOpen(true)} />
        </SettingsList>
      )}
      {margin?.wide && margin.testHelps && margin.sound && <p className="st-hint">{text.sharper}</p>}
      {['hartslag-gat', 'oordeel-marge', 'oordeel-zwaarte', 'oordeel-drift'].some(inSight) && (
        <SettingsList className="mt-6">
          {inSight('hartslag-gat') && <SettingsRow id="hartslag-gat" title="Gat in je hartslag" value={choiceShort('hartslagGat', resolveHrGapSec(settings))} info={rowHelpKey('hartslag-gat')} onClick={() => setGapPick(true)} />}
          {inSight('oordeel-marge') && <SettingsRow id="oordeel-marge" title="Marge bij te hard" value={choiceShort('oordeelMarge', judge.marginBpm)} info={rowHelpKey('oordeel-marge')} onClick={() => setMarginPick(true)} />}
          {inSight('oordeel-zwaarte') && <SettingsRow id="oordeel-zwaarte" kind="toggle" title="Zwaarte weegt mee" checked={judge.weighFeel} info={rowHelpKey('oordeel-zwaarte')} onChange={(on) => void updateSettings({ easyJudgeFeel: on })} />}
          {inSight('oordeel-drift') && <SettingsRow id="oordeel-drift" kind="toggle" title="Drift weegt mee" checked={judge.weighDrift} info={rowHelpKey('oordeel-drift')} onChange={(on) => void updateSettings({ easyJudgeDrift: on })} />}
        </SettingsList>
      )}
    </Sheet>
    {open && (
      <HeartNumberSheet
        field={open}
        rest={rest}
        margin={margin?.sound ? margin : undefined}
        basis={basis}
        fits={noLongerFits(args, open, rest)}
        keep={keep}
        save={save}
        onClose={() => setOpen(null)}
      />
    )}
    {strapOpen && <HeartStrapSheet onClose={() => setStrapOpen(false)} />}
    {gapPick && <ChoiceFromDef def={CHOICES.hartslagGat} value={resolveHrGapSec(settings)} onPick={(v) => void updateSettings({ hrTimeMaxGapSec: v })} onClose={() => setGapPick(false)} />}
    {marginPick && <ChoiceFromDef def={CHOICES.oordeelMarge} value={judge.marginBpm} onPick={(v) => void updateSettings({ easyJudgeMargin: v })} onClose={() => setMarginPick(false)} />}
    </>
  );
}

// A year is no amount, so it has no dot and no unit. It is stored once it is whole, or cleared.
function BirthYearRow({ year, today, hint, onSave }: { year: number | undefined; today: string; hint: string; onSave: (year: number | undefined) => Promise<unknown> }) {
  const text = thresholdText.heart;
  const [typed, setTyped] = useState(year === undefined ? '' : String(year));
  const [problem, setProblem] = useState<string | null>(null);
  const change = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setTyped(digits);
    setProblem(null);
    if (digits.length > 0 && digits.length < 4) return;
    const next = digits ? Number(digits) : undefined;
    const { from, to } = birthYears(today);
    if (next !== undefined && !birthYearFits(next, today)) return setProblem(text.birthYearWrong(from, to));
    if (next !== year) void onSave(next).catch(() => setProblem(text.failed));
  };
  return (
    <>
      <SettingsList className="mt-4">
        <SettingsFieldRow id="hartslag-geboortejaar" title={text.birthYear}>
          <input type="text" inputMode="numeric" autoComplete="off" aria-label={text.birthYear} value={typed} placeholder="--" onChange={(e) => change(e.target.value)} className="min-h-[44px] w-[120px] rounded-lg border bg-transparent px-2.5 py-1.5 text-sm tabular-nums" style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }} />
        </SettingsFieldRow>
      </SettingsList>
      <p className={`st-hint${problem ? ' warn' : ''}`} role={problem ? 'alert' : undefined}>{problem ?? hint}</p>
    </>
  );
}

interface NumberProps {
  field: AutoField;
  rest: MorningRest;
  margin?: { low: number; high: number };
  basis: ReturnType<typeof thresholdBasis>;
  fits?: string;
  keep: (saved: Promise<unknown>) => Promise<void>;
  save: (make: (s: AppSettings) => AnchorPatch | undefined) => Promise<void>;
  onClose: () => void;
}

function HeartNumberSheet({ field, rest, margin, basis, fits, keep, save, onClose }: NumberProps) {
  const { settings, sessionLogs, updateSettings } = useAppData();
  const text = thresholdText.heart;
  const today = todayISO();
  const hr = settings.heartRate ?? {};
  const auto = heartIsAuto(settings, field);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'lab' | 'course' | null>(null);
  const guess = field === 'maxHr' ? ageMax(settings, today) : undefined;
  const lab = labTestNow(settings);
  const labText = lab.lthr !== undefined && lab.lt1Hr !== undefined ? thresholdText.row.both(lab.lthr, lab.lt1Hr) : (lab.lthr ?? lab.lt1Hr);
  const course = field === 'lthr' ? thresholdCourse(settings).length : 0;
  const prev = previousAnchor(settings, field)?.value;
  const measured = field === 'maxHr' ? measuredMaxHr(sessionLogs, today) : undefined;

  async function run(work: () => Promise<void>, failed: string) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch {
      setProblem(failed);
    } finally {
      setBusy(false);
    }
  }
  // A typo like 1700 is not saved: the zones would be nonsense.
  const type = (value: number | undefined) => {
    const why = heartRateProblem(field, value, hr);
    setProblem(why ? `${why} ${text.unsaved(hr[field] === undefined ? text.nothing : String(hr[field]))}` : null);
    if (why || value === hr[field]) return;
    void save((s) => (field === 'restingHr' ? typeRest(s, value, rest, todayISO()) : typeAnchor(s, field, value, todayISO()))).catch(() => setProblem(text.failed));
  };
  const goBack = () => {
    const make = (s: AppSettings) => (field === 'restingHr' ? backRest(s, rest, todayISO()) : backAnchor(s, field, todayISO()));
    if (!make(settings)) return setProblem(thresholdText.notice.cannotBack);
    void run(() => save(make), thresholdText.notice.backFailed);
  };

  return (
    <>
      <Sheet eyebrow={thresholdText.group} title={text.field[field]} line={text.about[field]} onClose={onClose} canClose={() => !busy} above>
        <div className="st-hero"><span className={`n${hr[field] === undefined ? ' dim' : ''}`}>{hr[field] ?? (guess === undefined ? '--' : text.around(guess))}</span><span className="u">bpm</span></div>
        {fits && <p className="st-hint" role="status">{fits}</p>}
        {basis.length > 0 && field === 'lthr' && (
          <>
            <p className="st-lab" style={{ marginTop: 16 }}>{basisTitle(basis, hr.lthr)}</p>
            <SettingsList>
              {basis.map((b) => <SettingsRow key={b.logId} id={`hartslag-basis-${b.logId}`} kind="static" title={b.race ? text.race : text.test} sub={formatDateNL(b.date)} value={String(b.lthr)} />)}
            </SettingsList>
          </>
        )}
        {field === 'lthr' && hr.lthr !== undefined && (auto || margin !== undefined) && <p className="st-hint">{margin === undefined ? text.rough : text.margin(margin.low, margin.high)}</p>}
        {field === 'maxHr' && <p className="st-hint">{measured ? text.maxRuns(measured.runs, measured.value, formatDateNL(measured.day)) : guess !== undefined ? text.leadEstimate : text.maxNone}</p>}
        {field === 'maxHr' && auto && hr.maxHr === undefined && <BirthYearRow year={settings.birthYear} today={today} hint={guess !== undefined ? text.birthYearReplaced : settings.birthYear !== undefined && hr.lthr !== undefined ? text.birthYearLow(hr.lthr) : text.birthYearHint} onSave={(birthYear) => updateSettings({ birthYear })} />}
        {field === 'restingHr' && !fits && <p className="st-hint">{rest.value === undefined ? text.morningsFew(rest.days, SOURCE_ANCHOR_RULES.restMinDays) : text.mornings(rest.days, rest.value)}</p>}
        <p className="st-lab" style={{ marginTop: 24 }}>{text.mode}</p>
        <ChoiceList
          label={text.mode}
          options={[{ value: 'auto', label: text.auto, note: text.autoNote[field] }, { value: 'hand', label: text.byHand, note: text.handNote }]}
          value={auto ? 'auto' : 'hand'}
          onPick={(v) => !busy && void run(() => keep(setHeartMode(field, v === 'auto')), text.failed)}
        />
        {!auto && (
          <SettingsList className="mt-3">
            <SettingsFieldRow id={`hartslag-getal-${field}`} title={text.number}>
              <span style={{ width: 120 }}><NumberField tall unit="bpm" value={hr[field]} placeholder="--" onChange={type} /></span>
            </SettingsFieldRow>
          </SettingsList>
        )}
        {problem && <p className="st-hint warn" role="alert">{problem}</p>}
        {prev !== undefined && prev !== hr[field] && <TextButton tone="action" size="xs" disabled={busy} onClick={goBack}>{thresholdText.notice.back(prev)}</TextButton>}
        {field === 'lthr' && (
          <SettingsList className="mt-6">
            <SettingsRow id="hartslag-labtest" title={thresholdText.row.title} value={labText ?? thresholdText.row.none} dim={labText === undefined} onClick={() => setSheet('lab')} />
            {course > 0 && <SettingsRow id="hartslag-verloop" title={thresholdText.course.row} value={thresholdText.course.count(course)} onClick={() => setSheet('course')} />}
          </SettingsList>
        )}
      </Sheet>
      {sheet === 'lab' && <LabTestSheet save={save} onClose={() => setSheet(null)} />}
      {sheet === 'course' && <ThresholdCourseSheet onClose={() => setSheet(null)} />}
    </>
  );
}
