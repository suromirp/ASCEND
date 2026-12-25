import { beforeEach, describe, expect, it, vi } from 'vitest';

// The fixed folder in the browser, with a made-up folder. The same rule as in the Android folder: an error while
// looking or reading never declares a name free and never says that a file is broken.
const dir = vi.hoisted(() => ({
  files: new Map<string, number>(),
  lookError: undefined as string | undefined,
  readError: false,
  closed: 0,
  aborted: 0,
}));

vi.mock('../core/database', async (original) => ({
  ...(await original<typeof import('../core/database')>()),
  MetaRepo: {
    get: async () => ({
      name: 'map',
      getFileHandle: async (name: string, opts?: { create?: boolean }) => {
        if (dir.lookError) throw new DOMException('kijken lukte niet', dir.lookError);
        if (!dir.files.has(name)) {
          if (!opts?.create) throw new DOMException('niet gevonden', 'NotFoundError');
          dir.files.set(name, 0);
        }
        return {
          // Like the browser: what is written lands in the file only at close, and abort throws it away.
          createWritable: async () => {
            let size = 0;
            return {
              write: async (data: Blob) => {
                size += data.size;
              },
              close: async () => {
                dir.closed++;
                dir.files.set(name, size);
              },
              abort: async () => {
                dir.aborted++;
              },
            };
          },
          getFile: async () => {
            if (dir.readError) throw new DOMException('lezen lukte niet', 'NotReadableError');
            return { size: dir.files.get(name)! };
          },
        };
      },
    }),
    set: async () => undefined,
  },
}));

import { webFolderTarget } from './backupFileAdapter';
import { AutoBackupError } from '../../engine/integrations/autoBackup';

const NAME = 'ascend-2026-11-02.ascend-backup.json';

beforeEach(() => {
  dir.files.clear();
  dir.lookError = undefined;
  dir.readError = false;
  dir.closed = 0;
  dir.aborted = 0;
});

describe('the fixed folder in the browser', () => {
  it('only "not found" is a free name; any other error while looking counts as taken', async () => {
    expect(await webFolderTarget.exists(NAME)).toBe(false);
    dir.files.set(NAME, 10);
    expect(await webFolderTarget.exists(NAME)).toBe(true);
    dir.lookError = 'NotAllowedError';
    expect(await webFolderTarget.exists(NAME)).toBe(true);
    dir.files.clear();
    expect(await webFolderTarget.exists(NAME)).toBe(true);
  });

  it('checking: the size matching is good, not matching is broken', async () => {
    dir.files.set(NAME, 10);
    expect(await webFolderTarget.verify(NAME, 10)).toBe('ok');
    expect(await webFolderTarget.verify(NAME, 11)).toBe('broken');
  });

  it('checking: an error while looking or reading is unknown, never broken', async () => {
    dir.files.set(NAME, 10);
    dir.readError = true;
    expect(await webFolderTarget.verify(NAME, 10)).toBe('unknown');
    dir.readError = false;
    dir.lookError = 'NotAllowedError';
    expect(await webFolderTarget.verify(NAME, 10)).toBe('unknown');
  });

  it('an attempt that no longer counts aborts before close: the newer backup stays as it was', async () => {
    dir.files.set(NAME, 10);
    const err = await webFolderTarget.write(NAME, 'een oudere tekst', 'p1', { stillWanted: () => false }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AutoBackupError);
    expect(dir.aborted).toBe(1);
    expect(dir.closed).toBe(0);
    expect(dir.files.get(NAME)).toBe(10);
  });

  it('an attempt that still counts simply writes', async () => {
    await webFolderTarget.write(NAME, 'nieuw', 'p1', { stillWanted: () => true });
    expect(dir.closed).toBe(1);
    expect(dir.aborted).toBe(0);
    expect(dir.files.get(NAME)).toBe(5);
  });
});
