import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SessionTemplate } from '../models/training';
import type { WarmupMove } from '../data/strengthWarmup';
import { normalizeStrengthSettings, resolveStrengthSettings, withProfile } from '../engine/strengthSettings';
import { nextWarmupStep, planWarmup, warmupFor } from '../engine/warmupPlan';
import { isGymStrengthTemplate } from '../engine/templateRoles';
import { useAppData } from '../state/AppDataContext';
import { readWarmupDay, writeWarmupDay, type WarmupDay } from '../utils/warmupStore';
import { useSheetClose } from '../utils/useSheetClose';
import { Portal } from './Portal';
import { SheetHeader } from './SheetHeader';
import { jumpRoute } from './settings/jump';
import { Card, InfoButton, Meter, SheetGrip } from './ui';
import { WhyPanel } from './Why';
import { WarmupDone } from './warmup/WarmupDone';
import { WarmupStep } from './warmup/WarmupStep';
import { WarmupSwapSheet } from './warmup/WarmupSwapSheet';
import { useWarmupTimer } from './warmup/useWarmupTimer';

// De warming-up van een krachtdag (docs/beslissingen/2026-11-29-warming-up-kracht.md): de stappen met een
// vinkje, een timer die je zelf start en Ruilen. Wat de app kiest volgt uit je sportschool (engine/warmupPlan.ts);
// de vinkjes horen bij de dag en gaan nooit in het logboek (utils/warmupStore.ts). Uitleg en bronnen achter de i.

const AFTER_SHEET_MS = 280;

