import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES } from '../../../data/settingsChoices';
import { ImpactSheet } from '../../ImpactSheet';
import { afterMainGoalChange } from '../../../engine/programLayout';
import { bootGoalKm } from '../../../engine/bootBreakIn';
import { resolveReadinessWeighting } from '../../../engine/raceReadiness';
import { resolveGrowthChoice, resolveLimitMargin } from '../../../data/goalGrowth';
import { todayISO } from '../../../utils/dates';
import { SettingsSection } from '../SettingsList';
import { BundleSheet } from './BundleSheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { usePlanSettingChange } from '../usePlanSettingChange';
import { choiceShort } from '../../../data/settingsChoices';
import { ProgramSheet, RestartSheet } from './DoelSheets';
import { WeekBudgetSheet } from './WeekBudgetSheet';
import { WavesSheet } from './WavesSheet';
import { DirectionSheet } from '../../ascend/YourWeek';
import { useDirectionChange } from '../../ascend/useDirectionChange';
import { parseDirection } from '../../../engine/direction';
import { parseBeginnerStart, resolveBeginnerBuild, startBuildChanges, startBuildPatch } from '../../../engine/beginnerStart';
import { resolveDescentClock } from '../../../engine/descentClock';
import { resolveCalibrationHike } from '../../../engine/ijktocht';
import { resolveGoalWithoutDate } from '../../../engine/wishGoal';
import { resolveGapMoments } from '../../../engine/gapMoments';
import { SummaryRow } from './SummaryRow';
import { useShelterChange } from '../useShelterChange';
import { SHELTER_ADVICE } from '../../../engine/trekShelter';
import type { GroupProps } from './types';

