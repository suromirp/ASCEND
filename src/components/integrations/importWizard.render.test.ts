// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The real folder function and the real picker: only the platform is made up.
const fake = vi.hoisted(() => ({ platform: 'web' }));
vi.mock('@capacitor/core', async (original) => ({
  ...(await original<typeof import('@capacitor/core')>()),
  Capacitor: { getPlatform: () => fake.platform, isNativePlatform: () => fake.platform !== 'web' },
}));
// Of the storage only the outcome matters here; the restoring itself has its own tests.
const link = vi.hoisted(() => ({ intervals: null as object | null, health: false, broken: false, fromSource: true }));
vi.mock('../../storage/integrations/externalActivities', async (original) => ({
  ...(await original<typeof import('../../storage/integrations/externalActivities')>()),
  getConnection: async () => {
    if (link.broken) throw new Error('unreadable');
    return link.intervals;
  },
}));
vi.mock('../../storage/integrations/healthConnect', async (original) => ({
  ...(await original<typeof import('../../storage/integrations/healthConnect')>()),
  getHealthConnectState: async () => ({ enabled: link.health, granted: [], activities: [] }),
}));
vi.mock('../../storage/integrations/backupOpen', () => ({ openBackupText: async () => ({ createdAt: '2026-11-01T08:00:00.000Z', plannedSessions: [], sessionLogs: link.fromSource ? [{ id: 'l', externalId: 'intervals.icu:1' }] : [{ id: 'l' }, { id: 'm', externalId: 'macrofactor:1' }] }) }));
vi.mock('../../storage/integrations/backupPreview', () => ({ buildImportPreview: async () => ({ diffByCategory: [], backupMeta: { logsSinceBackup: 0, skippedInvalid: 0, skippedStreams: 0 } }) }));
vi.mock('../../storage/integrations/backupApply', () => ({
  createPreImportSnapshot: async () => ({ id: 'snap' }), createImportPlan: () => ({}), applyImportPlan: async () => undefined, restoreSnapshot: async () => undefined,
}));
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ refresh: async () => undefined, program: null, plannedSessions: [], sessionLogs: [], trainingGoals: [] }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const closed = vi.fn();
const text = () => document.body.textContent ?? '';
const picker = () => document.querySelector<HTMLInputElement>('input[type="file"]');
const cancel = async () => act(async () => { picker()!.dispatchEvent(new Event('cancel')); });
const open = async (platform: string) => {
  fake.platform = platform;
  // The folder is remembered per start of the app.
  vi.resetModules();
  const { MemoryRouter } = await import('react-router-dom');
  const { ImportWizard } = await import('./ImportWizard');
  await act(async () => root.render(createElement(MemoryRouter, null, createElement(ImportWizard, { onClose: closed }))));
};

beforeEach(() => {
  closed.mockReset();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => act(() => root.unmount()));

describe('restoring a back-up', () => {
  it('in the Android app first says where the files are, and opens the picker on the tap', async () => {
    await open('android');
    expect(text()).toContain('Documents, in de map ASCEND');
    expect(picker()).toBeNull();
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Bestand kiezen')!;
    await act(async () => button.click());
    expect(picker()).not.toBeNull();
    // Closing the picker without a file leads back to the same line, not out of the wizard.
    await cancel();
    expect(picker()).toBeNull();
    expect(text()).toContain('Documents, in de map ASCEND');
    expect(closed).not.toHaveBeenCalled();
  });

  it.each(['web', 'ios'])('on %s opens the picker at once, and closing it closes the wizard', async (platform) => {
    await open(platform);
    expect(picker()).not.toBeNull();
    expect(text()).not.toContain('in de map ASCEND');
    await cancel();
    await vi.waitFor(() => expect(closed).toHaveBeenCalled());
  });

  it.each([
    ['nothing linked: says so, with a button', { intervals: null, health: false, broken: false, fromSource: true }, true],
    ['a backup without trainings from a watch: silent', { intervals: null, health: false, broken: false, fromSource: false }, false],
    ['intervals.icu linked: silent', { intervals: { athleteId: 'i1', apiKey: 'x' }, health: false, broken: false, fromSource: true }, false],
    ['Health Connect on: silent', { intervals: null, health: true, broken: false, fromSource: true }, false],
    ['not readable: silent, and the import counts', { intervals: null, health: false, broken: true, fromSource: true }, false],
  ])('after a restore, %s', async (_name, state, asks) => {
    Object.assign(link, state);
    await open('web');
    const tap = async (label: string) => act(async () => { [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith(label))!.click(); });
    const input = picker()!;
    Object.defineProperty(input, 'files', { value: [new File(['{}'], 'backup.json')] });
    await act(async () => { input.dispatchEvent(new Event('change')); });
    await vi.waitFor(() => expect(text()).toContain('Volledig herstellen'));
    await tap('Volledig herstellen');
    await tap('Importeren');
    await vi.waitFor(() => expect(text()).toContain('Import gelukt.'));
    expect(text().includes('Opnieuw koppelen')).toBe(asks);
  });
});
