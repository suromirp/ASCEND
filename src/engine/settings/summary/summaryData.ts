// What the rows of data and guides say.

import { LANGUAGE_LIST } from '../../../text/language';
import { phoneText } from '../../../text/phone';
import { settingsText } from '../../../text/settings';
import { locationSummary } from '../locationSetting';
import { choiceShort } from '../../../data/settingsChoices';
import { resolveLanguage } from '../languageSettings';
import { adviceDifferences } from '../settingsDiff';
import { noticesNeed, permissionRows, permissionsSummary } from '../../core/deviceNotices';
import { backupAge, backupAgoText } from '../settingsAttention';
import { formatBytes } from '../../integrations/streamPack';
import { resolveStreamsBackup, streamsInBackupBytes } from '../../integrations/streamsBackup';
import { backupWhereText, resolveAutoBackup } from '../../integrations/autoBackup';
import { resolveProposalTidyMonths } from '../../planning/proposalTidy';
import { storageUseText } from '../../core/storageUse';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { deviceOf } from './summaryFormat';

// With an amber dot and a count when something you chose misses a permission. In the browser the protected storage
// counts too.
function permissionsRow(f: SettingsFacts): RowSummary {
  if (f.device === 'unknown') return { value: 'Onbekend', dim: true };
  const d = deviceOf(f);
  if (!d) return { value: 'Even kijken', dim: true };
  const rows = permissionRows(d, noticesNeed(f.settings, d));
  // Your location stands in the same sheet, so "Alles aan" counts it too.
  const sum = permissionsSummary(rows, (!d.timed && f.storage === 'not_protected' ? 1 : 0) + (locationSummary(f.settings).checked ? 0 : 1));
  const warn = rows.find((r) => r.warn);
  return { value: sum.value, ...(!sum.warn && sum.value !== 'Alles aan' ? { dim: true } : {}), ...(sum.warn ? { dot: 'warn' as const, sub: `${warn?.id === 'wekker' ? 'Exacte wekker' : 'Toestemming voor meldingen'} staat uit` } : {}) };
}

// When the last attempt failed the row gets an amber dot; the line with what you can do is below the group.
function autoBackupRow(f: SettingsFacts): RowSummary {
  const frequency = resolveAutoBackup(f.settings.autoBackup);
  if (frequency === 'off') return { value: choiceShort('autoBackup', frequency), dim: true };
  const when = frequency === 'weekly' ? 'Zondagavond' : 'Elke avond';
  const folder = f.autoBackup?.folder;
  const sub = f.autoBackup?.failure ? (f.autoBackup.failure === 'unread' ? phoneText.backupUnreadSub : 'De laatste keer lukte het niet') : folder ? `${when}, in ${folder}` : `${when}, met een kaart op Vandaag`;
  return { value: choiceShort('autoBackup', frequency), sub, ...(f.autoBackup?.failure ? { dot: 'warn' as const } : {}) };
}

export function dataRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;
  const age = backupAge(s.lastExportedAt, f.today);

  switch (rowId) {
    case 'locatie':
      return locationSummary(s);
    case 'toestemmingen':
      return permissionsRow(f);
    case 'bundel-onderhoud':
      return { sub: 'Bijwerken, opruimen, opnieuw rekenen' };
    // The space warning stays visible on the row that holds it.
    case 'bundel-opslag': {
      const space = dataRow('ruimte-app', f);
      return { sub: space?.dot ? space.sub : 'Ruimte, kopieën en reeksen', dot: space?.dot };
    }
    case 'auto-bijwerken':
      return { checked: s.autoUpdate !== false };
    case 'datavelden-bekijken':
      return { sub: 'Welke pagina\'s je op je horloge zet' };
    case 'backup': {
      const where = age.days !== null ? backupWhereText(f.autoBackup?.where, f.phone?.appleMobile) : undefined;
      return { value: backupAgoText(age), dim: age.level === 'never', ...(where ? { sub: where } : {}) };
    }
    case 'auto-backup':
      return autoBackupRow(f);
    case 'backupmap':
      if (f.autoBackup?.platform === 'app' && f.autoBackup.folder) {
        // The row has room for the last folder, the line below it for the whole way.
        const path = f.autoBackup.folder.split(' > ');
        return { value: path[path.length - 1], ...(path.length > 1 ? { sub: f.autoBackup.folder } : {}) };
      }
      return f.folderSupported ? { value: f.folderChosen ? 'Gekozen' : 'Niet gekozen', dim: !f.folderChosen } : {};
    case 'opslag':
      if (f.storage === 'protected') return { value: 'Ja' };
      if (f.storage === 'not_protected') return { value: 'Nee', dim: true };
      return f.storage === 'unsupported' ? { value: 'Niet mogelijk', dim: true } : {};
    case 'momentopnamen':
      return { value: String(f.snapshots), dim: f.snapshots === 0 };
    case 'ochtend-backup':
      return { checked: s.morningInBackup !== false, sub: s.morningInBackup !== false ? 'Ook je slaap en hartslag gaan mee' : undefined };
    case 'reeksen-bewaren':
      return { checked: s.keepStreams !== false };
    case 'reeksen-backup': {
      const choice = resolveStreamsBackup(s);
      const sub = f.streamsBytes === undefined || choice === 'none'
        ? undefined
        : f.streamsBytes > 0
          ? `Maakt de back-up hoogstens ongeveer ${formatBytes(streamsInBackupBytes(f.streamsBytes))} groter`
          : 'Nog geen reeksen bewaard';
      return { value: choiceShort('reeksenBackup', choice), dim: choice === 'none', sub };
    }
    case 'voorstellen-opruimen': {
      const months = resolveProposalTidyMonths(s.proposalTidyMonths);
      return { value: choiceShort('voorstellenOpruimen', months), dim: months === 0 };
    }
    case 'ruimte-app': {
      const use = storageUseText(f.storageUse, deviceOf(f)?.timed === true);
      return use ? { value: use.value, sub: use.sub, dim: use.dim, dot: use.tight ? 'warn' : undefined } : {};
    }
    case 'reeksen-ruimte':
      return f.streamsBytes === undefined ? {} : { value: formatBytes(f.streamsBytes), dim: f.streamsBytes === 0 };
    case 'aangepast': {
      const n = adviceDifferences(s).length;
      if (n === 0) return { value: '0', hidden: true };
      return { value: String(n), hidden: false, sub: n === 1 ? '1 keuze anders dan het advies' : `${n} keuzes anders dan het advies` };
    }
    case 'taal':
      return { value: choiceShort('taal', resolveLanguage(s)), ...(LANGUAGE_LIST.some((l) => l.code === resolveLanguage(s) && 'incomplete' in l) ? { sub: settingsText.languageIncomplete } : {}) };
    case 'versie':
      return { value: f.buildLabel };
    case 'startniveau':
    case 'herbouwen':
    case 'wissen':
      return {};
    default:
      return undefined;
  }
}