// Doel en tochten: waar je naartoe werkt, de tochten onderweg en wat je nog moet regelen.
// Doelen, vrije dagen, de reisplanner en de paklijst blijven hun eigen pagina; hier staat wat je
// instelt en waar je het vindt.
export function DoelGroup({ facts, sheet, setSheet }: GroupProps) {
  const navigate = useNavigate();
  const { settings, updateSettings, refresh, trainingGoals, goalMilestones, plannedSessions, sessionLogs } = useAppData();
  // Is het hoofddoel al voorbij, dan verandert "Na je hoofddoel" de planning meteen: eerst een voorstel met Akkoord.
  const [afterGoalPlan, setAfterGoalPlan] = useState<{ value: 'stop' | 'maintain'; lines: string[] } | null>(null);
  const [afterGoalBusy, setAfterGoalBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // De lange zondag en Rust na een bergtocht laten de planningsronde anders lopen: eerst het voorstel.
  const plan = usePlanSettingChange();
  // Een andere richting is een voorstel met Akkoord (docs/visie/Zonder doel.md, 3.5).
  const direction = useDirectionChange();
  const { program } = useAppData();
  // Een andere keuze bij Slapen onderweg verandert het doel: eerst een voorstel met Akkoord.
  const shelter = useShelterChange();

  function chooseAfterGoal(v: 'stop' | 'maintain') {
    const change = afterMainGoalChange(trainingGoals, goalMilestones, todayISO(), plannedSessions, sessionLogs, settings.afterMainGoal ?? 'stop', v);
    if (change.proposal) {
      setAfterGoalPlan({ value: v, lines: change.lines });
      return;
    }
    void updateSettings({ afterMainGoal: v }).then(() => refresh());
  }
  const close = () => setSheet(null);
  // Een keuze in het blad Tochten opent haar onderblad bovenop dat blad.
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
        <SummaryRow id="klaar-weging" title="Weging bij een doeltijd" facts={facts} onClick={() => setSheet('klaar-weging')} />
        <SummaryRow id="klaar-groei" title="Groei bij het rekenen" facts={facts} onClick={() => setSheet('klaar-groei')} />
        <SummaryRow id="klaar-marge" title="Marge bij een tijdslimiet" facts={facts} onClick={() => setSheet('klaar-marge')} />
        <SummaryRow id="doeltijd-voorstel" title="Doeltijd aanpassen voorstellen" facts={facts} onChange={(on) => void updateSettings({ proposeTargetTime: on })} />
        <SummaryRow id="bundel-ascend" title="Op de Ascend-tab" facts={facts} onClick={() => setSheet('bundel-ascend')} />
      </SettingsSection>

      <SettingsSection title="Tochten">
        <SummaryRow id="bundel-tochten" title="Tochten" facts={facts} onClick={() => setSheet('bundel-tochten')} />
        <SummaryRow id="vrije-dagen" title="Vrije dagen en vakanties" facts={facts} onClick={() => navigate('/week')} />
      </SettingsSection>

      {sheet === 'bundel-tochten' && (
        <BundleSheet eyebrow="Doel en tochten" title="Tochten" line="Wat er gebeurt rond een tocht." onClose={close}>
          <SummaryRow id="slapen-onderweg" title="Slapen onderweg" facts={facts} onClick={() => setInner('slapen-onderweg')} />
          <SummaryRow id="volgende-tocht" title="Volgende tocht op Vandaag" facts={facts} onChange={(on) => void updateSettings({ showNextTrek: on })} />
          <SummaryRow id="water-per-etappe" title="Water per etappe tonen" facts={facts} onChange={(on) => void updateSettings({ showStageWater: on })} />
          <SummaryRow id="rust-na-tocht" title="Rust na een bergtocht" facts={facts} onClick={() => setInner('rust-na-tocht')} />
          <SummaryRow id="afdaalklok" title="Afdaalklok" facts={facts} onClick={() => setInner('afdaalklok')} />
          <SummaryRow id="ijktocht" title="IJktocht" facts={facts} onClick={() => setInner('ijktocht')} />
          <SummaryRow id="bergschoenen" title="Bergschoenen inlopen" facts={facts} onClick={() => setInner('bergschoenen')} />
          <SummaryRow id="bergschoenen-herinnering" title="Herinnering bij lange tochten" facts={facts} onChange={(on) => void updateSettings({ bootBreakInReminder: on })} />
        </BundleSheet>
      )}
      {sheet === 'bundel-ascend' && (
        <BundleSheet eyebrow="Doel en tochten" title="Op de Ascend-tab" line="Wat Ascend naast je doelen laat zien." onClose={close}>
          <SummaryRow id="seizoensstrook" title="Seizoensstrook tonen" facts={facts} onChange={(on) => void updateSettings({ showSeasonStrip: on })} />
          <SummaryRow id="vaardigheidsdoelen" title="Calisthenicsdoelen tonen" facts={facts} onChange={(on) => void updateSettings({ showSkillGoals: on })} />
          <SummaryRow id="racedag" title="Racedag-blad" facts={facts} onChange={(on) => void updateSettings({ raceDay: on })} />
          <SummaryRow id="gat-noemen" title="Het gat tot je doeltijd noemen" facts={facts} onClick={() => setInner('gat-noemen')} />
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
        <BundleSheet eyebrow="Doel en tochten" title="Zonder doel" line="Hoe je weken eruitzien en tellen als je geen doel hebt." onClose={close}>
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
          // Altijd eerst het voorstel: een lopende start verandert alleen met Akkoord, Liever niet laat alles staan. Heel
          // licht is met de ladder (engine/beginnerStart.ts#resolveStartBuild); wie al op heel licht stond zonder de
          // ladder, kan hem hier ook kiezen.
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
        <ChoiceFromDef def={CHOICES.rustigeInstap} value="aan" onPick={(v) => { if (v === 'uit') { setNote(null); void plan.changeSetting('Rustige instap: uit', { calmStart: undefined }, 'Je zet de rustige instap uit: meteen het gewone plan van je doel.'); } }} onClose={closeInner} />
      )}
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
      {inner === 'gat-noemen' && (
        <ChoiceFromDef def={CHOICES.gatNoemen} value={resolveGapMoments(settings.gapMoments)} onPick={(v) => void updateSettings({ gapMoments: v })} onClose={closeInner} />
      )}
      {inner === 'doel-zonder-datum' && (
        <ChoiceFromDef
          def={CHOICES.doelZonderDatum}
          value={resolveGoalWithoutDate(settings.goalWithoutDate)}
          onPick={(v) => { if (v !== resolveGoalWithoutDate(settings.goalWithoutDate)) { setNote(null); void plan.changeSetting(`Doel zonder datum: ${choiceShort('doelZonderDatum', v)}`, { goalWithoutDate: v }, 'Volgt je keuze voor een doel zonder datum.'); } }}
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
