import { describe, expect, it, vi } from 'vitest';
import { MAX_AGE_MS, Snapshot, SyncDeps, needsDownload, syncContent } from '@/lib/content-sync';
import { BUNDLED, LiveContent } from '@/lib/content';

const NOW = 1_800_000_000_000;
const live: LiveContent = { entries: BUNDLED.entries.slice(0, 2), pictures: [], sources: Object.values(BUNDLED.sources).slice(0, 1) };
const saved: Snapshot = { version: 3, showPending: true, live, savedAt: NOW - 1000 };

function deps(over: Partial<SyncDeps> = {}) {
  return {
    getState: vi.fn(async () => ({ version: 3, showPending: true })),
    download: vi.fn(async () => live),
    save: vi.fn(async () => undefined),
    now: () => NOW,
    ...over,
  };
}

describe('needsDownload', () => {
  const same = { version: 3, showPending: true };
  it.each([
    ['nothing saved', null, same, true],
    ['nothing changed', saved, same, false],
    ['new version', saved, { ...same, version: 4 }, true],
    ['pending switch flipped', saved, { ...same, showPending: false }, true],
    ['copy exactly at the age limit', { ...saved, savedAt: NOW - MAX_AGE_MS }, same, false],
    ['copy past the age limit', { ...saved, savedAt: NOW - MAX_AGE_MS - 1 }, same, true],
    ['device clock moved back', { ...saved, savedAt: NOW + 5000 }, same, true],
  ])('%s', (_name, snap, state, expected) => {
    expect(needsDownload(snap, state, NOW)).toBe(expected);
  });
});

describe('syncContent', () => {
  it('does not download again when nothing changed', async () => {
    const d = deps();
    expect(await syncContent(saved, d)).toBeNull();
    expect(d.download).not.toHaveBeenCalled();
  });

  it('downloads, saves and returns the new content when a reviewer saved something', async () => {
    const d = deps({ getState: async () => ({ version: 4, showPending: false }) });
    const next = await syncContent(saved, d);
    expect(d.download).toHaveBeenCalledWith(false);
    expect(next).toEqual({ version: 4, showPending: false, live, savedAt: NOW });
    expect(d.save).toHaveBeenCalledWith(next);
  });

  it('rejects and saves nothing when offline', async () => {
    const d = deps({ getState: async () => ({ version: 4, showPending: true }), download: async () => Promise.reject(new Error('offline')) });
    await expect(syncContent(saved, d)).rejects.toThrow('offline');
    expect(d.save).not.toHaveBeenCalled();
  });

  it('keeps the built-in copy when the database is not set up or empty', async () => {
    expect(await syncContent(null, deps({ getState: async () => null }))).toBeNull();
    const d = deps({ download: async () => ({ entries: [], pictures: [], sources: [] }) });
    expect(await syncContent(null, d)).toBeNull();
    expect(d.save).not.toHaveBeenCalled();
  });

  it('still shows new content when the device cannot store it', async () => {
    const d = deps({ save: async () => Promise.reject(new Error('disk full')) });
    expect((await syncContent(null, d))?.live).toEqual(live);
  });
});
