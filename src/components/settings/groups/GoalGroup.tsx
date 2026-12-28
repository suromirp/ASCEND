import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES, choiceShort } from '../../../data/settingsChoices';
import { ImpactSheet } from '../../planning/ImpactSheet';
import { afterMainGoalChange } from '../../../engine/planning/programLayout';
import { bootGoalKm } from '../../../engine/body/bootBreakIn';
import { resolveReadinessWeighting } from '../../../engine/goals/raceReadiness';
import { resolveGrowthChoice, resolveLimitMargin } from '../../../data/goalGrowth';
import { todayISO } from '../../../utils/dates';
import { rowSummary } from '../../../engine/settings/settingsSummary';
import { SettingsSection } from '../SettingsList';
import { BundleSheet } from './BundleSheet';
import { ShownPointer } from '../ShownPointer';
import { ChoiceFromDef } from './ChoiceFromDef';
import { usePlanSettingChange } from '../usePlanSettingChange';
import { ProgramSheet, RestartSheet, SaidTimeSheet } from './GoalSheets';
import { startText } from '../../../text/start';
import { WeekBudgetSheet } from './WeekBudgetSheet';
import { WavesSheet } from './WavesSheet';
import { DirectionSheet } from '../../goals/ascend/YourWeek';
import { useDirectionChange } from '../../goals/ascend/useDirectionChange';
import { parseDirection } from '../../../engine/goals/direction';
import { parseBeginnerStart, resolveBeginnerBuild, startBuildChanges, startBuildPatch } from '../../../engine/planning/beginnerStart';
import { resolveDescentClock } from '../../../engine/route/descentClock';
import { resolveCalibrationHike } from '../../../engine/route/calibrationTrek';
import { resolveGoalWithoutDate, type GoalWithoutDate } from '../../../engine/goals/wishGoal';
import { beginnerStart, START_ANSWERS, startsCalm, wishesNeedAnswer, type StartAnswer } from '../../../engine/planning/beginnerQuestion';
import { ladderText } from '../../../text/ladder';
import { ChoiceSheet } from '../Sheet';
import { resolveGapMoments } from '../../../engine/planning/gapMoments';
import { SummaryRow } from './SummaryRow';
import { resolveJourneyOnToday } from '../../../engine/today/yourDay';
import { useShelterChange } from '../useShelterChange';
import { SHELTER_ADVICE } from '../../../engine/route/trekShelter';
import type { GroupProps } from './types';

