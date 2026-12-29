// What the rows of Vandaag say.

import { lockShows } from '../forgeLockSetting';
import { resolveShorterToday } from '../../today/shorterToday';
import { resolveJourneyOnToday } from '../../today/yourDay';
import { resolveAfterRunQuestions } from '../../running/afterRun';
import { choiceShort } from '../../../data/settingsChoices';
import { matchTodayProfile, TODAY_PROFILE_SHORT } from '../settingsProfiles';
import { resolveOverviews } from '../overviewSettings';
import { resolveMorningNotice, type NoticeSupport } from '../../body/morningNotice';
import { noticesBundleSummary, resolveDeviceNotices } from '../../core/deviceNotices';
import { resolveCreatine } from '../../core/creatine';
import { resolveEveningBefore } from '../../today/eveningBefore';
import { SPORT_LABEL } from '../../history/sports';
import { readClothingAdjust } from '../../weather/clothingFeedback';
import { resolveNavigation, resumeLabel } from '../navigationSettings';
import { resolveMotion } from '../motionSettings';
import { resolveQuoteLanguage } from '../quoteSettings';
import { resolveBodyCheck } from '../../body/bodyCheckSettings';
import { resolveLegEase, resolveLegEaseHow } from '../legEaseSettings';
import { resolveSky } from '../skySettings';
import { capAboveMission, resolveAboveMission } from '../../today/todayCards';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { SPORTS, deviceOf, lower, num } from './summaryFormat';
import { phoneText } from '../../../text/phone';
import { settingsText } from '../../../text/settings';

// Whether the morning notice is on, and whether it can work: the permission, and a phone that can do it.
function noticeState(f: SettingsFacts): { on: boolean; support: NoticeSupport } {
  const n = resolveMorningNotice(f.settings.morningNotice);
  const support = f.notice?.support ?? 'ready';
  return { on: n.enabled && support === 'ready' && (f.notice?.granted ?? true), support };
}

function clothingValue(f: SettingsFacts): { value: string; auto: boolean } {
  const adjust = readClothingAdjust(f.settings.clothingAdjust);
  const entries = SPORTS.flatMap((s) => (adjust[s] ? [[s, adjust[s] as number] as const] : []));
  if (entries.length === 0) return { value: 'Standaard', auto: false };
  // Yours as much as ASCEND's, because you set it in the sheet too: no "auto".
  if (entries.length > 1) return { value: `${entries.length} sporten`, auto: false };
  const [sport, v] = entries[0];
  return { value: `${SPORT_LABEL[sport]} ${num(Math.abs(v), 1)}° ${v > 0 ? 'lichter' : 'warmer'}`, auto: false };
}

