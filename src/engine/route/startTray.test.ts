import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../../models/route';
import { SWIPE_STEP_PX, heldHeight, releasedSize, sizeAtHeight, steppedSize, swipedSize, steerToTime, tappedSize, trayFacts, rowScroll, keptFacts, cardStatus, panelLines, cardScroll, cardMessage, detailLines } from './startTray';
import { sessionRouteFacts } from './sessionRoute';

const line = (ele: number[]) => ele.map((e, i) => ({ lat: 52 + i * 0.001, lon: 6, ele: e }));
const proposal = (over: Partial<RouteProposal>): RouteProposal => ({ style: 'adventure', distanceM: 6000, ascentM: 0, points: line([10, 10, 10]), ...over } as RouteProposal);
const target = (over: Partial<RouteTarget>): RouteTarget => ({ distanceKm: 6, ascentM: 0, ...over } as RouteTarget);

describe('the sizes of the panel', () => {
  it('steps one size and stops at the ends', () => {
    expect(steppedSize('strip', 'larger')).toBe('half');
    expect(steppedSize('half', 'larger')).toBe('open');
    expect(steppedSize('open', 'larger')).toBe('open');
    expect(steppedSize('strip', 'smaller')).toBe('strip');
  });

  it('takes a swipe up as larger and down as smaller, and ignores a small move', () => {
    expect(swipedSize('half', -SWIPE_STEP_PX)).toBe('open');
    expect(swipedSize('half', SWIPE_STEP_PX)).toBe('strip');
    expect(swipedSize('half', SWIPE_STEP_PX - 1)).toBe('half');
    expect(swipedSize('half', -(SWIPE_STEP_PX - 1))).toBe('half');
  });

  it('always changes on a tap, so the grip never looks dead', () => {
    expect(tappedSize('strip')).toBe('half');
    expect(tappedSize('half')).toBe('open');
    expect(tappedSize('open')).toBe('strip');
  });
});

describe('the numbers of the chosen route', () => {
  const timed = target({ run: { paceSecKm: 400, flatKm: 6, minutes: 40 } });

  it('gives the minutes of a run and says it fits when it is close to the training', () => {
    const facts = trayFacts(proposal({}), timed);
    expect(facts.minutes).toBe(40);
    expect(facts.km).toBe(6);
    expect(facts.fits).toBe(40);
  });

  it('does not say it fits when the route is clearly shorter', () => {
    expect(trayFacts(proposal({ distanceM: 5000 }), timed).fits).toBeUndefined();
    expect(trayFacts(proposal({ distanceM: 5000 }), timed).off).toBe(40);
  });
  it('a few minutes off is neither: no check mark and no amber', () => {
    // 5.6 km at this pace is about 37 minutes of 40.
    const facts = trayFacts(proposal({ distanceM: 5600 }), timed);
    expect(facts.minutes).toBe(37);
    expect(facts.fits).toBeUndefined();
    expect(facts.off).toBeUndefined();
  });

  it('has no minutes for a walk, which has its own sum', () => {
    const facts = trayFacts(proposal({}), target({}));
    expect(facts.minutes).toBeUndefined();
    expect(facts.fits).toBeUndefined();
  });

  it('marks the climb as short only when the training asks clearly more', () => {
    const hilly = proposal({ ascentM: 60, points: line([10, 40, 70]) });
    expect(trayFacts(hilly, target({ ascentM: 90 })).climb).toEqual({ m: 60, short: true, asked: 90 });
    expect(trayFacts(hilly, target({ ascentM: 70 })).climb).toEqual({ m: 60, short: false });
    expect(trayFacts(hilly, target({ ascentM: 0 })).climb).toEqual({ m: 60, short: false });
  });

  it('leaves the climb out without measured heights', () => {
    const bare = proposal({ ascentM: 60, points: [{ lat: 52, lon: 6 }, { lat: 52.01, lon: 6 }] });
    expect(trayFacts(bare, target({ ascentM: 90 })).climb).toBeUndefined();
  });
});