export function GoalGroup({ facts, sheet, setSheet }: GroupProps) {
  const navigate = useNavigate();
  const { settings, updateSettings, refresh, trainingGoals, goalMilestones, plannedSessions, sessionLogs, templates, program } = useAppData();
  // When the main goal is already over, "Na je hoofddoel" changes the planning at once: a proposal with Akkoord first.
  const [afterGoalPlan, setAfterGoalPlan] = useState<{ value: 'stop' | 'maintain'; lines: string[] } | null>(null);
  const [afterGoalBusy, setAfterGoalBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // These settings make the planning run differently, so the proposal comes first.
  const plan = usePlanSettingChange();
  // Another direction is a proposal with Akkoord.
  const direction = useDirectionChange();
  // Another choice for Slapen onderweg changes the goal: a proposal with Akkoord first.
  const shelter = useShelterChange();

  function chooseAfterGoal(v: 'stop' | 'maintain') {
    const change = afterMainGoalChange(trainingGoals, goalMilestones, todayISO(), plannedSessions, sessionLogs, settings.afterMainGoal ?? 'stop', v);
    if (change.proposal) {
      setAfterGoalPlan({ value: v, lines: change.lines });
      return;
    }
    void updateSettings({ afterMainGoal: v }).then(() => refresh());
  }
  // A race or a trek that starts to steer asks first whether you are a beginner, as a goal with a date does.
  const planFacts = { settings, goals: trainingGoals, logs: sessionLogs, templates, today: todayISO(), milestones: goalMilestones, program };
  const askNext = useRef(false);
  function chooseUndated(v: GoalWithoutDate, beginner = false) {
    const calm = beginner ? beginnerStart({ ...planFacts, settings: { ...settings, goalWithoutDate: v } }) : undefined;
    void plan.changeSetting(
      `Doel zonder datum: ${choiceShort('doelZonderDatum', v)}`, { goalWithoutDate: v, ...calm?.settings }, 'Volgt je keuze voor een doel zonder datum.',
      calm && { alwaysAsk: true, notes: calm.lines, notesTitle: ladderText.setting.title },
    );
  }
  const close = () => setSheet(null);
  // A choice in the Tochten sheet opens its own sheet on top of it.
  const [inner, setInner] = useState<string | null>(null);
  const closeInner = () => setInner(null);

  return (
    <>
      {(note || plan.note || direction.note || shelter.note) && <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, color: 'var(--color-ink)' }} role="status">{note ?? plan.note ?? direction.note ?? shelter.note}</p>}
      <SettingsSection title="Doel">
        <SummaryRow id="doelen" title="Hoofddoel" facts={facts} onClick={() => navigate('/ascend/doelen')} />
        <SummaryRow id="programma" title="Programma" facts={facts} onClick={() => setSheet('programma')} />
        <SummaryRow id="bundel-zonder-doel" title="Zonder doel" facts={facts} onClick={() => setSheet('bundel-zonder-doel')} />
        <SummaryRow id="lange-zondag" title="De lange zondag" facts={facts} onClick={() => setSheet('lange-zondag')} />
        <SummaryRow id="na-hoofddoel" title="Na je hoofddoel" facts={facts} onClick={() => setSheet('na-hoofddoel')} />
        <SummaryRow id="tijd-bij-start" title={startText.time.setting.title} facts={facts} onClick={() => setSheet('tijd-bij-start')} />
        <SummaryRow id="klaar-weging" title="Weging bij een doeltijd" facts={facts} onClick={() => setSheet('klaar-weging')} />
        <SummaryRow id="klaar-groei" title="Groei bij het rekenen" facts={facts} onClick={() => setSheet('klaar-groei')} />
        <SummaryRow id="klaar-marge" title="Marge bij een tijdslimiet" facts={facts} onClick={() => setSheet('klaar-marge')} />
        <SummaryRow id="gat-noemen" title="Het gat tot je doeltijd noemen" facts={facts} onClick={() => setSheet('gat-noemen')} />
      </SettingsSection>

      {/* Without a trek there is only the row for free days, and the heading must not promise treks. */}
      <SettingsSection title={rowSummary('bundel-tochten', facts).hidden ? undefined : 'Tochten'}>
        <SummaryRow id="bundel-tochten" title="Tochten" facts={facts} onClick={() => setSheet('bundel-tochten')} />
        <SummaryRow id="vrije-dagen" title="Vrije dagen en vakanties" facts={facts} onClick={() => navigate('/week')} />
      </SettingsSection>

      <SettingsSection>
        <ShownPointer place="ascend" />
      </SettingsSection>

      {sheet === 'bundel-tochten' && (
        <BundleSheet eyebrow="Mijn doel" title="Tochten" line="Wat er gebeurt rond een tocht." onClose={close}>
          <SummaryRow id="slapen-onderweg" title="Slapen onderweg" facts={facts} onClick={() => setInner('slapen-onderweg')} />
          <SummaryRow id="reistaak-vandaag" title="Reistaak op Vandaag" facts={facts} onClick={() => setInner('reistaak-vandaag')} />
          <SummaryRow id="rust-na-tocht" title="Rust na een bergtocht" facts={facts} onClick={() => setInner('rust-na-tocht')} />
          <SummaryRow id="afdaalklok" title="Afdaalklok" facts={facts} onClick={() => setInner('afdaalklok')} />
          <SummaryRow id="ijktocht" title="IJktocht" facts={facts} onClick={() => setInner('ijktocht')} />
          <SummaryRow id="bergschoenen" title="Bergschoenen inlopen" facts={facts} onClick={() => setInner('bergschoenen')} />
        </BundleSheet>
      )}
      {sheet === 'programma' && (
        <ProgramSheet
          onClose={close}
          onRestart={() => setSheet('opnieuw')}
          extra={facts.calmStartOpen ? <SummaryRow id="rustige-instap" title="Rustige instap" facts={facts} onClick={() => setInner('rustige-instap')} /> : undefined}
        />
      )}
      {sheet === 'opnieuw' && <RestartSheet onClose={close} />}
      {sheet === 'bundel-zonder-doel' && (
        <BundleSheet eyebrow="Mijn doel" title="Zonder doel" line="Hoe je weken eruitzien en tellen als je geen doel hebt." onClose={close}>
          <SummaryRow id="richting" title="Richting" facts={facts} onClick={() => setInner('richting')} />
          <SummaryRow id="weekbudget" title="Weekbudget" facts={facts} onClick={() => setInner('weekbudget')} />
          <SummaryRow id="golven" title="Golven" facts={facts} onClick={() => setInner('golven')} />
          <SummaryRow id="beginnersstart" title="Beginnersstart" facts={facts} onClick={() => setInner('beginnersstart')} />
          <SummaryRow id="opbouw-start" title="Opbouw van de start" facts={facts} onClick={() => setInner('opbouw-start')} />
          <SummaryRow id="doel-zonder-datum" title="Doel zonder datum" facts={facts} onClick={() => setInner('doel-zonder-datum')} />
        </BundleSheet>
      )}
      {inner === 'weekbudget' && <WeekBudgetSheet onClose={closeInner} onPropose={(weekBudget) => { setNote(null); plan.clearNote(); void direction.proposeBudget(weekBudget); }} />}
      {inner === 'golven' && (
        <WavesSheet onPlanChange={(waves, title) => { setNote(null); void plan.changeSetting(title, { waves }, 'Volgt je keuze voor de golven.'); }} onClose={closeInner} />
      )}
      {inner === 'beginnersstart' && (
        <ChoiceFromDef
          def={CHOICES.beginnersstart}
          value={parseBeginnerStart(settings.beginnerStart)}
          onPick={(v) => { if (v !== parseBeginnerStart(settings.beginnerStart)) { setNote(null); void plan.changeSetting(`Beginnersstart: ${choiceShort('beginnersstart', v)}`, { beginnerStart: v }, 'Volgt je keuze voor de beginnersstart.'); } }}
          onClose={closeInner}
        />
      )}
      {inner === 'opbouw-start' && (
        <ChoiceFromDef
          def={CHOICES.opbouwStart}
          value={resolveBeginnerBuild(settings.beginnerBuild)}
          // Always the proposal first: a start that is under way only changes with Akkoord. "Heel licht" comes with
          // the ladder (engine/planning/beginnerStart.ts#resolveStartBuild); who was on it without the ladder can
          // choose the ladder here too.
          onPick={(v) => { if (startBuildChanges(settings, v)) { setNote(null); void plan.changeSetting(`Opbouw van de start: ${choiceShort('opbouwStart', v)}`, startBuildPatch(v), 'Volgt je keuze voor de opbouw van de start.', { alwaysAsk: true }); } }}
          onClose={closeInner}
        />
      )}
      {inner === 'richting' && (
        <DirectionSheet
          current={parseDirection(settings.direction)}
          hasPlan={!!program}
          onChoose={(id) => { setNote(null); plan.clearNote(); void direction.choose(id); }}
          onClose={closeInner}
        />
      )}
      {inner === 'rustige-instap' && (
        <ChoiceFromDef def={CHOICES.rustigeInstap} value="aan" onPick={(v) => { if (v === 'uit') { setNote(null); void plan.changeSetting('Rustige instap: uit', { calmStart: undefined, calmLadder: undefined, calmStrength: undefined }, 'Je zet de rustige instap uit: meteen het gewone plan van je doel.'); } }} onClose={closeInner} />
      )}
      {sheet === 'tijd-bij-start' && <SaidTimeSheet onClose={close} />}
      {sheet === 'lange-zondag' && (
        <ChoiceFromDef def={CHOICES.langeZondag} value={settings.longSundaySession ?? 'hike'} onPick={(v) => { if (v !== (settings.longSundaySession ?? 'hike')) { setNote(null); void plan.changeSetting(`De lange zondag: ${choiceShort('langeZondag', v)}`, { longSundaySession: v }, 'Volgt je keuze voor de lange zondag.'); } }} onClose={close} />
      )}
      {sheet === 'klaar-weging' && (
        <ChoiceFromDef def={CHOICES.klaarWeging} value={resolveReadinessWeighting(settings.readinessWeighting)} onPick={(v) => void updateSettings({ readinessWeighting: v })} onClose={close} />
      )}
      {sheet === 'klaar-groei' && (
        <ChoiceFromDef def={CHOICES.klaarGroei} value={resolveGrowthChoice(settings.goalGrowth)} onPick={(v) => void updateSettings({ goalGrowth: v })} onClose={close} />
      )}
      {sheet === 'klaar-marge' && (
        <ChoiceFromDef def={CHOICES.klaarMarge} value={resolveLimitMargin(settings.limitMargin)} onPick={(v) => void updateSettings({ limitMargin: v })} onClose={close} />
      )}
      {sheet === 'na-hoofddoel' && (
        <ChoiceFromDef def={CHOICES.naHoofddoel} value={settings.afterMainGoal ?? 'stop'} onPick={chooseAfterGoal} onClose={close} />
      )}
      {sheet === 'gat-noemen' && (
        <ChoiceFromDef def={CHOICES.gatNoemen} value={resolveGapMoments(settings.gapMoments)} onPick={(v) => void updateSettings({ gapMoments: v })} onClose={close} />
      )}
      {inner === 'doel-zonder-datum' && (
        <ChoiceFromDef
          def={CHOICES.doelZonderDatum}
          value={resolveGoalWithoutDate(settings.goalWithoutDate)}
          onPick={(v) => {
            if (v === resolveGoalWithoutDate(settings.goalWithoutDate)) return;
            setNote(null);
            if (v === 'steer' && wishesNeedAnswer(planFacts)) askNext.current = true;
            else chooseUndated(v);
          }}
          onClose={() => { setInner(askNext.current ? 'beginnersvraag' : null); askNext.current = false; }}
        />
      )}
      {inner === 'beginnersvraag' && (
        <ChoiceSheet<StartAnswer>
          eyebrow={CHOICES.doelZonderDatum.title}
          title={ladderText.ask.title}
          line={ladderText.ask.line}
          options={START_ANSWERS.map((value) => ({ value, label: ladderText.ask[value], note: startsCalm(value) ? ladderText.ask.calmLine : ladderText.ask.normalLine }))}
          value={undefined}
          onPick={(answer) => chooseUndated('steer', startsCalm(answer))}
          onClose={closeInner}
        />
      )}
      {afterGoalPlan && (
        <ImpactSheet
          eyebrow="Planning aanpassen?"
          title={afterGoalPlan.value === 'stop' ? 'Na je hoofddoel: niets meer plannen' : 'Na je hoofddoel: onderhoudsweken'}
          lines={afterGoalPlan.lines}
          why="Je hoofddoel ligt achter je, dus deze keuze verandert je planning meteen. Daarom eerst je Akkoord."
          primaryLabel="Akkoord"
          secondaryLabel="Liever niet"
          note="Met Liever niet blijven de instelling en je planning zoals ze waren."
          onPrimary={() => {
            const v = afterGoalPlan.value;
            setAfterGoalBusy(true);
            void (async () => {
              try {
                await updateSettings({ afterMainGoal: v });
                await refresh();
                setNote(v === 'stop' ? 'Opgeslagen. Na je hoofddoel komt er niets meer in je planning.' : 'Opgeslagen. Na je hoofddoel komen weer onderhoudsweken.');
              } finally {
                setAfterGoalBusy(false);
                setAfterGoalPlan(null);
              }
            })();
          }}
          onSecondary={() => {
            setNote('Je instelling en je planning blijven zoals ze waren.');
            setAfterGoalPlan(null);
          }}
          onClose={() => setAfterGoalPlan(null)}
          busy={afterGoalBusy}
        />
      )}
      {inner === 'reistaak-vandaag' && (
        <ChoiceFromDef def={CHOICES.reistaakVandaag} value={resolveJourneyOnToday(settings.journeyOnToday)} onPick={(v) => void updateSettings({ journeyOnToday: v })} onClose={closeInner} />
      )}
      {inner === 'bergschoenen' && (
        <ChoiceFromDef def={CHOICES.bergschoenen} value={bootGoalKm(settings.bootBreakInKm) as 50 | 75 | 100 | 150} onPick={(v) => void updateSettings({ bootBreakInKm: v })} onClose={closeInner} />
      )}
      {inner === 'afdaalklok' && (
        <ChoiceFromDef def={CHOICES.afdaalklok} value={resolveDescentClock(settings.descentClock)} onPick={(v) => void updateSettings({ descentClock: v })} onClose={closeInner} />
      )}
      {inner === 'ijktocht' && (
        <ChoiceFromDef def={CHOICES.ijktocht} value={resolveCalibrationHike(settings.calibrationHike)} onPick={(v) => void updateSettings({ calibrationHike: v })} onClose={closeInner} />
      )}
      {inner === 'rust-na-tocht' && (
        <ChoiceFromDef def={CHOICES.rustNaTocht} value={settings.trekLegRest ?? 'soft'} onPick={(v) => { if (v !== (settings.trekLegRest ?? 'soft')) { setNote(null); void plan.changeSetting(`Rust na een bergtocht: ${choiceShort('rustNaTocht', v)}`, { trekLegRest: v }, 'Volgt je keuze voor rust na een bergtocht.'); } }} onClose={closeInner} />
      )}
      {inner === 'slapen-onderweg' && (
        <ChoiceFromDef def={CHOICES.slapenOnderweg} value={facts.shelter ?? SHELTER_ADVICE} onPick={(v) => { if (v !== (facts.shelter ?? SHELTER_ADVICE)) { setNote(null); plan.clearNote(); void shelter.choose(v); } }} onClose={closeInner} />
      )}
      {plan.impact}
      {direction.sheet}
      {shelter.sheet}
    </>
  );
}
