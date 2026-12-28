import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BundleSheet } from './BundleSheet';
import { useAppData } from '../../../state/AppDataContext';
import { SettingsList, SettingsSection } from '../SettingsList';
import { Eyebrow } from '../../core/ui';
import { resolveAfterRunQuestions } from '../../../engine/running/afterRun';
import type { InsightTopicSwitch, RunDetailScreenSettings, RunFormSwitch, RunInsightSettings } from '../../../engine/running/runInsightSettings';
import { anyShown, rowShown } from './rowShown';
import { FigureSheet, WeightSheet } from './BodySheets';
import { HeartRateSheet } from './HeartRateSheet';
import { CauseSheet, RecordedSheet } from './CauseSheets';
import { ChoiceFromDef } from './ChoiceFromDef';
import { CHOICES } from '../../../data/settingsChoices';
import { resolveIntensityCounting } from '../../../engine/settings/intensitySettings';
import { resolveReentry } from '../../../engine/body/reentry';
import { resolveSleepNeed } from '../../../engine/body/sleepPattern';
import { SummaryRow } from './SummaryRow';
import { ShownPointer } from '../ShownPointer';
import { resolveBodyCheck } from '../../../engine/body/bodyCheckSettings';
import type { GroupProps } from './types';
import { useLegLearningSwitch } from '../useLegLearningSwitch';

