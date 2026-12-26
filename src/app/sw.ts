/// <reference lib="webworker" />

/**
 * Makes the game open without internet after the first visit. The build fills
 * in the list of files to keep. Firebase requests and the admin side are left
 * alone: content for offline play is handled in src/lib/content-sync.ts.
 */

import { CacheFirst, PrecacheEntry, RangeRequestsPlugin, Serwist, SerwistGlobalConfig } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

/** Change the number when a file in public/sounds is replaced under the same name. */
const SOUND_CACHE = 'nhaka-sounds-v1';
const SOUNDS = [
  '/sounds/option-select.wav',
  '/sounds/success-bell.wav',
  '/sounds/wrong-answer-fail-notification.wav',
  '/sounds/game-sound-loop.mp3',
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  precacheOptions: { cleanupOutdatedCaches: true },
  // A new version waits until the game is closed, so it never changes under a child mid-game.
  skipWaiting: false,
  clientsClaim: true,
  runtimeCaching: [
    {
      // Phones ask for sound in pieces ("range requests"), which the plain file cache cannot answer.
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/sounds/'),
      handler: new CacheFirst({ cacheName: SOUND_CACHE, plugins: [new RangeRequestsPlugin()] }),
    },
  ],
});

self.addEventListener('install', event => {
  // Sounds are a bonus: a failed download must not stop the game working offline.
  event.waitUntil(
    caches
      .open(SOUND_CACHE)
      .then(cache => Promise.allSettled(SOUNDS.map(async s => (await cache.match(s)) ?? cache.add(s)))),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('nhaka-sounds-') && k !== SOUND_CACHE).map(k => caches.delete(k)))),
  );
});

serwist.addEventListeners();
