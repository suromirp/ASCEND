import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { withCountingSports } from './sportTemplate';
import { weekConcerns } from '../week/weekConcerns';
import { planWeekFix, weekFixId } from '../week/weekFixProposal';
import type { CheckInput } from '../week/weekValidator';
import {
  answerRow, appendRows, lapsedLine, lapsedSportRests, lastRows, liveSportRests, mergeSportRestOffers, parseSportRestOffers,
  resolveSportRestKeep, shownRows, sportRestOfferId, todayOfferLine, todaySportRest, weekAnswerOf, weekAnswerRows, type SportRestOffer,
} from './sportRestOffer';

// Padel on Thursday, Lower B on Friday.
const { templates } = buildDefaultProgramData();
const MON = '2026-11-23';
const THU = '2026-11-26';
const FRI = '2026-11-27';
const SAT = '2026-11-28';
const counted = withCountingSports(templates, { sportHandling: { padel: { role: 'count' }, football: { role: 'count' } } });
const legs: PlannedSession = { id: 'legs', templateId: 'tpl_lower_b', scheduledDate: FRI, weekStartDate: MON, status: 'planned', order: 0, lock: { by: 'user', at: `${THU}T08:00:00Z` } };
const padel: SessionLog = {
  id: 'padel1', templateId: 'sport_padel', type: 'cardio', countedSport: 'padel', completedDate: THU, completedAt: `${THU}T20:30:00Z`,
  variant: 'custom', durationMinutes: 90, rpe: 7, source: 'manual',
};
const input = (today: string, over: Partial<CheckInput> = {}): CheckInput => ({ sessions: [legs], logs: [padel], templates: counted, today, restDay: 1, ...over });
const live = (today: string, over: Partial<CheckInput> = {}) => {
  const i = input(today, over);
  return liveSportRests(weekConcerns(i, MON), i.sessions, i.logs);
};
const ID = sportRestOfferId('padel1', 'legs');
const shown = (date = THU): SportRestOffer => ({ id: ID, state: 'shown', date, at: `${date}T21:00:00Z`, sport: 'padel', sessionDate: FRI });
const fixFor = (today: string) => (l: ReturnType<typeof live>[number]) => {
  const c = l.concern;
  return c.plain ? null : planWeekFix(input(today), c, MON);
};

describe('the notice of Week as occasion', () => {
  it('a fixed id per log and training, with the sport and the leg day', () => {
    const found = live(THU);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: 'sportrest:padel1:legs', logId: 'padel1', sessionId: 'legs', sport: 'padel', sessionDate: FRI });
  });

  it('Week writes the first line once', () => {
    const rows = shownRows([], live(THU), THU, `${THU}T21:00:00Z`);
    expect(rows).toEqual([shown()]);
    expect(shownRows(rows, live(FRI), FRI, `${FRI}T07:00:00Z`)).toEqual([]);
  });

  it('without a sport no occasion', () => {
    expect(live(THU, { logs: [] })).toEqual([]);
  });
});