describe('the way back to the time of the training', () => {
  it('leads with Korter when the route takes clearly longer, with Langer when it is clearly shorter', () => {
    expect(steerToTime({ km: 6, minutes: 47, off: 40 })).toBe('shorter');
    expect(steerToTime({ km: 4, minutes: 31, off: 40 })).toBe('longer');
  });

  it('leads with neither when the route fits, is near or has no time', () => {
    expect(steerToTime({ km: 6, minutes: 40, fits: 40 })).toBeUndefined();
    expect(steerToTime({ km: 6, minutes: 43 })).toBeUndefined();
    expect(steerToTime({ km: 6 })).toBeUndefined();
  });
});

describe('where the row of places scrolls to', () => {
  const starts = [16, 172, 328, 484];
  const card = (i: number) => ({ start: starts[i], end: starts[i] + 148 });
  it('stays at the start while the chosen card is in view', () => {
    expect(rowScroll(starts, card(0), 0, 360, 16)).toBe(0);
    expect(rowScroll(starts, card(1), 0, 360, 16)).toBe(0);
  });
  it('a card out of view comes in, with a whole card at the left edge', () => {
    expect(rowScroll(starts, card(2), 0, 360, 16)).toBe(156);
    expect(rowScroll(starts, card(3), 0, 360, 16)).toBe(312);
    expect(rowScroll(starts, card(0), 312, 360, 16)).toBe(0);
  });
});

describe('the numbers of a kept route', () => {
  it('never say that it is off the time or short on climb', () => {
    const route = { distanceM: 3_000, ascentM: 0, points: [{ lat: 0, lon: 0, ele: 1 }, { lat: 0.01, lon: 0, ele: 1 }] };
    const target = { distanceKm: 7, ascentM: 200, run: { minutes: 40, flatKm: 7, paceSecPerKm: 360 } } as never;
    expect(trayFacts(route, target).climb?.short).toBe(true);
    const kept = keptFacts(route, target);
    expect(kept.off).toBeUndefined();
    expect(kept.climb?.short ?? false).toBe(false);
    expect(kept.climb?.asked).toBeUndefined();
  });
});

describe('the climb of a kept route', () => {
  const route = { distanceM: 5_000, ascentM: 87, points: line([10, 30, 10]) };
  it('is the number the Briefing says when the training asks climb', () => {
    expect(keptFacts(route, target({ ascentM: 110 })).climb?.m).toBe(90);
    expect(sessionRouteFacts(route, target({ ascentM: 110 }))).toContain('90');
  });
  it('is none for a nearly flat route on a flat training, as the Briefing says', () => {
    const low = { ...route, ascentM: 20 };
    expect(keptFacts(low, target({})).climb?.m).toBe(0);
    expect(sessionRouteFacts(low, target({}))).toContain('vrijwel vlak');
  });
});

describe('the one quiet line of the route card', () => {
  const none = { startLine: '', usual: ['De route begint bij Thuis.'], found: [], mapLine: '' };
  it('is the missing kind first, then a start that deviates, then what was found, then an old map', () => {
    expect(cardStatus({ ...none, failed: 'Heen en weer: niets.', startLine: 'Thuis kon niet gelezen worden.', found: ['a'] })).toBe('Heen en weer: niets.');
    expect(cardStatus({ ...none, startLine: 'Thuis kon niet gelezen worden.', found: ['a'] })).toBe('Thuis kon niet gelezen worden.');
    expect(cardStatus({ ...none, found: ['a', 'b'], mapLine: 'oud' })).toBe('a');
    expect(cardStatus({ ...none, mapLine: 'oud' })).toBe('oud');
  });
  it('says nothing about a start the chosen card already says', () => {
    expect(cardStatus({ ...none, startLine: 'De route begint bij Thuis.' })).toBeUndefined();
    expect(cardStatus(none)).toBeUndefined();
  });
});

describe('the route card stays clear of the main button', () => {
  it('comes into sight to its last row when it fits the panel', () => {
    expect(cardScroll({ height: 200, bottom: 303 }, 278, 0)).toBe(25);
    expect(cardScroll({ height: 200, bottom: 260 }, 278, 40)).toBe(40);
  });
  it('stays put when it is taller than the panel', () => {
    expect(cardScroll({ height: 340, bottom: 487 }, 278, 0)).toBe(0);
  });
});

