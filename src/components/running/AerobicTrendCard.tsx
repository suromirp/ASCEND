import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { aerobicTrend, formatPace, tempoPiecesOn, trendHeadline, trendVerdict, zone2Criteria } from '../../engine/running/aerobicTrend';
import { useExcludedLogIds } from '../planning/influence/useExcludedLogIds';
import { todayISO } from '../../utils/dates';
import { Card, Eyebrow, InfoButton } from '../core/ui';
import { goalsText } from '../../text/goals';
import { Zone2WeekChart } from '../goals/standing/Zone2WeekChart';
import { zone2CardCaption, zone2WeekChart } from '../../engine/running/zone2Chart';
import { zone2CardSentence, zone2EmptyLine } from '../../engine/goals/standingPage';
import { Zone2InfoSheet } from './Zone2InfoSheet';

/** The one picture on Je stand: pace at one zone 2 heart rate (aerobicTrend.ts). A dot per week, faster on top,
 * a line only with a statement (zone2WeekChart). */
export function AerobicTrendCard() {
  const { sessionLogs, templates, program, settings } = useAppData();
  // Trainings set to "Niet meetellen voor hartslag" stay out.
  const excluded = useExcludedLogIds();
  const pieces = tempoPiecesOn(settings);
  const today = todayISO();
  const trend = useMemo(() => aerobicTrend(sessionLogs, templates, program, settings.heartRate, today, excluded, { pieces }), [sessionLogs, templates, program, settings.heartRate, today, excluded, pieces]);
  const [info, setInfo] = useState(false);
  // The line today, the first estimate or the last week, with its label.
  const headline = trendHeadline(trend);
  const hasZones = !!(settings.heartRate?.lthr || settings.heartRate?.maxHr);

  // One sentence from the same line as the chart.
  const verdict = trendVerdict(trend);
  const sentence = zone2CardSentence(verdict, trend.statement?.kind === 'eerste-schatting');
  const chart = useMemo(() => zone2WeekChart(trend, today), [trend, today]);
  // What the heading and dots are stands behind the i with the whole verdict; the card says at most one
  // sentence, without repeating the heading.
  const caption = zone2CardCaption(trend);

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-3">
          <Eyebrow>Tempo bij zone 2</Eyebrow>
          <InfoButton onClick={() => setInfo(true)} label="Wat tempo bij zone 2 zegt" />
        </span>
        {headline && (
          <span className="ml-auto flex flex-col items-end">
            <span className="whitespace-nowrap font-sans text-2xl tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatPace(headline.paceSec)}<span className="text-sm"> /km</span></span>
            <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{headline.label}</span>
          </span>
        )}
      </div>
      {/* No subtitle: faster and slower are on the chart, the reference heart rate in the statement and behind the i. */}
      {chart.dots.length > 0 ? (
        <Zone2WeekChart chart={chart} />
      ) : (
        // No room held for a chart: a short card until there is a dot.
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }} data-zone2-empty>
          {zone2EmptyLine(sessionLogs, trend, today) ?? goalsText.zone2Empty.noRuns}
        </p>
      )}
      {sentence && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{sentence}</p>}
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
