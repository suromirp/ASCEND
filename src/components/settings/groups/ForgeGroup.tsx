import { LevelModeSheet } from '../../forge/LevelModeSheet';
import { LevelSheet } from '../../forge/LevelSheet';
import { useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES } from '../../../data/settingsChoices';
import { RIR_SNEL_UIT_KOST } from '../../../engine/settingsDefs/forge';
import { PAGE_ROWS } from '../../../data/settingsLayout';
import { resolveExerciseArt } from '../../../engine/exerciseArtSettings';
import { resolveForgeLayout } from '../../../engine/forgeLayout';
import { resolveForgeLogView } from '../../../engine/forgeLog';
import { resolveBreakAsk, resolveLeftAfter } from '../../../engine/forgeSession';
import { resolveTimeCap } from '../../../engine/forgeTimeCap';
import { resolveStrengthSettings, withProfile } from '../../../engine/strengthSettings';
import { SettingsEmpty, SettingsRow, SettingsSection } from '../SettingsList';
import { AddOnSheet, GymProfileSheet, MachineListSheet } from './ToestelSheets';
import { BarsSheet, DurationSheet, PlatesSheet, RackSheet, StackSheet } from './ForgeSheets';
import { BundleSheet } from './BundleSheet';
import { TrainingStyleSheet } from './TrainingStyleSheet';
import { WarmupGearSheet } from './WarmupGearSheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { RestSoundSheet } from './RestSoundSheet';
import { SummaryRow } from './SummaryRow';
import { KrachtblokSheet } from '../../forge/KrachtblokSheet';
import { useStrengthBlock } from '../../forge/useStrengthBlock';
import { NO_BLOCK_LINE } from '../../../engine/strengthTraining';
import { anyShown, rowShown } from './rowShown';
import { writeStrengthPatch, type StrengthPatch } from '../../../storage/strengthPatchWrite';
import type { GroupProps } from './types';

// De rijen van Geavanceerd, uit de verklaringen (engine/settingsDefs/forge.ts).
const ADVANCED = PAGE_ROWS.forge.advanced;

// Forge: kracht meerekenen, wat je bijhoudt, de voorstellen en je sportschool. Elke keuze heeft
// het advies als standaard (docs/beslissingen/2026-10-22-alles-instelbaar.md). Keuzes die bij
// elkaar horen staan achter één rij met een blad (docs/beslissingen/2026-10-26-instellingen-opruimen.md);
// wat bij een andere keuze hoort verschijnt pas als die aan staat (data/settingsLayout.ts).
// De titel volgt de instelling Woorden: Gewoon zegt Over, Precies zegt RIR (engine/forgeWords.ts).
const rirTitle = (words: 'plain' | 'jargon'): string => (words === 'jargon' ? 'RIR vooraf invullen' : 'Over vooraf invullen');

