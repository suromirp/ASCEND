// What each group says on the overview.

import { kgLabel } from '../../../utils/kg';
import { choiceShort } from '../../../data/settingsChoices';
import { type SettingsPageId } from '../../../data/settingsLayout';
import { resolveStrengthSettings } from '../../forge/program/strengthSettings/strengthSettings';
import { strengthTrainingOn } from '../../forge/program/strengthTraining';
import { DEFAULT_ENABLED_SPORTS, SPORT_LABEL, type Sport } from '../../history/sports';
import { backupAge } from '../settingsAttention';
import { goalTitle } from '../settingsStatus';
import { settingsText } from '../../../text/settings';
import { shownOff } from './summaryShown';
import { isRowPending, isRowUnknown } from '../settingsPending';
import type { SettingsFacts } from './summaryTypes';
import { SPORTS, WEEKDAYS_SHORT, listNL, lower, plural, restDayIndex, trainingDays, weekShapeDays, weekWithoutStrength } from './summaryFormat';

const LONG_MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const dayOf = (iso: string) => Number(iso.slice(8, 10));
const monthIndex = (iso: string) => Number(iso.slice(5, 7)) - 1;
export const longDate = (iso: string): string => `${dayOf(iso)} ${LONG_MONTHS[monthIndex(iso)]}`;

function sportState(f: SettingsFacts, sport: Sport) {
  const on = { ...DEFAULT_ENABLED_SPORTS, ...f.settings.enabledSports }[sport];
  const perWeek = f.settings.sportFrequency?.[sport];
  return { on, perWeek };
}

interface GroupSummary { value?: string; sub: string; dim?: boolean; dot?: 'ok' | 'no' }

export function groupSummary(page: SettingsPageId, f: SettingsFacts): GroupSummary {
  const group = groupSummaryNow(page, f);
  if (isRowPending(page, f.pending)) return { value: 'Bezig…', sub: '', dim: true };
  if (isRowUnknown(page, f.unknown)) return { value: 'Onbekend', sub: '', dim: true };
  return group;
}

function groupSummaryNow(page: SettingsPageId, f: SettingsFacts): GroupSummary {
  const s = f.settings;
  switch (page) {
    case 'planning': {
      const n = weekShapeDays(f)?.length ?? (trainingDays(f) || 6);
      const fixed = SPORTS.flatMap((sp) => {
        const st = sportState(f, sp);
        return st.on && st.perWeek ? [`${SPORT_LABEL[sp]} ${st.perWeek}× per week`] : [];
      });
      const enabled = SPORTS.filter((sp) => sportState(f, sp).on);
      const sub = fixed.length > 0
        ? fixed.slice(0, 1).join('')
        : enabled.length > 0
          ? `${listNL(enabled.map((sp, i) => (i === 0 ? SPORT_LABEL[sp] : lower(SPORT_LABEL[sp]))))}, weekschema`
          : 'Geen sport ingepland';
      return { value: `Rust ${WEEKDAYS_SHORT[restDayIndex(f)]}, ${plural(n, 'dag', 'dagen')}`, sub };
    }
    case 'doel': {
      const treks = f.treks;
      const goal = f.goal ?? f.raceGoal;
      // A goal without treks needs no value: the line below names it.
      const value = treks > 0 ? plural(treks, 'tocht', 'tochten') : goal ? (f.goal && f.mainIsTrek ? 'Alleen je doel' : undefined) : 'Geen doel';
      const sub = goal
        ? `${goalTitle(goal.name)} op ${longDate(goal.date)}${f.position ? `, ${lower(f.position.phaseName)}` : ''}`
        : 'Kies een doel om naartoe te plannen';
      return { value, dim: treks === 0, sub };
    }
    case 'forge': {
      const forge = resolveStrengthSettings(s.strengthModel);
      const sub = `Eerst ${lower(choiceShort('volgorde', forge.progression))}, opwarmen ${lower(choiceShort('opwarmen', forge.warmup))}`;
      // Without strength in your week "Aan" would say that you do it; what you can set stays on the page.
      if (forge.enabled && (!strengthTrainingOn(s) || weekWithoutStrength(s))) return { value: settingsText.notInWeek, dim: true, sub };
      return forge.enabled
        ? { value: 'Aan', sub }
        : { value: 'Uit', dim: true, sub: `Sportschool: ${plural(forge.profile.barsKg.length, 'stang', 'stangen')}, ${plural(forge.profile.platesKg.length, 'schijf', 'schijven')}` };
    }
    case 'lichaam': {
      const hr = s.heartRate ?? {};
      const hrText = hr.lthr ? `Drempel ${hr.lthr} bpm` : hr.maxHr ? `Max ${hr.maxHr} bpm` : 'Hartslag niet ingevuld';
      const inj = f.activeInjuries > 0 ? plural(f.activeInjuries, 'blessure', 'blessures') : 'geen blessures';
      return {
        value: f.weight ? kgLabel(f.weight.kg, 1) : 'Niet ingevuld',
        dim: !f.weight,
        // A watch that could not be read is said here too, so it is not only one tap deeper.
        sub: f.watchUnreadable ? 'Horloge niet te lezen' : `${hrText}, ${inj}`,
      };
    }
    case 'app': {
      const age = backupAge(s.lastExportedAt, f.today);
      const value = age.days === null ? settingsText.groups.noBackup : age.days === 0 ? 'Vandaag' : age.days === 1 ? 'Gisteren' : `${age.days} dagen`;
      return {
        value,
        dim: age.level === 'never',
        sub: f.snapshots > 0 ? `Back-up en ${plural(f.snapshots, 'kopie', 'kopieën')}` : 'Back-up, meldingen, weer en routes',
      };
    }
    case 'laat-zien': {
      const off = shownOff(f).length;
      return { value: off === 0 ? settingsText.shown.allOn : settingsText.shown.off(off), sub: settingsText.shown.line };
    }
    case 'gidsen':
      return { sub: 'Weer, kennis, datavelden en bronnen' };
  }
}
