"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { BUNDLED, Content, LiveContent, publishedContent } from '@/lib/content';
import { Snapshot, syncContent } from '@/lib/content-sync';
import { fetchAll, fetchPublished, getPublicState, repoConfigured } from '@/lib/firebase/repo';
import { DEFAULT_SHOW_PENDING } from '@/lib/firebase/config';
import { loadSnapshot, saveSnapshot } from '@/lib/snapshot-store';
import { readJSON } from '@/lib/storage';

export const PREVIEW_KEY = 'nhaka_preview_unverified';

interface ContentValue {
  content: Content;
  /** A reviewer's device: also shows unresolved entries and review labels. */
  preview: boolean;
  /** Entries waiting for review are playable (site-wide setting, or a reviewer's preview). */
  includePending: boolean;
  /** True once live content has been fetched (or there is nothing to fetch). */
  live: boolean;
}

const Ctx = createContext<ContentValue | null>(null);

/**
 * Starts with the built-in copy, so the game works on a first open without
 * internet. Then uses the last download kept on the device, and finally the
 * live content if reviewers have changed anything since.
 */
export function ContentProvider({ children }: { children: React.ReactNode }) {
  const [content, setContent] = useState<Content>(BUNDLED);
  const [preview, setPreview] = useState(false);
  const [showPending, setShowPending] = useState(DEFAULT_SHOW_PENDING);
  const [live, setLive] = useState(!repoConfigured());

  useEffect(() => {
    const wantsPreview = readJSON<boolean>(PREVIEW_KEY, false);
    setPreview(wantsPreview);
    if (!repoConfigured()) return;
    let cancelled = false;
    const show = (live: LiveContent) => {
      if (!cancelled) setContent(shown => publishedContent(live, shown));
    };
    const showSnapshot = (snapshot: Snapshot) => {
      show(snapshot.live);
      if (!cancelled) setShowPending(snapshot.showPending);
    };
    (async () => {
      try {
        const saved = await loadSnapshot();
        if (saved) showSnapshot(saved);
        // Reviewers previewing on this device always see their latest edits.
        if (wantsPreview) {
          const all = await fetchAll().catch(() => null);
          if (all?.sources.length) return show(all);
        }
        const fresh = await syncContent(saved, {
          getState: getPublicState,
          download: fetchPublished,
          save: saveSnapshot,
          now: Date.now,
        });
        if (fresh) showSnapshot(fresh);
      } catch {
        /* offline or not set up: keep what is on the device */
      } finally {
        if (!cancelled) setLive(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo(
    () => ({ content, preview, includePending: preview || showPending, live }),
    [content, preview, showPending, live],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useContent() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useContent must be used within ContentProvider');
  return ctx;
}

/** Supplies fixed content, e.g. the admin side's live view, to shared components. */
export function StaticContentProvider({ content, children }: { content: Content; children: React.ReactNode }) {
  const value = useMemo(() => ({ content, preview: true, includePending: true, live: true }), [content]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
