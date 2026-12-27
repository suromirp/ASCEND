import { useEffect, useRef, useState } from 'react';
import { TAKEN_LINE, weekFixId, type WeekNotice as WeekNoticeData } from '../../engine/week/weekFixProposal';
import { noticeCard, noticeHeadline } from '../../engine/week/weekConcerns';
import { answeredAfterHard } from '../../engine/today/adviceLoad';
import { useAppData } from '../../state/AppDataContext';
import { ProposalSheet } from '../planning/ProposalSheet';
import { useSportRestSeenInWeek } from '../history/sports/useSportRest';
import { Sheet } from '../settings/Sheet';
import { TextButton } from '../core/TextButton';
import { Card, Eyebrow, PrimaryButton } from '../core/ui';

// The one box above the days, shown only with a reason. The amber sits in the dot and never in the eyebrow. After
// Liever niet the week stays as it is and the notice stays too, quieter, with "Toch een voorstel". Without a button the
// card promises nothing.
const SHOWN = 3;

// Working out the proposal takes a few hundred milliseconds, so it happens only on request and drawing the week never
// waits for it.
type Outcome = 'idle' | 'busy' | 'ready' | 'failed';

export function WeekNotice({ notice, weekStart }: { notice: WeekNoticeData; weekStart: string }) {
  const { answeredAdviceIds, settings, weekFixesFor, plannedSessions, sessionLogs } = useAppData();
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [work, setWork] = useState<{ for: WeekNoticeData; outcome: Outcome; full?: WeekNoticeData }>({ for: notice, outcome: 'idle' });
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // With another week or a changed planning, the proposal that was worked out no longer applies.
  const current = work.for === notice ? work : { for: notice, outcome: 'idle' as Outcome };
  const full = current.outcome === 'ready' ? current.full : undefined;
  const { concerns, covered } = full ?? notice;
  const fixes = full?.fixes ?? {};
  // A proposal after a heavy sport that you see here stays until you choose.
  useSportRestSeenInWeek(concerns, covered);
  if (concerns.length === 0) return null;

  const withFix = concerns.map((c) => fixes[c.key]).filter((a): a is NonNullable<typeof a> => !!a);
  // The id alone says whether you answered Liever niet, so this works before the proposal is worked out.
  const idOf = (c: (typeof concerns)[number]) => fixes[c.key]?.id ?? weekFixId(c, plannedSessions);
  // An answer on Vandaag about the same two trainings counts here too.
  const answered = (c: (typeof concerns)[number]) => answeredAdviceIds.has(idOf(c))
    || (!c.plain && c.rule === 'LEG-SPACING' && answeredAfterHard(c.finding.sessionIds, sessionLogs, answeredAdviceIds));
  // A point without a proposal here, such as the full week, gets no button and does not count as open.
  const card = noticeCard({
    concerns, covered, proposalsOn: settings.weekFixProposal !== false,
    answered,
    hasFix: current.outcome === 'ready' ? (c) => !!fixes[c.key] : undefined,
  });
  const shown = concerns.slice(0, SHOWN);
  const rest = concerns.length - shown.length;
  const sheetAdvice = withFix.find((a) => a.id === proposalId);

  const firstOpen = (n: WeekNoticeData) => {
    const list = n.concerns.flatMap((c) => { const fix = n.fixes[c.key]; return fix ? [{ c, fix }] : []; });
    return (list.find((x) => !answeredAdviceIds.has(x.fix.id) && !answered(x.c)) ?? list[0])?.fix;
  };
  const ask = () => {
    if (full) {
      const pick = firstOpen(full);
      if (pick) setProposalId(pick.id);
      return;
    }
    setWork({ for: notice, outcome: 'busy' });
    setTimeout(() => {
      if (!mounted.current) return;
      try {
        const result = weekFixesFor(weekStart);
        setWork({ for: notice, outcome: 'ready', full: result });
        const pick = firstOpen(result);
        if (pick) setProposalId(pick.id);
      } catch (err) {
        console.error('Het weekvoorstel kon niet worden berekend:', err);
        setWork({ for: notice, outcome: 'failed' });
      }
    // The wait lets "Even rekenen…" be drawn first, because the calculation blocks the page.
    }, 50);
  };
  const busy = current.outcome === 'busy';

  return (
    <Card className="flex flex-col gap-3" data-week-notice>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />
        <Eyebrow as="span">Let op</Eyebrow>
      </span>
      {concerns.length === 1 ? (
        <div className="flex flex-col gap-1">
          <p className="text-base font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{concerns[0].headline}</p>
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{concerns[0].fact}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-base font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{noticeHeadline(concerns)}</p>
          {shown.map((c) => (
            <p key={c.key} className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              <span style={{ color: 'var(--color-ink)' }}>{c.headline}</span> {c.fact}
            </p>
          ))}
          {rest > 0 && <TextButton onClick={() => setAllOpen(true)}>en nog {rest}</TextButton>}
        </div>
      )}
      {card.openLine && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{card.openLine}</p>}
      {card.button === 'primary' && <PrimaryButton onClick={ask} disabled={busy}>{busy ? 'Even rekenen…' : 'Bekijk voorstel'}</PrimaryButton>}
      {card.button === 'again' && <TextButton onClick={ask} disabled={busy}>{busy ? 'Even rekenen…' : 'Toch een voorstel'}</TextButton>}
      {card.button === 'kept' && <TextButton onClick={ask} disabled={busy}>{busy ? 'Even rekenen…' : 'Bekijk voorstel'}</TextButton>}
      {current.outcome === 'failed' && (
        <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Het voorstel lukte nu niet. Probeer het straks nog eens.</p>
      )}
      {covered.length > 0 && (
        <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{TAKEN_LINE}</p>
      )}
      {card.noFix && (
        <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Deze week is er geen dag die beter past.</p>
      )}

      {sheetAdvice && <ProposalSheet advice={sheetAdvice} onClose={() => setProposalId(null)} />}
      {allOpen && (
        <Sheet eyebrow="Week" title="Wat niet klopt" line={noticeHeadline(concerns)} onClose={() => setAllOpen(false)}>
          <div className="flex flex-col gap-3 px-1 pb-2">
            {concerns.map((c) => (
              <div key={c.key}>
                <p className="text-base font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{c.headline}</p>
                <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{c.fact}</p>
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </Card>
  );
}
