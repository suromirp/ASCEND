// What you hear at a turn. Every tone can be heard here, as a turn to the left.

import { useState, type CSSProperties } from 'react';
import { CUE_TONES, resolveCueChoice, type CueChoice, type CueKind, type CueMoment } from '../../../engine/route/turns/cueChoice';
import { guideText } from '../../../text/guide';
import { haptics } from '../../../utils/haptics';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { Segmented, Toggle } from '../../core/ui';
import { ViewHead } from './GuideParts';
import { EXAMPLE_M, playCue } from './playCue';

function ListenButton({ label, choice, onNote }: { label: string; choice: CueChoice; onNote: (note: string | undefined) => void }) {
  return (
    <button type="button" aria-label={label} onClick={() => void playCue(choice, 'left').then(onNote)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
    </button>
  );
}

export function CueChoiceView({ choice, metres, onChange, onLegend, onBack }: { choice: CueChoice; /** The installed app says the metres too. */ metres: boolean; onChange: (next: CueChoice) => void; onLegend: () => void; onBack: () => void }) {
  const [note, setNote] = useState<string>();
  const change = (patch: Partial<CueChoice>) => onChange(resolveCueChoice({ ...choice, ...patch }));
  const label: CSSProperties = { color: 'var(--color-ink-dim)' };
  return (
    <div className="flex flex-col gap-4">
      <ViewHead title={guideText.cue} onBack={onBack} />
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
              <ListenButton label={guideText.listen(guideText.tones[tone])} choice={{ ...choice, tone }} onNote={setNote} />
            </div>
          ))}
        </div>
      )}
      {choice.kind === 'word' && (
        <div className="flex min-h-[52px] items-center gap-3">
          <p className="min-w-0 flex-1 text-base">“{metres ? guideText.spoken.left.replace('{m}', String(EXAMPLE_M)) : guideText.cues.left}”</p>
          <ListenButton label={guideText.listenWord} choice={choice} onNote={setNote} />
        </div>
      )}
      {note && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{note}</p>}
      <SheetRows><SheetRow title={guideText.legend} onClick={onLegend} /></SheetRows>
      <div className="flex min-h-[52px] items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug">{choice.kind === 'silent' ? guideText.vibrateOnly : guideText.vibrate}</p>
          <p className="text-[13px] leading-snug" style={label}>{guideText.vibrateSub}</p>
        </div>
        {choice.kind === 'silent' ? <ListenButton label={guideText.feel} choice={choice} onNote={setNote} /> : <Toggle checked={choice.vibrate} label={guideText.vibrate} onChange={(vibrate) => change({ vibrate })} />}
      </div>
      <div>
        <p className="mb-2 text-[13px]" style={label}>{guideText.moment}</p>
        <Segmented<CueMoment> label={guideText.moment} value={choice.moment} onChange={(moment) => change({ moment })} options={(['late', 'normal', 'early'] as const).map((value) => ({ value, label: guideText.moments[value] }))} />
      </div>
    </div>
  );
}
