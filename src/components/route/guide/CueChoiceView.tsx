// What you hear at a turn. Every tone can be heard here, as a turn to the left.

import type { CSSProperties } from 'react';
import { CUE_TONES, resolveCueChoice, type CueChoice, type CueKind, type CueMoment } from '../../../engine/route/turns/cueChoice';
import { cueAudio } from '../../../integrations/cueSounds';
import { routeCues } from '../../../integrations/routeCues';
import { guideText } from '../../../text/guide';
import { locale } from '../../../text/language';
import { haptics } from '../../../utils/haptics';
import { Icon } from '../../core/icons';
import { Segmented, Toggle } from '../../core/ui';

async function listen(choice: CueChoice): Promise<void> {
  const phone = routeCues();
  if (!phone || phone === 'missing') return;
  await phone.preview('left', await cueAudio(choice, 'left'), { vibrate: choice.vibrate, language: locale() });
}

function ListenButton({ label, choice }: { label: string; choice: CueChoice }) {
  return (
    <button type="button" aria-label={label} onClick={() => void listen(choice).catch(() => undefined)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
    </button>
  );
}

export function CueChoiceView({ choice, onChange, onBack }: { choice: CueChoice; onChange: (next: CueChoice) => void; onBack: () => void }) {
  const change = (patch: Partial<CueChoice>) => onChange(resolveCueChoice({ ...choice, ...patch }));
  const label: CSSProperties = { color: 'var(--color-ink-dim)' };
  return (
    <div className="flex flex-col gap-4">
      <div className="-ml-3 flex items-center">
        <button type="button" onClick={onBack} aria-label={guideText.back} className="grid h-11 w-11 place-items-center"><Icon name="terug" size={22} /></button>
        <h2 className="font-display text-[26px] leading-8">{guideText.cue}</h2>
      </div>
      <Segmented<CueKind> label={guideText.cue} value={choice.kind} onChange={(kind) => change({ kind })} options={(['tone', 'word', 'silent'] as const).map((value) => ({ value, label: guideText.kinds[value] }))} />
      {choice.kind === 'tone' && (
        <div role="radiogroup" aria-label={guideText.tone} className="grid grid-cols-2 gap-x-4">
          {CUE_TONES.map((tone) => (
            <div key={tone} className="flex items-center gap-1">
              <button
                type="button"
                role="radio"
                aria-checked={tone === choice.tone}
                onClick={() => {
                  haptics.tap();
                  change({ tone });
                }}
                className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2 text-left text-[15px] leading-tight"
              >
                <span className="h-[22px] w-[22px] shrink-0 rounded-full" style={{ border: tone === choice.tone ? '7px solid var(--color-ink)' : '2px solid var(--color-control-border)' }} />
                {guideText.tones[tone]}
              </button>
              <ListenButton label={guideText.listen(guideText.tones[tone])} choice={{ ...choice, tone }} />
            </div>
          ))}
        </div>
      )}
      {choice.kind === 'word' && (
        <div className="flex min-h-[52px] items-center gap-3">
          <p className="min-w-0 flex-1 text-base">“{guideText.cues.left}”</p>
          <ListenButton label={guideText.listenWord} choice={choice} />
        </div>
      )}
      <div className="flex min-h-[52px] items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug">{choice.kind === 'silent' ? guideText.vibrateOnly : guideText.vibrate}</p>
          <p className="text-[13px] leading-snug" style={label}>{guideText.vibrateSub}</p>
        </div>
        {choice.kind === 'silent' ? <ListenButton label={guideText.feel} choice={choice} /> : <Toggle checked={choice.vibrate} label={guideText.vibrate} onChange={(vibrate) => change({ vibrate })} />}
      </div>
      <div>
        <p className="mb-2 text-[13px]" style={label}>{guideText.moment}</p>
        <Segmented<CueMoment> label={guideText.moment} value={choice.moment} onChange={(moment) => change({ moment })} options={(['late', 'normal', 'early'] as const).map((value) => ({ value, label: guideText.moments[value] }))} />
      </div>
    </div>
  );
}
