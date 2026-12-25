// The end of a strength block as a story: one fact per page, then the choice of the next block. The words come from
// blockStory.ts. Nothing is written before Akkoord, and going back never loses a choice.
import { useState, type ReactNode } from 'react';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { firstTrainingOn, type BlockEndView } from '../../../engine/planning/blockEnd';
import { barLine, choiceInWords, donePage, focusPage, othersPage, reachedPage, storyPages, type StoryPageId } from '../../../engine/forge/program/blockStory';
import { blockReviewText as text } from '../../../text/blockReview';
import { todayISO } from '../../../utils/dates';
import { keepNumbers } from '../../../utils/keepTogether';
import { useSheetClose } from '../../../utils/useSheetClose';
import { HeroCard } from '../../core/stage/HeroCard';
import { Stage } from '../../core/stage/Stage';
import { StageBar } from '../../core/stage/StageBar';
import { DoneFacts, DoneHero, FocusFacts, FocusHero, OtherFacts, OthersHero, ReachedFacts, ReachedHero, ReadyFacts, ReadyHero, type ReadyBlock } from './BlockEndPages';
import { BlockEndNext, NextHero } from './BlockEndNext';
import type { BlockEnd } from './useBlockEnd';
import { useBlockReview } from './useBlockReview';

export function BlockEndStory({ view, blockEnd, onClose }: { view: BlockEndView; blockEnd: BlockEnd; onClose: () => void }) {
  const { busy, locked, variety, next, choice, strategy, model, planned, logs } = blockEnd;
  const data = useBlockReview(blockEnd);
  // After Akkoord the running block is the new one, so what the story tells stays as it was when it opened.
  const [{ review, beginner, advice }] = useState(data);
  const [at, setAt] = useState(0);
  const [light, setLight] = useState(view.lightDefault);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<string | undefined>(undefined);
  const [ready, setReady] = useState<{ block: ReadyBlock; strategy: StrengthProgramStrategy } | undefined>(undefined);
  const [answering, setAnswering] = useState(false);
  const { closing, requestClose } = useSheetClose(onClose, 200, () => !busy);
  const pages: StoryPageId[] = review ? storyPages(review) : ['next'];
  const page = pages[Math.min(at, pages.length - 1)];
  const last = page === 'next';
  const today = todayISO();
  // Another tab, or an Akkoord that was only late: the block of this story is no longer the one that ends.
  const changed = !answering && !ready && blockEnd.view?.blockId !== view.blockId;

  async function answer(yes: boolean) {
    if (busy || locked) return;
    setNote(undefined);
    setAnswering(true);
    const focus = choiceInWords(choice, strategy ? model?.forgePlan?.[strategy.id] : undefined);
    const made = yes && next?.plannedEndDate ? {
      strategy: next,
      block: { weeks: next.plannedBlockWeeks ?? view.weeks ?? 0, until: next.plannedEndDate, ...(next.startDate > today ? { from: next.startDate } : {}), ...(focus ? { focus } : {}), ...(light && view.lightOffered ? { light: view.restart ? { from: view.restart.weekStart, weeks: view.restart.weeks.length, restart: true } : { from: blockEnd.light?.lightWeekStart ?? next.startDate, weeks: 1, restart: false } } : {}) },
    } : undefined;
    const out = yes ? await blockEnd.accept(light, variety.filter((r) => !kept.has(r.to))) : await blockEnd.decline();
    if (!out.done) {
      setNote(out.note);
      setAnswering(false);
    } else if (made) setReady(made);
    else requestClose();
  }

  const line = keepNumbers(barLine({ made: blockEnd.block?.kind === 'made', ...(next && next.startDate > today ? { from: next.startDate } : {}), ...(light && view.lightOffered ? { light: view.restart ? 'restart' as const : 'light' as const } : {}), level: !!blockEnd.level, swaps: variety.filter((r) => !kept.has(r.to)).length, othersGo: (blockEnd.effect?.others.gone.length ?? 0) > 0 }));
  const failed = note ? { alert: note } : {};
  const close = <StageBar main={{ label: text.close, onClick: requestClose, disabled: busy }} {...failed} />;
  const on = <StageBar main={{ label: pages[at + 1] === 'next' ? text.choose : text.on, onClick: () => setAt(at + 1) }} />;

  let shown: { eyebrow: string; title: string; hero: ReactNode; body?: ReactNode; bar: ReactNode };
  if (ready) {
    shown = {
      eyebrow: text.eyebrow, title: text.ready.title, hero: <ReadyHero block={ready.block} />, body: <ReadyFacts block={ready.block} first={firstTrainingOn(ready.strategy, planned, logs)} />,
      bar: <StageBar main={{ label: text.ready.close, onClick: requestClose }} />,
    };
  } else if (last && changed) {
    shown = { eyebrow: text.eyebrow, title: text.next.head, hero: <HeroCard value={{ state: text.next.changedShort }} caption={text.next.changed} />, bar: close };
  } else if (!review || page === 'next') {
    shown = {
      eyebrow: text.next.head, title: text.next.question, hero: <NextHero view={view} blockEnd={blockEnd} />,
      body: <BlockEndNext view={view} blockEnd={blockEnd} options={data.options} advice={advice} review={review} light={light} onLight={setLight} kept={kept} onKept={setKept} onLeave={onClose} />,
      bar: locked ? close : <StageBar main={{ label: busy ? text.busy : text.yes, onClick: () => void answer(true), disabled: busy }} other={{ label: text.no, onClick: () => void answer(false), disabled: busy }} line={line} {...failed} />,
    };
  } else {
    const [focus, reached] = [page === 'focus' && focusPage(review, beginner), page === 'reached' && reachedPage(review.milestones, today)];
    if (focus) shown = { eyebrow: focus.head, title: focus.label, hero: <FocusHero page={focus} />, body: <FocusFacts page={focus} />, bar: on };
    else if (reached) shown = { eyebrow: reached.head, title: reached.title, hero: <ReachedHero page={reached} />, body: <ReachedFacts page={reached} />, bar: on };
    else if (page === 'others') {
      const p = othersPage(review, beginner);
      shown = { eyebrow: p.head, title: p.title, hero: <OthersHero page={p} />, body: <OtherFacts page={p} />, bar: on };
    } else {
      const p = donePage(review);
      shown = { eyebrow: p.eyebrow, title: p.title, hero: <DoneHero page={p} />, body: <DoneFacts page={p} />, bar: on };
    }
  }

  return (
    <Stage
      eyebrow={shown.eyebrow}
      title={shown.title}
      hero={shown.hero}
      bar={shown.bar}
      closing={closing}
      onClose={requestClose}
      {...(at > 0 && !ready ? { onBack: () => setAt(at - 1) } : {})}
      busy={busy}
      {...(!ready && pages.length > 1 ? { step: { at: at + 1, of: pages.length } } : {})}
      screen={ready ? 'ready' : page}
    >
      {shown.body}
    </Stage>
  );
}
