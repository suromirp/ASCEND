// The last page of the story: where the emphasis goes, what that does to your trainings, and what comes along with
// the same Akkoord. "Zelf samenstellen" opens the wizard with what stands here.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { BlockEndView } from '../../../engine/planning/blockEnd';
import type { FocusAdvice, NextFocus, NextFocusOption } from '../../../engine/planning/blockNext';
import type { BlockReview } from '../../../engine/forge/program/blockReview';
import { choiceInWords, refusedLines } from '../../../engine/forge/program/blockStory';
import type { VarietyRow } from '../../../engine/forge/program/blockVariety';
import { NO_CHANGE_LINE } from '../../../engine/forge/program/strengthBlockChange';
import { sortedLevels } from '../../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { FIRST_STEP, stepPath } from '../../../engine/forge/program/strengthBlockWizard/wizardSteps';
import { blockReviewText as text } from '../../../text/blockReview';
import { strengthBlockText } from '../../../text/strengthBlock';
import { blockVarietyText } from '../../../text/blockVariety';
import { formatDateNL, todayISO } from '../../../utils/dates';
import { keepName, keepNumbers } from '../../../utils/keepTogether';
import { conceptBase, loadConcept, saveConcept } from '../../../utils/strengthBlockConcept';
import { ChoicePills } from '../../core/stage/ChoicePills';
import { HeroCard } from '../../core/stage/HeroCard';
import { FactRow, GoRow, OpenRow, SwitchRow } from '../../core/stage/rows';
import { DataTile, ListTile, NoteTile } from '../../core/stage/tiles';
import type { BlockEnd } from './useBlockEnd';

const DIM = { color: 'var(--color-ink-dim)' };
const WARN = { color: 'var(--color-warning)' };

function adviceLine(advice: FocusAdvice | undefined, review: BlockReview | undefined): string | undefined {
  if (advice?.why === 'again' && review) return text.next.again(review.trainings.done, review.trainings.planned);
  if (advice?.why !== 'behind' || advice.choice === 'none' || advice.choice === 'same') return undefined;
  const group = text.groups[advice.choice];
  return advice.state === 'down' ? text.next.behindDown(group) : text.next.behindSame(group);
}

export function NextHero({ view, blockEnd }: { view: BlockEndView; blockEnd: BlockEnd }) {
  const { block, choice, strategy, model, effect } = blockEnd;
  if (!block) return null;
  const t = text.next;
  const words = choiceInWords(choice, strategy ? model?.forgePlan?.[strategy.id] : undefined);
  const { startDate, plannedEndDate = startDate, plannedBlockWeeks = view.weeks ?? 0 } = block.strategy;
  const until = formatDateNL(plannedEndDate);
  const length = startDate > todayISO() ? t.between(plannedBlockWeeks, formatDateNL(startDate), until) : t.until(plannedBlockWeeks, until);
  const rhythm = block.rhythm || (effect && effect.weeksNotFitting > 0) ? '' : block.kind === 'made' || (effect && effect.where !== NO_CHANGE_LINE) ? t.asOften : t.sameDays;
  return <HeroCard label={t.label} value={{ word: words ? words.charAt(0).toUpperCase() + words.slice(1) : t.none }} caption={keepNumbers(`${length} ${rhythm}`.trim())} />;
}

function namesPerTraining(rows: readonly VarietyRow[]): string {
  const by = new Map<string, string[]>();
  for (const r of rows) by.set(r.trainingName, [...(by.get(r.trainingName) ?? []), keepName(r.toName)]);
  return [...by].map(([training, names]) => text.next.swapsIn(training, names.join(', '))).join('. ');
}

