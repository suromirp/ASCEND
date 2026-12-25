// The page Krachtblok: one screen that opens on a ready proposal. Every change redraws the week, what to expect and what
// Akkoord does; nothing is stored before Akkoord. The calculation is in useWizard.ts and engine/forge/program/.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CHOICES } from '../../../data/settingsChoices';
import { AIM_HELP } from '../../../engine/forge/program/strengthBlockWizard/wizardAim';
import { levelNotes, layoutNotes } from '../../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { FOCUS_EXACT, FOCUS_EXPLAIN, FOCUS_HONEST, groupLabel, levelOptions, moreDaysDraft, placesView } from '../../../engine/forge/program/strengthBlockWizard/wizardFocus';
import { attendanceAdvice, fiveDaysAdvice, layoutRows, minutesLine, runLoadLine, MIN_DAYS } from '../../../engine/forge/program/strengthBlockWizard/wizardTrainings';
import { overviewView } from '../../../engine/forge/program/strengthBlockWizard/wizardOverview';
import { DRAFT_MINUTES, DRAFT_MINUTES_STEP, lengthChoices, NO_LENGTH, type DraftLayout } from '../../../engine/forge/program/strengthBlockDraft';
import { NO_CHANGE_LINE } from '../../../engine/forge/program/strengthBlockChange';
import { rampOverviewLine, rampTrainingCap, rampWeek } from '../../../engine/forge/program/strengthRamp';
import { muscleVolumeByWeek } from '../../../engine/forge/muscles/muscleVolume';
import { isDayPlacementNote } from '../../../engine/forge/program/weekFromRules';
import { DAY_KINDS } from '../../../engine/forge/program/blockLayout';
import { levelPartsFactLine, levelPartsStepLine, partRowsIfOn } from '../../../engine/forge/program/levelParts';
import { levelSheetView, levelStepLine } from '../../../engine/forge/program/levelSheet';
import type { StrengthAim } from '../../../engine/forge/program/strengthSettings/strengthChoices';
import type { FocusLevel, FocusLevelGroup } from '../../../engine/forge/program/strengthSettings/focusLevels';
import { withForgeSlots } from '../../../engine/forge/session/forgeSlots';
import { levelNow } from '../../../engine/forge/program/strengthLevel';
import { useAppData } from '../../../state/AppDataContext';
import { layerOpened } from '../../../utils/openLayers';
import { strengthBlockText } from '../../../text/strengthBlock';
import { formatDateNL, todayISO, weekdayLongNL } from '../../../utils/dates';
import { joinNL } from '../../../utils/joinNL';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { HeroCard } from '../../core/stage/HeroCard';
import { FactRow, OpenRow, StepperRow } from '../../core/stage/rows';
import { Stage } from '../../core/stage/Stage';
import { StageBar } from '../../core/stage/StageBar';
import { DataTile, ListTile, NoteTile } from '../../core/stage/tiles';
import { TextButton } from '../../core/TextButton';
import { SettingsPageLink } from '../../settings/SettingsLink';
import { LevelSheet } from '../program/LevelSheet';
import { WeekBars } from './WeekBars';
import { leaveScreen } from './leaveScreen';
import { trainingDays } from '../../../engine/forge/program/strengthBlockWizard/weekBars';
import { setsText } from '../../../engine/forge/session/forgeReasons';
import type { Wizard } from './useWizard';

const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };
const WARN = { color: 'var(--color-warning)' };
const PILL_ROW = 'flex flex-col gap-2';

type Row = 'aim' | 'focus' | 'layout' | 'length' | 'ramp' | 'block' | 'sets' | `training:${string}`;