describe('the one message of the route card', () => {
  const all = { answer: true, climb: true, better: true, searching: true, status: true };
  it('takes them by priority', () => {
    expect(cardMessage(all)).toBe('answer');
    expect(cardMessage({ ...all, answer: false })).toBe('climb');
    expect(cardMessage({ ...all, answer: false, climb: false })).toBe('better');
    expect(cardMessage({ ...all, answer: false, climb: false, better: false })).toBe('searching');
    expect(cardMessage({ ...all, answer: false, climb: false, better: false, searching: false })).toBe('status');
  });
  it('says nothing when there is nothing', () => {
    expect(cardMessage({ answer: false, climb: false, better: false, searching: false, status: false })).toBeUndefined();
  });
});

describe('the lines under the drawing of "Over deze route"', () => {
  it('are at most two, wind and an old map first', () => {
    expect(detailLines({ wind: 'wind', map: '', around: ['around'], loop: ['loop', 'more'] })).toEqual(['wind', 'around']);
    expect(detailLines({ wind: '', map: '', around: [], loop: ['loop'] })).toEqual(['loop']);
    expect(detailLines({ wind: 'wind', map: 'map', around: ['around'], loop: [] })).toEqual(['wind', 'map']);
  });
});

describe('the first climb tiles on a short screen', () => {
  it('come into sight when the card is taller than the panel, never past the top of the card', () => {
    const card = { height: 400, bottom: 540 };
    expect(cardScroll(card, 280, 0)).toBe(0);
    expect(cardScroll(card, 280, 0, 340)).toBe(60);
    expect(cardScroll(card, 280, 0, 500)).toBe(140);
    expect(cardScroll(card, 280, 0, 270)).toBe(0);
  });
});

describe('what the open panel keeps saying', () => {
  const i = { why: 'Heen en weer kan hier niet.', startLine: 'Je plek is nog niet scherp genoeg.', usual: ['De route begint bij Thuis.'] };
  it('keeps both when the card says something else, such as an answer', () => {
    expect(panelLines({ ...i, inCard: undefined })).toEqual([i.why, i.startLine]);
  });
  it('says nothing twice and nothing the chosen card shows', () => {
    expect(panelLines({ ...i, inCard: i.why })).toEqual([i.startLine]);
    expect(panelLines({ startLine: i.usual[0], usual: i.usual, inCard: undefined })).toEqual([]);
  });
});

describe('the panel under the finger', () => {
  const rest = { strip: 100, half: 400, open: 560 };
  it('follows the finger between the strip and open, never further', () => {
    expect(heldHeight(400, -60, rest)).toBe(460);
    expect(heldHeight(400, 500, rest)).toBe(100);
    expect(heldHeight(400, -500, rest)).toBe(560);
  });
  it('shows the content of the nearest size on the way', () => {
    expect(sizeAtHeight(120, rest)).toBe('strip');
    expect(sizeAtHeight(260, rest)).toBe('half');
    expect(sizeAtHeight(470, rest)).toBe('half');
    expect(sizeAtHeight(490, rest)).toBe('open');
  });
  it('a trembling finger at the middle switches nothing', () => {
    // The middle between half and open is 480.
    expect(sizeAtHeight(485, rest, 'half')).toBe('half');
    expect(sizeAtHeight(475, rest, 'open')).toBe('open');
    expect(sizeAtHeight(501, rest, 'half')).toBe('open');
    expect(sizeAtHeight(459, rest, 'open')).toBe('half');
    // And between the strip and half, at 250.
    expect(sizeAtHeight(260, rest, 'strip')).toBe('strip');
    expect(sizeAtHeight(240, rest, 'half')).toBe('half');
    expect(sizeAtHeight(271, rest, 'strip')).toBe('half');
    expect(sizeAtHeight(229, rest, 'half')).toBe('strip');
  });
  it('a short drag that reached no other size still steps one', () => {
    expect(releasedSize('half', 'half', -60)).toBe('open');
    expect(releasedSize('half', 'half', 60)).toBe('strip');
    expect(releasedSize('half', 'open', -200)).toBe('open');
    expect(releasedSize('half', 'half', 5)).toBe('half');
  });
  it('a slow pull that stops short goes back, only a quick flick steps', () => {
    expect(releasedSize('strip', 'strip', -40, 900)).toBe('strip');
    expect(releasedSize('strip', 'strip', -40, 200)).toBe('half');
    expect(releasedSize('half', 'half', 60, 301)).toBe('half');
    // A slow pull past the middle rests at the size it shows.
    expect(releasedSize('strip', 'half', -220, 2000)).toBe('half');
  });
});
