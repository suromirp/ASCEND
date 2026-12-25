// @vitest-environment happy-dom
import { act, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import type { LeftSession } from '../../../engine/forge/session/forgeSession';
import type { SessionState } from '../../../utils/forgeSessionStore';
import { isAppBusy } from '../../../utils/appBusy';

// A made-up training behind the pill, with nothing else open.
const hook = vi.hoisted(() => ({ left: undefined as LeftSession | undefined }));
vi.mock('./SessionChoiceSheet', () => ({ SessionChoiceSheet: ({ children }: { children?: ReactNode }) => children ?? null }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ templates: [], settings: {} }) }));
vi.mock('./useForgeSession', () => ({ useLeftSession: () => hook.left, useLeftCheck: () => () => hook.left, useSessionWorld: () => ({ loading: false }) }));

const { SessionPill } = await import('./SessionPill');
const session: SessionState = { pointer: { key: 'ascend.afvinkconcept.ps1:forge', templateId: 'tpl', name: 'Bovenlichaam A' }, startedAt: Date.now() - 600_000, pauses: [], doneSets: 1 };

afterEach(() => vi.unstubAllGlobals());

function show(left?: LeftSession) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  hook.left = left;
  const root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(SessionPill, { session })));
  return () => act(() => root.unmount());
}

it('a training that runs keeps the app busy until it is over', () => {
  const close = show();
  expect(isAppBusy()).toBe(true);
  close();
  expect(isAppBusy()).toBe(false);
});

it('a training that was left does not keep the app on an old version for days', () => {
  const close = show({ reason: 'nacht', lastActionAt: session.startedAt });
  expect(isAppBusy()).toBe(false);
  close();
});
