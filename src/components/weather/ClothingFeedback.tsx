// One tap after an outdoor training on how the clothes were, never a required step. Every answer
// but "Goed" moves the bonus for that sport. Only for one outdoor log with the clothing advice
// on.

import { useState, type CSSProperties } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { applyClothingFeedback, CLOTHING_FEEL_LABEL, feedbackSentence, type ClothingFeel } from '../../engine/weather/clothingFeedback';
import { showClothingAdvice } from '../../engine/settings/overviewSettings';
import { isIndoorLog, logSport } from '../../engine/history/sports';
import { isHeatSession } from '../../engine/weather/clothing';
import { weatherText } from '../../text/weather';

const FEELS: ClothingFeel[] = ['too_warm', 'good', 'too_cold'];

export function ClothingFeedback({ logId }: { logId: string | undefined }) {
  const { sessionLogs, templates, settings, updateSettings } = useAppData();
  const [given, setGiven] = useState<string | undefined>();
  const log = logId ? sessionLogs.find((l) => l.id === logId) : undefined;
  if (!log || !showClothingAdvice(settings.overviews)) return null;
  if (log.type === 'strength' || log.type === 'recovery' || isIndoorLog(log)) return null;
  // A heat session is dressed for the heat on purpose, so no question.
  const template = templates.find((t) => t.id === log.templateId);
  if (template && isHeatSession(template)) return null;
  const sport = logSport(log);
  if (!sport) return null;

  const tap = (feel: ClothingFeel) => {
    if (given) return;
    setGiven(feedbackSentence(settings.clothingAdjust, sport, feel));
    if (feel !== 'good') void updateSettings({ clothingAdjust: applyClothingFeedback(settings.clothingAdjust, sport, feel) });
  };

  return (
    <div className="completion-rise mt-5 text-center" style={{ '--d': '700ms' } as CSSProperties}>
      {given ? (
        <p className="text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>{given}</p>
      ) : (
        <>
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{weatherText.feelQuestion}</p>
          <div className="mt-1 flex justify-center gap-2">
            {FEELS.map((feel) => (
              <button
                key={feel}
                onClick={() => tap(feel)}
                className="min-h-[44px] min-w-[88px] rounded-xl border px-4 text-xs font-medium transition-all active:scale-[0.97] active:opacity-70"
                style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
              >
                {CLOTHING_FEEL_LABEL[feel]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
