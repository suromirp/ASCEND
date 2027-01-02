import { climbLeft, type Terrain } from '../../../engine/route/turns/terrain';
import type { CueChoice } from '../../../engine/route/turns/cueChoice';
import type { RoutePoint } from '../../../models/route';
import type { TurnStep } from '../../../state/routeTurns';
import { guideText } from '../../../text/guide';
import { formatNumberNL } from '../../../utils/number';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { TextLink } from '../../core/TextButton';
import { PrimaryButton, StatusPill, Toggle } from '../../core/ui';
import { Fact, FactToCome, GroundLegend } from './GuideParts';
import { GroundBand, TerrainGraph } from './TerrainGraph';
import { TurnsLoading } from './TurnsLoading';
import type { GuideStage } from './useGuidedRun';

// With less height than this the graph is mostly air.
const FLAT_M = 15;

export type GuidePanel = 'cue' | 'legend' | 'runs';

export function GuideStart({ free = false, points, along, terrain, turns, around, newWay, stage, step, problem, choice, earbuds, saver, onSaver, canTest, heart, test, onTest, onStart, onRetry, onOpen }: {
  /** Without a route there is nothing to show of it. */
  free?: boolean;
  points: readonly RoutePoint[];
  along: readonly number[];
  terrain: Terrain;
  turns: number;
  /** So often the route goes back the way it came. */
  around: number;
  /** Off the route a new one is asked, and your place goes out for that. */
  newWay: boolean;
  stage: GuideStage;
  step: TurnStep;
  problem: string | undefined;
  choice: CueChoice;
  earbuds: boolean;
  /** The phone saves power. */
  saver: boolean;
  onSaver: () => void;
  /** Undefined until the phone has answered; false in an app from before the test mode. */
  canTest: boolean | undefined;
  /** The test mode keeps the heart rate of a chest strap too. */
  heart: boolean;
  test: boolean;
  onTest: (on: boolean) => void;
  onStart: () => void;
  onRetry: () => void;
  onOpen: (panel: GuidePanel) => void;
}) {
  const climb = free ? undefined : climbLeft(points, along, 0);
  const dim = { color: 'var(--color-ink-dim)' };
  const kind = choice.kind === 'tone' ? guideText.tones[choice.tone] : guideText.kinds[choice.kind];
  const flat = terrain.highM - terrain.lowM < FLAT_M;
  const line = problem ?? (stage === 'reading' ? (step === 'again' ? guideText.waitingTurns : undefined) : !free && !earbuds && choice.kind !== 'silent' ? guideText.noEarbuds : undefined);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="font-display text-[26px] leading-8">{free ? guideText.free.open : guideText.title}</h2>
          <StatusPill>{guideText.trial}</StatusPill>
        </div>
        {!free && <p className="mt-1 text-sm leading-snug" style={dim}>{guideText.trialHow}</p>}
      </div>
      {!free && <div className="flex gap-6">
        <Fact label={guideText.distance} value={formatNumberNL(terrain.totalM / 1000, 1)} unit="km" />
        {climb !== undefined && climb > 0 && <Fact label={guideText.climb} value={climb} unit="m" />}
        {stage === 'reading' ? <FactToCome label={guideText.turns} /> : stage !== 'unread' && <Fact label={guideText.turns} value={turns} />}
      </div>}
      {around > 0 && <p className="-mt-2 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{guideText.turnsBack(around)}</p>}
      {!free && <div>
        <TerrainGraph terrain={terrain} height={flat ? 24 : 58}>
          <div className="mb-2 mt-1.5"><GroundBand terrain={terrain} height={8} /></div>
        </TerrainGraph>
        <GroundLegend terrain={terrain} />
      </div>}
      <SheetRows>
        <SheetRow title={guideText.cue} sub={guideText.silence} value={guideText.cueSummary(kind, choice.vibrate && choice.kind !== 'silent')} onClick={() => onOpen('cue')} />
        <SheetRow title={guideText.legend} onClick={() => onOpen('legend')} />
      </SheetRows>
      {canTest !== undefined && (
        <SheetRows>
          <div className="flex min-h-[68px] items-center gap-3 px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-snug">{guideText.testMode}</p>
              <p className="mt-0.5 text-[13px] leading-snug" style={dim}>{!canTest ? guideText.testModeNew : test ? (heart ? guideText.testPrivacyHeart : guideText.testPrivacy) : guideText.testModeSub}</p>
              {!canTest && __RELEASES_URL__ && <TextLink href={__RELEASES_URL__}>{guideText.getApp}</TextLink>}
            </div>
            {canTest && <Toggle checked={test} label={guideText.testMode} onChange={onTest} />}
          </div>
          {canTest && <SheetRow title={guideText.testRuns} onClick={() => onOpen('runs')} />}
        </SheetRows>
      )}
      {(free || newWay || !(canTest && test)) && <p className="text-[13px] leading-snug" style={dim}>{free ? guideText.free.privacy : newWay ? guideText.privacyNewWay : guideText.privacy}</p>}
      {/* Start stays in sight, however long the rest is on a short phone. */}
      <div className="sticky -mx-5 flex flex-col gap-3 px-5 pt-3" style={{ background: 'var(--color-bg)', bottom: 'calc(-1 * max(var(--edge-bottom), 16px))', marginBottom: 'calc(-1 * max(var(--edge-bottom), 16px))', paddingBottom: 'max(var(--edge-bottom), 16px)' }}>
        {saver && !problem && (
          <div className="flex items-center gap-3">
            <p role="status" className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{guideText.saverBefore}</p>
            <button type="button" onClick={onSaver} className="h-11 shrink-0 rounded-full border-[1.5px] px-5 text-[15px] font-semibold" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>{guideText.saverOff}</button>
          </div>
        )}
        {line && <p role="status" className="text-sm leading-snug" style={{ color: problem || stage === 'ready' ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{line}</p>}
        {stage === 'reading' ? <TurnsLoading step={step} /> : <PrimaryButton onClick={stage === 'unread' ? onRetry : onStart} disabled={stage === 'starting'}>{stage === 'unread' ? guideText.again : guideText.start}</PrimaryButton>}
      </div>
    </div>
  );
}
