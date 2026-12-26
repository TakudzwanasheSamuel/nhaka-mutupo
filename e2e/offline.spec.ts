import { expect, test } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  // Tests never use the live database.
  await context.route(/googleapis\.com|google\.com/, r => r.abort());
});

test('after one visit the game opens and plays without internet', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);

  // A fresh tab, as when a child opens the app from the home screen.
  await page.close();
  const offline = await context.newPage();
  offline.on('pageerror', e => errors.push(e.message));
  await offline.goto('/');
  await offline.getByRole('radio', { name: 'English Play', exact: true }).click();

  // Every picture on the home screen, including the mascot, was kept.
  await expect(offline.getByRole('button', { name: /Totem quiz/ })).toBeVisible();
  await expect
    .poll(() => offline.evaluate(() => [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.src)))
    .toEqual([]);

  await offline.getByRole('button', { name: /Memory match/ }).click();
  await offline.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(offline.getByRole('button', { name: /face down/ })).toHaveCount(16);

  await offline.goBack();
  await offline.goBack();
  await offline.getByRole('button', { name: /Totem quiz/ }).click();
  await offline.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(offline.getByText('Question 1 of 10')).toBeVisible();

  const sound = await offline.evaluate(async () => {
    const r = await fetch('/sounds/game-sound-loop.mp3', { headers: { range: 'bytes=0-99' } });
    return { status: r.status, size: (await r.arrayBuffer()).byteLength };
  });
  expect(sound).toEqual({ status: 206, size: 100 });
  expect(errors).toEqual([]);
});

test('the offline worker leaves the admin side alone', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await expect(page.goto('/admin')).rejects.toThrow();
});
