import { describe, expect, it } from 'vitest';
import {
  cleanWeekNoticeTime,
  DEFAULT_WEEK_NOTICE_TIME,
  generalChannel,
  MORNING_NOTICE_BASE_ID,
  MORNING_NOTICE_DAYS,
  morningNoticeSchedule,
  nativeNoticeSupport,
  nextWeekNoticeAt,
  noticesBundleSummary,
  noticesNeed,
  permissionRows,
  permissionsSummary,
  resolveDeviceNotices,
  REST_NOTICE_ID,
  REST_PREEMPT_MS,
  restChannel,
  restNotice,
  restNoticePreemptDelay,
  restNoticeStep,
  shouldShowWelcome,
  WEEK_NOTICE_ID,
  weekNoticeSchedule,
  weekNoticeText,
  welcomeSteps,
  type DevicePermissions,
} from './deviceNotices';
import type { WeekReview } from '../week/weekReview';

// A made-up week.
function review(over: Partial<WeekReview> = {}): WeekReview {
  return {
    weekStart: '2026-10-26',
    title: 'Week 3 van 6, basisfase',
    done: 3,
    planned: 4,
    plannedWeek: { done: 3, planned: 4 },
    minutes: 200,
    perSport: [],
    missed: ['Duurloop'],
    missedTemplateIds: ['t-duur'],
    keyPlanned: 1,
    keyDone: 1,
    heavier: 0,
    pain: [],
    effort: { easy: 0, hard: 0, uncounted: 0 },
    running: false,
    todayLeft: 0,
    lighter: 0,
    next: { title: 'Week 4 van 6, basisfase', minutes: 240, key: 'Lange loop: 1 uur 30 min' },
    advice: ['Eén training bleef liggen. Volgende week staat er weer een rustig blok.', 'Tweede tip'],
    ...over,
  };
}

const ANDROID: DevicePermissions = { timed: true, notifications: 'granted', exactAlarm: 'granted', healthConnect: 'soon' };
const BROWSER: DevicePermissions = { timed: false, notifications: 'prompt', exactAlarm: 'unavailable', healthConnect: 'unavailable' };

describe('the settings of the notices', () => {
  it('has the advice when nothing is stored: rest and week on, Sunday 19:00', () => {
    expect(resolveDeviceNotices({})).toEqual({ rest: true, week: true, weekTime: '19:00', morning: { enabled: false, time: '07:30', weather: true } });
  });
  it('reads what you chose yourself', () => {
    expect(resolveDeviceNotices({ restNotice: false, weekNotice: false, weekNoticeTime: '20:00', morningNotice: { enabled: true, time: '08:00' } })).toEqual({ rest: false, week: false, weekTime: '20:00', morning: { enabled: true, time: '08:00', weather: true } });
  });
  it('an unknown time falls back to the advice', () => {
    expect(resolveDeviceNotices({ weekNoticeTime: '25:00' }).weekTime).toBe(DEFAULT_WEEK_NOTICE_TIME);
    expect(cleanWeekNoticeTime('21:00')).toBe('21:00');
    expect(cleanWeekNoticeTime('rommel')).toBeUndefined();
    expect(cleanWeekNoticeTime(19)).toBeUndefined();
  });
});

describe('the end of the rest', () => {
  it('schedules on the real end time, with the name of the exercise', () => {
    const n = restNotice({ endsAt: 1_000_000, name: 'Squat' }, 'sound_vibrate');
    expect(n).toMatchObject({ id: REST_NOTICE_ID, at: 1_000_000, channel: 'ascend-rust' });
    expect(n.title).toBe('Je rust is voorbij');
    expect(n.body).toContain('Squat');
  });
  it('picks the channel by the signal of Forge', () => {
    expect(restChannel('sound_vibrate')).toBe('ascend-rust');
    expect(restChannel('sound')).toBe('ascend-rust-geluid');
    expect(restChannel('vibrate')).toBe('ascend-rust-tril');
    expect(restChannel('off')).toBe('ascend-rust-stil');
  });
  it('schedules while the rest runs and the notice is on, and drops otherwise', () => {
    expect(restNoticeStep({ endsAt: 2000, enabled: true, now: 1000 })).toBe('schedule');
    expect(restNoticeStep({ endsAt: 2000, enabled: false, now: 1000 })).toBe('cancel');
    expect(restNoticeStep({ endsAt: undefined, enabled: true, now: 1000 })).toBe('cancel');
    expect(restNoticeStep({ endsAt: 1000, enabled: true, now: 1000 })).toBe('cancel');
  });
  it('takes over the signal in the app just before the end, when the screen is on', () => {
    expect(restNoticePreemptDelay(10_000, 1000)).toBe(10_000 - 1000 - REST_PREEMPT_MS);
    expect(restNoticePreemptDelay(1500, 1000)).toBe(0);
  });
});

