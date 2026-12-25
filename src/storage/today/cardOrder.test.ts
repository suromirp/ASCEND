import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { defaultOrder, resolveCardOrder } from '../../engine/today/cardOrder';

describe('the order of Je stand in the backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travels along with the settings', async () => {
    const order = ['kracht', ...defaultOrder('stand').filter((id) => id !== 'kracht')];
    await SettingsRepo.set({ cardOrder: { stand: order } });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    const back = normalizeBackupToCurrentModel(envelope).settings?.cardOrder;
    expect(back).toEqual({ stand: order });
    expect(resolveCardOrder('stand', back)).toEqual(order);
  });

  it('an older backup without the key gives the standard', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.cardOrder;
    const back = normalizeBackupToCurrentModel(envelope).settings?.cardOrder;
    expect(back).toBeUndefined();
    expect(resolveCardOrder('stand', back)).toEqual(defaultOrder('stand'));
  });

  it('a damaged key drops out', async () => {
    for (const bad of ['uit', [1, 2], { stand: 'kracht' }, { stand: [1] }, null]) {
      const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
      envelope.payload.settings = { ...envelope.payload.settings, cardOrder: bad };
      const back = normalizeBackupToCurrentModel(envelope).settings?.cardOrder;
      expect(back).toBeUndefined();
      expect(resolveCardOrder('stand', back)).toEqual(defaultOrder('stand'));
    }
  });
});
