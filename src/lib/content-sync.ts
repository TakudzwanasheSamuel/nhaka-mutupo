/**
 * Decides when the game downloads content, and what it keeps for offline play.
 *
 * On every open the game reads two tiny documents: the public settings and a
 * version number that goes up each time a reviewer saves. The full content is
 * only downloaded when one of them has changed, and is then kept on the device.
 */

import type { LiveContent } from './content';

export interface PublicState {
  showPending: boolean;
  /** Goes up by one each time reviewers change content. 0 until the first change. */
  version: number;
}

/** The last complete download, kept on the device. */
export interface Snapshot extends PublicState {
  live: LiveContent;
  savedAt: number;
}

/** Downloads again after this long even if the version is the same, in case data was edited in the Firebase console. */
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function needsDownload(saved: Snapshot | null, state: PublicState, now: number): boolean {
  if (!saved) return true;
  const age = now - saved.savedAt;
  return (
    saved.version !== state.version ||
    saved.showPending !== state.showPending ||
    age > MAX_AGE_MS ||
    // The device's clock was moved back: the age cannot be trusted.
    age < 0
  );
}

export interface SyncDeps {
  /** Null when the database has not been set up yet. Rejects when offline. */
  getState: () => Promise<PublicState | null>;
  /** Must come from the server, never a partial local cache. Rejects when offline. */
  download: (showPending: boolean) => Promise<LiveContent>;
  save: (snapshot: Snapshot) => Promise<void>;
  now: () => number;
}

/**
 * Returns a new snapshot when there is one, or null to keep what is on the
 * device. Rejects when the database cannot be reached.
 */
export async function syncContent(saved: Snapshot | null, deps: SyncDeps): Promise<Snapshot | null> {
  // The version is read before the content. If someone saves in between, the
  // stored version is the older one, so the next open downloads again.
  const state = await deps.getState();
  if (!state || !needsDownload(saved, state, deps.now())) return null;

  const live = await deps.download(state.showPending);
  // Sources are always public, so none at all means the database is still empty.
  if (live.sources.length === 0) return null;

  const snapshot: Snapshot = { ...state, live, savedAt: deps.now() };
  // A full or blocked disk must not stop children getting the new content now.
  await deps.save(snapshot).catch(() => undefined);
  return snapshot;
}