describe('the morning question', () => {
  // A Wednesday at 06:00, in the time of the device.
  const now = new Date(2026, 9, 28, 6, 0);
  const base = { now, enabled: true, time: '07:30', morningFromMinutes: 5 * 60, checkInOn: true, checkedIn: [] as string[], haptics: true };

  it('schedules the coming seven mornings at the time of the morning question', () => {
    const list = morningNoticeSchedule(base);
    expect(list).toHaveLength(MORNING_NOTICE_DAYS);
    expect(list[0]).toMatchObject({ id: MORNING_NOTICE_BASE_ID, at: new Date(2026, 9, 28, 7, 30).getTime(), channel: 'ascend-meldingen', link: '#/?actie=ochtend' });
    expect(list[6].at).toBe(new Date(2026, 10, 3, 7, 30).getTime());
    expect(new Set(list.map((n) => n.id)).size).toBe(MORNING_NOTICE_DAYS);
  });
  it('skips today when you already filled it in or the time has passed', () => {
    expect(morningNoticeSchedule({ ...base, checkedIn: ['2026-10-28'] })[0].at).toBe(new Date(2026, 9, 29, 7, 30).getTime());
    expect(morningNoticeSchedule({ ...base, now: new Date(2026, 9, 28, 9, 0) })[0].at).toBe(new Date(2026, 9, 29, 7, 30).getTime());
  });
  it('never comes before the morning starts', () => {
    expect(morningNoticeSchedule({ ...base, time: '06:30', morningFromMinutes: 7 * 60 })[0].at).toBe(new Date(2026, 9, 28, 7, 0).getTime());
  });
  it('nothing when the notice or the morning check is off', () => {
    expect(morningNoticeSchedule({ ...base, enabled: false })).toEqual([]);
    expect(morningNoticeSchedule({ ...base, checkInOn: false })).toEqual([]);
  });
  it('puts the weather of that morning in it when there is one, and then opens Vandaag itself', () => {
    const list = morningNoticeSchedule({ ...base, weatherFor: (date) => (date === '2026-10-28' ? 'Zonnig, 4 tot 12°. Weer van 05:50.' : undefined) });
    expect(list[0]).toMatchObject({ body: 'Zonnig, 4 tot 12°. Weer van 05:50.', link: '#/' });
    expect(list[1]).toMatchObject({ body: 'Tik om je ochtend in te vullen.', link: '#/?actie=ochtend' });
  });
  it('vibrates only when Trillen is on', () => {
    expect(morningNoticeSchedule({ ...base, haptics: false })[0].channel).toBe('ascend-meldingen-stil');
    expect(generalChannel(true)).toBe('ascend-meldingen');
  });
});

describe('the week notice on Sunday', () => {
  it('comes on the next Sunday at the chosen time', () => {
    expect(nextWeekNoticeAt(new Date(2026, 9, 28, 12, 0), '19:00').getTime()).toBe(new Date(2026, 10, 1, 19, 0).getTime());
    expect(nextWeekNoticeAt(new Date(2026, 10, 1, 18, 0), '19:00').getTime()).toBe(new Date(2026, 10, 1, 19, 0).getTime());
    expect(nextWeekNoticeAt(new Date(2026, 10, 1, 19, 30), '19:00').getTime()).toBe(new Date(2026, 10, 8, 19, 0).getTime());
  });
  it('says what happened, what is coming and one tip', () => {
    const t = weekNoticeText(review());
    expect(t).not.toBeNull();
    expect(t!.title).toBe('Je week in het kort');
    expect(t!.body).toBe('3 van 4 trainingen gedaan, 3 uur 20 min.');
    expect(t!.largeBody).toBe('3 van 4 trainingen gedaan, 3 uur 20 min. Volgende week: week 4 van 6, basisfase, met Lange loop: 1 uur 30 min. Eén training bleef liggen. Volgende week staat er weer een rustig blok.');
    expect(t!.largeBody).not.toContain('Tweede tip');
  });
  it('without a next week or tip it stays with what happened', () => {
    expect(weekNoticeText(review({ next: undefined, advice: [] }))!.largeBody).toBe('3 van 4 trainingen gedaan, 3 uur 20 min.');
  });
  it('a week without a plan and without a training gives no notice', () => {
    expect(weekNoticeText(null)).toBeNull();
    expect(weekNoticeText(review({ planned: 0, done: 0, minutes: 0 }))).toBeNull();
  });
  it('one training in the singular', () => {
    expect(weekNoticeText(review({ done: 1, planned: 1, minutes: 45, next: undefined, advice: [] }))!.body).toBe('1 van 1 training gedaan, 45 min.');
  });
  it('schedules the notice only when it is on and there is something to say', () => {
    const now = new Date(2026, 9, 28, 12, 0);
    const text = weekNoticeText(review());
    expect(weekNoticeSchedule({ now, enabled: true, time: '19:00', text, haptics: true })).toMatchObject({ id: WEEK_NOTICE_ID, at: new Date(2026, 10, 1, 19, 0).getTime(), link: '#/' });
    expect(weekNoticeSchedule({ now, enabled: false, time: '19:00', text, haptics: true })).toBeNull();
    expect(weekNoticeSchedule({ now, enabled: true, time: '19:00', text: null, haptics: true })).toBeNull();
  });
});