describe('the boundary day: the day after the leg day', () => {
  it('without a choice there is one quiet line', () => {
    expect(live(SAT)).toEqual([]);
    const lapsed = lapsedSportRests({ list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: SAT });
    expect(lapsed).toEqual([{ id: ID, line: 'Je voorstel na padel is vervallen. Benen B was gisteren.' }]);
  });

  it('not yet on the leg day itself', () => {
    expect(lapsedSportRests({ list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: FRI })).toEqual([]);
  });

  it('no more after Begrepen', () => {
    const list = appendRows([shown()], [answerRow(ID, 'lapsed', SAT, `${SAT}T08:00:00Z`)]);
    expect(lapsedSportRests({ list, sessions: [legs], logs: [padel], templates: counted, today: SAT })).toEqual([]);
  });

  it('with an earlier Liever niet: no line, and no proposal any more', () => {
    const list = [shown(), answerRow(ID, 'declined', FRI, `${FRI}T07:10:00Z`)];
    expect(lapsedSportRests({ list, sessions: [legs], logs: [padel], templates: counted, today: SAT })).toEqual([]);
    expect(todaySportRest({ live: live(FRI), list, sessions: [legs], logs: [padel], templates: counted, today: FRI, fixFor: fixFor(FRI) })).toBeUndefined();
  });

  it('with an earlier Akkoord: no line, even if the training is no longer there', () => {
    const moved = { ...legs, scheduledDate: SAT };
    const list = [shown(), answerRow(ID, 'accepted', FRI, `${FRI}T07:10:00Z`)];
    expect(lapsedSportRests({ list, sessions: [moved], logs: [padel], templates: counted, today: SAT })).toEqual([]);
    expect(lapsedSportRests({ list, sessions: [legs], logs: [padel], templates: counted, today: SAT })).toEqual([]);
  });

  it('moved or skipped yourself is a choice: no line', () => {
    expect(lapsedSportRests({ list: [shown()], sessions: [{ ...legs, scheduledDate: '2026-11-29' }], logs: [padel], templates: counted, today: SAT })).toEqual([]);
    expect(lapsedSportRests({ list: [shown()], sessions: [{ ...legs, status: 'skipped' }], logs: [padel], templates: counted, today: SAT })).toEqual([]);
  });

  it('a choice in Week or in the morning counts too', () => {
    const answers = { [weekFixId(live(THU)[0].concern, [legs])]: { response: 'declined', at: `${THU}T21:05:00Z` } };
    expect(weekAnswerOf(ID, answers)).toEqual({ response: 'declined', at: `${THU}T21:05:00Z` });
    expect(lapsedSportRests({ list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: SAT, answers })).toEqual([]);
    expect(weekAnswerRows([shown()], answers, FRI, `${FRI}T07:00:00Z`)).toEqual([{ id: ID, state: 'declined', date: FRI, at: `${FRI}T07:00:00Z` }]);
    // You chose in Week before the first line was there: the choice still comes after that line, also after restoring
    // a backup.
    const late = { ...shown(), at: `${THU}T21:10:00Z` };
    const rows = weekAnswerRows([late], answers, THU, `${THU}T21:09:00Z`);
    expect(rows[0].at).toBe(late.at);
    expect(lastRows(mergeSportRestOffers(rows, [late])).get(ID)?.state).toBe('declined');
    expect(lapsedSportRests({ list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: SAT, choseOn: (d, s) => d === FRI && s === 'legs' })).toEqual([]);
  });

  it('done on the leg day is also a choice: no line that it lapsed', () => {
    // Done is no flag: a finished training still stands on its day with status planned, and only the log tells.
    const done: SessionLog = { id: 'benen1', templateId: 'tpl_lower_b', plannedSessionId: 'legs', type: 'strength', completedDate: FRI, completedAt: `${FRI}T18:00:00Z`, source: 'manual' } as SessionLog;
    expect(lapsedSportRests({ list: [shown()], sessions: [legs], logs: [padel, done], templates: counted, today: SAT })).toEqual([]);
    expect(lapsedSportRests({ list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: SAT })).toHaveLength(1);
  });

  it('names an older day by name', () => {
    expect(lapsedLine('voetbal', 'Benen A', '2026-11-24', SAT)).toBe('Je voorstel na voetbal is vervallen. Benen A was op dinsdag.');
    expect(lapsedLine('padel', 'Benen B', FRI, '2026-11-29')).toBe('Je voorstel na padel is vervallen. Benen B was eergisteren.');
  });
});

