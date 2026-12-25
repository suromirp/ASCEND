// What to wear, in at most four short lines under the weather line. Nothing for strength, rest,
// a day without a forecast or with the clothing advice switched off.

import { useState } from 'react';
import type { SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { resolveEffectiveFullDuration } from '../../engine/planning/substitutions';
import { clothingForTraining, clothingLinesWithWind } from '../../engine/weather/clothing';
import { adjustFor } from '../../engine/weather/clothingFeedback';
import { showClothingAdvice, showWeatherLine } from '../../engine/settings/overviewSettings';
import { templateSport } from '../../engine/history/sports';
import { useSheetClose } from '../../utils/useSheetClose';
import { SettingsLinkRow } from '../settings/SettingsLink';
import { Portal } from '../core/Portal';
import { Card, Eyebrow, SheetGrip } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { weatherText } from '../../text/weather';

// `compact`: the mission card shows only the first line, so the button "Gedaan" stays in view;
// the rest opens in a sheet.
export function ClothingAdvice({ template, date, minutes, className = '', compact = false }: { template: SessionTemplate; date: string; minutes?: number; className?: string; compact?: boolean }) {
  const { weather, sessionLogs, program, settings } = useAppData();
  const [open, setOpen] = useState(false);
  if (!showClothingAdvice(settings.overviews) || !weather.forecast) return null;
  const advice = clothingForTraining({
    forecast: weather.forecast,
    template,
    logs: sessionLogs,
    date,
    durationMinutes: minutes ?? resolveEffectiveFullDuration(template, date, program),
    adjustC: adjustFor(settings.clothingAdjust, templateSport(template)),
    now: new Date(),
  });
  if (!advice) return null;
  // With the weather line off, the first line names the wind.
  const own = clothingLinesWithWind(advice, showWeatherLine(settings.overviews));
  const lines = advice.packLine ? [...own, advice.packLine] : own;
  if (compact && lines.length > 1) {
    return (
      <div className={`flex flex-col text-[13px] leading-snug ${className}`} style={{ color: 'var(--color-ink-dim)' }} aria-label={weatherText.card.clothing}>
        <p>{lines[0]}</p>
        <TextButton tone="dim" onClick={() => setOpen(true)} className="self-start text-left" icon="verder">
          {weatherText.card.moreClothing}
        </TextButton>
        {open && <ClothingSheet lines={lines} onClose={() => setOpen(false)} />}
      </div>
    );
  }
  return (
    <div className={`flex flex-col gap-0.5 text-[13px] leading-snug ${className}`} style={{ color: 'var(--color-ink-dim)' }} aria-label={weatherText.card.clothing}>
      {lines.map((line) => <p key={line}>{line}</p>)}
    </div>
  );
}

function ClothingSheet({ lines, onClose }: { lines: string[]; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={weatherText.card.clothing}>
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-8">
            <Eyebrow>{weatherText.card.wear}</Eyebrow>
            <div className="mt-3 flex flex-col gap-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
              {lines.map((line) => <p key={line}>{line}</p>)}
            </div>
            <SettingsLinkRow page="laat-zien" row="kledingadvies" />
            <button onClick={requestClose} className="mt-2 min-h-[44px] w-full text-center text-sm" style={{ color: 'var(--color-ink-dim)' }}>{weatherText.card.close}</button>
          </Card>
        </div>
      </div>
    </Portal>
  );
}
