import { useNavigate } from 'react-router-dom';
import { Eyebrow } from '../components/core/ui';
import { SkyBand } from '../components/core/SkyBand';
import { ListTile } from '../components/core/stage/tiles';
import { GoRow } from '../components/core/stage/rows';
import { AnswerCard, AnswerRows } from '../components/goals/standing/AnswerCard';
import { useGoalStanding } from '../components/goals/standing/useGoalStanding';
import { useStandingData } from '../components/goals/standing/useStandingData';
import { weekPositionLabel } from '../engine/week/weekLabel';
import { waveHeader } from '../engine/planning/programLayout';
import { resolveProgramWeek } from '../utils/dates';
import { standingText } from '../text/standing';

// "Je stand" answers one question: are you going to make it? One answer with one picture or one next step, at most
// three rows, and every other number behind "Al je cijfers". Reads only; a step opens a proposal with Akkoord.
// Decision: ascend-admin/docs/decisions/2026-12-28-stand-one-answer.md.

export function StandingPage() {
  const navigate = useNavigate();
  const d = useStandingData();
  const standing = useGoalStanding(d);
  const position = d.program ? resolveProgramWeek(d.program, d.today) : null;
  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-6">
      <SkyBand>
        <div>
          {position && <Eyebrow>{waveHeader(position) ?? weekPositionLabel(position)}</Eyebrow>}
          <h1 className="font-display text-[28px] leading-[34px]" style={{ color: 'var(--color-ink)' }}>{standingText.title}</h1>
        </div>
        <AnswerCard standing={standing} />
      </SkyBand>
      <AnswerRows rows={standing.rows} label={standingText.title} />
      <ListTile><GoRow title={standingText.more} sub={standingText.moreNote} onClick={() => navigate('/stand/alles', { state: { from: 'stand' } })} /></ListTile>
    </div>
  );
}
