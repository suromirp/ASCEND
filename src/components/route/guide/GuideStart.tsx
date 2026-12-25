import { climbLeft, type Terrain } from '../../../engine/route/turns/terrain';
import type { CueChoice } from '../../../engine/route/turns/cueChoice';
import type { RoutePoint } from '../../../models/route';
import { guideText } from '../../../text/guide';
import { formatNumberNL } from '../../../utils/number';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { PrimaryButton, StatusPill } from '../../core/ui';
import { Fact, GroundLegend } from './GuideParts';
import { GroundBand, TerrainGraph } from './TerrainGraph';
import type { GuideStage } from './useGuidedRun';

export function GuideStart({ points, along, terrain, turns, stage, busy, problem, choice, earbuds, onStart, onRetry, onChoice }: {
  points: readonly RoutePoint[];
  along: readonly number[];
  terrain: Terrain;
  turns: number;
  stage: GuideStage;
  /** The route planner refused, and is asked again by itself. */
  busy: boolean;
  problem: string | undefined;
  choice: CueChoice;
  earbuds: boolean;
  onStart: () => void;
  onRetry: () => void;
  onChoice: () => void;
}) {
  const climb = climbLeft(points, along, 0);
  const dim = { color: 'var(--color-ink-dim)' };
  const kind = choice.kind === 'tone' ? guideText.tones[choice.tone] : guideText.kinds[choice.kind];
  const read = stage !== 'reading' && stage !== 'unread';
  const line = problem ?? (stage === 'reading' ? (busy ? guideText.waitingTurns : guideText.reading) : !earbuds && choice.kind !== 'silent' ? guideText.noEarbuds : undefined);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="font-display text-[26px] leading-8">{guideText.title}</h2>
          <StatusPill>{guideText.trial}</StatusPill>
        </div>
        <p className="mt-1 text-sm leading-snug" style={dim}>{guideText.trialHow}</p>
      </div>
      <div className="flex gap-6">
        <Fact label={guideText.distance} value={formatNumberNL(terrain.totalM / 1000, 1)} unit="km" />
        {climb !== undefined && climb > 0 && <Fact label={guideText.climb} value={climb} unit="m" />}
        {read && <Fact label={guideText.turns} value={turns} />}
      </div>
      <div>
        <TerrainGraph terrain={terrain} height={58} />
        <div className="mb-2 mt-1.5"><GroundBand terrain={terrain} height={8} /></div>
        <GroundLegend terrain={terrain} />
      </div>
      <SheetRows>
        <SheetRow title={guideText.cue} sub={guideText.silence} value={guideText.cueSummary(kind, choice.vibrate && choice.kind !== 'silent')} onClick={onChoice} />
      </SheetRows>
      {line && <p role="status" className="text-sm leading-snug" style={{ color: problem || stage === 'ready' ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{line}</p>}
      <PrimaryButton onClick={stage === 'unread' ? onRetry : onStart} disabled={stage === 'reading' || stage === 'starting'}>{stage === 'unread' ? guideText.again : guideText.start}</PrimaryButton>
      <p className="text-[13px] leading-snug" style={dim}>{guideText.privacy}</p>
    </div>
  );
}