describe('the proposal on Vandaag, on the leg day', () => {
  it('is there with the fixed sentence, and Akkoord puts the training later', () => {
    const offer = todaySportRest({ live: live(FRI), list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: FRI, fixFor: fixFor(FRI) });
    expect(offer).toBeDefined();
    const move = offer!.proposal.changes.find((c) => c.action === 'move')!;
    expect(move).toMatchObject({ plannedSessionId: 'legs', fromDate: FRI });
    expect(move.toDate! > FRI).toBe(true);
    expect(offer!.line).toBe(todayOfferLine('Benen B', 'padel', 1, FRI, move.toDate!));
    expect(offer!.line.startsWith('Benen B vandaag, een dag na je padel.')).toBe(true);
  });

  it('also if Week never showed it: Vandaag then sees it itself', () => {
    expect(todaySportRest({ live: live(FRI), list: [], sessions: [legs], logs: [padel], templates: counted, today: FRI, fixFor: fixFor(FRI) })).toBeDefined();
  });

  it('not on another day, not after a log and not if Vandaag already has a proposal for it', () => {
    expect(todaySportRest({ live: live(THU), list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: THU, fixFor: fixFor(THU) })).toBeUndefined();
    const done: SessionLog = { ...padel, id: 'done', templateId: 'tpl_lower_b', countedSport: undefined, completedDate: FRI, plannedSessionId: 'legs' };
    expect(todaySportRest({ live: live(FRI), list: [shown()], sessions: [legs], logs: [padel, done], templates: counted, today: FRI, fixFor: fixFor(FRI) })).toBeUndefined();
    expect(todaySportRest({ live: live(FRI), list: [shown()], sessions: [legs], logs: [padel], templates: counted, today: FRI, fixFor: fixFor(FRI), taken: new Set(['legs']) })).toBeUndefined();
  });

  it('the question says what Akkoord does', () => {
    expect(todayOfferLine('Benen B', 'voetbal', 1, FRI, SAT)).toBe('Benen B vandaag, een dag na je voetbal. Een dag later?');
    expect(todayOfferLine('Benen B', 'voetbal', 2, FRI, '2026-11-29')).toBe('Benen B vandaag, twee dagen na je voetbal. Naar zondag?');
  });
});

describe('storage: only adding, defensive reading', () => {
  it('the last line per id counts, and a line does not go in twice', () => {
    const list = appendRows([shown()], [answerRow(ID, 'declined', FRI, `${FRI}T07:00:00Z`), answerRow(ID, 'declined', FRI, `${FRI}T07:00:01Z`)]);
    expect(list).toHaveLength(2);
    expect(lastRows(list).get(ID)?.state).toBe('declined');
    expect(list[0]).toEqual(shown());
  });

  it('a broken line drops out and counts along; older than 30 days drops out on reading', () => {
    const out = parseSportRestOffers([shown(), { id: 'iets', state: 'shown', date: THU, at: 'x' }, { id: ID, state: 'misschien', date: THU, at: 'x' }, 'rommel', { ...shown('2026-10-20') }], THU);
    expect(out.list).toEqual([shown()]);
    expect(out.skipped).toBe(3);
    expect(parseSportRestOffers([shown('2026-10-20')]).list).toHaveLength(1);
    expect(parseSportRestOffers('oops')).toEqual({ list: undefined, skipped: 1 });
    expect(parseSportRestOffers(undefined)).toEqual({ list: undefined, skipped: 0 });
  });

  it('merging: only new lines added, the order by moment', () => {
    const device = [shown(), answerRow(ID, 'accepted', FRI, `${FRI}T07:00:00Z`)];
    const backup = [shown(), answerRow(ID, 'declined', THU, `${THU}T22:00:00Z`)];
    const merged = mergeSportRestOffers(device, backup);
    expect(merged.map((r) => r.state)).toEqual(['shown', 'declined', 'accepted']);
    expect(lastRows(merged).get(ID)?.state).toBe('accepted');
  });

  it('the setting: the advice is stays', () => {
    expect(resolveSportRestKeep(undefined)).toBe('blijft');
    expect(resolveSportRestKeep('rommel')).toBe('blijft');
    expect(resolveSportRestKeep('vanzelf')).toBe('vanzelf');
  });
});