describe('toestemmingen', () => {
  const on = { morningNotice: { enabled: true } };
  it('knows which permission a chosen notice needs', () => {
    expect(noticesNeed({}, ANDROID)).toEqual({ notifications: true, exactAlarm: true });
    expect(noticesNeed({ restNotice: false, weekNotice: false }, ANDROID)).toEqual({ notifications: false, exactAlarm: false });
    expect(noticesNeed({ restNotice: false }, ANDROID)).toEqual({ notifications: true, exactAlarm: false });
    // In the browser only the morning question counts, and an exact alarm does not exist there.
    expect(noticesNeed({}, BROWSER)).toEqual({ notifications: false, exactAlarm: false });
    expect(noticesNeed(on, BROWSER)).toEqual({ notifications: true, exactAlarm: false });
  });
  it('shows Aan, Uit or Binnenkort per permission, with a dot when a needed one is off', () => {
    const rows = permissionRows({ ...ANDROID, exactAlarm: 'denied' }, { notifications: true, exactAlarm: true });
    expect(rows.map((r) => [r.id, r.value, r.warn])).toEqual([
      ['meldingen', 'Aan', false],
      ['wekker', 'Uit', true],
      ['health', 'Binnenkort', false],
    ]);
    expect(permissionsSummary(rows)).toEqual({ value: '1 staat uit', warn: true });
    expect(permissionsSummary(permissionRows(ANDROID, { notifications: true, exactAlarm: true }))).toEqual({ value: 'Alles aan', warn: false });
  });
  it('a permission that is off but not needed gets no dot', () => {
    const rows = permissionRows({ ...ANDROID, notifications: 'denied', exactAlarm: 'denied' }, { notifications: false, exactAlarm: false });
    expect(rows.filter((r) => r.warn)).toEqual([]);
    expect(permissionsSummary(rows)).toEqual({ value: '2 staan uit', warn: false });
  });
  it('shows only the notices in the browser', () => {
    expect(permissionRows(BROWSER, { notifications: false, exactAlarm: false }).map((r) => r.id)).toEqual(['meldingen']);
  });
  it('the morning question on the phone is only possible when notifications are not refused', () => {
    expect(nativeNoticeSupport('granted')).toBe('ready');
    expect(nativeNoticeSupport('prompt')).toBe('ready');
    expect(nativeNoticeSupport('denied')).toBe('blocked');
  });
});

describe('the bundle Meldingen', () => {
  it('in the browser: the morning on or off', () => {
    expect(noticesBundleSummary({ morningNotice: { enabled: true } }, BROWSER, true)).toEqual({ value: 'Ochtend aan' });
    expect(noticesBundleSummary({}, BROWSER, false)).toEqual({ value: 'Uit', dim: true });
  });
  it('in the app: how many of the three are on, with a dot when the permission is missing', () => {
    expect(noticesBundleSummary({}, ANDROID, false)).toEqual({ value: '2 van 4 aan' });
    expect(noticesBundleSummary({ morningNotice: { enabled: true }, eveningNotice: true }, ANDROID, true)).toEqual({ value: 'Alle 4 aan' });
    expect(noticesBundleSummary({ eveningNotice: true, creatineReminder: 'daily' }, ANDROID, false)).toEqual({ value: '4 van 5 aan' });
    // Without the card the row of its notice is gone, so it does not count.
    expect(noticesBundleSummary({ eveningBefore: false, eveningNotice: true }, ANDROID, false)).toEqual({ value: '2 van 3 aan' });
    expect(noticesBundleSummary({ restNotice: false, weekNotice: false }, ANDROID, false)).toEqual({ value: 'Uit', dim: true });
    expect(noticesBundleSummary({}, { ...ANDROID, notifications: 'denied' }, false)).toEqual({ value: '2 van 4 aan', dot: 'warn', sub: 'Toestemming voor meldingen staat uit' });
  });
  it('as long as the phone has said nothing yet: the stored choice, without a dot', () => {
    expect(noticesBundleSummary({ morningNotice: { enabled: true } }, undefined, true)).toEqual({ value: 'Ochtend aan' });
  });
});

describe('the welcome series', () => {
  it('only on a phone with notifications on time, once', () => {
    expect(shouldShowWelcome({ timed: true, seen: false })).toBe(true);
    expect(shouldShowWelcome({ timed: true, seen: true })).toBe(false);
    expect(shouldShowWelcome({ timed: false, seen: false })).toBe(false);
    expect(shouldShowWelcome({ timed: false, seen: true, forced: true })).toBe(true);
  });
  it('skips what is already allowed, and ends with Health Connect and taking your data along', () => {
    expect(welcomeSteps({ ...ANDROID, notifications: 'prompt', exactAlarm: 'denied' })).toEqual(['meldingen', 'wekker', 'health', 'gegevens']);
    expect(welcomeSteps(ANDROID)).toEqual(['health', 'gegevens']);
    expect(welcomeSteps(ANDROID, true)).toEqual(['meldingen', 'wekker', 'health', 'gegevens']);
    expect(welcomeSteps({ ...ANDROID, exactAlarm: 'unavailable', notifications: 'prompt' })).toEqual(['meldingen', 'health', 'gegevens']);
  });
});
