import { racePrepText } from '../../../text/racePrep';
import { useState } from 'react';
import { OrderSheet } from '../../goals/standing/OrderSheet';
import { useAppData } from '../../../state/AppDataContext';
import { syncWatchWorkouts } from '../../../storage/integrations/watchWorkouts';
import { ProposalSheet } from '../../planning/ProposalSheet';
import { TextButton } from '../../core/TextButton';
import { REST_RHYTHM_RULE } from '../../../engine/week/restDayAdvice';
import { withWaiting } from '../../../engine/today/adviceShared';
import type { RestDayPlan } from '../../../engine/week/restDayProposal';
import { addDays, mondayOfWeek, todayISO } from '../../../utils/dates';
import { CHOICES, choiceShort } from '../../../data/settingsChoices';
import { coachText } from '../../../text/coach';
import { resolveWeekFloor } from '../../../engine/week/weekFloor';
import { SettingsList, SettingsSection } from '../SettingsList';
import { usePlanSettingChange } from '../usePlanSettingChange';
import { useStrengthSave } from '../useStrengthSave';
import { BundleSheet } from './BundleSheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { BudgetSheet } from './PlanningSheets';
import { TrainingDaysSheet } from './TrainingDaysSheet';
import { trainingDaysText } from '../../../text/trainingDays';
import { SportCountingSheet } from './SportCountingSheet';
import { useNavigate } from 'react-router-dom';
import { KIND_AMOUNT_ROUTE, SPORTS_ROUTE } from '../../../pages/settings/sportsRoute';
import { SummaryRow } from './SummaryRow';
import { ShownPointer } from '../ShownPointer';
import { rowShown, shownTitles } from './rowShown';
import { PAGE_ROWS } from '../../../data/settingsLayout';
import { resolveShorterToday } from '../../../engine/today/shorterToday';
import { resolveLegEase, resolveLegEaseHow } from '../../../engine/settings/legEaseSettings';
import type { GroupProps } from './types';
import { FAST_GROWTH_WARNING, resolveLongRunGrowth } from '../../../engine/running/runGrowth';
import { resolveRaceLeadInMode } from '../../../engine/running/raceLeadIn';
import { resolveTestStops } from '../../../engine/running/bestEffort';
import { resolveTestRest } from '../../../engine/running/testRest';
import { resolveLthrFactor, resolveNoStrapTest } from '../../../engine/body/thresholdEstimate';
import { REST_DAY_OPTIONS } from '../../../engine/week/restDay';
import { resolveMissedSettings } from '../../../engine/week/missedTraining';
import { ChoiceList, ChoiceSheet } from '../Sheet';
import { resolveDropOnTraining } from '../../../engine/week/dropOnTraining';
import { resolveWeekAfterChoice } from '../../../engine/week/weekKept';
import { resolveLeaveBackfill } from '../../../engine/week/leave';
import { resolveHolidayCountry, resolveHolidayOffers } from '../../../engine/week/publicHolidays';
import { HolidayStatus } from './HolidayStatus';
import { parseSessionCap } from '../../../engine/planning/sessionCap';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { leftOutText } from '../../../text/leftOut';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

const WEEKDAYS_NL = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag'];