export function todayRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;
  const o = resolveOverviews(s.overviews);

  switch (rowId) {
    case 'kaarten': {
      const p = matchTodayProfile(s);
      return { value: TODAY_PROFILE_SHORT[p], dim: p === 'aangepast' };
    }
    case 'ochtendcheck':
      return { checked: o.morningCheckIn };
    case 'ochtendkaart':
      return { checked: o.morningCard };
    case 'benen-na-test':
      return { checked: o.legsAfterEffort, sub: o.legsAfterEffort ? 'Open vraag, zonder voorstel' : 'Zoals elke ochtend' };
    case 'loop-waar':
      return { checked: s.askGround !== false };
    case 'zweet-vragen':
      return { checked: s.askSweat !== false };
    case 'scherm-na-training':
      return { checked: s.doneScreenOpens !== false };
    case 'advies-blad':
      return { checked: s.firstAdviceSheet !== false, sub: 'Anders alleen de kaart op Vandaag' };
    case 'trillen':
      return { checked: s.haptics !== false, ...(f.phone?.vibrates === false ? { sub: phoneText.cannotVibrate } : {}) };
    case 'korte-nacht':
      return { checked: s.askShortNight !== false };
    case 'boven-missie':
      return { value: choiceShort('bovenMissie', capAboveMission(resolveAboveMission(s.cardsAboveMission))) };
    case 'ochtend-vanaf':
      return { value: choiceShort('ochtendVanaf', o.morningCardFrom) };
    case 'ochtendmelding': {
      const n = noticeState(f);
      if (n.support === 'unavailable') return { value: 'Niet mogelijk', dim: true, sub: 'Alleen als je de app opent' };
      if (n.support === 'not_installed') return { value: 'Niet mogelijk', dim: true, sub: 'Eerst op je beginscherm zetten' };
      return { checked: n.on, sub: n.support === 'blocked' ? 'Geblokkeerd in je telefoon' : undefined };
    }
    case 'bundel-gevoel':
      return { sub: 'Beweging, trillen en geluid' };
    case 'bundel-momenten':
      return { sub: 'Ochtend, avond en terugblik' };
    case 'bundel-meldingen':
      return noticesBundleSummary(s, deviceOf(f), noticeState(f).on);
    case 'rust-melding':
      return { checked: resolveDeviceNotices(s).rest };
    case 'training-op-slot':
      return { value: choiceShort('trainingOpSlot', lockShows(s.forgeOnLock)) };
    case 'weekmelding':
      return { checked: resolveDeviceNotices(s).week };
    case 'avond-ervoor':
      return { checked: resolveEveningBefore(s).on };
    case 'avond-ervoor-tijd':
      return { value: choiceShort('avondVanaf', resolveEveningBefore(s).time) };
    case 'avond-melding':
      return { checked: resolveEveningBefore(s).notice };
    case 'creatine': {
      const { mode, time } = resolveCreatine(s);
      if (mode === 'off') return { value: choiceShort('creatine', mode), dim: true };
      return { value: deviceOf(f)?.timed ? `${choiceShort('creatine', mode)}, ${time}` : choiceShort('creatine', mode) };
    }
    case 'creatine-tijd':
      return { value: choiceShort('creatineTijd', resolveCreatine(s).time) };
    case 'weekmelding-tijd':
      return { value: choiceShort('weekmeldingTijd', resolveDeviceNotices(s).weekTime) };
    case 'ochtendmelding-tijd': {
      // There when the phone can do it; dimmed while the notice is off.
      const n = noticeState(f);
      return { value: choiceShort('ochtendTijd', resolveMorningNotice(s.morningNotice).time), dim: !n.on };
    }
    case 'ochtendmelding-weer':
      return { checked: resolveMorningNotice(s.morningNotice).weather, ...(noticeState(f).on ? {} : { dim: true }) };
    case 'weekterugblik':
      return { checked: o.weekReview };
    case 'weekterugblik-dag':
      return { value: choiceShort('terugblikDag', o.weekReviewDay) };
    case 'lijfvraag':
      return { value: choiceShort('lijfvraag', resolveBodyCheck(s)) };
    case 'korter-vandaag':
      return { value: choiceShort('korterVandaag', resolveShorterToday(s.shorterToday)) };
    case 'vragen-na-loop':
      return { value: choiceShort('vragenNaLoop', resolveAfterRunQuestions(s.afterRunQuestions)) };
    case 'reistaak-vandaag':
      return { value: choiceShort('reistaakVandaag', resolveJourneyOnToday(s.journeyOnToday)) };
    case 'lichterbenen':
      return { value: choiceShort('lichterbenen', resolveLegEase(s)) };
    case 'lichterbenen-hoe':
      return { value: choiceShort('lichterbenenHoe', resolveLegEaseHow(s)) };
    case 'maanstand':
      return { checked: o.moonLine };
    case 'uv-hoogte':
      return { checked: o.uvAltitude };
    case 'weerruil':
      return { checked: o.weatherSwap };
    case 'kledingadvies':
      return { checked: o.clothingAdvice };
    case 'kleding-voorkeur': {
      const c = clothingValue(f);
      return { value: c.value, auto: false, dim: c.value === 'Standaard' };
    }
    case 'lucht':
      return { value: choiceShort('lucht', resolveSky(s).sky), ...(resolveSky(s).sky === 'auto' ? { sub: resolveSky(s).nightFrom === 'zon' ? settingsText.darkAfterSunset : settingsText.darkFrom(lower(choiceShort('luchtVanaf', resolveSky(s).nightFrom))) } : {}) };
    case 'lucht-vanaf':
      return { value: choiceShort('luchtVanaf', resolveSky(s).nightFrom) };
    case 'dagcitaat':
      return { value: choiceShort('dagcitaat', resolveQuoteLanguage(s)), dim: resolveQuoteLanguage(s) === 'off' };
    case 'beweging':
      return { value: choiceShort('beweging', resolveMotion(s)) };
    case 'terugknop':
      return { value: choiceShort('terugknop', resolveNavigation(s).tabBack) };
    case 'hervatten':
      return { value: resumeLabel(resolveNavigation(s).resumeMinutes), dim: resolveNavigation(s).resumeMinutes === 0 };
    case 'citaten':
      return { checked: o.completionMoment };
    case 'geluid':
      return { checked: s.introSoundEnabled };
    default:
      return undefined;
  }
}