// One switch for all of them, and one per exercise behind the row below it.
function SwapRows({ rows, kept, onKept, busy }: { rows: readonly VarietyRow[]; kept: ReadonlySet<string>; onKept: (kept: ReadonlySet<string>) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const one = (r: VarietyRow) => (
    <SwitchRow
      key={r.to}
      title={r.toName}
      sub={blockVarietyText.insteadOfIn(keepName(r.fromName), r.trainingName)}
      checked={!kept.has(r.to)}
      onChange={(on) => onKept(new Set(on ? [...kept].filter((id) => id !== r.to) : [...kept, r.to]))}
      disabled={busy}
    />
  );
  if (rows.length === 1) return one(rows[0]);
  const on = rows.filter((r) => !kept.has(r.to));
  return (
    <>
      <SwitchRow title={keepNumbers(text.next.swaps(on.length || rows.length))} sub={namesPerTraining(on.length > 0 ? on : rows)} checked={on.length > 0} onChange={(all) => onKept(new Set(all ? [] : rows.map((r) => r.to)))} disabled={busy} />
      <OpenRow title={text.next.perSwap} open={open} onToggle={() => setOpen(!open)} disabled={busy}><p className="text-sm" style={DIM}>{blockVarietyText.line}</p><div className="-mr-4">{rows.map(one)}</div></OpenRow>
    </>
  );
}

export function BlockEndNext({ view, blockEnd, options, advice, review, light, onLight, kept, onKept, onLeave }: {
  view: BlockEndView; blockEnd: BlockEnd; options: readonly NextFocusOption[]; advice: FocusAdvice | undefined; review: BlockReview | undefined;
  light: boolean; onLight: (on: boolean) => void; kept: ReadonlySet<string>; onKept: (kept: ReadonlySet<string>) => void; onLeave: () => void;
}) {
  const navigate = useNavigate();
  const { block, choice, chosen, chooseFocus, variety, effect, level, ramp, busy, locked, strategy, model } = blockEnd;
  if (!block) return null;
  const t = text.next;
  const off = busy || locked;
  const entry = strategy ? model?.forgePlan?.[strategy.id] : undefined;
  const words = choiceInWords(choice, entry);
  const rt = view.restartText;
  const label = (c: NextFocus) => (c === 'none' ? t.none : c === 'same' ? `${t.same}: ${choiceInWords('same', entry)}` : text.groups[c]);
  const lines = [adviceLine(advice, review), ...refusedLines(options)].flatMap((l) => (l ? [keepNumbers(l)] : []));
  // The rules give a group on Meer no fewer sets than it had, unless the time is full.
  const fewer = block.preview?.lines.find((l) => l.group === choice)?.fewer;
  const { rhythm } = block;

  // The headline names the trainings that come and go; the days themselves only when no training does.
  const moved = effect && (effect.headline || effect.where !== NO_CHANGE_LINE) ? [effect.headline, effect.where === NO_CHANGE_LINE ? undefined : effect.where, ...(!effect.headline && effect.firstWeek.length > 0 ? [`${effect.firstWeek.join('. ')}.`] : [])].filter((l) => l !== undefined) : [];
  const listed = (list: readonly { name: string; count: number }[]) => list.map((x) => (x.count > 1 ? t.times(x.name, x.count) : x.name)).join(', ');
  const others = effect ? [...(effect.others.gone.length > 0 ? [t.gone(listed(effect.others.gone))] : []), ...(effect.others.moved.length > 0 ? [t.moved(listed(effect.others.moved))] : [])] : [];
  const changes: { title: string; subs: readonly string[] }[] = [
    ...(block.kind === 'made' ? [{ title: t.made, subs: [words ? t.madeSub(words) : t.madeNoneSub, ...(rhythm ? [t.rhythm(rhythm.days, rhythm.minutes, rhythm.wasDays, rhythm.wasMinutes)] : []), ...(block.noRoom ? [strengthBlockText.room.fewer] : []), ...(ramp ? [t.ramp] : [])] }] : []),
    ...(block.kind === 'mark' ? [{ title: t.mark, subs: [t.markSub] }] : []),
    ...(moved.length > 0 ? [{ title: t.days, subs: moved }] : []),
    ...(others.length > 0 ? [{ title: t.others, subs: others }] : []),
    ...(level ? [{ title: level.text.title, subs: level.text.changes }] : []),
  ];

  function compose() {
    if (!block) return;
    const base = conceptBase(strategy?.id);
    const kept = loadConcept(base)?.draft;
    // What you had already changed there stays, unless you tapped another emphasis here since.
    const other = kept && JSON.stringify(sortedLevels(kept.levels)) !== JSON.stringify(sortedLevels(block.draft.levels));
    if (!kept || (chosen && other)) saveConcept({ draft: block.draft, notes: [], blockChoice: 'new' }, base);
    onLeave();
    navigate(stepPath(FIRST_STEP));
  }

  return (
    <>
      {!review && <NoteTile>{text.failed}</NoteTile>}
      <DataTile title={t.hint}>
        <ChoicePills
          label={t.hint}
          options={options.filter((o) => o.refused === undefined).map((o) => ({ value: o.choice, label: label(o.choice), advised: advice?.why !== 'none' && advice?.choice === o.choice }))}
          value={choice}
          onChange={chooseFocus}
          disabled={off}
        />
        {lines.map((l) => <p key={l} className="mt-3 text-sm" style={DIM}>{l}</p>)}
        {fewer && <p className="mt-3 text-sm" style={WARN}>{keepNumbers(fewer)}</p>}
      </DataTile>

      {(variety.length > 0 || view.lightOffered) && (
        <ListTile>
          {variety.length > 0 && <SwapRows rows={variety} kept={kept} onKept={onKept} busy={off} />}
          {view.lightOffered && (
            <SwitchRow
              title={view.lightToggle}
              sub={keepNumbers([rt?.fact, ...(light ? rt ? [view.lightLine, rt.example, rt.weightLine] : [blockEnd.light?.lightLine, blockEnd.light?.runRestLine] : [])].filter(Boolean).join(' '))}
              checked={light}
              onChange={onLight}
              disabled={off}
            />
          )}
        </ListTile>
      )}

      {changes.length > 0 && <ListTile title={t.changes}>{changes.map((c) => <FactRow key={c.title} title={c.title} sub={keepNumbers(c.subs.join(' '))} />)}</ListTile>}
      {effect?.warning && <NoteTile warn>{keepNumbers(effect.warning)}</NoteTile>}

      <ListTile><GoRow title={t.own} sub={[t.ownSub, ...(light && view.lightOffered ? [rt ? t.ownNoRestart : t.ownNoLight] : [])].join(' ')} onClick={compose} disabled={off} /></ListTile>
    </>
  );
}
