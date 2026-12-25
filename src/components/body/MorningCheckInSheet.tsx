import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { MAX_MORNING_CHECK_INS, type EnergyFeeling, type LegFeeling, type MorningCheckIn } from '../../models/checkIn';
import { recentPainSpot } from '../../engine/body/wellbeing';
import { describeMorningPreview, previewLegCard, previewMorningAdvice } from '../../engine/today/adviceEngine';
import { resolveLegEase } from '../../engine/settings/legEaseSettings';
import { ENERGY, LEGS, SLEEP, SOURCE_TEXT, type SuggestionSource } from '../../engine/body/morningCard';
import { todayISO } from '../../utils/dates';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { SettingsLinkRow } from '../settings/SettingsLink';
import { NotFitLink } from './IllnessCard';
import { WellnessLines } from './WellnessLines';
import { ShortNightAsk } from './ShortNightAsk';
import { TextButton } from '../core/TextButton';
import { quietJudgeable } from '../../engine/body/shortNight';
import { useMorningPrefill } from './useMorningPrefill';
import { PrimaryButton } from '../core/ui';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';

// Every answer is compared with a normal morning. What ASCEND already knows is filled in with its source, so that
// Opslaan can be the only tap.


// Four choices, each at least 44 px high. `from` is where a prefilled value comes from.
function ChoiceRow<K extends string>({ label, from, options, value, set }: { label: string; from?: SuggestionSource; options: [K, string][]; value: K | undefined; set: (v: K) => void }) {
  return (
    <div>
      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        {label}
        {from && <span> · {SOURCE_TEXT[from]}</span>}
      </p>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        {options.map(([k, text], i) => {
          const on = value === k;
          const tone = i >= 2 ? 'var(--color-warning)' : 'var(--color-action)';
          return (
            <button key={k} onClick={() => set(k)} aria-pressed={on} className="min-h-[44px] rounded-lg border px-1 text-xs leading-tight" style={{ borderColor: on ? tone : 'var(--color-card-border)', color: on ? tone : 'var(--color-ink)', background: on ? 'color-mix(in srgb, currentColor 8%, transparent)' : 'transparent' }}>
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * `painOnly`: the morning check is off, but there is a recent pain spot. Then only that question is asked. `onSaved`
 * tells the morning card that the answer came through the sheet, so that it stays with Wijzigen and Ongedaan maken.
 */
export function MorningCheckInSheet({ painOnly = false, initialLegs, initialEnergy, onClose, onSaved }: { painOnly?: boolean; initialLegs?: LegFeeling; initialEnergy?: EnergyFeeling; onClose: () => void; onSaved?: (entry: MorningCheckIn) => void }) {
  const { settings, updateSettings, sessionLogs, plannedSessions, templates, program, goalEngineConfig, answeredAdviceIds, injuryNotes } = useAppData();
  const today = todayISO();
  const existing = settings.morningCheckIns?.find((c) => c.date === today);
  const spot = recentPainSpot(today, sessionLogs, settings.morningCheckIns);
  const [draft, setDraft] = useState<MorningCheckIn>(() => existing ? { ...existing, sleep: existing.sleepSuggested ? undefined : existing.sleep } : { date: today, legs: initialLegs, energy: initialEnergy, spot: spot ? { area: spot.area, score: spot.lastScore } : undefined });
  const { prefill, afterEffort, reading } = useMorningPrefill(today);
  const wellness = painOnly ? undefined : reading;
  // The quiet way: a measured night the app does not ask about can still be reported as badly measured.
  const [askQuiet, setAskQuiet] = useState(false);
  const quietNight = quietJudgeable(wellness);

  // Your own choice goes first, otherwise the suggestion: the watch numbers can still arrive after opening. A morning
  // that already exists gets no suggestion added.
  const suggest = !existing && !painOnly;
  const legs = draft.legs ?? (suggest ? prefill.legs?.value : undefined);
  const energy = draft.energy ?? (suggest ? prefill.energy?.value : undefined);
  // A sleep answer that came from the suggestion follows your judgment of the night, so it is read from the stored
  // morning and not fixed in the draft.
  const sleep = draft.sleep ?? (existing?.sleepSuggested ? existing.sleep : suggest ? prefill.sleep?.value : undefined);
  const upper = draft.soreWhere === 'upper' && (legs === 'spierpijn' || legs === 'flink');
  const legsFrom = suggest && !draft.legs ? prefill.legs?.from : undefined;
  const energyFrom = suggest && !draft.energy ? prefill.energy?.from : undefined;
  const sleepFrom = suggest && !draft.sleep ? prefill.sleep?.from : undefined;
  // A sleep answer from the suggestion stays a suggestion until you choose yourself.
  const sleepSuggested = !draft.sleep && !!sleep ? true : draft.sleepSuggested;
  // Whether the suggestion for the legs was confirmed or chosen by hand (legIndexLearning.ts). An existing morning
  // keeps what it had, unless the legs changed.
  const legsOrigin: MorningCheckIn['legsFrom'] = !legs ? undefined
    : existing ? (legs === existing.legs ? existing.legsFrom : 'zelf')
    : prefill.legs && legs === prefill.legs.value ? 'voorstel' : 'zelf';

  function save(entry: MorningCheckIn) {
    onSaved?.(entry);
    const others = (settings.morningCheckIns ?? []).filter((c) => c.date !== today);
    void updateSettings({ morningCheckIns: [...others, entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_MORNING_CHECK_INS) });
    onClose();
  }

  // The same advice Vandaag gives after saving, on the real planning.
  const preview = () => {
    const entry: MorningCheckIn = { ...draft, legs, energy, sleep, soreWhere: upper ? 'upper' : undefined, date: today, allNormal: undefined };
    const inputs = {
      logs: sessionLogs, plannedSessions, templates, injuries: injuryNotes, program,
      dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
      sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
      respondedIds: answeredAdviceIds, asOf: today, legEase: resolveLegEase({ legEase: settings.legEase }),
      checkIns: [...(settings.morningCheckIns ?? []).filter((c) => c.date !== today), entry],
    };
    return describeMorningPreview(previewMorningAdvice(inputs).filter((a) => !answeredAdviceIds.has(a.id)), previewLegCard(inputs));
  };

  const complete = painOnly ? draft.spot !== undefined : !!(legs && sleep && (energy || wellness));
  return (
    <TodaySheet eyebrow="Vanochtend" title={painOnly && spot ? `Hoe is je ${spot.area.toLowerCase()} vanochtend?` : 'Hoe voel je je vanochtend?'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {!painOnly && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Vergeleken met een gewone ochtend.</p>}
        {!painOnly && <button onClick={() => save({ date: today, allNormal: true })} className="min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-semibold" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>
          Gaat goed
        </button>}
        {wellness && <WellnessLines reading={wellness} />}
        {wellness && (wellness.night || (askQuiet && quietNight)) && <ShortNightAsk reading={wellness} today={today} quiet onCancel={() => setAskQuiet(false)} />}
        {wellness && quietNight && !askQuiet && (
          <TextButton tone="dim" size="xs" className="self-start" onClick={() => setAskQuiet(true)}>Slaap niet goed gemeten</TextButton>
        )}
        {!painOnly && afterEffort && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{afterEffort.line}</p>}
        {!painOnly && <ChoiceRow label="Benen" from={legsFrom} options={LEGS} value={legs} set={(v) => setDraft({ ...draft, legs: v, soreWhere: v === 'spierpijn' || v === 'flink' ? draft.soreWhere : undefined })} />}
        {!painOnly && (legs === 'spierpijn' || legs === 'flink') && (
          <button onClick={() => setDraft({ ...draft, soreWhere: upper ? undefined : 'upper' })} aria-pressed={upper} className="-mt-1 min-h-[44px] self-start rounded-full border px-3.5 text-xs" style={{ borderColor: upper ? 'var(--color-action)' : 'var(--color-control-border)', color: upper ? 'var(--color-action)' : 'var(--color-ink-dim)', background: upper ? 'color-mix(in srgb, currentColor 8%, transparent)' : 'transparent' }}>
            Alleen bovenlichaam
          </button>
        )}
        {!painOnly && <ChoiceRow label={wellness ? 'Energie (mag leeg blijven)' : 'Energie'} from={energyFrom} options={ENERGY} value={energy} set={(v) => setDraft({ ...draft, energy: v })} />}
        {!painOnly && <ChoiceRow label="Slaap" from={sleepFrom} options={SLEEP} value={sleep} set={(v) => setDraft({ ...draft, sleep: v, sleepSuggested: undefined })} />}
        {spot && (
          <div>
            <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Hoe is je {spot.area.toLowerCase()} vanochtend? 0 is niets. Na de training was het {spot.lastScore}.</p>
            <div className="mt-1.5 grid grid-cols-6 gap-1.5">
              {Array.from({ length: 11 }, (_, n) => n).map((n) => {
                const on = draft.spot?.score === n;
                return (
                  <button key={n} onClick={() => setDraft({ ...draft, spot: { area: spot.area, score: n } })} aria-pressed={on} className="min-h-[44px] rounded-md border text-xs tabular-nums" style={{ borderColor: on ? 'var(--color-warning)' : 'var(--color-card-border)', background: on ? 'var(--color-warning)' : 'transparent', color: on ? 'var(--color-bg)' : 'var(--color-ink-dim)' }}>
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {!painOnly && (
          <p className="text-xs leading-snug" role="status" style={{ color: complete ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
            {!legs ? 'Kies eerst hoe je benen voelen.' : !sleep ? 'Kies nog hoe je sliep.' : !complete ? 'Kies nog je energie.' : preview()}
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          {painOnly ? <span /> : <NotFitLink />}
          <PrimaryButton fullWidth={false} disabled={!complete} onClick={() => save(painOnly ? { date: today, spot: draft.spot } : { ...draft, legs, legsFrom: legsOrigin, energy, sleep, soreWhere: upper ? 'upper' : undefined, sleepSuggested: sleepSuggested || undefined, date: today, allNormal: undefined })}>
            Opslaan
          </PrimaryButton>
        </div>
        {existing && !painOnly && (
          <button
            onClick={() => { void updateSettings({ morningCheckIns: (settings.morningCheckIns ?? []).filter((c) => c.date !== today) }); onClose(); }}
            className="min-h-[44px] rounded-xl border px-3.5 text-sm font-medium"
            style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
          >
            Antwoord van vanochtend wissen
          </button>
        )}
        <SettingsLinkRow page="laat-zien" row="ochtendcheck" />
      </div>
    </TodaySheet>
  );
}
