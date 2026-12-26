import { describe, expect, it } from 'vitest';
import {
  BUNDLED, Content, LiveContent, answerPicture, buildQuiz, distractorPool, isLearnable, isPlayable, memoryEntries, publishedContent,
} from '@/lib/content';

/** What the database returns when nothing has been changed since the import. */
function liveCopy(): LiveContent {
  return structuredClone({
    entries: BUNDLED.entries.filter(e => e.status !== 'unresolved'),
    pictures: Object.values(BUNDLED.pictures),
    sources: Object.values(BUNDLED.sources),
  });
}
const entry = (c: Content, id: string) => c.entries.find(e => e.id === id)!;
const ids = (c: Content) => memoryEntries(c, true).map(e => e.id).sort();

describe('publishedContent', () => {
  it('changes nothing playable when the database matches the built-in copy', () => {
    expect(ids(publishedContent(liveCopy()))).toEqual(ids(BUNDLED));
  });

  it('stops a totem being played or learned once it is missing from the download', () => {
    expect(isPlayable(entry(BUNDLED, 'mhofu'), BUNDLED, true)).toBe(true);
    const live = liveCopy();
    live.entries = live.entries.filter(e => e.id !== 'mhofu');
    const content = publishedContent(live);
    expect(isPlayable(entry(content, 'mhofu'), content, true)).toBe(false);
    expect(isLearnable(entry(content, 'mhofu'), true, true)).toBe(false);
    expect(ids(content)).not.toContain('mhofu');
    for (let i = 0; i < 20; i++) expect(buildQuiz(content, 'animal', 50, true).map(q => q.entryId)).not.toContain('mhofu');
  });

  it('keeps removed totems and pictures available to a game already using them', () => {
    const first = liveCopy();
    first.entries.push({ ...first.entries[0], id: 'added-later', name: 'Added later' });
    first.pictures.push({ ...first.pictures[0], id: 'photo-later' });
    const shown = publishedContent(first);
    expect(entry(shown, 'added-later').retired).toBe(false);

    const next = publishedContent(liveCopy(), shown);
    expect(entry(next, 'added-later')).toMatchObject({ name: 'Added later', retired: true });
    expect(next.pictures['photo-later'].retired).toBe(true);
  });

  it('brings a totem back when reviewers publish it again', () => {
    const live = liveCopy();
    live.entries = live.entries.filter(e => e.id !== 'mhofu');
    const content = publishedContent(liveCopy(), publishedContent(live));
    expect(isPlayable(entry(content, 'mhofu'), content, true)).toBe(true);
  });

  it('never offers a removed picture, but still draws it for a game in progress', () => {
    const target = entry(BUNDLED, 'mhofu');
    const live = liveCopy();
    live.pictures = live.pictures.filter(p => !target.answerIds.includes(p.id));
    const content = publishedContent(live);
    expect(answerPicture(entry(content, 'mhofu'), content)).toBeDefined();
    expect(isPlayable(entry(content, 'mhofu'), content, true)).toBe(false);
    for (const e of content.entries) {
      expect(distractorPool(e, content, true).some(p => target.answerIds.includes(p.id))).toBe(false);
    }
  });

  it('never plays an entry whose picture is unresolved', () => {
    const live = liveCopy();
    live.pictures.filter(p => entry(BUNDLED, 'mhofu').answerIds.includes(p.id)).forEach(p => (p.status = 'unresolved'));
    const content = publishedContent(live);
    expect(isPlayable(entry(content, 'mhofu'), content, true)).toBe(false);
  });
});