export function ForgeGroup({ facts, sheet, setSheet }: GroupProps) {
  const { settings, updateSettings } = useAppData();
  const s = resolveStrengthSettings(settings.strengthModel);
  // Alleen het eigen veld op wat vers in de opslag staat; forgePlan en de niveauregels blijven (Warden fase 5, punt 3).
  // Daarna neemt het scherm de opslag over met de lege patch. Lukt het schrijven niet, dan leest het scherm toch wat er
  // staat: de schakelaar springt zichtbaar terug naar de opgeslagen stand in plaats van een stand te tonen die niet
  // bewaard is.
  const save = (patch: StrengthPatch) => {
    writeStrengthPatch(patch).then(() => updateSettings({}), () => updateSettings({})).catch(() => undefined);
  };
  // Een keuze in een blad opent haar onderblad bovenop dat blad.
  const [inner, setInner] = useState<string | null>(null);
  // Het blad Krachtblok: dezelfde plek als op Ascend en Forge (components/forge/KrachtblokSheet.tsx).
  const [blokOpen, setBlokOpen] = useState(false);
  const block = useStrengthBlock();
  const close = () => setSheet(null);
  const closeInner = () => setInner(null);
  const advancedTitles = [
    rowShown('bundel-rekenmodel', facts) && 'Rekenmodel',
    rowShown('bundel-invullen', facts) && 'Bij het invullen',
    rowShown('trainingsduur', facts) && 'Trainingsduur',
    rowShown('forge-tijdsgrens', facts) && 'Hoogstens per krachttraining',
    rowShown('forge-niet-past', facts) && 'Als het niet past',
    rowShown('forge-bergspieren', facts) && 'Spieren voor de berg',
  ].filter(Boolean).join(', ');

  return (
    <>
      <SettingsSection>
        <SummaryRow id="forge" title="Kracht meerekenen" facts={facts} onChange={(on) => save({ enabled: on })} />
        <SettingsRow id="forge-krachtblok" title="Krachtblok" sub={block.factLine ?? NO_BLOCK_LINE} onClick={() => setBlokOpen(true)} />
      </SettingsSection>
      {blokOpen && <KrachtblokSheet onClose={() => setBlokOpen(false)} />}

      {s.enabled ? (
        <SettingsSection title="Voorstellen">
          <SummaryRow id="forge-volgorde" title="Eerst ophogen" facts={facts} onClick={() => setSheet('forge-volgorde')} />
          <SummaryRow id="forge-opwarmen" title="Opwarmen" facts={facts} onClick={() => setSheet('forge-opwarmen')} />
          <SummaryRow id="forge-opwarmbereik" title="Opwarmen per" facts={facts} onClick={() => setSheet('forge-opwarmbereik')} />
          <SummaryRow id="bundel-weergave" title="Weergave op Forge" facts={facts} onClick={() => setSheet('bundel-weergave')} />
          <SummaryRow id="forge-ijkset" title="IJkset" facts={facts} onClick={() => setSheet('forge-ijkset')} />
          <SummaryRow id="forge-slim" title="Slim of vast" facts={facts} onClick={() => setSheet('forge-slim')} />
          <SummaryRow id="forge-doel" title="Waar train je kracht voor" facts={facts} onClick={() => setSheet('forge-doel')} />
        </SettingsSection>
      ) : (
        <SettingsSection title="Voorstellen">
          <SettingsEmpty text="Uit. Zet Kracht meerekenen aan voor een voorstel per oefening." />
        </SettingsSection>
      )}

      <SettingsSection title="In de sportschool">
        <SummaryRow id="bundel-rusttimer" title="Rusttimer" facts={facts} onClick={() => setSheet('bundel-rusttimer')} />
        <SummaryRow id="forge-scherm" title="Scherm aan tijdens je training" facts={facts} onChange={(on) => save({ keepScreenOn: on })} />
        <SummaryRow id="forge-bijsturen" title="Bijsturen in de training" facts={facts} onChange={(on) => save({ adjustLive: on })} />
        <SummaryRow id="forge-spotter" title="Zonder spotter" facts={facts} onChange={(on) => save({ noSpotter: on })} />
        <SummaryRow id="forge-afvinken-doel" title="Afvinken telt als het doel" facts={facts} onChange={(on) => save({ assumedCounts: on })} />
        <SummaryRow id="forge-rir-snel" title="Hoeveel over na een set" facts={facts} onClick={() => setInner('forge-rir-snel')} />
        <SummaryRow id="bundel-sportschool" title="Je sportschool" facts={facts} onClick={() => setSheet('bundel-sportschool')} />
      </SettingsSection>

      {anyShown(ADVANCED, facts) && (
        <SettingsSection advancedTitles={advancedTitles} advanced={
          <>
            <SummaryRow id="trainingsduur" title="Trainingsduur" facts={facts} onClick={() => setSheet('trainingsduur')} />
            <SummaryRow id="forge-tijdsgrens" title="Hoogstens per krachttraining" facts={facts} onClick={() => setSheet('forge-tijdsgrens')} />
            <SummaryRow id="forge-niet-past" title="Als het niet past" facts={facts} onClick={() => setSheet('forge-niet-past')} />
            <SummaryRow id="bundel-rekenmodel" title="Rekenmodel" facts={facts} onClick={() => setSheet('bundel-rekenmodel')} />
            <SummaryRow id="bundel-invullen" title="Bij het invullen" facts={facts} onClick={() => setSheet('bundel-invullen')} />
            <SummaryRow id="forge-bergspieren" title="Spieren voor de berg" facts={facts} onClick={() => setSheet('forge-bergspieren')} />
          </>
        }>
          {null}
        </SettingsSection>
      )}

      {/* De bladen met meer keuzes. */}
      {sheet === 'bundel-rusttimer' && (
        <BundleSheet eyebrow="Forge" title="Rusttimer" line="Na elke werkset en na je laatste opwarmset." onClose={close}>
          <SummaryRow id="forge-rust" title="Rusttimer vanzelf" facts={facts} onChange={(on) => save({ restAuto: on })} />
          <SummaryRow id="forge-rusttijd" title="Rusttijd" facts={facts} onClick={() => setInner('forge-rusttijd')} />
          <SummaryRow id="forge-rust-wissel" title="Rust bij een nieuwe oefening" facts={facts} onClick={() => setInner('forge-rust-wissel')} />
          <SummaryRow id="forge-signaal" title="Signaal als de rust om is" facts={facts} onClick={() => setInner('forge-signaal')} />
          <SummaryRow id="forge-geluid" title="Geluid na de rust" facts={facts} onClick={() => setInner('forge-geluid')} />
          <SummaryRow id="forge-volume" title="Volume van de rustbel" facts={facts} onClick={() => setInner('forge-volume')} />
          <SummaryRow id="forge-vooraf" title="Vooraankondiging" facts={facts} onChange={(on) => save({ restPreTick: on })} />
          <SummaryRow id="forge-oefening-klank" title="Klank bij nieuwe oefening" facts={facts} onChange={(on) => save({ restNextExercise: on })} />
        </BundleSheet>
      )}
      {sheet === 'bundel-weergave' && (
        <BundleSheet eyebrow="Forge" title="Weergave op Forge" line="Wat de pagina Forge laat zien." onClose={close}>
          <SummaryRow id="forge-1rm" title="Geschatte 1RM tonen" facts={facts} onChange={(on) => save({ showOneRm: on })} />
          <SummaryRow id="forge-kent-je" title="Hoe goed kent Forge je" facts={facts} onChange={(on) => save({ knowsYou: on })} />
          <SummaryRow id="forge-weergave" title="Forge toont" facts={facts} onClick={() => setInner('forge-weergave')} />
          <SummaryRow id="forge-vergelijken" title="Vergelijken met" facts={facts} onClick={() => setInner('forge-vergelijken')} />
          <SummaryRow id="forge-extras" title="Wat er verder veranderde" facts={facts} onChange={(on) => save({ showExtras: on })} />
          <SummaryRow id="forge-lijntjes" title="Lijntjes in de lijst" facts={facts} onChange={(on) => save({ showTrendLines: on })} />
          <SummaryRow id="forge-volgorde-lijst" title="Volgorde van de oefeningen" facts={facts} onClick={() => setInner('forge-volgorde-lijst')} />
          <SummaryRow id="forge-woorden" title="Woorden in Forge" facts={facts} onClick={() => setInner('forge-woorden')} />
          <SummaryRow id="forge-plaatjes" title="Plaatjes bij oefeningen" facts={facts} onClick={() => setInner('forge-plaatjes')} />
          <SummaryRow id="forge-uitleg-open" title="Uitleg standaard uitgeklapt" facts={facts} onChange={(on) => void updateSettings({ guideOpen: on })} />
        </BundleSheet>
      )}
      {sheet === 'bundel-rekenmodel' && (
        <BundleSheet eyebrow="Forge" title="Rekenmodel" line="Hoe Forge rekent. Het advies is meestal goed." onClose={close}>
          <SummaryRow id="forge-rekent-mee" title="Forge rekent mee" facts={facts} onChange={(on) => save({ reckon: on })} />
          <SummaryRow id="forge-zwaarder" title="Zwaarder voorstellen in de training" facts={facts} onClick={() => setInner('forge-zwaarder')} />
          <SummaryRow id="forge-sets" title="Werksets" facts={facts} onClick={() => setInner('forge-sets')} />
          <SummaryRow id="forge-vermoeidheid" title="Vermoeidheid per set" facts={facts} onClick={() => setInner('forge-vermoeidheid')} />
          <SummaryRow id="forge-gelaten-doel" title="Gelaten doel telt als antwoord" facts={facts} onChange={(on) => save({ leftCounts: on })} />
          <SummaryRow id="forge-tussen-oefeningen" title="Vermoeidheid tussen oefeningen" facts={facts} onChange={(on) => save({ crossFatigue: on })} />
          <SummaryRow id="forge-pauze" title="Na een pauze lichter beginnen" facts={facts} onChange={(on) => save({ lighterAfterBreak: on })} />
          <SummaryRow id="forge-bereik" title="Bereik verbreden" facts={facts} onChange={(on) => save({ widenRange: on })} />
          <SummaryRow id="forge-schatting" title="Sets die meetellen" facts={facts} onClick={() => setInner('forge-schatting')} />
          <SummaryRow id="forge-inkorten" title="Wat eerst weggaat" facts={facts} onClick={() => setInner('forge-inkorten')} />
          <SummaryRow id="forge-leren" title="Gewichten van toestellen" facts={facts} onClick={() => setInner('forge-leren')} />
          {rowShown('forge-plekken', facts) && <SummaryRow id="forge-plekken" title="Plekken voor nadruk" facts={facts} onClick={() => setInner('forge-plekken')} />}
          {rowShown('forge-sets-per-training', facts) && <SummaryRow id="forge-sets-per-training" title="Sets per training" facts={facts} onClick={() => setInner('forge-sets-per-training')} />}
          {rowShown('forge-niveau', facts) && <SummaryRow id="forge-niveau" title="Krachttraining ervaring" facts={facts} onClick={() => setInner('forge-niveau')} />}
          {rowShown('forge-niveau-stand', facts) && <SummaryRow id="forge-niveau-stand" title="Niveau bijhouden" facts={facts} onClick={() => setInner('forge-niveau-stand')} />}
          {rowShown('forge-benen-sparen', facts) && <SummaryRow id="forge-benen-sparen" title="Benen sparen bij veel lopen" facts={facts} onChange={(on) => save({ spareLegs: on })} />}
          {rowShown('forge-lichte-week', facts) && <SummaryRow id="forge-lichte-week" title="Lichte week" facts={facts} onChange={(on) => save({ lightWeek: on })} />}
          {rowShown('forge-lichte-week-max', facts) && <SummaryRow id="forge-lichte-week-max" title="Hoogstens zoveel weken ertussen" facts={facts} onClick={() => setInner('forge-lichte-week-max')} />}
          {rowShown('forge-lichte-week-sets', facts) && <SummaryRow id="forge-lichte-week-sets" title="Hoeveel lichter" facts={facts} onClick={() => setInner('forge-lichte-week-sets')} />}
          {rowShown('forge-rustig-terug', facts) && <SummaryRow id="forge-rustig-terug" title="Minder sets na een pauze" facts={facts} onChange={(on) => save({ restartAfterBreak: on })} />}
          {rowShown('forge-rustig-terug-dagen', facts) && <SummaryRow id="forge-rustig-terug-dagen" title="Na hoeveel dagen" facts={facts} onClick={() => setInner('forge-rustig-terug-dagen')} />}
          {rowShown('forge-opbouw', facts) && <SummaryRow id="forge-opbouw" title="Rustig opbouwen bij een nieuw blok" facts={facts} onChange={(on) => save({ rampOn: on })} />}
          {rowShown('forge-opbouw-stap', facts) && <SummaryRow id="forge-opbouw-stap" title="Hoeveel erbij per week" facts={facts} onClick={() => setInner('forge-opbouw-stap')} />}
          {rowShown('forge-minder-nadruk', facts) && <SummaryRow id="forge-minder-nadruk" title="Minder nadruk bij veel lopen" facts={facts} onChange={(on) => save({ fewerPlacesWhenRunning: on })} />}
          {rowShown('forge-herhalingen-doel', facts) && <SummaryRow id="forge-herhalingen-doel" title="Herhalingen volgen je doel" facts={facts} onChange={(on) => save({ repsFollowAim: on })} />}
        </BundleSheet>
      )}
      {sheet === 'bundel-invullen' && (
        <BundleSheet eyebrow="Forge" title="Bij het invullen" line="Wat het workoutscherm voor je doet." onClose={close}>
          <SummaryRow id="forge-oefeningen" title="Oefeningen in een training" facts={facts} onClick={() => setInner('forge-oefeningen')} />
          <SummaryRow id="forge-verloop" title="Verloop toont" facts={facts} onClick={() => setInner('forge-verloop')} />
          <SummaryRow id="forge-onderbreking" title="Lange onderbreking vragen na" facts={facts} onClick={() => setInner('forge-onderbreking')} />
          <SummaryRow id="forge-concept" title="Training bewaren als concept na" facts={facts} onClick={() => setInner('forge-concept')} />
          <SummaryRow id="forge-vegen" title="Vegen om te verwijderen" facts={facts} onChange={(on) => void updateSettings({ forgeSwipeDelete: on })} />
          <SummaryRow id="forge-rir-vooraf" title={rirTitle(s.words)} facts={facts} onClick={() => setInner('forge-rir-vooraf')} />
          <SummaryRow id="forge-stappen" title="Stappen bij calisthenics" facts={facts} onChange={(on) => save({ ladderRow: on })} />
          <SummaryRow id="forge-netjes" title="Ging het netjes?" facts={facts} onChange={(on) => save({ askClean: on })} />
          <SummaryRow id="forge-band" title="Band bij optrekken en dip" facts={facts} onChange={(on) => save({ askBand: on })} />
          <SummaryRow id="forge-stapvoorstel" title="Stap voorstellen" facts={facts} onChange={(on) => save({ stepProposal: on })} />
          <SummaryRow id="forge-soort" title="Calisthenics per training" facts={facts} onClick={() => setInner('forge-soort')} />
          <SummaryRow id="forge-doorvoeren" title="Wijzigingen doorvoeren" facts={facts} onClick={() => setInner('forge-doorvoeren')} />
          <SummaryRow id="forge-schijven" title="Schijven bij de set tonen" facts={facts} onChange={(on) => save({ showPlates: on })} />
          <SummaryRow id="forge-opwarmset-later" title="Opwarmset later dempen" facts={facts} onChange={(on) => save({ warmupMuted: on })} />
        </BundleSheet>
      )}
      {sheet === 'forge-tijdsgrens' && (
        <BundleSheet eyebrow="Forge" title="Hoogstens per krachttraining" line="Het advies: de hele training tonen, met kern, bijwerk en extra. Met een grens gaat eerst bijwerk weg." onClose={close}>
          <SummaryRow id="forge-grens-kracht" title="Gewone krachttraining" facts={facts} onClick={() => setInner('forge-grens-kracht')} />
          <SummaryRow id="forge-grens-been" title="Beendag" facts={facts} onClick={() => setInner('forge-grens-been')} />
          <SummaryRow id="forge-samenvoegen-grens" title="Hoogstens bij samenvoegen" facts={facts} onClick={() => setInner('forge-samenvoegen-grens')} />
        </BundleSheet>
      )}
      {sheet === 'forge-bergspieren' && (
        <BundleSheet eyebrow="Forge" title="Spieren voor de berg" line="Bij een bergdoel. Een oefening komt er alleen bij na Akkoord." onClose={close}>
          <SummaryRow id="forge-bergspieren-aan" title="Spieren voor de berg" facts={facts} onChange={(on) => save({ mountainMuscles: on })} />
          {rowShown('forge-enkel', facts) && <SummaryRow id="forge-enkel" title="Enkel en evenwicht" facts={facts} onChange={(on) => save({ mountainBalance: on })} />}
        </BundleSheet>
      )}
      {sheet === 'bundel-sportschool' && (
        <BundleSheet eyebrow="Forge" title="Je sportschool" line="Wat er in je sportschool ligt. Forge stelt alleen gewichten voor die kunnen." onClose={close}>
          <SummaryRow id="gym-profiel" title="Sportschool" facts={facts} onClick={() => setInner('gym-profiel')} />
          <SummaryRow id="forge-marge" title="Marge in een andere sportschool" facts={facts} onClick={() => setInner('forge-marge')} />
          <SummaryRow id="spotterrek" title="Veiligheidsarmen" facts={facts} onChange={(on) => save((m) => withProfile(m, { spotterRack: on ? true : undefined }))} />
          <SummaryRow id="opwarm-gereedschap" title="Warming-up" facts={facts} onClick={() => setInner('opwarm-gereedschap')} />
          <SummaryRow id="opwarm-timer" title="Timer bij de warming-up" facts={facts} onClick={() => setInner('opwarm-timer')} />
          <SummaryRow id="stangen" title="Stangen" facts={facts} onClick={() => setInner('stangen')} />
          <SummaryRow id="schijven" title="Schijven" facts={facts} onClick={() => setInner('schijven')} />
          <SummaryRow id="dumbbells" title="Dumbbells" facts={facts} onClick={() => setInner('dumbbells')} />
          <SummaryRow id="forge-dumbbells" title="Dumbbells in je log" facts={facts} onClick={() => setInner('forge-dumbbells')} />
          <SummaryRow id="kabels" title="Kabels en toestellen" facts={facts} onClick={() => setInner('kabels')} />
          <SummaryRow id="toestelgewichten" title="Standen per toestel" facts={facts} onClick={() => setInner('toestelgewichten')} />
          <SummaryRow id="standen-onthouden" title="Standen onthouden" facts={facts} onChange={(on) => save({ learnStands: on })} />
          <SummaryRow id="tussengewichten" title="Tussengewichten" facts={facts} onClick={() => setInner('tussengewichten')} />
        </BundleSheet>
      )}

      {/* Keuzes van een rij op de pagina. */}
      {sheet === 'trainingsduur' && <DurationSheet onClose={close} />}
      {sheet === 'forge-volgorde' && <ChoiceFromDef def={CHOICES.volgorde} value={s.progression} onPick={(v) => save({ progression: v })} onClose={close} />}
      {sheet === 'forge-opwarmen' && <ChoiceFromDef def={CHOICES.opwarmen} value={s.warmup} onPick={(v) => save({ warmup: v })} onClose={close} />}
      {sheet === 'forge-ijkset' && <ChoiceFromDef def={CHOICES.ijkset} value={s.calibrationMode} onPick={(v) => save({ calibrationMode: v, calibration: v !== 'uit' })} onClose={close} />}
      {sheet === 'forge-slim' && <ChoiceFromDef def={CHOICES.forgeModus} value={s.forgeMode} onPick={(v) => save({ forgeMode: v })} onClose={close} />}
      {sheet === 'forge-doel' && <ChoiceFromDef def={CHOICES.krachtDoel} value={s.strengthAim} onPick={(v) => save({ strengthAim: v })} onClose={close} />}
      {sheet === 'forge-niet-past' && <ChoiceFromDef def={CHOICES.alsHetNietPast} value={s.forgeWhenStuck} onPick={(v) => save({ forgeWhenStuck: v })} onClose={close} />}
      {inner === 'forge-samenvoegen-grens' && <ChoiceFromDef def={CHOICES.samenvoegenGrens} value={s.mergeCap} onPick={(v) => save({ mergeCap: v })} onClose={closeInner} />}
      {sheet === 'forge-opwarmbereik' && <ChoiceFromDef def={CHOICES.opwarmbereik} value={s.warmupScope} onPick={(v) => save({ warmupScope: v })} onClose={close} />}

      {/* Keuzes in een blad: een onderblad bovenop. */}
      {inner === 'forge-oefeningen' && <ChoiceFromDef def={CHOICES.forgeOefeningen} value={resolveForgeLayout(settings)} onPick={(v) => void updateSettings({ forgeLayout: v })} onClose={closeInner} />}
      {inner === 'forge-verloop' && <ChoiceFromDef def={CHOICES.forgeVerloop} value={resolveForgeLogView(settings)} onPick={(v) => void updateSettings({ forgeLogView: v })} onClose={closeInner} />}
      {inner === 'forge-grens-kracht' && <ChoiceFromDef def={CHOICES.grensKracht} value={resolveTimeCap(settings).strength} onPick={(v) => void updateSettings({ forgeCapStrength: v })} onClose={closeInner} />}
      {inner === 'forge-grens-been' && <ChoiceFromDef def={CHOICES.grensBeen} value={resolveTimeCap(settings).legs} onPick={(v) => void updateSettings({ forgeCapLegs: v })} onClose={closeInner} />}
      {inner === 'forge-onderbreking' && <ChoiceFromDef def={CHOICES.forgeOnderbreking} value={resolveBreakAsk(settings)} onPick={(v) => void updateSettings({ forgeLongBreak: v })} onClose={closeInner} />}
      {inner === 'forge-concept' && <ChoiceFromDef def={CHOICES.forgeConcept} value={resolveLeftAfter(settings)} onPick={(v) => void updateSettings({ forgeLeftAfter: v })} onClose={closeInner} />}
      {inner === 'forge-plaatjes' && <ChoiceFromDef def={CHOICES.plaatjes} value={resolveExerciseArt(settings)} onPick={(v) => void updateSettings({ exerciseArt: v })} onClose={closeInner} />}
      {inner === 'forge-weergave' && <ChoiceFromDef def={CHOICES.forgeWeergave} value={s.oneRmView} onPick={(v) => save({ oneRmView: v })} onClose={closeInner} />}
      {inner === 'forge-vergelijken' && <ChoiceFromDef def={CHOICES.forgeVergelijken} value={s.compareWeeks} onPick={(v) => save({ compareWeeks: v })} onClose={closeInner} />}
      {inner === 'forge-woorden' && <ChoiceFromDef def={CHOICES.forgeWoorden} value={s.words} onPick={(v) => save({ words: v })} onClose={closeInner} />}
      {inner === 'forge-volgorde-lijst' && <ChoiceFromDef def={CHOICES.forgeVolgorde} value={s.listSort} onPick={(v) => save({ listSort: v })} onClose={closeInner} />}
      {inner === 'forge-sets' && <ChoiceFromDef def={CHOICES.werksets} value={s.workSets} onPick={(v) => save({ workSets: v })} onClose={closeInner} />}
      {inner === 'forge-rir-snel' && <ChoiceFromDef def={CHOICES.rirSnel} value={s.quickRirMode} onPick={(v) => save({ quickRirMode: v, quickRir: v !== 'uit' })} onClose={closeInner} footer={s.quickRirMode === 'uit' && !s.leftCounts ? <p className="st-hint" style={{ marginLeft: 0, color: 'var(--color-warning)' }}>{RIR_SNEL_UIT_KOST}</p> : undefined} />}
      {inner === 'forge-rir-vooraf' && <ChoiceFromDef def={s.words === 'jargon' ? CHOICES.rirVooraf : { ...CHOICES.rirVooraf, title: rirTitle('plain'), line: 'Wat er in het veld Over van een werkset staat voor je iets invult.' }} value={s.rirPrefill} onPick={(v) => save({ rirPrefill: v })} onClose={closeInner} />}
      {inner === 'forge-doorvoeren' && <ChoiceFromDef def={CHOICES.doorvoeren} value={s.carryMode} onPick={(v) => save({ carryMode: v })} onClose={closeInner} />}
      {inner === 'forge-vermoeidheid' && <ChoiceFromDef def={CHOICES.vermoeidheid} value={s.fatigue} onPick={(v) => save({ fatigue: v })} onClose={closeInner} />}
      {inner === 'forge-marge' && <ChoiceFromDef def={CHOICES.sportschoolMarge} value={s.gymMarginPct as 0 | 5 | 10 | 15 | 20} onPick={(v) => save({ gymMarginPct: v })} onClose={closeInner} />}
      {inner === 'forge-inkorten' && <ChoiceFromDef def={CHOICES.volgordeInkorten} value={s.forgeTrimOrder} onPick={(v) => save({ forgeTrimOrder: v })} onClose={closeInner} />}
      {inner === 'forge-schatting' && <ChoiceFromDef def={CHOICES.schatting} value={s.estimateUpTo as 12 | 15 | 20} onPick={(v) => save({ estimateUpTo: v })} onClose={closeInner} />}
      {inner === 'forge-geluid' && (
        <RestSoundSheet value={s.restSound} volume={s.restVolume} alert={s.restAlert} onPick={(v) => save({ restSound: v })} onClose={closeInner} />
      )}
      {inner === 'forge-volume' && <ChoiceFromDef def={CHOICES.rustvolume} value={s.restVolume} onPick={(v) => save({ restVolume: v })} onClose={closeInner} />}
      {inner === 'forge-rusttijd' && <ChoiceFromDef def={CHOICES.rusttijd} value={s.restLength} onPick={(v) => save({ restLength: v })} onClose={closeInner} />}
      {inner === 'forge-rust-wissel' && <ChoiceFromDef def={CHOICES.rustWissel} value={s.restSwitch} onPick={(v) => save({ restSwitch: v })} onClose={closeInner} />}
      {inner === 'forge-signaal' && <ChoiceFromDef def={CHOICES.restsignaal} value={s.restAlert} onPick={(v) => save({ restAlert: v })} onClose={closeInner} />}
      {inner === 'forge-plekken' && <ChoiceFromDef def={CHOICES.plekkenNadruk} value={s.focusPlaces} onPick={(v) => save({ focusPlaces: v })} onClose={closeInner} />}
      {inner === 'forge-sets-per-training' && <ChoiceFromDef def={CHOICES.setsPerTraining} value={s.setsPerSession} onPick={(v) => save({ setsPerSession: v })} onClose={closeInner} />}
      {inner === 'forge-lichte-week-max' && <ChoiceFromDef def={CHOICES.lichteWeekMax} value={s.lightWeekMax} onPick={(v) => save({ lightWeekMax: v })} onClose={closeInner} />}
      {inner === 'forge-lichte-week-sets' && <ChoiceFromDef def={CHOICES.lichteWeekSets} value={s.lightWeekSets} onPick={(v) => save({ lightWeekSets: v })} onClose={closeInner} />}
      {inner === 'forge-rustig-terug-dagen' && <ChoiceFromDef def={CHOICES.rustigTerugDagen} value={s.restartDays} onPick={(v) => save({ restartDays: v })} onClose={closeInner} />}
      {inner === 'forge-opbouw-stap' && <ChoiceFromDef def={CHOICES.opbouwStap} value={s.rampStep} onPick={(v) => save({ rampStep: v })} onClose={closeInner} />}
      {inner === 'forge-niveau' && <LevelSheet onClose={closeInner} />}
      {inner === 'forge-niveau-stand' && <LevelModeSheet onClose={closeInner} />}
      {inner === 'forge-leren' && <ChoiceFromDef def={CHOICES.forgeLeren} value={s.stackWeights} onPick={(v) => save({ stackWeights: v })} onClose={closeInner} />}
      {inner === 'opwarm-gereedschap' && <WarmupGearSheet onClose={closeInner} />}
      {inner === 'forge-zwaarder' && <ChoiceFromDef def={CHOICES.zwaarder} value={s.heavierMode} onPick={(v) => save({ heavierMode: v, adjustHeavier: v !== 'uit' })} onClose={closeInner} />}
      {inner === 'opwarm-timer' && <ChoiceFromDef def={CHOICES.opwarmTimer} value={s.warmupTimer} onPick={(v) => save({ warmupTimer: v })} onClose={closeInner} />}
      {inner === 'forge-dumbbells' && <ChoiceFromDef def={CHOICES.dumbbellLog} value={s.dumbbellLog} onPick={(v) => save({ dumbbellLog: v })} onClose={closeInner} />}
      {inner === 'forge-soort' && <TrainingStyleSheet onClose={closeInner} />}
      {inner === 'stangen' && <BarsSheet onClose={closeInner} />}
      {inner === 'schijven' && <PlatesSheet onClose={closeInner} />}
      {inner === 'dumbbells' && <RackSheet onClose={closeInner} />}
      {inner === 'kabels' && <StackSheet onClose={closeInner} />}
      {inner === 'gym-profiel' && <GymProfileSheet onClose={closeInner} />}
      {inner === 'toestelgewichten' && <MachineListSheet onClose={closeInner} />}
      {inner === 'tussengewichten' && <AddOnSheet onClose={closeInner} />}
    </>
  );
}