// Everything that changes the planning goes through a proposal with Akkoord, or a notice with undo
// (usePlanSettingChange).
export function PlanningGroup({ facts, reload, sheet, setSheet }: GroupProps) {
  const { settings, updateSettings, goalEngineConfig, refresh, planRestDay, applyRestDay, planPreviewPass, advice, respondToAdvice, showFailure } = useAppData();
  // The advice from your rhythm (engine/week/restDayAdvice.ts), the same as on Vandaag.
  const rhythm = withWaiting(advice).find((a) => a.ruleId === REST_RHYTHM_RULE);
  const [rhythmOpen, setRhythmOpen] = useState(false);
  // Topping up is a preference in the strength model. When the write fails a notice says so.
  const save = useStrengthSave();
  const saveTopUp = (patch: Pick<StrengthSettings, 'topUpMissed' | 'topUpExtra' | 'topUpAbove' | 'leftOutMode'>, what = 'Bijvullen') => save(patch, `${what} staat nog zoals het stond.`);
  const [restPlan, setRestPlan] = useState<RestDayPlan | null>(null);
  const [restNote, setRestNote] = useState<string | null>(null);
  const plan = usePlanSettingChange();
  const close = () => setSheet(null);
  // A choice in the sheet about days and time opens its own sheet on top of it.
  const [inner, setInner] = useState<string | null>(null);
  const closeInner = () => setInner(null);
  const [advancedGrowth, setAdvancedGrowth] = useState(false);
  const navigate = useNavigate();
  const restDay = settings.restDay ?? 1;
  // The short test changes the easy run on the watch, so a round runs at once when sending is on. Turning it on after
  // Liever niet brings the proposal back.
  async function changeShortTest(on: boolean) {
    try {
      await updateSettings(on && settings.shortTestSeries?.answer === 'declined' ? { shortTest: on, shortTestSeries: undefined } : { shortTest: on });
      if (facts.watch?.sendEnabled) await syncWatchWorkouts({ force: true });
    } finally {
      reload();
    }
  }
  const missed = resolveMissedSettings(settings);

  // Another rest day is always a proposal with Akkoord (engine/week/restDayProposal.ts).
  function chooseRestDay(day: number) {
    if (restDay === day) return;
    const plan = planRestDay(day);
    if (plan.proposal.changes.length === 0) {
      void applyRestDay(plan).then(() => setRestNote('Opgeslagen. Je planning kon gewoon blijven zoals ze was.'), () => showFailure('Niet opgeslagen.', 'Je rustdag staat nog zoals hij stond.'));
      return;
    }
    setRestPlan(plan);
  }

  return (
    <>
      {(restNote || plan.note) && (
        <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, color: 'var(--color-ink)' }} role="status">{restNote ?? plan.note}</p>
      )}

      <SettingsSection title="Je week">
        <SummaryRow id="bundel-dagen" title="Dagen en tijd" facts={facts} onClick={() => setSheet('bundel-dagen')} />
      </SettingsSection>

      <SettingsSection title="Sporten">
        <SummaryRow id="sporten" title="Sporten" facts={facts} onClick={() => navigate(SPORTS_ROUTE)} />
        <SummaryRow id="hoeveel-per-soort" title="Hoeveel per soort" facts={facts} onClick={() => navigate(KIND_AMOUNT_ROUTE)} />
        <SummaryRow id="bundel-sporten-tellen" title="Hoe sporten meetellen" facts={facts} onClick={() => setSheet('bundel-sporten-tellen')} />
      </SettingsSection>

      <SettingsSection
        title="Hoe je planning werkt"
        advancedTitles={shownTitles(PAGE_ROWS.planning.advanced, facts)}
        advanced={
          <>
            <SummaryRow id="bundel-niet-doorgegaan" title="Training die niet doorging" facts={facts} onClick={() => setSheet('bundel-niet-doorgegaan')} />
            <SummaryRow id="lange-loop-benen" title="Beenkracht de dag na de lange duurloop" facts={facts} onChange={(on) => void plan.changeSetting('Beenkracht de dag na de lange duurloop', { longRunThenLegs: on }, on ? 'Beenkracht mag de dag na de lange duurloop.' : 'Weer 48 uur tussen de lange duurloop en beenkracht.')} />
            <SummaryRow id="weekendblok" title="Weekendblok" facts={facts} onChange={(on) => void plan.changeSetting('Weekendblok', { weekendBlock: on }, on ? 'Heuvels en de lange duurloop weer achter elkaar.' : '48 uur tussen de heuvels en de lange duurloop.')} />
            <SummaryRow id="bundel-slepen" title="Trainingen slepen in Week" facts={facts} onClick={() => setSheet('bundel-slepen')} />
            <SummaryRow id="volgorde-stand" title="Volgorde van Al je cijfers" facts={facts} onClick={() => setSheet('volgorde-stand')} />
          </>
        }
      >
        <SummaryRow id="meerdere" title="Twee trainingen per dag" facts={facts} onClick={() => setSheet('meerdere')} />
        <SummaryRow id="wijzigingen" title="Wijzigingen" facts={facts} onClick={() => setSheet('wijzigingen')} />
        <SummaryRow id="ambitie" title="Ambitie" facts={facts} onClick={() => setSheet('ambitie')} />
        <SummaryRow id="lichterbenen" title="Lichter bij vermoeide benen" facts={facts} onClick={() => setSheet('lichterbenen')} />
        <SummaryRow id="korter-vandaag" title="Minder tijd vandaag" facts={facts} onClick={() => setSheet('korter-vandaag')} />
        <SummaryRow id="bundel-testloop" title="Testloop" facts={facts} onClick={() => setSheet('bundel-testloop')} />
        <SummaryRow id="bundel-weekmelding" title="Meldingen in Week" facts={facts} onClick={() => setSheet('bundel-weekmelding')} />
        <SummaryRow id="bundel-vakantie" title="Rond een vakantie" facts={facts} onClick={() => setSheet('bundel-vakantie')} />
      </SettingsSection>

      <SettingsSection>
        <ShownPointer place="week" />
      </SettingsSection>

      {sheet === 'bundel-dagen' && (
        <BundleSheet eyebrow="Mijn week" title="Dagen en tijd" line="Op welke dagen je traint en hoeveel tijd je hebt." onClose={close}>
          <SummaryRow id="trainingsdagen" title={trainingDaysText.title} facts={facts} onClick={() => setInner('trainingsdagen')} />
          <SummaryRow id="trainingstijd" title="Trainingstijd per dag" facts={facts} onClick={() => setInner('trainingstijd')} />
          <SummaryRow id="trainingstijd-telt" title="Trainingstijd per dag meetellen" facts={facts} onChange={(on) => void plan.setBudgetOn(on)} />
          <SummaryRow id="tijd-per-training" title="Tijd per training" facts={facts} onClick={() => setInner('tijd-per-training')} />
          <SummaryRow id="rustdag" title="Rustdag" facts={facts} onClick={() => setInner('rustdag')} />
          <SummaryRow id="rustdag-doen" title="Op je rustdag" facts={facts} onClick={() => setInner('rustdag-doen')} />
        </BundleSheet>
      )}
      {sheet === 'bundel-niet-doorgegaan' && (
        <BundleSheet eyebrow="Mijn week" title="Training die niet doorging" line="Een training of oefening die niet doorging." onClose={close}>
          <SummaryRow id="niet-doorgegaan" title="Wat er gebeurt" facts={facts} onClick={() => setInner('niet-doorgegaan')} />
          {rowShown('niet-doorgegaan-dagen', facts) && <SummaryRow id="niet-doorgegaan-dagen" title="Na hoeveel dagen" facts={facts} onClick={() => setInner('niet-doorgegaan-dagen')} />}
          {rowShown('bijvullen-extra', facts) && <SummaryRow id="bijvullen-extra" title="Hoogstens erbij" facts={facts} onClick={() => setInner('bijvullen-extra')} />}
          {rowShown('bijvullen-boven', facts) && <SummaryRow id="bijvullen-boven" title="Boven je kern" facts={facts} onClick={() => setInner('bijvullen-boven')} />}
          <SummaryRow id="oefening-terug" title={leftOutText.setting.title} facts={facts} onClick={() => setInner('oefening-terug')} />
        </BundleSheet>
      )}
      {sheet === 'bundel-slepen' && (
        <BundleSheet eyebrow="Mijn week" title="Trainingen slepen in Week" line="Een training met het greepje naar een andere dag." onClose={close}>
          <SummaryRow id="slepen-week" title="Trainingen slepen in Week" facts={facts} onChange={(on) => void updateSettings({ dragWeek: on })} />
          <SummaryRow id="loslaten-training" title="Loslaten op een training" facts={facts} onClick={() => setInner('loslaten-training')} />
        </BundleSheet>
      )}
      {inner === 'loslaten-training' && (
        <ChoiceFromDef def={CHOICES.loslaten} value={resolveDropOnTraining(settings)} onPick={(v) => void updateSettings({ dropOnTraining: v })} onClose={closeInner} />
      )}
      {sheet === 'bundel-sporten-tellen' && <SportCountingSheet facts={facts} plan={plan} onClose={close} />}
      {inner === 'week-na-keuze' && (
        <ChoiceFromDef def={CHOICES.weekNaKeuze} value={resolveWeekAfterChoice(settings)} onPick={(v) => void updateSettings({ weekAfterChoice: v })} onClose={closeInner} />
      )}
      {inner === 'belangrijkste-kracht' && (
        <ChoiceFromDef def={CHOICES.belangrijksteKracht} value={resolveWeekFloor(settings).strength} onPick={(v) => void updateSettings({ floorStrength: v })} onClose={closeInner} />
      )}
      {/* This choice can change the planning by itself, so it goes as a proposal. */}
      {inner === 'sport-duur' && (
        <ChoiceFromDef
          def={CHOICES.sportDuur}
          value={settings.sportDurationChange ?? 'propose'}
          onPick={(v) => { if (v !== (settings.sportDurationChange ?? 'propose')) void plan.changeSetting(`Duur aanpassen na een sport: ${choiceShort('sportDuur', v)}`, { sportDurationChange: v }, 'Volgt je keuze voor een training die na een sport korter of rustiger wordt.'); }}
          onClose={closeInner}
        />
      )}
      {inner === 'niet-doorgegaan' && (
        <ChoiceFromDef def={CHOICES.nietDoorgegaan} value={missed.choice} onPick={(v) => void updateSettings({ missedTraining: v })} onClose={closeInner} />
      )}
      {inner === 'bijvullen-extra' && (
        <ChoiceFromDef def={CHOICES.bijvullenExtra} value={resolveStrengthSettings(settings.strengthModel).topUpExtra} onPick={(v) => saveTopUp({ topUpExtra: v })} onClose={closeInner} />
      )}
      {inner === 'bijvullen-boven' && (
        <ChoiceFromDef def={CHOICES.bijvullenBoven} value={resolveStrengthSettings(settings.strengthModel).topUpAbove} onPick={(v) => saveTopUp({ topUpAbove: v })} onClose={closeInner} />
      )}
      {inner === 'oefening-terug' && (
        <ChoiceFromDef def={CHOICES.oefeningTerug} value={resolveStrengthSettings(settings.strengthModel).leftOutMode} onPick={(v) => saveTopUp({ leftOutMode: v }, leftOutText.setting.title)} onClose={closeInner} />
      )}
      {inner === 'niet-doorgegaan-dagen' && (
        <ChoiceFromDef def={CHOICES.nietDoorgegaanDagen} value={missed.days} onPick={(v) => void updateSettings({ missedTrainingDays: v })} onClose={closeInner} />
      )}
      {/* The time per training changes the length of your trainings: a proposal with Akkoord. */}
      {inner === 'tijd-per-training' && (
        <ChoiceFromDef
          def={CHOICES.tijdPerTraining}
          value={parseSessionCap(settings.sessionCap) ?? 0}
          onPick={(v) => { if (v !== (parseSessionCap(settings.sessionCap) ?? 0)) void plan.changeSetting(`Tijd per training: ${choiceShort('tijdPerTraining', v)}`, { sessionCap: parseSessionCap(v) }, v ? `Elke training hoogstens ${v} minuten.` : 'Geen vaste grens per training.', { askLengths: true }); }}
          onClose={closeInner}
        />
      )}
      {inner === 'trainingsdagen' && <TrainingDaysSheet onClose={closeInner} />}
      {inner === 'trainingstijd' && (
        <BudgetSheet dailyTimeBudget={goalEngineConfig.availability.dailyTimeBudget} onSave={plan.saveBudget} onClose={closeInner} />
      )}
      {inner === 'rustdag' && (
        <ChoiceSheet<number>
          eyebrow="Mijn week"
          title="Rustdag"
          line={PROPOSAL_LINE}
          options={REST_DAY_OPTIONS.map((d) => ({ value: d, label: WEEKDAYS_NL[d - 1] }))}
          value={restDay}
          advice={1}
          onPick={(d) => chooseRestDay(d)}
          onClose={closeInner}
          footer={
            <>
              {rhythm && (
                <div style={{ marginBottom: 12 }}>
                  <p className="st-hint" style={{ marginLeft: 0, color: 'var(--color-ink)' }}>{rhythm.lead}</p>
                  <TextButton onClick={() => setRhythmOpen(true)}>Bekijk voorstel</TextButton>
                </div>
              )}
              <p className="st-hint" style={{ marginLeft: 0 }}>Het geldt pas na Akkoord, ook deze week. Wat je zelf verplaatste of afvinkte blijft staan. Het weekend blijft voor de lange trainingen.</p>
            </>
          }
        />
      )}
      {inner === 'rustdag-doen' && (
        <ChoiceFromDef def={CHOICES.rustdagDoen} value={settings.restDayMode ?? 'rest'} onPick={(v) => void updateSettings({ restDayMode: v }).then(() => refresh())} onClose={closeInner} />
      )}
      {sheet === 'meerdere' && (
        <ChoiceFromDef
          def={CHOICES.meerdere}
          value={facts.pairing}
          onPick={(v) => void plan.setPairing(v)}
          onClose={close}
          footer={
            rowShown('zware-dingen', facts) ? (
              <div style={{ marginTop: 16 }}>
                <SettingsList>
                  <SummaryRow id="zware-dingen" title="Benen en een zware loop" facts={facts} onChange={(on) => void plan.changeSetting('Benen en een zware loop', { hardSameDay: on }, on ? 'Je laat benen en een zware loop op één dag toe.' : 'Je zet benen en een zware loop op één dag uit.')} />
                </SettingsList>
              </div>
            ) : undefined
          }
        />
      )}
      {sheet === 'wijzigingen' && (
        <ChoiceFromDef def={CHOICES.wijzigingen} value={plan.applyMode} onPick={(v) => void updateSettings({ changeApplyMode: v })} onClose={close} />
      )}
      {sheet === 'volgorde-stand' && <OrderSheet onClose={close} />}
      {sheet === 'bundel-vakantie' && (
        <BundleSheet eyebrow="Mijn week" title="Rond een vakantie" line="Welke feestdagen de app voorstelt." onClose={close} footer={<HolidayStatus />}>
          <SummaryRow id="zonder-sportschool" title="Kracht zonder sportschool" facts={facts} onClick={() => setInner('zonder-sportschool')} />
          <SummaryRow id="vakantie-schuiven" title="Rond een vakantie schuiven" facts={facts} onClick={() => setInner('vakantie-schuiven')} />
          <SummaryRow id="vakantie-achteraf" title="Periode achteraf vastleggen" facts={facts} onClick={() => setInner('vakantie-achteraf')} />
          <SummaryRow id="vakantie-opzij" title="Opzij voor een vakantie" facts={facts} onClick={() => setInner('vakantie-opzij')} />
          {/* Changes no planning, because a public holiday only becomes a free day with Akkoord. Saved at once. */}
          <SummaryRow id="feestdagen" title="Feestdagen voorstellen" facts={facts} onChange={(on) => void updateSettings({ publicHolidayOffers: on })} />
          {resolveHolidayOffers(settings.publicHolidayOffers) && (
            <SummaryRow id="feestdagen-land" title="Land van je feestdagen" facts={facts} onClick={() => setInner('feestdagen-land')} />
          )}
        </BundleSheet>
      )}
      {inner === 'vakantie-schuiven' && (
        <ChoiceFromDef
          def={CHOICES.vakantieSchuiven}
          value={settings.leaveAround ?? 'wide'}
          onPick={(v) => { if (v !== (settings.leaveAround ?? 'wide')) void plan.changeSetting(`Rond een vakantie schuiven: ${choiceShort('vakantieSchuiven', v)}`, { leaveAround: v }, 'Volgt je keuze voor hoeveel er rond een vakantie mag schuiven.'); }}
          onClose={closeInner}
        />
      )}
      {/* Changes no planning, only what you may choose in the sheet of a period. Saved at once. */}
      {inner === 'vakantie-achteraf' && (
        <ChoiceFromDef def={CHOICES.vakantieAchteraf} value={resolveLeaveBackfill(settings.leaveBackfill)} onPick={(v) => void updateSettings({ leaveBackfill: v })} onClose={closeInner} />
      )}
      {inner === 'feestdagen-land' && (
        <ChoiceFromDef def={CHOICES.feestdagenLand} value={resolveHolidayCountry(settings.publicHolidayCountry)} onPick={(v) => void updateSettings({ publicHolidayCountry: v })} onClose={closeInner} />
      )}
      {inner === 'vakantie-opzij' && (
        <ChoiceFromDef
          def={CHOICES.vakantieOpzij}
          value={settings.leaveCrowding ?? 'drop'}
          onPick={(v) => { if (v !== (settings.leaveCrowding ?? 'drop')) void plan.changeSetting(`Opzij voor een vakantie: ${choiceShort('vakantieOpzij', v)}`, { leaveCrowding: v }, 'Volgt je keuze voor trainingen die moeten wijken voor een vakantie.'); }}
          onClose={closeInner}
        />
      )}
      {/* Only the first choice for a new period. It changes no planning, so it is saved at once. */}
      {inner === 'zonder-sportschool' && (
        <ChoiceFromDef def={CHOICES.zonderSportschool} value={settings.noGymStrength ?? 'bodyweight'} onPick={(v) => void updateSettings({ noGymStrength: v })} onClose={closeInner} />
      )}
      {sheet === 'bundel-weekmelding' && (
        <BundleSheet eyebrow="Mijn week" title="Meldingen in Week" line="Wat Week zegt als er iets niet klopt, en wat voorgaat in een volle week." onClose={close}>
          <SummaryRow id="week-na-keuze" title="Melding na jouw keuze" facts={facts} onClick={() => setInner('week-na-keuze')} />
          <SummaryRow id="belangrijkste-kracht" title={coachText.settings.strength.title} facts={facts} onClick={() => setInner('belangrijkste-kracht')} />
          <SummaryRow id="belangrijkste-lang" title={coachText.settings.long.title} facts={facts} onChange={(on) => void updateSettings({ floorLong: on })} />
          <SummaryRow id="sport-duur" title="Duur aanpassen na een sport" facts={facts} onClick={() => setInner('sport-duur')} />
        </BundleSheet>
      )}
      {sheet === 'bundel-testloop' && (
        <BundleSheet eyebrow="Mijn week" title="Testloop" line="Hoe een test telt en wanneer hij komt." onClose={close}>
          <SummaryRow id="test-stilstaan" title="Stilstaan bij een testloop" facts={facts} onClick={() => setInner('test-stilstaan')} />
          <SummaryRow id="test-rust" title="Rust voor een test" facts={facts} onClick={() => setInner('test-rust')} />
          <SummaryRow id="drempel-uit-test" title="Drempel uit je test" facts={facts} onClick={() => setInner('drempel-uit-test')} />
          <SummaryRow id="test-zonder-band" title="Test zonder borstband" facts={facts} onClick={() => setInner('test-zonder-band')} />
          {/* Turned on after Liever niet the proposal comes back. Turned off there is no proposal and no test in your
              run; your series is kept. */}
          <SummaryRow id="korte-test" title="Korte test" facts={facts} onChange={(on) => void changeShortTest(on)} />
        </BundleSheet>
      )}
      {inner === 'test-rust' && (
        <ChoiceFromDef def={CHOICES.testRust} value={resolveTestRest(settings.testRest)} onPick={(v) => { if (v !== resolveTestRest(settings.testRest)) void plan.changeSetting(`Rust voor een test: ${choiceShort('testRust', v)}`, { testRest: v }, `Een testloop staat nu minstens ${v} uur na een zware loop- of beendag.`); }} onClose={closeInner} />
      )}
      {inner === 'drempel-uit-test' && (
        <ChoiceFromDef def={CHOICES.drempelUitTest} value={resolveLthrFactor(settings.lthrFactor)} onPick={(v) => void updateSettings({ lthrFactor: v })} onClose={closeInner} />
      )}
      {inner === 'test-zonder-band' && (
        <ChoiceFromDef def={CHOICES.testZonderBand} value={resolveNoStrapTest(settings.noStrapTest)} onPick={(v) => void updateSettings({ noStrapTest: v })} onClose={closeInner} />
      )}
      {inner === 'test-stilstaan' && (
        <ChoiceFromDef def={CHOICES.testStilstaan} value={resolveTestStops(settings.testStops)} onPick={(v) => void updateSettings({ testStops: v })} onClose={closeInner} />
      )}
      {sheet === 'ambitie' && (
        <ChoiceFromDef
          def={CHOICES.ambitie}
          value={facts.ambition.chosen}
          onPick={(v) => { if (v !== facts.ambition.chosen) void plan.changeSetting(`Ambitie: ${choiceShort('ambitie', v)}`, { ambition: v }, 'Volgt je nieuwe ambitie.'); }}
          onClose={close}
          footer={
            <>
              {facts.ambition.chosen !== facts.ambition.effective && facts.ambition.reason && (
                <p className="st-hint" style={{ marginLeft: 0, color: 'var(--color-warning)' }}>{`Nu tijdelijk Standaard. ${facts.ambition.reason} Gaat het weer goed, dan staat Stevig vanzelf weer aan.`}</p>
              )}
              <div style={{ marginTop: 16 }}>
                <SettingsList>
                  <SummaryRow id="lange-loop" title="Groei van de lange loop" facts={facts} onClick={() => setInner('lange-loop')} />
                  <SummaryRow id="aanloop-wedstrijd" title={racePrepText.setting.title} facts={facts} onClick={() => setInner('aanloop-wedstrijd')} />
                </SettingsList>
              </div>
            </>
          }
        />
      )}
      {inner === 'aanloop-wedstrijd' && (
        <ChoiceFromDef
          def={CHOICES.aanloopWedstrijd}
          value={resolveRaceLeadInMode(settings.raceLeadInMode)}
          onPick={(v) => {
            if (v === resolveRaceLeadInMode(settings.raceLeadInMode)) return;
            // 'plan' also removes the preparation you approved: through a proposal, with undo.
            void plan.changeSetting(`${racePrepText.setting.title}: ${choiceShort('aanloopWedstrijd', v)}`, { raceLeadInMode: v, ...(v === 'plan' ? { raceLeadIn: undefined } : {}) }, racePrepText.setting.follows, { alwaysAsk: true });
          }}
          onClose={closeInner}
        />
      )}
      {inner === 'lange-loop' && (() => {
        const current = resolveLongRunGrowth(settings.longRunGrowth);
        const pick = (v: ReturnType<typeof resolveLongRunGrowth>) => {
          if (v === current) return;
          void plan.changeSetting(
            `Groei van de lange loop: ${choiceShort('langeLoopGroei', v)}`,
            { longRunGrowth: v },
            v === 'fast' ? FAST_GROWTH_WARNING : 'Volgt je keuze voor de groei van de lange loop.',
          );
        };
        const main = { ...CHOICES.langeLoopGroei, options: CHOICES.langeLoopGroei.options.filter((o) => o.value !== 'fast') };
        const fast = CHOICES.langeLoopGroei.options.filter((o) => o.value === 'fast').map((o) => ({ value: o.value, label: o.label, note: o.note }));
        return (
          <ChoiceFromDef
            def={main}
            value={current}
            onPick={pick}
            onClose={closeInner}
            footer={
              <div style={{ marginTop: 16 }}>
                <button type="button" className="st-more" aria-expanded={advancedGrowth || current === 'fast'} onClick={() => setAdvancedGrowth((v) => !v)}>
                  <span>Geavanceerd</span>
                </button>
                {(advancedGrowth || current === 'fast') && (
                  <>
                    <ChoiceList label="Geavanceerd" options={fast} value={current} onPick={pick} />
                    <p className="st-hint" style={{ marginLeft: 0 }}>{FAST_GROWTH_WARNING}</p>
                  </>
                )}
              </div>
            }
          />
        );
      })()}
      {sheet === 'korter-vandaag' && (
        <ChoiceFromDef def={CHOICES.korterVandaag} value={resolveShorterToday(settings.shorterToday)} onPick={(v) => void updateSettings({ shorterToday: v })} onClose={close} />
      )}
      {sheet === 'lichterbenen' && (
        <ChoiceFromDef
          def={CHOICES.lichterbenen}
          value={resolveLegEase(settings)}
          onPick={(v) => void updateSettings({ legEase: v })}
          onClose={close}
          footer={
            rowShown('lichterbenen-hoe', facts) ? (
              <div style={{ marginTop: 16 }}>
                <SettingsList>
                  <SummaryRow id="lichterbenen-hoe" title="Hoe licht" facts={facts} onClick={() => setInner('lichterbenen-hoe')} />
                </SettingsList>
              </div>
            ) : undefined
          }
        />
      )}
      {inner === 'lichterbenen-hoe' && <ChoiceFromDef def={CHOICES.lichterbenenHoe} value={resolveLegEaseHow(settings)} onPick={(v) => void updateSettings({ legEaseHow: v })} onClose={closeInner} />}
      {plan.impact}
      {rhythmOpen && rhythm?.restDayRhythm && (
        <ProposalSheet
          advice={rhythm}
          eyebrow={`Rustdag · ${WEEKDAYS_NL[rhythm.restDayRhythm.restDay - 1]}`}
          previewPass={(sessions) => planPreviewPass(sessions, undefined, rhythm.restDayRhythm!.restDay)}
          leave={settings.leavePeriods}
          notes={['Wat je zelf verplaatste of al afvinkte, je tochten en een test of wedstrijd die je vastzette.']}
          listUntil={addDays(mondayOfWeek(todayISO()), 13)}
          onRespond={async (response) => {
            await respondToAdvice(rhythm, response);
            setRhythmOpen(false);
            setRestNote(response === 'accepted' ? 'Gelukt, het staat in je planning. Onderin zie je wat er veranderde en kun je het ongedaan maken.' : 'Je rustdag en je planning blijven zoals ze waren.');
          }}
          onClose={() => setRhythmOpen(false)}
        />
      )}
      {restPlan && (
        <ProposalSheet
          advice={{
            id: `restday:${restPlan.restDay}`,
            trigger: 'plan_update',
            ruleId: 'REST-DAY',
            title: 'Zo ziet je planning eruit',
            effect: restPlan.proposal.consequences,
            why: restPlan.proposal.explanation,
            priority: 0,
            proposal: restPlan.proposal,
          }}
          eyebrow={`Rustdag · ${WEEKDAYS_NL[restPlan.restDay - 1]}`}
          previewPass={(sessions) => planPreviewPass(sessions, undefined, restPlan.restDay)}
          leave={settings.leavePeriods}
          notes={['Wat je zelf verplaatste of al afvinkte, je tochten en een test of wedstrijd die je vastzette.']}
          listUntil={addDays(mondayOfWeek(todayISO()), 13)}
          onRespond={async (response) => {
            if (response === 'accepted') {
              await applyRestDay(restPlan);
              setRestNote('Gelukt, het staat in je planning. Onderin zie je wat er veranderde en kun je het ongedaan maken.');
            } else setRestNote('Je rustdag en je planning blijven zoals ze waren.');
          }}
          onClose={() => setRestPlan(null)}
        />
      )}
    </>
  );
}
