import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { aerobicTrend, formatPace, tempoPiecesOn, trendHeadline, trendVerdict, zone2Criteria } from '../../engine/running/aerobicTrend';
import { asksWhereYouRan } from '../../engine/running/runGround';
import { useExcludedLogIds } from '../planning/influence/useExcludedLogIds';
import { formatDayMonthNL, todayISO } from '../../utils/dates';
import { Card, Eyebrow, InfoButton } from '../core/ui';
import { goalsText } from '../../text/goals';
import { zone2RunsText } from '../../text/zone2Runs';
import { GroundQuestion } from './GroundCards';
import { Zone2RunChart } from '../goals/standing/Zone2RunChart';
import { zone2CardCaption, zone2CardSentence, zone2Chart } from '../../engine/running/zone2Chart';
import { zone2EmptyLine } from '../../engine/goals/standingPage';
import { Zone2InfoSheet } from './Zone2InfoSheet';

/** The one picture on Je stand: pace at one zone 2 heart rate (aerobicTrend.ts). A mark per run, faster on top,
 * with road runs apart from hills and trail; number, line and sentence come from road runs only (zone2Chart). */
export function AerobicTrendCard() {
  const { sessionLogs, templates, program, settings } = useAppData();
  // Trainings set to "Niet meetellen voor hartslag" stay out.
  const excluded = useExcludedLogIds();
  const pieces = tempoPiecesOn(settings);
  const today = todayISO();
  const trend = useMemo(() => aerobicTrend(sessionLogs, templates, program, settings.heartRate, today, excluded, { pieces }), [sessionLogs, templates, program, settings.heartRate, today, excluded, pieces]);
  const [info, setInfo] = useState(false);
  const headline = trendHeadline(trend);
  const hasZones = !!(settings.heartRate?.lthr || settings.heartRate?.maxHr);

  const chart = useMemo(() => zone2Chart(trend, today), [trend, today]);
  const sentence = zone2CardSentence(chart, trend.statement);
  // What the heading is stands behind the i with the whole verdict; the card says at most one sentence.
  const verdict = trendVerdict(trend);
  const caption = zone2CardCaption(trend.statement);
  // The run you tap, else the newest one whose surface nobody knows: one tap there puts it with the others.
  const [picked, setPicked] = useState<string | undefined>();
  const unknown = chart.dots.filter((d) => d.ground === 'unknown');
  // A run you answered comes back under a tap on its mark, to change it.
  const pickedLog = sessionLogs.find((l) => l.id === picked && !!l.groundAnswer && chart.dots.some((d) => d.logId === l.id));
  const ask = unknown.find((d) => d.logId === picked) ?? unknown.at(-1);
  const askLog = asksWhereYouRan(settings) ? pickedLog ?? sessionLogs.find((l) => l.id === ask?.logId) : undefined;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-3">
          <Eyebrow>Tempo bij zone 2</Eyebrow>
          <InfoButton onClick={() => setInfo(true)} label="Wat tempo bij zone 2 zegt" />
        </span>
        {headline !== undefined && (
          <span className="ml-auto flex flex-col items-end">
            <span className="whitespace-nowrap font-sans text-2xl tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatPace(headline)}<span className="text-sm"> /km</span></span>
            <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{zone2RunsText.onRoad}</span>
          </span>
        )}
      </div>
      {/* No subtitle: the paces are on the chart, the reference heart rate in the statement and behind the i. */}
      {chart.dots.length > 0 ? (
        <Zone2RunChart chart={chart} onPick={setPicked} />
      ) : (
        // No room held for a chart: a short card until there is a dot.
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }} data-zone2-empty>
          {zone2EmptyLine(sessionLogs, trend, today) ?? goalsText.zone2Empty.noRuns}
        </p>
      )}
      {sentence && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{sentence}</p>}
      {askLog && <GroundQuestion key={askLog.id} log={askLog} title={zone2RunsText.ground.askOn(formatDayMonthNL(askLog.completedDate))} />}
      {/* What counts stands behind the i, not on the card. */}
      {info && (
        <Zone2InfoSheet
          trend={trend}
          pieces={pieces}
          zones={hasZones}
          today={today}
          notes={[...(caption ? [caption] : []), ...(verdict ? [verdict] : [])]}
          criteria={zone2Criteria(trend, pieces, hasZones).join(' ')}
          onClose={() => setInfo(false)}
        />
      )}
    </Card>
  );
}
