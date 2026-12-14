// ASCEND: stap 5, het overzicht en Akkoord. Het voorstel, de week eronder en wat het voor je planning betekent;
// Liever niet en Akkoord staan vast onderin. Er is tot Akkoord niets geschreven (E3.5). Akkoord is uit zolang er niets
// verandert (E3.6) en heeft een tijdsgrens met een zichtbare uitkomst (E3.7, storage/krachtblokAccept.ts).
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CHOICES } from '../../data/settingsChoices';
import { levelPartsSummaryLine, partRowsIfOn } from '../../engine/levelParts';
import { NO_CHANGE_LINE } from '../../engine/strengthBlockChange';
import { strengthBlockView } from '../../engine/strengthBlock';
import { groupLabel, overviewView, stepAfter, stepPath } from '../../engine/krachtblokWizard';
import { muscleVolumeByWeek } from '../../engine/muscleVolume';
import { rampOverviewLine, rampTrainingCap, rampWeek } from '../../engine/strengthRamp';
import type { SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { Eyebrow, Meter, Num, Segmented } from '../ui';
import { Icon } from '../icons';
import { AskButtons } from './AskButtons';
import { StepFrame } from './StepFrame';
import type { Wizard } from './useWizard';

const DIM = { color: 'var(--color-ink-dim)' };
const WARN = { color: 'var(--color-warning)' };
const NOTHING_LINE = 'Dit is je blok van nu. Er verandert niets.';
const SETS_EXPLAIN = 'Sets van grote oefeningen tellen half mee voor de spieren die helpen. Rond 10 sets per week haal je het meeste uit je tijd; elke set daarboven levert iets minder op. Onder 4 houd je een spier niet vast.';
const aimWord = (aim: string) => (CHOICES.krachtDoel.options.find((o) => o.value === aim)?.short ?? '').toLowerCase();

export function OverviewStep({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const { templates, settings, sessionLogs } = useAppData();
  // Alleen de eerste training staat open; een tik op een andere kop klapt die open of dicht.
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState<string | null>(null);
  const draft = w.draft;
  const proposal = w.proposal;
  // Alleen in de stand Per onderdeel: het niveau achter het doel (fase 4b). In Eén niveau staat er niets.
  const parts = partRowsIfOn({ settings: settings.strengthModel, logs: sessionLogs, today: todayISO() });

  // De trainingen van het voorstel; bij "houden" die van het blok van nu.
  const week = useMemo(() => {
    if (!draft || !proposal) return [];
    const ids = proposal.strategy.sessionTemplateIds.slice(0, proposal.strategy.sessionsPerWeek);
    const all = [...templates, ...proposal.templates];
    return ids.map((id) => all.find((t) => t.id === id)).filter((t): t is SessionTemplate => Boolean(t));
  }, [draft, proposal, templates]);

  // Het hele blok voor Akkoord (I-431): alle oefeningen, een totaal per training en de verdeling boven en onder. Week 1
  // eerst als de opbouw loopt. Alleen lezen, uit dezelfde trainingen en dezelfde telling als "Sets per week".
  const view = useMemo(() => {
    const rampNow = w.ramp && w.changed && w.rampChoice === 'opbouw'
      ? rampWeek({ entry: w.ramp.entry, weeks: muscleVolumeByWeek(sessionLogs), date: w.today, step: w.ramp.step })
      : undefined;
    const ratio = rampNow?.ratio;
    // I-430: week 1 heeft per training dezelfde grens, uit dezelfde functie als Forge en Week per spier.
    const cap = rampNow ? rampTrainingCap({ entry: w.ramp!.entry, week: rampNow.week, logs: sessionLogs, date: w.today, step: w.ramp!.step }) : undefined;
    const kinds = draft && draft.layout !== 'keep' && w.preview ? w.preview.week.days.map((d) => d.kind) : undefined;
    return overviewView({ templates: week, ...(kinds ? { kinds } : {}), ...(ratio ? { ratio } : {}), ...(cap !== undefined ? { cap } : {}) });
  }, [week, draft, w.preview, w.ramp, w.changed, w.rampChoice, w.today, sessionLogs]);

  // Verandert er niets (Akkoord uit), dan is dit het blok van nu, met zijn eigen feitregel. Anders kreeg een blok zonder
  // einddatum hier "blok tot" van het voorstel, terwijl er niets wordt opgeslagen (de kaart-invariant van E3.8 vond het).
  const fact = useMemo(() => {
    if (!w.changed) return w.view.factLine;
    if (!proposal) return undefined;
    return strengthBlockView({
      strategies: [proposal.strategy], templates: [...templates, ...proposal.templates], strengthModel: proposal.strengthModel, caps: settings, today: w.today,
    }).factLine;
  }, [w.changed, w.view.factLine, proposal, templates, settings, w.today]);

  if (!draft || !proposal || !w.preview || !w.concept) return null;

  async function accept() {
    setNote(null);
    const outcome = await w.accept();
    if (outcome.saved) navigate(stepPath(stepAfter('overzicht') ?? 'klaar'), { state: { newBlock: outcome.newBlock, weeksChanged: outcome.weeksChanged, merged: outcome.merged } });
    else if (!outcome.silent) setNote(outcome.note);
  }

  const effect = w.effect;
  return (
    <StepFrame
      step="overzicht"
      footer={<AskButtons onNo={() => navigate('/forge')} onYes={() => void accept()} busy={w.busy} yesOff={!w.canAccept} />}
    >
      <div className="flex flex-col gap-1">
        {fact && <p className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{`${fact.charAt(0).toUpperCase()}${fact.slice(1)}.`}</p>}
        <p className="text-sm leading-snug" style={DIM}>{parts ? `Doel: ${aimWord(draft.aim)}. ${levelPartsSummaryLine(parts)}` : `Doel: ${aimWord(draft.aim)}.`}</p>
      </div>

      <div className="flex flex-col gap-2">
        <Eyebrow>Je week</Eyebrow>
        <div className="overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }}>
          {view.trainings.map((t, i) => {
            const isOpen = opened[t.id] ?? i === 0;
            return (
              <div key={t.id} className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`training-${t.id}`}
                  onClick={() => setOpened((o) => ({ ...o, [t.id]: !isOpen }))}
                  className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{t.name}</span>
                    {t.kind && <span className="block text-sm leading-snug" style={DIM}>{t.kind}</span>}
                  </span>
                  <span className="shrink-0 text-right text-sm leading-snug tabular-nums" style={DIM}>
                    {t.week1Line && <span className="block">{t.week1Line}</span>}
                    <span className="block">{t.totalLine}</span>
                  </span>
                  <span className="shrink-0" style={{ color: 'var(--color-ink-dim)', transform: isOpen ? 'rotate(90deg)' : undefined }}><Icon name="verder" size={18} /></span>
                </button>
                <ul id={`training-${t.id}`} hidden={!isOpen} aria-label={`Oefeningen van ${t.name}`} className="flex flex-col px-4 pb-2">
                  {t.exercises.map((e) => (
                    <li key={e.id} className="flex items-baseline justify-between gap-3 border-t py-2 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
                      <span className="min-w-0 text-base leading-snug" style={{ color: 'var(--color-ink)' }}>{e.name}</span>
                      <span className="shrink-0 text-sm tabular-nums" style={DIM}>{`${e.sets} × ${e.reps}`}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        {view.regions && (
          <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
            <p>{view.regions.daysLine}</p>
            <p>{view.regions.setsLine}</p>
            {view.regions.fullBodyLine && <p>{view.regions.fullBodyLine}</p>}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <Eyebrow>Sets per week</Eyebrow>
        {w.preview.lines.map((l) => (
          <div key={l.group} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-base" style={{ color: 'var(--color-ink)' }}>{groupLabel(l.group)}</span>
              <Num><span className="text-sm" style={DIM}>{`${Math.round(l.sets * 10) / 10} van ${l.asked}`.replace(/\./g, ',')}</span></Num>
            </div>
            <Meter value={l.asked > 0 ? l.sets / l.asked : 0} label={`${l.group}, ${l.text}`} tone={l.warn ? 'warning' : 'progress'} />
            <p className="text-sm leading-snug" style={l.warn ? WARN : DIM}>{l.text}</p>
          </div>
        ))}
        <p className="text-sm leading-snug" style={DIM}>{SETS_EXPLAIN}</p>
      </div>

      {w.ramp && w.changed && (
        <div className="quiet-form flex flex-col gap-2">
          <Eyebrow>Opbouw</Eyebrow>
          <Segmented<'opbouw' | 'vol'>
            tall
            label="Opbouw"
            value={w.rampChoice}
            options={[{ value: 'opbouw', label: 'Rustig opbouwen' }, { value: 'vol', label: 'Meteen vol' }]}
            onChange={(choice) => w.setRampChoice(choice)}
          />
          <p className="text-sm leading-snug" style={DIM}>{rampOverviewLine({ choice: w.rampChoice, share: w.ramp.share, weeks: w.ramp.weeks, step: w.ramp.step, blockWeeks: draft.weeks })}</p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Eyebrow>Wat verandert in je planning</Eyebrow>
        {!w.changed && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{NOTHING_LINE}</p>}
        {w.changed && effect && (
          <div className="flex flex-col gap-1 text-sm leading-snug">
            {effect.headline && <p style={{ color: 'var(--color-ink)' }}>{effect.headline}</p>}
            <p style={DIM}>{effect.where === NO_CHANGE_LINE ? NO_CHANGE_LINE : effect.where}</p>
            {effect.firstWeek.map((l, i) => <p key={i} style={DIM}>{l}</p>)}
            {effect.warning && <p style={WARN}>{effect.warning}</p>}
          </div>
        )}
      </div>

      {w.running && (
        <div className="quiet-form flex flex-col gap-2">
          <Segmented<'adjust' | 'new'>
            tall
            label="Wat doe je met je blok van nu"
            value={w.concept.blockChoice ?? 'adjust'}
            options={[{ value: 'adjust', label: 'Dit blok aanpassen' }, { value: 'new', label: 'Nieuw blok starten' }]}
            onChange={(choice) => w.setBlockChoice(choice)}
          />
          <p className="text-sm leading-snug" style={DIM}>Aanpassen houdt de einddatum. Een nieuw blok begint vandaag en het oude gaat naar je geschiedenis.</p>
        </div>
      )}

      {note && <p className="text-sm leading-snug" role="status" style={WARN}>{note}</p>}
    </StepFrame>
  );
}
