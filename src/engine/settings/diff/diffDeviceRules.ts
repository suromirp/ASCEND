// Watch, links, storage and backups.

import { resolveLegLearning } from '../../body/legIndexLearning';
import { choiceShort } from '../../../data/settingsChoices';
import { locationEnabled } from '../locationSetting';
import { AUTO_BACKUP_ADVICE, AUTO_BACKUP_KEEP_ADVICE, resolveAutoBackup, resolveAutoBackupKeep } from '../../integrations/autoBackup';
import { resolveCalmRun, resolveWatchHrMode } from '../../integrations/watchHeartRate';
import { DEFAULT_STREAMS_BACKUP, resolveStreamsBackup } from '../../integrations/streamsBackup';
import { DEFAULT_PROPOSAL_TIDY_MONTHS, resolveProposalTidyMonths } from '../../planning/proposalTidy';
import { DEFAULT_OLD_RUNS_MONTHS, resolveOldRunsMonths } from '../../integrations/oldRunsImport';
import type { AdviceRule } from './diffTypes';
import { onOff, flag, choice } from './diffBuilders';

export const DEVICE_RULES: AdviceRule[] = [
  flag('horloge-gedaan-weghalen', 'watchRemoveDone'),
  flag('horloge-eigen-workout', 'watchPlaceWorkout'),
  flag('horloge-wandel-hartslag', 'watchWalkBpm'),
  flag('korte-test-horloge', 'shortTestWatch'),
  {
    id: 'horloge-status',
    differs: (s) => s.showWatchStatus === false || s.showWatchStatusOnWeek === false,
    value: (s) => onOff(s.showWatchStatus !== false && s.showWatchStatusOnWeek !== false),
    reset: () => ({ showWatchStatus: undefined, showWatchStatusOnWeek: undefined }),
  },
  choice('horloge-voorvoegsel', 'watchNamePrefix', 'voorvoegsel'),
  {
    id: 'horloge-hartslag',
    differs: (s) => resolveWatchHrMode({ mode: s.watchHeartRate }) !== 'ascend',
    value: (s) => choiceShort('hartslagHorloge', resolveWatchHrMode({ mode: s.watchHeartRate })),
    reset: () => ({ watchHeartRate: undefined }),
  },
  {
    id: 'horloge-rustige-loop',
    differs: (s) => resolveCalmRun({ calmRun: s.watchCalmRun }),
    value: (s) => onOff(resolveCalmRun({ calmRun: s.watchCalmRun })),
    reset: () => ({ watchCalmRun: undefined }),
  },
  flag('macrofactor-gewicht', 'weightFromMacroFactor'),
  flag('health-connect-gewicht', 'weightFromHealthConnect'),
  flag('datavelden', 'watchFieldsShown'),
  flag('strava-tekst', 'stravaText'),
  choice('strava-tekst-inhoud', 'stravaTextParts', 'stravaInhoud'),
  flag('tempo-stukken', 'tempoStablePieces'),
  flag('eten-onderweg', 'fuelOnTheGo'),
  flag('reeksen-bewaren', 'keepStreams'),
  {
    id: 'locatie',
    differs: (s) => locationEnabled(s),
    value: (s) => onOff(locationEnabled(s)),
    reset: () => ({ locationOn: false }),
  },
  flag('vroeg-ziek', 'illnessSigns'),
  flag('vroeg-ziek-een', 'illnessSignsOneMorning'),
  flag('hitte-tempo', 'heatPace'),
  flag('weekdag-patroon', 'weekdayPattern'),
  flag('luchtkwaliteit', 'airQuality'),
  flag('ochtendregel', 'morningRule'),
  flag('ochtend-voorstel', 'morningProposal'),
  flag('bergweer', 'mountainWeather'),
  flag('wennen-warmte', 'heatAcclimation'),
  flag('tempocurve', 'paceCurve'),
  flag('etappetijd-eigen', 'stageOwnPace'),
  flag('klimtempo', 'climbPace'),
  {
    // Off adds a row with the default. Back to on can make an old factor count again (a backup without that row), so
    // this has `plan: true` and goes through the proposal (engine/body/legIndexLearning.ts).
    id: 'beenindex-leert', plan: true,
    differs: (s) => resolveLegLearning(s.legIndexLearning) !== 'aan',
    value: (s) => onOff(resolveLegLearning(s.legIndexLearning) === 'aan'),
    reset: () => ({ legIndexLearning: undefined }),
  },
  flag('horloge-stil', 'watchSilence'),
  flag('horloge-soort', 'watchKindCheck'),
  flag('ochtend-backup', 'morningInBackup'),
  {
    id: 'reeksen-backup',
    differs: (s) => resolveStreamsBackup(s) !== DEFAULT_STREAMS_BACKUP,
    value: (s) => choiceShort('reeksenBackup', resolveStreamsBackup(s)),
    reset: () => ({ streamsBackup: undefined, streamsInBackup: undefined }),
  },
  {
    id: 'auto-backup',
    differs: (s) => resolveAutoBackup(s.autoBackup) !== AUTO_BACKUP_ADVICE,
    value: (s) => choiceShort('autoBackup', resolveAutoBackup(s.autoBackup)),
    reset: () => ({ autoBackup: undefined }),
  },
  {
    id: 'backup-bewaren',
    differs: (s) => resolveAutoBackupKeep(s.autoBackupKeep) !== AUTO_BACKUP_KEEP_ADVICE,
    value: (s) => choiceShort('autoBackupKeep', resolveAutoBackupKeep(s.autoBackupKeep)),
    reset: () => ({ autoBackupKeep: undefined }),
  },
  {
    id: 'voorstellen-opruimen',
    differs: (s) => resolveProposalTidyMonths(s.proposalTidyMonths) !== DEFAULT_PROPOSAL_TIDY_MONTHS,
    value: (s) => choiceShort('voorstellenOpruimen', resolveProposalTidyMonths(s.proposalTidyMonths)),
    reset: () => ({ proposalTidyMonths: undefined }),
  },
  {
    id: 'oude-lopen-periode',
    differs: (s) => resolveOldRunsMonths(s.oldRunsMonths) !== DEFAULT_OLD_RUNS_MONTHS,
    value: (s) => choiceShort('oudeLopenPeriode', resolveOldRunsMonths(s.oldRunsMonths)),
    reset: () => ({ oldRunsMonths: undefined }),
  },
];