export function BlockScreen({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { settings, sessionLogs, templates, reportStorageError } = useAppData();
  // Counts as a layer over the app: a notice (Ongedaan maken) that comes now stands above it for a moment.
  useEffect(() => layerOpened(), []);
  const [open, setOpen] = useState<Partial<Record<Row, boolean>>>(() => (params.get('open') === 'nadruk' ? { focus: true } : {}));
  const [levelOpen, setLevelOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  // Leaving while Akkoord is being saved must not pull you back to the screen after it.
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // "Nadruk wisselen" asks for the emphasis, which is below the fold.
  useEffect(() => { if (params.get('open') === 'nadruk') focusRef.current?.scrollIntoView({ block: 'start' }); }, [params]);
  const { draft, proposal, preview, concept, week, effect } = w;
  const close = () => leaveScreen(navigate);
  // Liever niet throws the draft away; the cross keeps it for later.
  const decline = () => { w.discard(); close(); };
  if (!draft || !proposal || !preview || !concept) return null;

  const text = strengthBlockText.screen;
  const toggle = (row: Row) => setOpen((o) => ({ ...o, [row]: !o[row] }));
  const keep = draft.layout === 'keep';
  const running = w.running && !w.asNew ? w.strategy : undefined;
  const noLength = draft.weeks === NO_LENGTH;
  const caption = keep
    ? (noLength ? text.captionKeepOpen : text.captionKeep(draft.weeks))
    : (noLength ? text.captionOpen(draft.minutes) : text.caption(draft.minutes, draft.weeks));

  const notes = [...layoutNotes(concept.notes), ...levelNotes(concept.notes)];
  const runs = w.ctx.runs ?? [];
  const advice = [fiveDaysAdvice(draft.days, runs), attendanceAdvice(draft.days, w.attendance), runLoadLine(runs, preview.week.days.map((d) => d.kind))].filter((l): l is string => Boolean(l));

  const days = week?.days ?? [];
  const training = trainingDays(days);
  // The legend of the colours under the chart, only for the sports it shows.
  const has = (sport: string, rest?: boolean) => days.some((d) => d.parts.some((p) => p.sport === sport && (rest === undefined || (p.label === 'stroll') === rest)));
  const legend = [
    has('strength') ? text.legendStrength : '', has('run') ? text.legendRun : '',
    has('walk', false) ? text.legendWalk : has('walk', true) ? text.legendStroll : '', has('other') ? text.legendOther : '',
  ];
  const weekCaption = [text.weekCaption(training, 7 - training), ...legend, week ? text.weekOf(formatDateNL(week.monday)) : ''].filter(Boolean).join(' ');

  const lines = preview.lines;
  const named = (list: typeof lines) => joinNL(list.map((l, i) => (i === 0 ? groupLabel(l.group) : groupLabel(l.group).toLowerCase())));
  // By the number of sets: a group below what was asked can still be well above what keeps it.
  const short = lines.filter((l) => l.verdict === 'te_weinig');
  const hold = lines.filter((l) => l.verdict === 'vasthouden');
  const up = lines.filter((l) => l.verdict !== 'te_weinig' && l.verdict !== 'vasthouden');

  // A group on Meer that gets fewer sets than before, and why.
  const fewer = lines.flatMap((l) => (l.fewer ? [l.fewer] : []));
  const more = w.room?.more;
  const places = placesView(draft, w.ctx, w.room?.more !== undefined);
  const levelOf = (g: FocusLevelGroup): FocusLevel => draft.levels[g] ?? 'normaal';
  const offered = lines.map((l) => ({ group: l.group, options: levelOptions(draft, w.ctx, l.group) }));
  // A choice that gives nothing is not offered; its reason stands below.
  const pills = (level: FocusLevel) => offered.filter((o) => levelOf(o.group) === level || !o.options.find((x) => x.value === level)?.disabled)
    .map((o) => ({ value: o.group, label: groupLabel(o.group) }));
  const chosen = (level: FocusLevel) => offered.map((o) => o.group).filter((g) => levelOf(g) === level);
  const setLevel = (group: FocusLevelGroup, level: FocusLevel) => w.set({ ...draft, levels: { ...draft.levels, [group]: levelOf(group) === level ? 'normaal' : level } });
  const refused = (level: FocusLevel) => {
    const out = new Map<string, string[]>();
    for (const o of offered) {
      const reason = o.options.find((x) => x.value === level && x.disabled)?.reason;
      if (reason && levelOf(o.group) !== level) out.set(reason, [...(out.get(reason) ?? []), groupLabel(o.group)]);
    }
    return [...out];
  };
  const focused = chosen('meer').map(groupLabel);

  const layouts = layoutRows({ draft, ctx: w.ctx, current: w.strategy, over: w.over, names: w.names });
  const layout = layouts.find((r) => r.value === draft.layout);
  const lengths = lengthChoices(running, w.today);
  const lengthText = strengthBlockText.length;
  const dayOf = (iso: string) => `${weekdayLongNL(iso)} ${formatDateNL(iso)}`;
  const end = proposal.strategy.plannedEndDate;
  const start = proposal.strategy.startDate;
  const gone = [4, 6, 8].some((n) => !lengths.includes(n)) ? (lengths.some((n) => n !== draft.weeks) ? lengthText.gone(Math.min(...lengths.filter((n) => n !== NO_LENGTH))) : lengthText.allGone) : undefined;
  const endLine = end ? (start > w.today ? lengthText.span(draft.weeks, dayOf(start), dayOf(end)) : lengthText.until(draft.weeks, dayOf(end))) : lengthText.noEnd;

  const parts = partRowsIfOn({ settings: settings.strengthModel, logs: sessionLogs, today: todayISO() })
    ?.map((r) => ({ ...r, level: w.ctx.blockLevel?.[r.part] ?? r.level }));
  // Without an entry and without a single strength training the app has nothing to say about your level.
  // historyDays 0 and yearCount 0 means no strength training, or only one from today.
  const assumed = levelNow(settings.strengthModel, sessionLogs, todayISO()).assumed;
  const unknown = assumed?.historyDays === 0 && assumed.yearCount === 0 && !settings.strengthModel?.levelHistory?.length;
  // The level this block counts with; an adjusted block keeps its own.
  const levelLine = unknown ? text.levelUnknown : parts ? levelPartsStepLine(parts) : levelStepLine(w.ctx.blockLevel?.boven ?? levelSheetView({ settings: settings.strengthModel, logs: sessionLogs, today: todayISO() }).level);

  // Week 1 comes first when the build-up runs, with the same count as Forge and Week per spier.
  const ids = proposal.strategy.sessionTemplateIds.slice(0, proposal.strategy.sessionsPerWeek);
  const all = [...templates, ...proposal.templates];
  const blockTrainings = ids.map((id) => all.find((t) => t.id === id)).filter((t): t is (typeof all)[number] => Boolean(t))
    .map((t) => withForgeSlots(t, { exerciseSwaps: settings.strengthModel?.exerciseSwaps }, todayISO()));
  const rampNow = w.ramp && w.changed && w.rampChoice === 'opbouw'
    ? rampWeek({ entry: w.ramp.entry, weeks: muscleVolumeByWeek(sessionLogs), date: w.today, step: w.ramp.step })
    : undefined;
  const cap = rampNow ? rampTrainingCap({ entry: w.ramp!.entry, week: rampNow.week, logs: sessionLogs, date: w.today, step: w.ramp!.step }) : undefined;
  const view = overviewView({
    templates: blockTrainings,
    ...(!keep ? { kinds: preview.week.days.map((d) => d.kind) } : {}),
    ...(rampNow?.ratio ? { ratio: rampNow.ratio } : {}),
    ...(cap !== undefined ? { cap } : {}),
  });
  const meanings = keep ? [] : [...new Set(preview.week.days.flatMap((d) => DAY_KINDS[d.kind].meaning ?? []))];
  const dayNotes = preview.week.notes.filter(isDayPlacementNote);

  const runsStay = week?.days.some((d) => d.parts.some((p) => p.sport === 'run'));
  const runsLine = w.runs.gone > 0 ? text.runsGone(w.runs.gone) : w.runs.moved > 0 ? text.runsMove : runsStay ? text.runsStay : '';
  // The shortfall is said also when no week changes.
  const after = effect?.where === NO_CHANGE_LINE || !week ? (effect?.warning ?? NO_CHANGE_LINE) : [
    // Not every week holds the number when something does not fit, so it is a ceiling then, with the reason next.
    (effect?.warning ? text.afterDaysUpTo : text.afterDays)(draft.days, formatDateNL(week.monday)),
    effect?.warning ?? '',
    focused.length > 0 ? text.afterFocus(joinNL(focused).toLowerCase()) : '',
    runsLine,
  ].filter(Boolean).join(' ');

  async function accept() {
    setNote(null);
    const outcome = await w.accept();
    // Gone while saving: a failure still has to be seen.
    if (!alive.current) {
      if (!outcome.saved && !outcome.silent) reportStorageError(Object.assign(new Error(outcome.note), { name: 'ShownSaveNote' }));
      return;
    }
    if (outcome.saved) navigate(`/forge/krachtblok/klaar`, { replace: true, state: { newBlock: outcome.newBlock, weeksChanged: outcome.weeksChanged, merged: outcome.merged, stamp: outcome.stamp } });
    else if (!outcome.silent) setNote(outcome.note);
  }

  return (
    <>
      <Stage
        eyebrow={text.eyebrow}
        title={w.running ? text.titleRunning : text.titleNew}
        closing={false}
        onClose={close}
        busy={w.busy}
        hero={<HeroCard label={w.changed ? text.proposal : text.current} value={{ number: draft.days, unit: text.perWeek }} caption={caption} />}
        bar={(
          <StageBar
            line={!w.changed ? text.nothing : text.after(after)}
            {...(w.changed && note ? { alert: note } : {})}
            main={w.changed ? { label: w.busy ? text.saving : text.agree, onClick: () => void accept(), disabled: !w.canAccept || w.busy } : { label: text.close, onClick: close }}
            {...(w.changed ? { other: { label: text.no, onClick: decline, disabled: w.busy } } : {})}
          />
        )}
      >

        <DataTile
          title={text.week}
          caption={weekCaption}
          rows={(
            <>
              <StepperRow title={text.times} value={draft.days} lessLabel={text.lessTimes} moreLabel={text.moreTimes}
                {...(draft.days > MIN_DAYS ? { onLess: () => w.set({ ...draft, days: draft.days - 1 }) } : {})}
                {...(more !== undefined ? { onMore: () => w.set({ ...draft, days: more }) } : {})} />
              {!keep && (
                <StepperRow title={text.minutes} value={draft.minutes} lessLabel={text.lessMinutes} moreLabel={text.moreMinutes}
                  {...(draft.minutes > DRAFT_MINUTES[0] ? { onLess: () => w.set({ ...draft, minutes: draft.minutes - DRAFT_MINUTES_STEP }) } : {})}
                  {...(draft.minutes < DRAFT_MINUTES[DRAFT_MINUTES.length - 1] ? { onMore: () => w.set({ ...draft, minutes: draft.minutes + DRAFT_MINUTES_STEP }) } : {})} />
              )}
              <p className="py-3 pr-4 text-sm tabular-nums" style={DIM}>{keep ? text.keptMinutes : minutesLine(preview.week.days, draft.minutes)}</p>
            </>
          )}
        >
          <WeekBars days={days} />
        </DataTile>
        {w.room?.line && <><NoteTile>{w.room.line}</NoteTile>{w.room.toTime && <SettingsPageLink page="planning" row="bundel-dagen" label={strengthBlockText.room.toTime} />}</>}
        {w.why && <NoteTile>{strengthBlockText.why[w.why]}</NoteTile>}
        {w.ctx.starter && !keep && <NoteTile>{`${strengthBlockText.starter.block} ${strengthBlockText.starter.more}`}</NoteTile>}
        {notes.map((n) => <NoteTile key={n} warn>{n}</NoteTile>)}
        {advice.map((l) => <NoteTile key={l} warn>{l}</NoteTile>)}
        {dayNotes.map((n) => <NoteTile key={n}>{n}</NoteTile>)}

        <ListTile title={text.expect}>
          {up.length > 0 && <FactRow icon="omhoog" title={named(up)} sub={text.up} />}
          {hold.length > 0 && <FactRow icon="min" title={named(hold)} sub={text.hold} />}
          {short.length > 0 && <FactRow icon="gedaald" tone="warning" title={named(short)} sub={text.short} />}
          {fewer.map((l) => <p key={l} className="border-t py-3 pr-4 text-sm" style={{ ...WARN, borderColor: 'var(--color-card-border)' }}>{l}</p>)}
          <OpenRow title={text.perMuscle} open={Boolean(open.sets)} onToggle={() => toggle('sets')}>
            {lines.map((l) => (
              <p key={l.group} className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
                <span style={INK}>{groupLabel(l.group)}</span>
                <span className="text-right" style={l.warn ? WARN : DIM}>{text.setsRow(setsText(l.sets), l.text.slice(l.text.indexOf(', ') + 2))}</span>
              </p>
            ))}
            <p className="text-sm" style={DIM}>{`${FOCUS_HONEST} ${FOCUS_EXACT}`}</p>
          </OpenRow>
        </ListTile>

        <ListTile title={text.adjust}>
          <OpenRow title={text.aim} value={text.aims[draft.aim]} open={Boolean(open.aim)} onToggle={() => toggle('aim')}>
            <ChoicePills<StrengthAim> label={text.aim} value={draft.aim}
              options={CHOICES.krachtDoel.options.map((o) => ({ value: o.value as StrengthAim, label: text.aims[o.value as StrengthAim], advised: o.value === CHOICES.krachtDoel.advice }))}
              onChange={(aim) => w.set({ ...draft, aim })} />
            <p className="text-sm" style={DIM}>{`${AIM_HELP[draft.aim].fits} ${AIM_HELP[draft.aim].effect}`}</p>
          </OpenRow>
          <div ref={focusRef} className="border-t" style={{ borderColor: 'var(--color-card-border)' }}>
            <OpenRow title={text.focus} value={focused.length > 0 ? joinNL(focused) : text.focusNone} open={Boolean(open.focus)} onToggle={() => toggle('focus')}>
              <p className="text-sm" style={DIM}>{`${places.line} ${FOCUS_EXPLAIN}`}</p>
              {parts && <p className="text-sm" style={DIM}>{levelPartsFactLine(parts)}</p>}
              {draft.aim === 'lopen_bergen' && places.places > 0 && <p className="text-sm" style={DIM}>{text.mountain}</p>}
              <div className={PILL_ROW}>
                <p className="text-sm font-medium" style={INK}>{text.focusMore}</p>
                <ChoicePills<FocusLevelGroup> label={text.focusMore} value={chosen('meer')} options={pills('meer')} onChange={(g) => setLevel(g, 'meer')} />
              </div>
              {fewer.map((l) => <p key={l} className="text-sm" style={WARN}>{l}</p>)}
              {refused('meer').filter(([reason]) => !places.fullLine?.startsWith(reason)).map(([reason, groups]) => <p key={reason} className="text-sm" style={DIM}>{text.notOffered(joinNL(groups), reason)}</p>)}
              {draft.levels.benen === 'meer' && <p className="text-sm" style={DIM}>{text.glutes}</p>}
              <div className={PILL_ROW}>
                <p className="text-sm font-medium" style={INK}>{text.focusLess}</p>
                <ChoicePills<FocusLevelGroup> label={text.focusLess} value={chosen('onderhouden')} options={pills('onderhouden')} onChange={(g) => setLevel(g, 'onderhouden')} />
              </div>
              {refused('onderhouden').map(([reason, groups]) => <p key={reason} className="text-sm" style={DIM}>{reason.startsWith(joinNL(groups)) ? reason : text.notMaintain(joinNL(groups), reason)}</p>)}
              {places.gainLine && <p className="text-sm" style={DIM}>{places.gainLine}</p>}
              {places.threeLine && <p className="text-sm" style={DIM}>{places.threeLine}</p>}
              {places.aimLine && <p className="text-sm" style={DIM}>{places.aimLine}</p>}
              {places.fullLine && <p className="text-sm" style={DIM}>{places.fullLine}</p>}
              {places.moreDays && <div className="flex"><TextButton tone="ink" onClick={() => w.set(moreDaysDraft(draft), undefined, true)}>{text.moreDays(draft.days + 1)}</TextButton></div>}
            </OpenRow>
          </div>
          {layouts.length > 1 && (
            <OpenRow title={text.layout} value={layout?.title} open={Boolean(open.layout)} onToggle={() => toggle('layout')}>
              <ChoicePills<DraftLayout> label={text.layout} value={draft.layout} options={layouts.filter((r) => !r.disabled).map((r) => ({ value: r.value, label: r.title }))} onChange={(value) => w.set({ ...draft, layout: value })} />
              {layout?.sub && <p className="text-sm" style={DIM}>{layout.sub}</p>}
              {layouts.filter((r) => r.disabled).map((r) => <p key={r.value} className="text-sm" style={DIM}>{text.notOffered(r.title, r.sub)}</p>)}
            </OpenRow>
          )}
          <OpenRow title={text.length} {...(end ? { sub: text.until(formatDateNL(end)) } : {})} value={noLength ? lengthText.none : text.weeks(draft.weeks)} open={Boolean(open.length)} onToggle={() => toggle('length')}>
            <ChoicePills<number> label={text.length} value={draft.weeks} options={lengths.map((n) => ({ value: n, label: n === NO_LENGTH ? lengthText.none : text.weeks(n) }))} onChange={(weeks) => w.set({ ...draft, weeks })} />
            <p className="text-sm" style={DIM}>{endLine}</p>
            {gone && <p className="text-sm" style={DIM}>{gone}</p>}
          </OpenRow>
          {w.ramp && w.changed && (
            <OpenRow title={text.ramp} value={w.rampChoice === 'opbouw' ? text.rampCalm : text.rampFull} open={Boolean(open.ramp)} onToggle={() => toggle('ramp')}>
              <ChoicePills<'opbouw' | 'vol'> label={text.ramp} value={w.rampChoice} options={[{ value: 'opbouw', label: text.rampCalm, advised: true }, { value: 'vol', label: text.rampFull }]} onChange={w.setRampChoice} />
              <p className="text-sm" style={DIM}>{rampOverviewLine({ choice: w.rampChoice, share: w.ramp.share, weeks: w.ramp.weeks, step: w.ramp.step, blockWeeks: draft.weeks || Infinity })}</p>
            </OpenRow>
          )}
          {w.running && (
            <OpenRow title={text.block} sub={w.view.factLine && !w.view.overSince ? text.now(w.view.factLine) : undefined} value={concept.blockChoice === 'new' ? text.newBlock : text.adjustBlock} open={Boolean(open.block)} onToggle={() => toggle('block')}>
              <ChoicePills<'adjust' | 'new'> label={text.block} value={concept.blockChoice ?? 'adjust'} options={[{ value: 'adjust', label: text.adjustBlock }, { value: 'new', label: text.newBlock }]} onChange={w.setBlockChoice} />
              <p className="text-sm" style={DIM}>{strengthBlockText.length.adjustOrNew}</p>
            </OpenRow>
          )}
          <FactRow title={levelLine} end={<TextButton tone="ink" onClick={() => setLevelOpen(true)}>{text.change}</TextButton>} />
        </ListTile>

        <ListTile title={text.trainings}>
          {view.trainings.map((t) => (
            <OpenRow key={t.id} title={t.name} sub={[t.kind, t.week1Line].filter(Boolean).join('. ') || undefined} value={t.totalLine} open={Boolean(open[`training:${t.id}`])} onToggle={() => toggle(`training:${t.id}`)}>
              <ul className="flex flex-col gap-2">
                {t.exercises.map((e) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0" style={INK}>{e.name}</span>
                    <span className="shrink-0 tabular-nums" style={DIM}>{`${e.sets} × ${e.reps}`}</span>
                  </li>
                ))}
              </ul>
            </OpenRow>
          ))}
        </ListTile>
        {!keep && w.changed && <NoteTile>{[text.newTrainings, ...meanings].join(' ')}</NoteTile>}

        {w.changed && effect && effect.where !== NO_CHANGE_LINE && (
          <ListTile title={text.plan}>
            {[effect.where, ...effect.firstWeek, ...(effect.more ? [text.moreInWeek(effect.more)] : [])].map((l, i) => <p key={i} className="border-t py-3 pr-4 text-sm first:border-t-0" style={{ ...INK, borderColor: 'var(--color-card-border)' }}>{l}</p>)}
          </ListTile>
        )}
      </Stage>
      {levelOpen && <LevelSheet above onClose={() => setLevelOpen(false)} />}
    </>
  );
}
