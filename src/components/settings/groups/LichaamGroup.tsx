import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BundleSheet } from './BundleSheet';
import { useAppData } from '../../../state/AppDataContext';
import { SettingsSection } from '../SettingsList';
import { FigureSheet, HeartRateSheet, WeightSheet } from './LichaamSheets';
import { OorzaakSheet, VastgelegdSheet } from './WatSpeeldeErSheets';
import { ChoiceFromDef } from './ChoiceFromDef';
import { CHOICES } from '../../../data/settingsChoices';
import { resolveIntensityCounting } from '../../../engine/intensitySettings';
import { resolveReentry } from '../../../engine/reentry';
import { resolveSleepNeed } from '../../../engine/sleepPattern';
import { SummaryRow } from './SummaryRow';
import type { GroupProps } from './types';
import { usePlanSettingChange } from '../usePlanSettingChange';
import { addLegDecision, changesPlanningFactor } from '../../../engine/legIndexLearning';
import type { AppSettings } from '../../../storage/database';

// Lichaam: je gewicht (komt zoveel mogelijk vanzelf uit Health Connect of MacroFactor), je hartslag, je blessures
// (die staan op het scherm Lichaam) en of het figuur daar een man of een vrouw is.
export function LichaamGroup({ facts, reload, sheet, setSheet }: GroupProps) {
  const navigate = useNavigate();
  const { updateSettings, settings } = useAppData();
  const close = () => setSheet(null);
  // Een keuze in het blad Wat speelde er opent haar onderblad bovenop dat blad.
  const [inner, setInner] = useState<string | null>(null);
  const closeInner = () => setInner(null);
  const plan = usePlanSettingChange();
  // Je eigen beenindex: Uit en Standaard zetten een rij met factor 1 (bestaande rijen blijven). Verandert dat de
  // factor waarmee de planning rekent, dan eerst het voorstel met Akkoord; aan zetten verandert de factor niet.
  async function legLearningTo(to: 'aan' | 'uit' | 'standaard') {
    const patch: Partial<AppSettings> = to === 'aan'
      ? { legIndexLearning: undefined }
      : { legFactorLog: addLegDecision(settings.legFactorLog, to, 1, new Date().toISOString()), ...(to === 'uit' ? { legIndexLearning: 'uit' as const } : {}) };
    if (changesPlanningFactor(settings, { ...settings, ...patch })) {
      await plan.changeSetting(to === 'uit' ? 'Beenindex leert: uit' : 'Beenindex terug naar de standaard', patch, 'De index rekent weer zoals het model.');
    } else {
      await updateSettings(patch);
    }
  }
  return (
    <>
      <SettingsSection>
        <SummaryRow id="lichaamsgewicht" title="Lichaamsgewicht" facts={facts} onClick={() => setSheet('lichaamsgewicht')} />
        <SummaryRow id="gewicht-kaart" title="Gewicht op Je stand" facts={facts} onChange={(on) => void updateSettings({ weightCard: on })} />
        <SummaryRow id="vetpercentage" title="Vetpercentage tonen" facts={facts} onChange={(on) => void updateSettings({ showBodyFat: on })} />
        <SummaryRow id="hartslag" title="Hartslag" facts={facts} onClick={() => setSheet('hartslag')} />
        <SummaryRow id="blessures" title="Blessures" facts={facts} onClick={() => navigate('/lichaam')} />
        <SummaryRow id="figuur" title="Figuur" facts={facts} onClick={() => setSheet('figuur')} />
      </SettingsSection>
      <SettingsSection>
        <SummaryRow id="bundel-wat" title="Wat speelde er" facts={facts} onClick={() => setSheet('bundel-wat')} />
      </SettingsSection>
      <SettingsSection>
        <SummaryRow id="bundel-signalen" title="Signalen uit je gegevens" facts={facts} onClick={() => setSheet('bundel-signalen')} />
      </SettingsSection>
      <SettingsSection title="Je stand">
        <SummaryRow id="intensiteit" title="Intensiteit tellen" facts={facts} onClick={() => setSheet('intensiteit')} />
        <SummaryRow id="tempo-stukken" title="Tempo uit stabiele stukken" facts={facts} onChange={(on) => void updateSettings({ tempoStablePieces: on })} />
      </SettingsSection>
      <SettingsSection title="Na een pauze">
        <SummaryRow id="rustiger-instap" title="Rustiger instap na een pauze" facts={facts} onClick={() => setSheet('rustiger-instap')} />
      </SettingsSection>
      <SettingsSection title="Onderweg">
        <SummaryRow id="eten-onderweg" title="Eten onderweg" facts={facts} onChange={(on) => void updateSettings({ fuelOnTheGo: on })} />
      </SettingsSection>
      {sheet === 'lichaamsgewicht' && <WeightSheet health={facts.healthConnect} reload={reload} onClose={close} />}
      {sheet === 'hartslag' && <HeartRateSheet onClose={close} />}
      {sheet === 'intensiteit' && <ChoiceFromDef def={CHOICES.intensiteit} value={resolveIntensityCounting(settings)} onPick={(v) => void updateSettings({ intensityCounting: v })} onClose={close} />}
      {sheet === 'figuur' && <FigureSheet onClose={close} />}
      {sheet === 'rustiger-instap' && <ChoiceFromDef def={CHOICES.rustigerInstap} value={resolveReentry(settings.reentry)} onPick={(v) => void updateSettings({ reentry: v })} onClose={close} />}
      {sheet === 'bundel-wat' && (
        <BundleSheet eyebrow="Lichaam" title="Wat speelde er" line="Je eigen aantekeningen bij een training of een dag." onClose={close}>
          <SummaryRow id="wat-teken" title="Training wijkt af" facts={facts} onChange={(on) => void updateSettings({ influenceSign: on })} />
          <SummaryRow id="wat-oorzaak" title="Mogelijke oorzaak" facts={facts} onClick={() => setInner('wat-oorzaak')} />
          <SummaryRow id="wat-overzicht" title="Op Je stand" facts={facts} onChange={(on) => void updateSettings({ influenceOverview: on })} />
          <SummaryRow id="wat-test" title="Test verschuiven" facts={facts} onChange={(on) => void updateSettings({ influenceTestMove: on })} />
          <SummaryRow id="wat-namen" title="Voorbeelden bij naam noemen" facts={facts} onChange={(on) => void updateSettings({ influenceNames: on })} />
          <SummaryRow id="wat-vastgelegd" title="Vastgelegd" facts={facts} onClick={() => setInner('wat-vastgelegd')} />
        </BundleSheet>
      )}
      {sheet === 'bundel-signalen' && (
        <BundleSheet eyebrow="Lichaam" title="Signalen uit je gegevens" line="Wat opvalt in je ochtenden, je trainingen en het weer, als melding. Je planning verandert alleen na Akkoord." onClose={close}>
          {plan.note && <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, color: 'var(--color-ink)' }} role="status">{plan.note}</p>}
          <SummaryRow id="vroeg-ziek" title="Vroeg ziek zien" facts={facts} onChange={(on) => void updateSettings({ illnessSigns: on })} />
          <SummaryRow id="vroeg-ziek-een" title="Eén duidelijke ochtend" facts={facts} onChange={(on) => void updateSettings({ illnessSignsOneMorning: on })} />
          <SummaryRow id="ochtendregel" title="Twee van drie" facts={facts} onChange={(on) => void updateSettings({ morningRule: on })} />
          <SummaryRow id="weekdag-patroon" title="Patronen per weekdag" facts={facts} onChange={(on) => void updateSettings({ weekdayPattern: on })} />
          <SummaryRow id="hitte-tempo" title="Hitte bij je tempo" facts={facts} onChange={(on) => void updateSettings({ heatPace: on })} />
          <SummaryRow id="klimtempo" title="Je klimtempo" facts={facts} onChange={(on) => void updateSettings({ climbPace: on })} />
          <SummaryRow id="beenindex-leert" title="Beenindex leert van je ochtenden" facts={facts} onChange={(on) => void legLearningTo(on ? 'aan' : 'uit')} />
          <SummaryRow id="beenindex-standaard" title="Beenindex terug naar de standaard" facts={facts} onClick={() => void legLearningTo('standaard')} />
          <SummaryRow id="etappetijd-eigen" title="Etappetijd op je eigen tempo" facts={facts} onChange={(on) => void updateSettings({ stageOwnPace: on })} />
          <SummaryRow id="tempocurve" title="Tempocurve tussen testen" facts={facts} onChange={(on) => void updateSettings({ paceCurve: on })} />
          <SummaryRow id="wennen-warmte" title="Wennen aan warmte" facts={facts} onChange={(on) => void updateSettings({ heatAcclimation: on })} />
          <SummaryRow id="bergweer" title="Bergweer op hoogte" facts={facts} onChange={(on) => void updateSettings({ mountainWeather: on })} />
          <SummaryRow id="slaap-patroon" title="Slaap als patroon" facts={facts} onChange={(on) => void updateSettings({ sleepPattern: on })} />
          <SummaryRow id="slaap-genoeg" title="Genoeg slaap voor jou" facts={facts} onClick={() => setInner('slaap-genoeg')} />
          <SummaryRow id="ochtend-voorstel" title="Voorstel bij een slechte ochtend" facts={facts} onChange={(on) => void updateSettings({ morningProposal: on })} />
          <SummaryRow id="luchtkwaliteit" title="Luchtkwaliteit" facts={facts} onChange={(on) => void updateSettings({ airQuality: on })} />
        </BundleSheet>
      )}
      {plan.impact}
      {inner === 'slaap-genoeg' && <ChoiceFromDef def={CHOICES.slaapGenoeg} value={resolveSleepNeed(settings.sleepNeedMinutes)} onPick={(v) => void updateSettings({ sleepNeedMinutes: v })} onClose={closeInner} />}
      {inner === 'wat-oorzaak' && <OorzaakSheet onClose={closeInner} />}
      {inner === 'wat-vastgelegd' && <VastgelegdSheet onClose={closeInner} />}
    </>
  );
}
