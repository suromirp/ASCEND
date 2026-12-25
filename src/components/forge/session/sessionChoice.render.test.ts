import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SessionState } from '../../../utils/forgeSessionStore';
import type { LeftSession } from '../../../engine/forge/session/forgeSession';
import hostSrc from './ForgeSessionHost.tsx?raw';
import workoutSrc from './forgeWorkout/ForgeWorkout.tsx?raw';
import otherSrc from './OtherSessionRunning.tsx?raw';
import choiceSrc from './SessionChoiceSheet.tsx?raw';
import draftSrc from './useForgeDraft.ts?raw';

// The sheet for a training that was left and for another one that still runs, and the pill of a draft. Rendered
// without a DOM, with a made-up session.
const hook = vi.hoisted(() => ({ left: undefined as LeftSession | undefined }));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ templates: [], settings: {} }) }));
vi.mock('./useForgeSession', () => ({ useLeftSession: () => hook.left, useLeftCheck: () => () => hook.left, useSessionWorld: () => ({ loading: false }) }));

const { SessionChoiceSheet } = await import('./SessionChoiceSheet');
const { whenPhrase } = await import('../../../engine/forge/session/forgeSession');
const { SessionPill } = await import('./SessionPill');

const start = Date.parse('2026-11-17T21:30:00Z');
const session = (doneSets: number): SessionState => ({
  pointer: { key: 'ascend.afvinkconcept.ps1:forge', templateId: 'tpl_upper_a', name: 'Bovenlichaam A', plannedSessionId: 'ps1', scheduledDate: '2026-11-17' },
  startedAt: start,
  pauses: [],
  lastActionAt: start + 35 * 60_000,
  doneSets,
});
const left: LeftSession = { reason: 'nacht', lastActionAt: start + 35 * 60_000 };
const sheet = (s: SessionState, l?: LeftSession) => renderToStaticMarkup(createElement(SessionChoiceSheet, { session: s, ...(l ? { left: l } : {}), onClose: () => undefined }));
const order = (html: string, ...words: string[]) => words.map((w) => html.indexOf(`>${w}<`));

describe('a training that was left open', () => {
  it('the three choices in the sheet itself: Afronden with what you did first, then Verder, Verwijderen and Niet nu', () => {
    const html = sheet(session(3), left);
    expect(html).toContain('Training niet afgerond');
    expect(html).toContain('Bovenlichaam A: 3 sets afgevinkt, 35 min getraind.');
    expect(html).toContain('Er gaat niets weg tot je kiest');
    const [finish, resume, discard, later] = order(html, 'Afronden met 3 sets', 'Verder', 'Verwijderen', 'Niet nu');
    expect(finish).toBeGreaterThan(0);
    expect(finish).toBeLessThan(resume);
    expect(resume).toBeLessThan(discard);
    expect(discard).toBeLessThan(later);
    expect(html).not.toMatch(/<button[^>]*uppercase/);
  });

  it('without a ticked set no Afronden: that would give a log of nothing', () => {
    const html = sheet(session(0), left);
    expect(html).not.toContain('Afronden met');
    expect(html).toContain('>Verder<');
    expect(html).toContain('>Verwijderen<');
  });

  it('skipped in your planning: the sheet says so', () => {
    expect(sheet(session(2), { reason: 'overgeslagen', lastActionAt: start })).toContain('In je planning staat hij als overgeslagen.');
  });
});

describe('there is still a training running (starting another)', () => {
  it('Naar de training, Afronden, Verwijderen and Annuleren, with how many sets', () => {
    const html = sheet(session(3));
    expect(html).toContain('Er loopt nog een training');
    expect(html).toContain('3 sets afgevinkt');
    const [go, finish, discard, cancel] = order(html, 'Naar de training', 'Afronden met 3 sets', 'Verwijderen', 'Annuleren');
    expect(go).toBeGreaterThan(0);
    expect(go).toBeLessThan(finish);
    expect(finish).toBeLessThan(discard);
    expect(discard).toBeLessThan(cancel);
  });

  it('after Verwijderen the new training starts (ForgeWorkout puts other away), other choices close', () => {
    // After removing, `ForgeWorkout` looks again (`findOther`); when no other one is left, the new training starts.
    expect(workoutSrc).toContain('onDiscarded={() => setOther(findOther())}');
    expect(otherSrc).toContain('SessionChoiceSheet');
  });

  it('Verwijderen: both buttons run through discardTap, and only after that it is deleted', () => {
    // The first render shows no confirmation; the step itself is tested in `forgeLeft.test.ts`.
    const html = sheet(session(3), left);
    expect(html).not.toContain('Training verwijderen?');
    expect(html).not.toContain('gaan weg');
    // Exactly one place calls `discardSession`, after the check on the second tap, and every button to remove calls
    // `tapDiscard`. A change that removes at the first tap would add a call.
    expect(choiceSrc.match(/discardSession\(/g)).toHaveLength(1);
    expect(choiceSrc).toMatch(/const next = discardTap\(step\);[\s\S]*?if \(!next\.discard\) return;[\s\S]*?discardSession\(session\.pointer\)/);
    expect(choiceSrc.match(/onClick=\{\(\) => tapDiscard\(close\)\}/g)).toHaveLength(2);
  });

  it('Afronden opens Forge right on the finish sheet', () => {
    expect(hostSrc).toContain('startAtForm={finish}');
    expect(choiceSrc).toContain("requestOpenSession(choice.current === 'finish' ? 'finish' : undefined)");
  });
});

describe('the pill', () => {
  it('a draft: Niet afgerond in amber, no running clock, and the sheet opens by itself', () => {
    hook.left = left;
    const html = renderToStaticMarkup(createElement(SessionPill, { session: session(3) }));
    const pill = html.slice(0, html.indexOf('</button>'));
    expect(pill).toContain('Niet afgerond');
    expect(pill).toContain('var(--color-warning)');
    expect(pill).not.toMatch(/\d+:\d\d/);
    expect(pill).toContain('niet afgerond, 3 sets');
    expect(html).toContain('Training niet afgerond');
  });

  it('a running training: the clock as always', () => {
    hook.left = undefined;
    const html = renderToStaticMarkup(createElement(SessionPill, { session: session(3) }));
    expect(html).not.toContain('Niet afgerond');
    expect(html).toMatch(/\d+:\d\d/);
  });
});

describe('whenPhrase', () => {
  it('today, yesterday or the day, with the time', () => {
    const t = new Date(2026, 10, 17, 22, 41).getTime();
    expect(whenPhrase(t, '2026-11-17')).toBe('vandaag om 22:41');
    expect(whenPhrase(t, '2026-11-18')).toBe('gisteren om 22:41');
    expect(whenPhrase(t, '2026-11-24')).toBe('di 17 nov om 22:41');
  });
});

describe('back during a set', () => {
  it('back or closing writes the draft away at once (a half typed set too), not only after the delay', () => {
    // The writing itself is tested in `forgeSessionStore.test.ts`. Here only that it happens on closing and on
    // pagehide, which cannot be mounted without a DOM.
    expect(draftSrc).toMatch(/return \(\) => \{[\s\S]*?flushDraft\(\);\s*\};\s*\}, \[flushDraft\]\)/);
    expect(draftSrc).toContain("window.addEventListener('pagehide', flushDraft)");
    // The flag follows the outcome of the write, never the attempt.
    expect(draftSrc).toMatch(/wrote\.current = saveSessionDraft\(/);
    expect(draftSrc).not.toMatch(/wrote\.current = true/);
  });
});
