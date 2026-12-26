// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import React from 'react';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BUNDLED, LiveContent, isPlayable } from '@/lib/content';
import { loadSnapshot, saveSnapshot } from '@/lib/snapshot-store';

const repo = vi.hoisted(() => ({ repoConfigured: () => true, getPublicState: vi.fn(), fetchPublished: vi.fn(), fetchAll: vi.fn() }));
vi.mock('@/lib/firebase/repo', () => repo);
import { ContentProvider, PREVIEW_KEY, useContent } from '@/context/ContentContext';

const withoutMhofu: LiveContent = {
  entries: BUNDLED.entries.filter(e => e.id !== 'mhofu' && e.status !== 'unresolved'),
  pictures: Object.values(BUNDLED.pictures),
  sources: Object.values(BUNDLED.sources),
};
const wrapper = ({ children }: { children: React.ReactNode }) => <ContentProvider>{children}</ContentProvider>;
const open = async () => {
  const { result } = renderHook(() => useContent(), { wrapper });
  await waitFor(() => expect(result.current.live).toBe(true));
  return result.current;
};
const canPlayMhofu = ({ content, includePending }: ReturnType<typeof useContent>) =>
  isPlayable(content.entries.find(e => e.id === 'mhofu')!, content, includePending);

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  Object.values(repo).forEach(f => 'mockReset' in f && f.mockReset());
});
afterEach(cleanup);

const goOffline = () => {
  repo.getPublicState.mockRejectedValue(new Error('offline'));
  repo.fetchPublished.mockRejectedValue(new Error('offline'));
  repo.fetchAll.mockRejectedValue(new Error('offline'));
};

it('plays the built-in copy on a first open without internet', async () => {
  goOffline();
  expect(canPlayMhofu(await open())).toBe(true);
});

it('keeps a withdrawn totem out of play on the next open, even offline', async () => {
  repo.getPublicState.mockResolvedValue({ version: 1, showPending: true });
  repo.fetchPublished.mockResolvedValue(withoutMhofu);
  expect(canPlayMhofu(await open())).toBe(false);
  cleanup();
  goOffline();
  expect(canPlayMhofu(await open())).toBe(false);
});

it('downloads once, then not again until the version changes', async () => {
  repo.getPublicState.mockResolvedValue({ version: 1, showPending: true });
  repo.fetchPublished.mockResolvedValue(withoutMhofu);
  await open(); cleanup();
  await open(); cleanup();
  expect(repo.fetchPublished).toHaveBeenCalledTimes(1);
  repo.getPublicState.mockResolvedValue({ version: 2, showPending: true });
  await open();
  expect(repo.fetchPublished).toHaveBeenCalledTimes(2);
});

it('remembers offline that pending entries were switched off', async () => {
  await saveSnapshot({ version: 1, showPending: false, live: withoutMhofu, savedAt: Date.now() });
  goOffline();
  expect((await open()).includePending).toBe(false);
});

it("shows a reviewer's preview without saving it as published content", async () => {
  localStorage.setItem(PREVIEW_KEY, 'true');
  repo.fetchAll.mockResolvedValue({ ...withoutMhofu, entries: BUNDLED.entries });
  expect((await open()).content.entries.some(e => e.status === 'unresolved' && !e.retired)).toBe(true);
  expect(await loadSnapshot()).toBeNull();
});

it('ignores a damaged saved copy', async () => {
  await saveSnapshot({ version: 1 } as never);
  expect(await loadSnapshot()).toBeNull();
});