export function BodyGroup({ facts, reload, sheet, setSheet }: GroupProps) {
  const navigate = useNavigate();
  const { updateSettings, settings } = useAppData();
  const close = () => setSheet(null);
  // A choice in the sheet about your notes opens its own sheet on top of it.
  const [inner, setInner] = useState<string | null>(null);
  const closeInner = () => setInner(null);
  const { note, impact, legLearningTo } = useLegLearningSwitch();
  const setInsight = (patch: Partial<RunInsightSettings>) => void updateSettings({ runInsight: { ...settings.runInsight, ...patch } });
  const setDetail = (patch: Partial<RunDetailScreenSettings>) => setInsight({ detail: { ...settings.runInsight?.detail, ...patch } });
  const setForm = (key: RunFormSwitch, on: boolean) => setDetail({ form: { ...settings.runInsight?.detail?.form, [key]: on } });
  const setTopic = (topic: InsightTopicSwitch, on: boolean) => setInsight({ topics: { ...settings.runInsight?.topics, [topic]: on } });
  return (
    <>
      <SettingsSection title="Jij">
        <SummaryRow id="lichaamsgewicht" title="Lichaamsgewicht" facts={facts} onClick={() => setSheet('lichaamsgewicht')} />
        <SummaryRow id="hartslag" title="Hartslag" facts={facts} onClick={() => setSheet('hartslag')} />
        <SummaryRow id="figuur" title="Figuur" facts={facts} onClick={() => setSheet('figuur')} />
        <SummaryRow id="blessures" title="Blessures" facts={facts} onClick={() => navigate('/lichaam')} />
        <SummaryRow id="bundel-signalen" title="Signalen en herstel" facts={facts} onClick={() => setSheet('bundel-signalen')} />
        <SummaryRow id="bundel-wat" title="Wat speelde er" facts={facts} onClick={() => setSheet('bundel-wat')} />
      </SettingsSection>
      {note && <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, color: 'var(--color-ink)' }} role="status">{note}</p>}
      {sheet === 'lichaamsgewicht' && <WeightSheet health={facts.healthConnect} reload={reload} onClose={close} />}
      {sheet === 'hartslag' && <HeartRateSheet live={rowShown('live-hartslag', facts)} onClose={close} />}
      {sheet === 'intensiteit' && <ChoiceFromDef def={CHOICES.intensiteit} value={resolveIntensityCounting(settings)} onPick={(v) => void updateSettings({ intensityCounting: v })} onClose={close} />}
      {sheet === 'figuur' && <FigureSheet onClose={close} />}
      {inner === 'rustiger-instap' && <ChoiceFromDef def={CHOICES.rustigerInstap} value={resolveReentry(settings.reentry)} onPick={(v) => void updateSettings({ reentry: v })} onClose={closeInner} />}
      {sheet === 'bundel-wat' && (
        <BundleSheet eyebrow="Lijf en horloge" title="Wat speelde er" line="Je eigen aantekeningen bij een training of een dag." onClose={close} footer={<div style={{ marginTop: 16 }}><SettingsList><ShownPointer place="ascend" onLeave={close} /></SettingsList></div>}>
          <SummaryRow id="wat-oorzaak" title="Mogelijke oorzaak" facts={facts} onClick={() => setInner('wat-oorzaak')} />
          <SummaryRow id="wat-namen" title="Voorbeelden bij naam noemen" facts={facts} onChange={(on) => void updateSettings({ influenceNames: on })} />
          <SummaryRow id="wat-vastgelegd" title="Vastgelegd" facts={facts} onClick={() => setInner('wat-vastgelegd')} />
        </BundleSheet>
      )}
      {sheet === 'bundel-signalen' && (
        <BundleSheet eyebrow="Lijf en horloge" title="Signalen en herstel" line="Welke vragen je krijgt en hoe de app met herstel omgaat." onClose={close}>
          <SummaryRow id="lijfvraag" title="Hoe voelt je lijf?" facts={facts} onClick={() => setInner('lijfvraag')} />
          <SummaryRow id="vragen-na-loop" title="Vragen na je loop" facts={facts} onClick={() => setInner('vragen-na-loop')} />
          <SummaryRow id="slaap-genoeg" title="Genoeg slaap voor jou" facts={facts} onClick={() => setInner('slaap-genoeg')} />
          <SummaryRow id="rustiger-instap" title="Rustiger instap na een pauze" facts={facts} onClick={() => setInner('rustiger-instap')} />
          <SummaryRow id="vroeg-ziek-een" title="Vroeg ziek zien: één duidelijke ochtend" facts={facts} onChange={(on) => void updateSettings({ illnessSignsOneMorning: on })} />
          <SummaryRow id="beenindex-standaard" title="Beenindex terug naar de standaard" facts={facts} onClick={() => void legLearningTo('standaard')} />
        </BundleSheet>
      )}
      {inner === 'vragen-na-loop' && <ChoiceFromDef def={CHOICES.vragenNaLoop} value={resolveAfterRunQuestions(settings.afterRunQuestions)} onPick={(v) => void updateSettings({ afterRunQuestions: v })} onClose={closeInner} />}
      {sheet === 'bundel-inzicht' && (
        <BundleSheet eyebrow="Lijf en horloge" title="Inzicht na een training" line="Hoogstens twee regels over wat beter ging en waar je op moet letten." onClose={close}>
          <SummaryRow id="loop-efficientie" title="Efficiëntie" facts={facts} onChange={(on) => setTopic('efficiency', on)} />
          <SummaryRow id="loop-langedagen" title="Lange dagen" facts={facts} onChange={(on) => setTopic('longDays', on)} />
          <SummaryRow id="loop-berg" title="Bergop en bergaf" facts={facts} onChange={(on) => setTopic('climbing', on)} />
          <SummaryRow id="loop-vorm" title="Pas en vorm" facts={facts} onChange={(on) => setTopic('form', on)} />
          <SummaryRow id="borstband" title="Hartslag van de borstband" facts={facts} onChange={(on) => setInsight({ chestStrap: on })} />
        </BundleSheet>
      )}
      {sheet === 'bundel-run-detail' && (
        <BundleSheet eyebrow="Lijf en horloge" title="Run in detail" line="Je loop kilometer na kilometer, vanuit het logblad." onClose={close}>
          {anyShown(['loopvorm-cadans', 'loopvorm-grondcontact', 'loopvorm-staplengte', 'loopvorm-oscillatie', 'loopvorm-balans'], facts) && (
            <div style={{ marginTop: 16 }}>
              <Eyebrow>Loopvorm tonen</Eyebrow>
              <SettingsList>
                <SummaryRow id="loopvorm-cadans" title="Cadans" facts={facts} onChange={(on) => setForm('cadence', on)} />
                <SummaryRow id="loopvorm-grondcontact" title="Grondcontact" facts={facts} onChange={(on) => setForm('stanceTimeMs', on)} />
                <SummaryRow id="loopvorm-staplengte" title="Staplengte" facts={facts} onChange={(on) => setForm('stepLengthM', on)} />
                <SummaryRow id="loopvorm-oscillatie" title="Op en neer" facts={facts} onChange={(on) => setForm('oscillationMm', on)} />
                <SummaryRow id="loopvorm-balans" title="Balans" facts={facts} onChange={(on) => setForm('stanceBalanceLeftPct', on)} />
              </SettingsList>
            </div>
          )}
        </BundleSheet>
      )}
      {impact}
      {inner === 'lijfvraag' && <ChoiceFromDef def={CHOICES.lijfvraag} value={resolveBodyCheck(settings)} onPick={(v) => void updateSettings({ bodyCheck: v })} onClose={closeInner} />}
      {inner === 'slaap-genoeg' && <ChoiceFromDef def={CHOICES.slaapGenoeg} value={resolveSleepNeed(settings.sleepNeedMinutes)} onPick={(v) => void updateSettings({ sleepNeedMinutes: v })} onClose={closeInner} />}
      {inner === 'wat-oorzaak' && <CauseSheet onClose={closeInner} />}
      {inner === 'wat-vastgelegd' && <RecordedSheet onClose={closeInner} />}
    </>
  );
}