export function WarmupSheet({ template, date, onClose }: { template: SessionTemplate; date: string; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const { settings, updateSettings } = useAppData();
  const navigate = useNavigate();
  const strength = resolveStrengthSettings(settings.strengthModel);
  const warmup = warmupFor(template);
  const gym = isGymStrengthTemplate(template);
  const [day, setDay] = useState<WarmupDay>(() => readWarmupDay(template.id, date));
  const [swap, setSwap] = useState<string | undefined>();
  const [info, setInfo] = useState(false);
  const [fresh, setFresh] = useState<string | undefined>();

  const plan = planWarmup(warmup, { gear: strength.profile.warmupGear, gym, picks: strength.profile.warmupPicks, today: day.today });
  const steps = plan.blocks.flatMap((b) => b.steps);
  const done = new Set(day.done);
  const countedDone = plan.counted.filter((id) => done.has(id)).length;
  const allDone = countedDone === plan.counted.length;
  const activeId = steps.find((s) => plan.counted.includes(s.slot.id) && !done.has(s.slot.id))?.slot.id;

  // De actuele dag en het plan voor de afloop van de timer, die buiten de render komt.
  const dayRef = useRef(day);
  const planRef = useRef(plan);
  useEffect(() => {
    dayRef.current = day;
    planRef.current = plan;
  });
  const save = useCallback((next: WarmupDay) => {
    dayRef.current = next;
    setDay(next);
    writeWarmupDay(template.id, date, next);
  }, [template.id, date]);

  const timerMode = strength.warmupTimer;
  const startRef = useRef<(slotId: string, seconds: number, sides: boolean) => void>(() => {});
  // Vanzelf: na een vinkje of een afgelopen timer start de timer van de volgende open stap die meetelt.
  const startNext = useCallback((afterId: string, nextDone: ReadonlySet<string>) => {
    if (timerMode !== 'vanzelf') return;
    const next = nextWarmupStep(planRef.current, afterId, nextDone);
    if (next) startRef.current(next.slot.id, next.move.seconds, next.move.sides === 2);
  }, [timerMode]);
  const markDone = useCallback((slotId: string) => {
    const d = dayRef.current;
    if (d.done.includes(slotId)) return;
    const list = [...d.done, slotId];
    save({ ...d, done: list });
    startNext(slotId, new Set(list));
  }, [save, startNext]);
  const t = useWarmupTimer(strength, markDone);
  useEffect(() => {
    startRef.current = t.start;
  });

  const toggle = (slotId: string) => {
    const on = !done.has(slotId);
    if (t.timer?.slotId === slotId) t.stop();
    const list = on ? [...day.done, slotId] : day.done.filter((x) => x !== slotId);
    save({ ...day, done: list });
    if (on) startNext(slotId, new Set(list));
  };

  useEffect(() => {
    if (!fresh) return;
    const id = window.setTimeout(() => setFresh(undefined), 400);
    return () => window.clearTimeout(id);
  }, [fresh]);

  const swapStep = swap ? steps.find((s) => s.slot.id === swap) : undefined;
  const withoutToday = (slotId: string) => Object.fromEntries(Object.entries(day.today).filter(([k]) => k !== slotId));
  const savePick = (slotId: string, moveId: string | undefined) => {
    const picks = { ...(strength.profile.warmupPicks ?? {}) };
    if (moveId) picks[slotId] = moveId;
    else delete picks[slotId];
    const next = normalizeStrengthSettings(withProfile(settings.strengthModel, { warmupPicks: picks }));
    if (next) void updateSettings({ strengthModel: next });
  };
  const afterSwap = (slotId: string) => {
    if (t.timer?.slotId === slotId) t.stop();
    setFresh(slotId);
  };
  const pick = (slotId: string, move: WarmupMove) => {
    afterSwap(slotId);
    // Zonder sportschool is er geen profiel om in te onthouden: dan alleen vandaag.
    if (!gym) {
      save({ ...day, today: { ...day.today, [slotId]: move.id } });
      return;
    }
    save({ ...day, today: withoutToday(slotId) });
    const advice = steps.find((s) => s.slot.id === slotId)?.advice.id;
    savePick(slotId, move.id === advice ? undefined : move.id);
  };
  const pickToday = (slotId: string, move: WarmupMove) => {
    afterSwap(slotId);
    save({ ...day, today: { ...day.today, [slotId]: move.id } });
  };
  const reset = (slotId: string) => {
    afterSwap(slotId);
    save({ ...day, today: withoutToday(slotId) });
    if (gym && strength.profile.warmupPicks?.[slotId]) savePick(slotId, undefined);
  };
  const toGear = () => {
    requestClose();
    window.setTimeout(() => {
      const r = jumpRoute('forge', { jumpTo: 'opwarm-gereedschap', openSheet: true });
      navigate(r.to, { state: r.state });
    }, AFTER_SHEET_MS);
  };

  const notes = steps.filter((s) => s.move.note);
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-5 rounded-b-none border-b-0 pb-8">
            <div className="-mt-2">
              <SheetHeader
                eyebrow={`Opwarmen · ${plan.minutes} min`}
                title={template.name}
                info={<InfoButton onClick={() => setInfo((v) => !v)} label={info ? 'Uitleg sluiten' : 'Hoe en waarom'} />}
                onClose={requestClose}
              />
            </div>

            {info && (
              <WhyPanel
                evidence="matig"
                sources={[
                  { label: 'Viveiros e.a. 2024, één opwarmset op 80%', url: 'https://pubmed.ncbi.nlm.nih.gov/39593476/' },
                  { label: 'Ribeiro e.a. 2020, opwarmsets voor squat en bankdrukken', url: 'https://pubmed.ncbi.nlm.nih.gov/32971729/' },
                  { label: 'Behm e.a. 2016, rekken voor het trainen', url: 'https://pubmed.ncbi.nlm.nih.gov/26642915/' },
                  { label: 'Andersson e.a. 2017, schouderprogramma', url: 'https://bjsm.bmj.com/content/51/14/1073' },
                ]}
              >
                <div className="flex flex-col gap-2">
                  {notes.map((s) => (
                    <p key={s.slot.id}><span style={{ color: 'var(--color-ink)' }}>{s.move.name}. </span>{s.move.note}</p>
                  ))}
                  <p><span style={{ color: 'var(--color-ink)' }}>Daarna. </span>{warmup.later}</p>
                  <p>{warmup.short}</p>
                  <p>Opwarmsets van je eerste oefening helpen het meest. Rustig cardio alleen als je koud bent. Kort losmaken kost niets, lang statisch rekken maakt je wat zwakker. Dat een warming-up blessures voorkomt is bij krachttraining niet aangetoond. De vervangers doen hetzelfde werk met ander gereedschap en zijn niet los onderzocht.</p>
                </div>
              </WhyPanel>
            )}

            <div className="flex items-center gap-3">
              <div className="flex-1"><Meter value={plan.counted.length ? countedDone / plan.counted.length : 0} label={`${countedDone} van ${plan.counted.length} gedaan`} /></div>
              <span className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{countedDone} van {plan.counted.length}</span>
            </div>

            <div className="flex flex-col gap-5">
              {plan.blocks.map((block) => (
                <section key={block.title} className="flex flex-col gap-2">
                  <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
                    {block.title}
                    {block.optional && <span className="font-normal" style={{ color: 'var(--color-ink-dim)' }}> · als je koud bent</span>}
                  </p>
                  {block.line && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{block.line}</p>}
                  {block.steps.length > 0 && (
                    <ul className="flex flex-col gap-2">
                      {block.steps.map((s) => (
                          <WarmupStep
                            key={`${s.slot.id}:${s.move.id}`}
                            fresh={fresh === s.slot.id}
                            step={s}
                            done={done.has(s.slot.id)}
                            active={s.slot.id === activeId}
                            timerMode={timerMode}
                            timer={t.timer?.slotId === s.slot.id ? t.timer : undefined}
                            leftMs={t.leftMs}
                            onToggle={() => toggle(s.slot.id)}
                            onTimer={() => t.start(s.slot.id, s.move.seconds, s.move.sides === 2)}
                            onSwap={() => setSwap(s.slot.id)}
                            onPause={t.pause}
                            onResume={t.resume}
                            onStop={t.stop}
                            onExtend={t.extend}
                          />
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {allDone && <WarmupDone onDone={requestClose} />}
          </Card>
        </div>
      </div>
      {swapStep && (
        <WarmupSwapSheet
          step={swapStep}
          onPick={(m) => pick(swapStep.slot.id, m)}
          onPickToday={(m) => pickToday(swapStep.slot.id, m)}
          onReset={() => reset(swapStep.slot.id)}
          onGear={gym ? toGear : undefined}
          onClose={() => setSwap(undefined)}
        />
      )}
    </Portal>
  );
}
