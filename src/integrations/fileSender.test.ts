import { describe, expect, it } from 'vitest';
import { AutoBackupError } from '../engine/integrations/autoBackup';
import { browserSender, cacheSender, type CacheShare } from './fileSender';

// A cache folder in memory.
function fakeShare(over: Partial<CacheShare['fs']> = {}) {
  const files = new Map<string, string>([['oud.gpx', 'oud']]);
  const opened: string[] = [];
  const share: CacheShare = {
    fs: {
      exists: async (n) => files.has(n),
      writeFile: async (n, t) => { files.set(n, t); },
      rename: async (from, to) => { files.set(to, files.get(from)!); files.delete(from); },
      remove: async (n) => { files.delete(n); },
      ...over,
    },
    clear: async () => files.clear(),
    open: async (name, mimeType, title) => { opened.push(`${name}|${mimeType}|${title}|${files.get(name)}`); },
  };
  return { share, files, opened };
}

describe('cacheSender (the way in the Android app)', () => {
  it('stages only this one file and then opens the chooser', async () => {
    const { share, files, opened } = fakeShare();
    expect(await cacheSender(share).send('route.gpx', '<gpx/>', 'application/gpx+xml', 'Koers openen met')).toBe('offered');
    expect([...files.keys()]).toEqual(['route.gpx']);
    expect(opened).toEqual(['route.gpx|application/gpx+xml|Koers openen met|<gpx/>']);
  });

  it('writing fails halfway: no half file and no window', async () => {
    const { share, files, opened } = fakeShare({
      writeFile: async (n) => { files.set(n, '<gp'); throw new Error('schijf vol'); },
    });
    await expect(cacheSender(share).send('route.gpx', '<gpx/>', 'application/gpx+xml', 't')).rejects.toBeInstanceOf(AutoBackupError);
    expect([...files.keys()]).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('renaming fails: the temporary file is removed and nothing opens', async () => {
    const { share, files, opened } = fakeShare({ rename: async () => { throw new Error('nee'); } });
    await expect(cacheSender(share).send('route.gpx', '<gpx/>', 'application/gpx+xml', 't')).rejects.toThrow();
    expect([...files.keys()]).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('a failed clean-up does not stop the offer', async () => {
    const { share, opened } = fakeShare();
    share.clear = async () => { throw new Error('map bestaat niet'); };
    expect(await cacheSender(share).send('route.gpx', '<gpx/>', 'application/gpx+xml', 't')).toBe('offered');
    expect(opened).toHaveLength(1);
  });
});

describe('browserSender (the share sheet of the browser)', () => {
  const probe = { name: 'route.gpx', mimeType: 'application/gpx+xml' };

  it('is not there without sharing files', () => {
    expect(browserSender(undefined, probe)).toBeNull();
    expect(browserSender({}, probe)).toBeNull();
    // It can share text but no files.
    expect(browserSender({ share: async () => undefined }, probe)).toBeNull();
    // The browser refuses this type.
    expect(browserSender({ share: async () => undefined, canShare: () => false }, probe)).toBeNull();
    expect(browserSender({ share: async () => undefined, canShare: () => { throw new Error('x'); } }, probe)).toBeNull();
  });

  it('shares the file with name and type', async () => {
    const seen: File[] = [];
    const sender = browserSender({ share: async (d) => { seen.push(...d.files); }, canShare: () => true }, probe)!;
    expect(sender.platform).toBe('browser');
    expect(await sender.send('route.gpx', '<gpx/>', 'application/gpx+xml', 't')).toBe('shared');
    expect(seen.map((f) => `${f.name}|${f.type}|${f.size}`)).toEqual(['route.gpx|application/gpx+xml|6']);
  });

  it('dismissing is no error, anything else is', async () => {
    const abort = Object.assign(new Error('weg'), { name: 'AbortError' });
    const cancelled = browserSender({ share: async () => { throw abort; }, canShare: () => true }, probe)!;
    expect(await cancelled.send('route.gpx', 'x', 'application/gpx+xml', 't')).toBe('cancelled');
    const broken = browserSender({ share: async () => { throw new Error('stuk'); }, canShare: () => true }, probe)!;
    await expect(broken.send('route.gpx', 'x', 'application/gpx+xml', 't')).rejects.toThrow('stuk');
  });
});
