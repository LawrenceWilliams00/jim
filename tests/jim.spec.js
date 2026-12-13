import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const backup = readFileSync(new URL('./fixtures/backup.json', import.meta.url), 'utf8');
const backupFile = { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) };

// Opens the app with a fixed clock, optionally with data already on the phone.
async function open(page, { seed } = {}) {
  await page.clock.install({ time: new Date('2026-10-28T08:00:00') });
  if (seed) {
    await page.addInitScript(data => {
      if (localStorage.getItem('jim.v3')) return;
      const { exercises, routines, sessions, settings, plans, weights } = JSON.parse(data);
      localStorage.setItem('jim.v3', JSON.stringify({ exercises, routines, settings, plans, weights, cur: null }));
      localStorage.setItem('jim.v3.sessions', JSON.stringify(sessions));
    }, seed);
  }
  await page.goto('./');
  // Taps a button by its accessible name, inside the open sheet if there is one.
  const tap = async (name, exact = true) => {
    const scope = (await page.locator('.sheet').count()) ? page.locator('.sheet') : page;
    await scope.getByRole('button', { name, exact }).first().click();
  };
  const times = async (name, n) => { for (let i = 0; i < n; i++) await tap(name); };
  // The routine editor has one Add button that asks what to add.
  const add = async kind => { await tap('Add'); await tap(kind); };
  return { tap, times, add };
}

test('builds a routine from the shared exercise list', async ({ page }) => {
  const { tap, times, add } = await open(page);
  await tap('New routine');
  await page.keyboard.type('Push day');

  await add('Checklist');
  await page.keyboard.type('Band pull-aparts');
  await page.locator('.ckchip').first().click(); // ticks and timer sit behind the chip
  await tap('Ticks for item 1, more');
  await tap('Done');

  await add('Exercise');
  await page.keyboard.type('Bench press');
  await tap('New: Bench press');
  await expect(page.locator('.sheet .rm'), 'a new exercise has Cancel, not Remove').toHaveCount(0);
  await tap('Sets, more');
  await expect(page.locator('.sheet.enter'), 'the sheet stays put while you change numbers').toHaveCount(0);
  await times('Low, less', 4);
  await times('High, less', 6);
  await tap('Done');
  await expect(page.locator('.blks')).toContainText('4 × 4–6');

  // Cancelling a new exercise leaves nothing behind in the list.
  await add('Exercise');
  await page.keyboard.type('Bnech');
  await tap('New: Bnech');
  await tap('Cancel');
  await add('Exercise');
  await expect(page.locator('.sheet .pickrow', { hasText: 'Bnech' })).toHaveCount(0);
  await tap('Cancel');

  // A superset starts empty.
  await add('Superset');
  await expect(page.locator('.sheet .partrow')).toHaveCount(0);
  await tap('Add an exercise');
  await page.keyboard.type('Leg curl');
  await tap('New: Leg curl');
  await tap('Add another');
  await page.keyboard.type('Lateral raise');
  await tap('New: Lateral raise');
  await tap('Done');
  await expect(page.locator('.blks')).toContainText('Leg curl + Lateral raise');

  // Cancel undoes edits; Remove is one tap and can be undone.
  await page.getByRole('button', { name: /^Bench press/ }).click();
  await times('Sets, more', 3);
  await tap('Cancel');
  await expect(page.locator('.blks')).toContainText('4 × 4–6');
  await page.getByRole('button', { name: /^Bench press/ }).click();
  await tap('Remove');
  await expect(page.locator('.blks')).not.toContainText('Bench press');
  await tap('Undo');
  await expect(page.locator('.blks')).toContainText('Bench press');

  await tap('Done');
  await page.reload();
  await expect(page.locator('.hero4')).toContainText('Leg curl');
  await expect(page.locator('.hero4')).toContainText('Push day');
});

test('trains a routine, and another routine sees the same history', async ({ page }) => {
  const { tap, add } = await open(page, { seed: backup });
  await tap('Start');
  // Last time was 4 × 6 at 60 kg, the top of 4–6, so it goes up by 2.5.
  await expect(page.locator('#card')).toContainText('62.5');
  for (let k = 1; k <= 4; k++) { await tap(`Log set ${k}`); await tap('Skip rest'); }

  await expect(page.getByText('Band on.')).toBeVisible();
  await tap('Log set 1');
  await page.clock.fastForward(181_000);
  await expect(page.locator('.over'), 'rest ran out, so it moved on by itself').toBeVisible();
  await tap('Log set 2');
  await tap('Skip rest');
  await tap('Log set 3');
  await expect(page.locator('.stats')).toContainText('7 sets');
  // 62.5 kg is the heaviest bench yet; squats are new, so not a record.
  await expect(page.locator('.stats')).toContainText('1 record');
  await expect(page.locator('.pr')).toHaveCount(1);
  await expect(page.locator('.pr')).toContainText('Heaviest yet · 62.5 kg × 4');
  await expect(page.locator('.xr', { hasText: 'Bench press' }).locator('.cmp')).toHaveText('+2.5 kg');
  await expect(page.locator('.xr', { hasText: 'Back squat' }).locator('.cmp')).toHaveText('same');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await tap('Done');

  await tap('New routine');
  await page.keyboard.type('Pull day');
  await add('Exercise');
  await page.keyboard.type('ben');
  await tap('Bench press');
  await expect(page.locator('.sheet')).toContainText('Also in Day A');
  await tap('Done');
  await tap('Done');
  await expect(page.locator('.hero4'), 'the routine you just made is the one up').toContainText('Pull day');
  await tap('Start');
  await expect(page.locator('#card')).toContainText('last 4 × 62.5');
});

test('a new rep range starts from your est. 1RM, not the weight you did for fewer reps', async ({ page }) => {
  const seed = JSON.parse(backup);
  seed.routines.push({ id: 'rC', name: 'Day C', order: 1, updatedAt: 1, blocks: [{ kind: 'lift', exId: 'x-bench-press', sets: 3, lo: 10, hi: 12, range: true, rest: 90, warm: 0 }] });
  const { tap } = await open(page, { seed: JSON.stringify(seed) });
  await expect(page.locator('.hero4')).toContainText('Day C');
  await tap('Start');
  // Bench was 6 × 60 kg at 4–6: an est. 1RM of 72 kg. The top of 10–12 at that is 51.4 kg, so 50 kg.
  await expect(page.getByRole('button', { name: 'Weight: 50, tap to type' })).toBeVisible();
  await expect(page.locator('#card')).toContainText('from your 6 × 60 kg');
  await tap('Log set 1');
  await expect(page.locator('.screen')).toContainText('first time at 10–12');
});

test('backs up to a file and restores from one', async ({ page }) => {
  const { tap } = await open(page);
  await tap('Backup');
  await page.locator('#restore-file').setInputFiles(backupFile);
  await expect(page.locator('.toast')).toContainText('Restored 1 routine and 1 workout');
  await expect(page.locator('.hero4')).toContainText('Day A');

  await tap('Backup');
  const [download] = await Promise.all([page.waitForEvent('download'), tap('Download backup')]);
  expect(download.suggestedFilename()).toMatch(/^jim-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const saved = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(saved.routines.map(r => r.name)).toEqual(['Day A']);
  expect(saved.sessions).toHaveLength(1);
  await expect(page.locator('.foot > span'), 'a fresh backup needs no mention').toHaveText('');

  // Restoring the same file again adds nothing.
  await tap('Backup');
  await page.locator('#restore-file').setInputFiles(backupFile);
  await expect(page.locator('.toast')).toContainText('Nothing new in that backup');
});

test('opens with no connection after the first visit', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.fonts.check('700 16px "Bricolage Grotesque"'))).toBe(true);
  await context.setOffline(false);
});

test.describe('with the on-screen keyboard open', () => {
  test('editors leave room for it when the page shrinks (Chrome on Android)', async ({ page }) => {
    const { tap, add } = await open(page, { seed: backup });
    await page.getByRole('button', { name: 'Edit' }).click();
    await add('Exercise');
    const field = await page.evaluateHandle(() => document.getElementById('pick-q'));
    const { width } = page.viewportSize();
    await page.setViewportSize({ width, height: 420 }); // what's left above a typical keyboard
    await page.keyboard.type('Bench');
    expect(await page.evaluate(f => f === document.getElementById('pick-q'), field), 'typing never rebuilds the field').toBe(true);
    await expect(page.locator('#pick-q')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.sheet .pickrow', { hasText: 'Bench press' })).toBeInViewport({ ratio: 1 });
    expect((await page.locator('.sheet').boundingBox()).y).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('#e-name')).toHaveValue('Bench press');
  });

  test('editors end above it when only the visible area shrinks', async ({ page }) => {
    await page.addInitScript(() => {
      let kb = 0;
      const vv = new EventTarget();
      Object.defineProperties(vv, {
        height: { get: () => document.documentElement.clientHeight - kb },
        width: { get: () => innerWidth },
        offsetTop: { get: () => 0 },
      });
      Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
      window.__keyboard = h => { kb = h; vv.dispatchEvent(new Event('resize')); };
    });
    const { tap, add } = await open(page, { seed: backup });
    await page.getByRole('button', { name: 'Edit' }).click();
    await add('Checklist');
    // Enter walks through the list: item, its detail, then a fresh item.
    for (const [item, detail] of [['Bike', '5 min'], ['Band pull-aparts', '2 × 15'], ['Dislocates', '× 10']]) {
      await page.keyboard.type(item); await page.keyboard.press('Enter');
      await page.keyboard.type(detail); await page.keyboard.press('Enter');
    }
    await page.keyboard.type('Push-ups');
    await expect(page.locator('[data-ci="2"][data-cf="detail"]')).toHaveValue('× 10');
    await page.locator('[data-ci="3"][data-cf="text"]').focus();
    const kb = 340;
    await page.evaluate(h => window.__keyboard(h), kb);
    const visibleBottom = (await page.evaluate(() => document.documentElement.clientHeight)) - kb;
    const sheet = await page.locator('.sheet').boundingBox();
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(visibleBottom + 1);
    expect(sheet.y).toBeGreaterThanOrEqual(0);
    const item = await page.locator('[data-ci="3"][data-cf="text"]').boundingBox();
    expect(item.y).toBeGreaterThanOrEqual(sheet.y);
    expect(item.y + item.height).toBeLessThanOrEqual(visibleBottom + 1);
    await page.evaluate(() => window.__keyboard(0));
    await tap('Cancel');
  });
});

test('the back gesture closes what you are in, not the app', async ({ page }) => {
  const { tap, add } = await open(page, { seed: backup });
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: /^Bench press/ }).click();
  await expect(page.locator('.sheet.form')).toBeVisible();
  await tap('Sets, more');
  await page.goBack();
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('.blks'), 'back keeps the change, like Done').toContainText('5 × 4–6');

  // Cancel closes it too, and the next back still lands one step up.
  await add('Exercise');
  await tap('Cancel');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await page.waitForTimeout(100);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();

  await tap('Start');
  await page.getByRole('button', { name: /^Weight:/ }).click();
  await expect(page.locator('.keys')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('#card')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
});

test.describe('on a real phone', () => {
  test('a quick double tap does not run on into the next screen', async ({ page }) => {
    // Automation is exempt from the tap guard; pretend to be a person.
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
    const { tap } = await open(page, { seed: backup });
    await page.waitForTimeout(400); // taps right after the app opens are ignored too
    await tap('Start');
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Log set 1' }).dblclick();
    await expect(page.getByRole('button', { name: 'Skip rest' }), 'the second tap must not skip the rest').toBeVisible();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Skip rest' }).dblclick();
    await expect(page.getByRole('button', { name: 'Log set 2' }), 'the second tap must not log set 2').toBeVisible();
  });

  test('typing is not disturbed by a toast or the rest timer', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Edit');
    await tap('Routine options');
    await tap('Duplicate'); // shows a toast and puts you in the name field
    await page.keyboard.type(' x');
    await page.locator('#r-name').evaluate(el => el.setSelectionRange(3, 3));
    await page.clock.fastForward(4000); // the toast goes away
    expect(await page.locator('#r-name').evaluate(el => [document.activeElement === el, el.selectionStart])).toEqual([true, 3]);

    await tap('Today');
    await tap('Start');
    await tap('Log set 1');
    await page.getByRole('button', { name: /^Bench press/ }).click();
    await page.locator('#notes').fill('Grip wider');
    await page.locator('#notes').evaluate(el => el.setSelectionRange(4, 4));
    await page.clock.fastForward(181_000); // rest runs out while typing
    expect(await page.locator('#notes').evaluate(el => [document.activeElement === el, el.selectionStart])).toEqual([true, 4]);
  });

  test('no late beep when you come back after the rest ended', async ({ page }) => {
    await page.addInitScript(() => {
      window.__buzz = 0; navigator.vibrate = () => { window.__buzz++; return true; };
      let state = 'visible';
      Object.defineProperty(document, 'visibilityState', { get: () => state, configurable: true });
      window.__setVisible = v => { state = v ? 'visible' : 'hidden'; document.dispatchEvent(new Event('visibilitychange')); };
    });
    const { tap } = await open(page, { seed: backup });
    await tap('Start');
    await tap('Log set 1');
    await page.evaluate(() => window.__setVisible(false));
    // The phone sleeps: no timers run, the clock moves on 4 minutes.
    await page.clock.setSystemTime(new Date('2026-10-28T08:04:00'));
    await page.evaluate(() => window.__setVisible(true));
    await expect(page.locator('.over')).toBeVisible();
    expect(await page.evaluate(() => window.__buzz)).toBe(0);
  });

  test('the screen never shifts under a focused field', async ({ page }) => {
    await page.addInitScript(() => {
      let kb = 0; const vv = new EventTarget();
      Object.defineProperties(vv, { height: { get: () => document.documentElement.clientHeight - kb }, width: { get: () => innerWidth }, offsetTop: { get: () => 0 } });
      Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
      window.__keyboard = h => { kb = h; vv.dispatchEvent(new Event('resize')); };
    });
    const { tap, add } = await open(page, { seed: backup });
    await tap('Edit');
    await add('Checklist');
    for (const item of ['Bike', 'Rows', 'Dislocates', 'Push-ups']) { await page.keyboard.type(item); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); }
    await page.evaluate(() => window.__keyboard(340));
    await page.locator('[data-ci="3"][data-cf="detail"]').focus();
    await page.evaluate(() => document.activeElement.scrollIntoView());
    expect(await page.evaluate(() => [document.getElementById('app').scrollTop, document.querySelector('.sheet').scrollTop])).toEqual([0, 0]);
  });

  test('editor fields keep their size on a short screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 560 });
    const { tap, add } = await open(page, { seed: backup });
    await tap('Edit');
    for (let i = 0; i < 6; i++) { await add('Checklist'); await tap('Done'); }
    expect((await page.locator('#r-name').boundingBox()).height).toBeGreaterThanOrEqual(48);
  });
});

test('numbers in the editors can be typed as well as stepped', async ({ page }) => {
  const { tap, add } = await open(page, { seed: backup });
  await tap('Edit');
  await page.getByRole('button', { name: /^Bench press/ }).click();
  await page.getByRole('button', { name: /^More/ }).click(); // warm-ups and step size are folded away
  const type = async (id, text) => { await page.locator(id).click(); await page.keyboard.press('Control+A'); await page.keyboard.type(text); await page.keyboard.press('Enter'); };

  await type('#v-sets', '6');
  await expect(page.locator('#v-sets')).toHaveValue('6');
  // Typing then going straight for + still counts both.
  await page.locator('#v-sets').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('5');
  await tap('Sets, more');
  await expect(page.locator('#v-sets')).toHaveValue('6');

  await type('#v-hi', '8');
  await type('#v-lo', '10'); // above the top of the range: the range moves up with it
  await expect(page.locator('#v-hi')).toHaveValue('10');
  await type('#v-lo', '6');
  await type('#v-hi', '8');
  await type('#v-rest', '150');
  await expect(page.locator('#v-rest')).toHaveValue('2:30');
  await type('#v-rest', '3');
  await expect(page.locator('#v-rest')).toHaveValue('3:00');
  await type('#v-rest', '1.45');
  await expect(page.locator('#v-rest')).toHaveValue('1:45');
  await type('#v-step', '1.25');
  await expect(page.locator('#v-step')).toHaveValue('1.25 kg');
  await tap('Goes up by, more');
  await expect(page.locator('#v-step')).toHaveValue('2 kg');
  await type('#v-sets', 'abc'); // nonsense is ignored
  await expect(page.locator('#v-sets')).toHaveValue('6');
  await type('#v-warm', '2');
  await tap('Done');
  await expect(page.locator('.blks')).toContainText('6 × 6–8, rest 1:45, 2 warm-ups');

  // A value typed and then left with the back gesture is kept.
  await page.getByRole('button', { name: /^Bench press/ }).click();
  await page.locator('#v-sets').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('4');
  await page.goBack();
  await expect(page.locator('.blks')).toContainText('4 × 6–8');

  await page.getByRole('button', { name: /^Back squat/ }).click();
  await tap('Cancel');
  await add('Checklist');
  await page.keyboard.type('Bike');
  await page.locator('.ckchip').first().click();
  // An item is ticked, or timed with rounds.
  await type('#v-ticks-0', '3');
  await expect(page.locator('#v-ticks-0')).toHaveValue('3');
  await expect(page.locator('#v-timer-0')).toHaveCount(0);
  await tap('Timer');
  // A timed item has rounds too (3 × 30 s holds): the ticks carry over as rounds.
  await expect(page.locator('#v-ticks-0')).toHaveValue('3');
  await type('#v-timer-0', '8');
  await expect(page.locator('#v-timer-0')).toHaveValue('8:00');
  await expect(page.locator('.ckchip').first()).toHaveText('8 min × 3');
  await type('#v-timer-0', '30');
  await expect(page.locator('.ckchip').first()).toHaveText('0:30 × 3');
  await type('#v-timer-0', '0'); // a timer can't be zero; switch to Ticks for that
  await expect(page.locator('#v-timer-0')).toHaveValue('0:10');
  await tap('Ticks');
  await expect(page.locator('.ckchip').first()).toHaveText('×3');
});

test('the workout list does an exercise now, skips one, and brings it back', async ({ page }) => {
  const { tap } = await open(page, { seed: backup });
  await tap('Start');
  await expect(page.locator('.head')).toContainText('Bench press');
  await page.locator('button.pips').click();
  await tap('Do Back squat now');
  await expect(page.locator('.head'), 'squat jumps the queue, not to the end').toContainText('Back squat');
  await page.locator('button.pips').click();
  await expect(page.locator('.plr').nth(0)).toContainText('Back squat');
  await expect(page.locator('.plr').nth(1)).toContainText('Bench press');
  await tap('Skip Bench press');
  await expect(page.locator('.plr').nth(1)).toContainText('Skipped');
  await tap('Bring back Bench press');
  await expect(page.locator('.plr').nth(1)).toContainText('4 sets');
  await tap('Skip Bench press');
  await tap('Done');
  for (let k = 1; k <= 3; k++) { await tap(`Log set ${k}`); if (k < 3) await tap('Skip rest'); }
  await expect(page.locator('.stats'), 'skipping the rest of the list finishes the workout').toBeVisible();
  await expect(page.locator('.skipline')).toContainText('Bench press');
});

test.describe('editing a routine', () => {
  const order = page => page.locator('.blk b').allTextContents();

  test('items can be dragged into a new order with a mouse', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Edit');
    expect(await order(page)).toEqual(['Bench press', 'Back squat']);
    const squat = await page.locator('.blk').nth(1).boundingBox(), bench = await page.locator('.blk').nth(0).boundingBox();
    await page.mouse.move(squat.x + 120, squat.y + squat.height / 2);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(squat.x + 120, squat.y + squat.height / 2 - k * (squat.y - bench.y) / 10 - 4);
    await page.mouse.up();
    expect(await order(page)).toEqual(['Back squat', 'Bench press']);
    await expect(page.locator('.sheet'), 'letting go is not a tap').toHaveCount(0);
  });

  test('on touch, hold then drag; a quick swipe does not move anything', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Edit');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const squat = await page.locator('.blk').nth(1).boundingBox(), bench = await page.locator('.blk').nth(0).boundingBox();
    const x = squat.x + 120, y0 = squat.y + squat.height / 2, y1 = bench.y + 6;

    await touch('touchStart', x, y0);
    for (let k = 1; k <= 6; k++) await touch('touchMove', x, y0 - k * (y0 - y1) / 6);
    await touch('touchEnd');
    expect(await order(page), 'a swipe is a scroll').toEqual(['Bench press', 'Back squat']);

    await touch('touchStart', x, y0);
    await page.waitForTimeout(450);
    for (let k = 1; k <= 8; k++) await touch('touchMove', x, y0 - k * (y0 - y1) / 8);
    await touch('touchEnd');
    expect(await order(page)).toEqual(['Back squat', 'Bench press']);
    await expect(page.locator('.sheet')).toHaveCount(0);

    // From the ⠿ grip there's no hold: it drags straight away.
    const g = await page.locator('.blk .grip').nth(1).boundingBox(), top = await page.locator('.blk').nth(0).boundingBox();
    const gx = g.x + g.width / 2, gy = g.y + g.height / 2;
    await touch('touchStart', gx, gy);
    for (let k = 1; k <= 8; k++) await touch('touchMove', gx, gy - k * (gy - top.y - 6) / 8);
    await touch('touchEnd');
    expect(await order(page)).toEqual(['Bench press', 'Back squat']);
    await expect(page.locator('.sheet')).toHaveCount(0);
  });

  test('the ••• menu holds duplicate and delete, and Add asks what to add', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Edit');
    await tap('Add');
    await expect(page.locator('.sheet .menurow')).toHaveText(['Exercise', 'Superset', 'Checklist']);
    await tap('Cancel');
    await tap('Routine options');
    await tap('Delete');
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    await tap('Undo');
    await expect(page.locator('.hero4')).toContainText('Day A');
  });
});

test('the set you just logged says Edit, and editing it keeps it logged', async ({ page }) => {
  const { tap } = await open(page, { seed: backup });
  await tap('Edit');
  await page.getByRole('button', { name: /^Bench press/ }).click();
  await page.locator('#v-rest').click(); await page.keyboard.press('Control+A'); await page.keyboard.type('0'); await page.keyboard.press('Enter');
  await tap('Done'); await tap('Today');
  await tap('Start');
  await tap('Log set 1'); // no rest, so straight on to set 2
  const logged = page.getByRole('button', { name: /^Set 1, .* Tap to edit/ });
  await expect(logged).toContainText('Edit');
  await expect(page.locator('.toast'), 'no pop-up').toHaveCount(0);
  await logged.click();
  await expect(page.locator('#card')).toContainText('Set 1, fixing');
  await tap('One fewer rep');
  await tap('Save');
  await expect(page.getByRole('button', { name: /^Set 1, 3 × 62.5/ })).toBeVisible();
  await tap('Log set 2');
  await expect(page.getByRole('button', { name: /^Set 1, / })).not.toContainText('Edit');
});

test('Today shows the next routine big, the others small; the summary lists skips on one line', async ({ page }) => {
  const second = JSON.parse(backup);
  second.routines.push({ id: 'rB', name: 'Day B', order: 1, updatedAt: 1, blocks: [{ kind: 'lift', exId: 'x-back-squat', sets: 2, lo: 5, hi: 8, range: true, rest: 0, warm: 0 }] });
  const { tap } = await open(page, { seed: JSON.stringify(second) });
  await expect(page.locator('.hero4')).toContainText('Day B'); // Day A was last, so B is next
  await page.locator('.orow', { hasText: 'Day A' }).click();
  await expect(page.locator('.hero4')).toContainText('Day A');
  await tap('Start');
  await page.locator('button.pips').click();
  await tap('Skip Back squat');
  await tap('Done');
  await tap('Log set 1');
  await tap('Finish'); await tap('Finish workout');
  await expect(page.locator('.skipline')).toContainText('Back squat');
  await expect(page.locator('.xr')).toHaveCount(1);
  await expect(page.locator('.paperscreen')).not.toContainText('first time');
  await expect(page.locator('.paperscreen')).not.toContainText('−100%');
});

test('Edit on the rest screen fixes the set without restarting the rest, and Cancel puts it back', async ({ page }) => {
  const { tap } = await open(page, { seed: backup });
  await tap('Start');
  await tap('Log set 1');
  await expect(page.locator('.ringwrap')).toBeVisible();
  await page.clock.fastForward(30_000);
  await tap('Edit the set you just logged');
  await expect(page.locator('#card')).toContainText('Set 1, fixing');
  await tap('One fewer rep');
  await tap('Cancel');
  await expect(page.locator('.lines')).toContainText('Set 1: 4 × 62.5');
  await expect(page.locator('.ringtxt .big'), 'the rest kept counting').not.toHaveText('3:00');
  await tap('Edit the set you just logged');
  await tap('One fewer rep');
  await tap('Save');
  await expect(page.locator('.lines')).toContainText('Set 1: 3 × 62.5');

  // Changing the next set uses the same big numbers, and typing one comes back to the sheet.
  await tap('Change the next set');
  await expect(page.locator('.sheet .fnums')).toBeVisible();
  await expect(page.locator('.sheet')).not.toContainText('no last time');
  await page.locator('.sheet .fval').first().click();
  await tap('6'); await tap('Done');
  await expect(page.getByRole('dialog', { name: 'Change the next set' })).toBeVisible();
  await tap('Done');
  await expect(page.locator('.lines')).toContainText('set 2, 6 × 62.5');
});

test('a new exercise reads cleanly before it has a weight, and the summary keeps the order things were done', async ({ page }) => {
  const seed = JSON.parse(backup);
  seed.exercises['x-row'] = { id: 'x-row', name: 'Seated row', step: 2.5, notes: '', updatedAt: 1 };
  seed.routines[0].blocks.push({ kind: 'lift', exId: 'x-row', sets: 3, lo: 10, hi: 12, range: true, rest: 0, warm: 0 });
  const { tap } = await open(page, { seed: JSON.stringify(seed) });
  await tap('Start');
  await page.locator('button.pips').click();
  await tap('Do Seated row now');
  await expect(page.locator('.row.pending').first()).toContainText('10 reps');
  await expect(page.locator('#scroll')).not.toContainText('— ×');
  await tap('Set a weight');
  await expect(page.locator('.sheet .chips'), 'no ± chips until there is a number').toBeHidden();
  await tap('4');
  await expect(page.locator('.sheet .chips')).toBeVisible();
  await tap('0'); await tap('Done');
  await tap('Log set 1');
  await page.clock.fastForward(5_000);
  await page.locator('button.pips').click();
  await tap('Do Bench press now');
  await tap('Log set 1');
  await tap('Finish'); await tap('Finish workout');
  await expect(page.locator('.xr').nth(0)).toContainText('Seated row');
  await expect(page.locator('.xr').nth(1)).toContainText('Bench press');
  await tap('Done');
  await page.locator('.hist').first().click();
  await expect(page.locator('.sheet .hrow').nth(0)).toContainText('Seated row10 × 40');
  await expect(page.locator('.sheet .hrow').nth(1)).toContainText('4 × 62.5');
});

test.describe('a routine from pasted JSON', () => {
  test('takes messy AI output, matches exercises you already have, and fills the routine', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('New routine');
    await tap('Paste JSON');
    const messy = 'Here you go:\n```json\n{ “name”: “Push day”, "items": [\n' +
      ' {"checklist": "Warm-up", "items": [{"text": "Easy bike", "timer": 5}, "Band pull-aparts | 2 × 15"]},\n' +
      ' {"exercise": "bench press", "sets": 4, "reps": "4–6", "rest": "3 min", "warmups": 3},\n' +
      ' {"exercise": "Cable fly", "sets": 3, "reps": 12, "rest": 60,},\n' +
      ' {"superset": [{"exercise": "Lateral raise", "sets": 3, "reps": "12-15"}, {"exercise": "Triceps pushdown", "sets": 3, "reps": "10 to 12"}], "rest": "90s"},\n' +
      ']}\n```\nLet me know if you want changes!';
    await page.locator('#paste-json').fill(messy);
    await expect(page.locator('#paste-status')).toContainText('4 items: Warm-up, bench press, Cable fly, Lateral raise + Triceps pushdown');
    await tap('Done');
    await expect(page.locator('.sheet')).toHaveCount(0);
    await expect(page.locator('#r-name')).toHaveValue('Push day');
    const rows = page.locator('.blk');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('Easy bike, Band pull-aparts');
    await expect(rows.nth(1)).toContainText('Bench press'); // your existing exercise, not a new "bench press"
    await expect(rows.nth(1)).toContainText('4 × 4–6, rest 3:00, 3 warm-ups');
    await expect(rows.nth(2)).toContainText('3 × 12, rest 1:00');
    await expect(rows.nth(3)).toContainText('Superset, 3 × 12–15, 3 × 10–12, rest 1:30');
    await expect(page.getByRole('button', { name: 'Paste JSON' }), 'only offered on an empty routine').toHaveCount(0);
    const benches = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('jim.v3')).exercises).filter(x => x.name.toLowerCase() === 'bench press').length);
    expect(benches).toBe(1);
    await rows.nth(0).click();
    await expect(page.locator('.ckchip')).toHaveText(['5 min', '×1']);
    await expect(page.locator('[data-ci="1"][data-cf="detail"]')).toHaveValue('2 × 15');
  });

  test('says what is wrong and keeps the sheet open', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('New routine');
    await tap('Paste JSON');
    await page.locator('#paste-json').fill('{"name": "x", "items": [{"sets": 3}]}');
    await tap('Done');
    await expect(page.locator('#paste-status .bad')).toHaveText('Item 1 has no exercise name.');
    await page.locator('#paste-json').fill('bench 3x5');
    await expect(page.locator('#paste-status')).toContainText('That isn’t JSON');
    await tap('Cancel');
    await expect(page.locator('.blk')).toHaveCount(0);
  });

  test('Copy example and Paste from clipboard work together', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { tap } = await open(page, { seed: backup });
    await tap('New routine');
    await tap('Paste JSON');
    await tap('Copy example');
    await tap('Paste from clipboard');
    await expect(page.locator('#paste-status')).toContainText('5 items');
    await tap('Done');
    await expect(page.locator('#r-name')).toHaveValue('Push day');
    await expect(page.locator('.blk')).toHaveCount(5);
  });
});

test('leaving a new routine without adding anything keeps nothing', async ({ page }) => {
  const junk = JSON.parse(backup);
  junk.routines.push({ id: 'rJunk', name: 'Untitled routine', order: 5, updatedAt: 1, blocks: [] }); // left by older versions
  const { tap } = await open(page, { seed: JSON.stringify(junk) });
  await expect(page.locator('.paperscreen')).not.toContainText('Untitled routine');
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('jim.v3')).routines.map(r => r.name));

  await tap('New routine');
  await tap('Today');
  await expect(page.locator('.hero4')).toContainText('Day A');
  await expect(page.locator('.orow')).toHaveCount(0);
  await tap('New routine');
  await page.goBack(); // Android back
  await expect(page.locator('.orow')).toHaveCount(0);
  expect(await stored()).toEqual(['Day A']);

  // A name is enough to keep it.
  await tap('New routine');
  await page.keyboard.type('Legs');
  await tap('Done');
  await expect(page.locator('.hero4')).toContainText('Legs');
  expect(await stored()).toEqual(['Day A', 'Legs']);
});

test('a long name on a small phone still leaves Skip rest on screen; a 3-part superset says what is left', async ({ page }) => {
  const seed = JSON.parse(backup);
  Object.assign(seed.exercises, {
    'x-rdl': { id: 'x-rdl', name: 'Romanian deadlift with a 2 second pause', step: 2.5, notes: '', updatedAt: 1 },
    'x-a': { id: 'x-a', name: 'Leg curl', step: 2.5, notes: '', updatedAt: 1 },
    'x-b': { id: 'x-b', name: 'Lateral raise', step: 1, notes: '', updatedAt: 1 },
    'x-c': { id: 'x-c', name: 'Curls', step: 1, notes: '', updatedAt: 1 },
  });
  seed.routines = [{ id: 'rL', name: 'Long', order: 0, updatedAt: 1, blocks: [
    { kind: 'lift', exId: 'x-rdl', sets: 2, lo: 6, hi: 8, range: true, rest: 120, warm: 0 },
    { kind: 'ss', rest: 60, parts: ['x-a', 'x-b', 'x-c'].map(exId => ({ exId, sets: 2, lo: 10, hi: 12, range: true, warm: 0 })) },
  ] }];
  const { tap } = await open(page, { seed: JSON.stringify(seed) });
  await tap('Start');
  await tap('Set a weight'); await tap('6'); await tap('0'); await tap('Done');
  await tap('Log set 1');
  const skip = await page.getByRole('button', { name: 'Skip rest' }).boundingBox();
  expect(skip.y + skip.height).toBeLessThanOrEqual(page.viewportSize().height);
  await tap('Skip rest');

  // Change the weight for set 2, so the summary writes the sets in runs.
  await tap('Less weight'); await tap('Less weight');
  await tap('Log set 2');
  await tap('Skip rest');
  await expect(page.locator('#scroll')).toContainText('Then Lateral raise and Curls, then 1:00 rest');
  await tap('Finish'); await tap('Finish workout');
  await expect(page.locator('.xr').first()).toContainText('6 @ 60 · 6 @ 55 kg');
});

test.describe('warm-ups', () => {
  const withRoutine = (blocks, extraEx = {}) => { const s = JSON.parse(backup); Object.assign(s.exercises, extraEx); s.routines = [{ id: 'rW', name: 'W', order: 0, updatedAt: 1, blocks }]; return JSON.stringify(s); };
  const rows = page => page.locator('#scroll .row').allInnerTexts();

  test('a barbell lift starts at the empty bar and climbs to a last warm-up set by the rep range', async ({ page }) => {
    // Bench press history: 4 × 6 at 60 kg, so today is 62.5 kg for 4–6. Bench is guessed as a barbell.
    const { tap } = await open(page, { seed: withRoutine([{ kind: 'lift', exId: 'x-bench-press', sets: 4, lo: 4, hi: 6, range: true, rest: 180, warm: 4 }]) });
    await tap('Start');
    await expect(page.locator('#card')).toContainText('Warm-up 1');
    await expect(page.locator('#card .fval').nth(1)).toHaveText('20');
    await expect(page.locator('#card')).toContainText('empty bar');
    const r = (await rows(page)).map(t => t.replace(/\s+/g, ' '));
    // a table now: last time's columns (no warm-ups then) and tonight's
    expect(r.slice(0, 3)).toEqual(['Warm-up 2 6 × 30', 'Warm-up 3 3 × 42.5', 'Warm-up 4 2 × 52.5']);
    // While warming up, the card says what the working sets will be.
    await expect(page.locator('#card .card-h')).toContainText('then 4, 4, 4, 4 @ 62.5 kg');
  });

  test('light lifts get fewer warm-ups, never one at the working weight', async ({ page }) => {
    const { tap } = await open(page, { seed: withRoutine([{ kind: 'lift', exId: 'x-curl', sets: 3, lo: 10, hi: 12, range: true, rest: 60, warm: 2 }], { 'x-curl': { id: 'x-curl', name: 'Curl', step: 2.5, notes: '', updatedAt: 1 } }) });
    await tap('Start');
    await expect(page.locator('#card')).toContainText('set working weight');
    await tap('Set a weight'); await tap('5'); await tap('Done');
    await expect(page.locator('#card .fval').nth(1)).toHaveText('2.5');
    await expect(page.locator('#scroll .row.warm')).toHaveCount(0); // the second warm-up would have been 5 kg, so it's gone
    await expect(page.locator('#scroll')).toContainText('Set 1');
  });

  test('Manual warm-ups ask for their own weight; there are none inside a superset', async ({ page }) => {
    const { tap } = await open(page, { seed: withRoutine([
      { kind: 'lift', exId: 'x-back-squat', sets: 1, lo: 5, hi: 8, range: true, rest: 0, warm: 2, warmMode: 'manual' },
      { kind: 'ss', rest: 60, parts: [{ exId: 'x-bench-press', sets: 2, lo: 4, hi: 6, range: true, warm: 3 }, { exId: 'x-back-squat', sets: 2, lo: 5, hi: 8, range: true, warm: 2 }] },
    ]) });
    await tap('Start');
    await expect(page.locator('#card')).toContainText('Warm-up 1');
    await expect(page.locator('#card')).toContainText('set a weight');
    await tap('Set a weight');
    await expect(page.locator('.sheet')).toContainText('Weight, warm-up 1');
    await tap('4'); await tap('0'); await tap('Done');
    await tap('Log warm-up 1'); await tap('Remove'); await tap('Log set 1');
    await expect(page.locator('.sshead')).toContainText('Round 1 of 2');
  });

  test('equipment is optional, guessed for obvious names, and Barbell adds the bar weight', async ({ page }) => {
    const { tap } = await open(page, { seed: withRoutine([{ kind: 'lift', exId: 'x-bench-press', sets: 4, lo: 4, hi: 6, range: true, rest: 180, warm: 4 }]) });
    await tap('Edit');
    await page.getByRole('button', { name: /^Bench press/ }).click();
    await expect(page.locator('.morebtn[data-a="slotMore"]')).toContainText('Barbell, 20 kg bar · 4 warm-ups · goes up by 2.5 kg');
    await page.locator('.morebtn[data-a="slotMore"]').click();
    await expect(page.getByRole('button', { name: 'Barbell' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#v-bar')).toHaveValue('20 kg');
    await tap('Barbell'); // tap again to clear it
    await expect(page.locator('#v-bar')).toHaveCount(0);
    await tap('Manual');
    await tap('Done');
    await expect(page.locator('.blk').first()).toContainText('4 warm-ups');
  });
});

test.describe('plans', () => {
  const seedWith = extra => { const s = JSON.parse(backup); s.routines.push(...extra); return JSON.stringify(s); };
  const dayB = { id: 'rB', name: 'Day B', order: 1, updatedAt: 1, blocks: [{ kind: 'lift', exId: 'x-back-squat', sets: 2, lo: 5, hi: 8, range: true, rest: 0, warm: 0 }] };
  const mob = { id: 'rM', name: 'Mobility', order: 2, updatedAt: 1, blocks: [{ kind: 'check', name: 'Stretch', items: [{ text: 'Hips', detail: '', ticks: 1, timer: 0 }] }] };

  test('a plan gathers routines, and the plan you use runs Today', async ({ page }) => {
    const { tap } = await open(page, { seed: seedWith([dayB, mob]) });
    await tap('New plan');
    await expect(page.locator('#p-name')).toBeFocused();
    await page.keyboard.type('A/B');
    await expect(page.locator('.planstate'), 'your first plan is the one you use').toContainText('You’re using this plan');
    await tap('Add'); await tap('Day A', false);
    await tap('Add'); await tap('Day B', false);
    await expect(page.locator('.blk b')).toHaveText(['Day A', 'Day B']);
    await tap('Done');
    // Day A was done last, so Day B is next within the plan; Mobility sits outside it.
    await expect(page.locator('.eyebrow2')).toHaveText('Next up · A/B');
    await expect(page.locator('.hero4')).toContainText('Day B');
    await expect(page.locator('.sechead').first()).toContainText('In this plan');
    await expect(page.locator('.others').first()).toContainText('Day A');
    await expect(page.locator('.paperscreen')).toContainText('Not in a plan');
    await expect(page.locator('.others').last()).toContainText('Mobility');

    // A new routine from Today joins the plan in use.
    await tap('New routine'); await page.keyboard.type('Day C'); await tap('Done');
    await expect(page.locator('.hero4')).toContainText('Day C'); // a new routine is the one picked
    await tap('Edit plan');
    await expect(page.locator('.blk b')).toHaveText(['Day A', 'Day B', 'Day C']);
    await tap('Done');

    // From a routine's ••• menu it can leave the plan.
    await tap('Edit plan'); await tap('Day C', false);
    await tap('Routine options'); await tap('Plan', false); await tap('Not in a plan');
    await tap('Done');
    await expect(page.locator('#p-name')).toHaveValue('A/B'); // back to the plan it was opened from
    await expect(page.locator('.blk b')).toHaveText(['Day A', 'Day B']);

    // Deleting a plan keeps its routines, and can be undone.
    await tap('Plan options'); await tap('Delete plan', false);
    await expect(page.locator('.toast')).toContainText('Its routines are kept');
    await expect(page.locator('.paperscreen')).toContainText('Day A');
    await tap('Undo');
    await expect(page.locator('.eyebrow2')).toHaveText('Next up · A/B');
  });

  test('a whole multi-day plan can be pasted, into a new routine or into a plan', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('New routine'); await tap('Paste JSON');
    await page.locator('#paste-json').fill(JSON.stringify({ plan: 'Push Pull Legs', routines: [
      { name: 'Push', items: [{ exercise: 'Bench press', sets: 4, reps: '4-6', rest: 180, warmups: 3 }] },
      { name: 'Pull', items: [{ exercise: 'Lat pulldown', equipment: 'machine', sets: 3, reps: '8-12' }] },
      { name: 'Legs', items: [{ exercise: 'Back squat', sets: 3, reps: '5-8', warmups: 4 }] },
    ] }));
    await expect(page.locator('#paste-status')).toContainText('Plan “Push Pull Legs”, 3 routines: Push, Pull, Legs');
    await tap('Done');
    await expect(page.locator('#p-name')).toHaveValue('Push Pull Legs');
    await expect(page.locator('.blk b')).toHaveText(['Push', 'Pull', 'Legs']);
    await tap('Done');
    await expect(page.locator('.eyebrow2')).toHaveText('Next up · Push Pull Legs');
    await expect(page.locator('.hero4')).toContainText('Push');
    await expect(page.locator('.paperscreen')).not.toContainText('Untitled routine'); // the blank routine it came from is gone

    // Into a plan: Add → Paste JSON takes one routine or several.
    await tap('Edit plan'); await tap('Add'); await tap('Paste JSON');
    await page.locator('#paste-json').fill('[{"name": "Arms", "items": ["Curl"]}, {"name": "Core", "items": [{"exercise": "Plank", "sets": 3, "reps": 1}]}]');
    await tap('Done');
    await expect(page.locator('.blk b')).toHaveText(['Push', 'Pull', 'Legs', 'Arms', 'Core']);
  });
});

test.describe('progress and bodyweight', () => {
  const at = t => new Date(t).getTime();
  // A week at 81 kg, then a week at 80 kg, weighed at 7 am, up to the day before the test's "today" (Wed 28 Oct).
  const weights = [];
  for (let d = 14; d <= 27; d++) weights.push({ id: 'w' + d, at: at('2026-10-' + d + 'T07:00:00'), kg: d <= 20 ? 81 : 80 });
  const lift = (exId, name, sets) => ({ kind: 'lift', exId, key: exId, name, step: 2.5, lo: 4, hi: 10, rest: 0, sets: sets.map(([reps, kg]) => ({ kind: 'work', reps, kg, done: true, skipped: false, touched: true, type: 0 })) });
  const sess = (id, when, blocks) => ({ id, routineId: 'rA', name: 'Day A', startedAt: at(when) - 3600e3, endedAt: at(when), updatedAt: at(when), blocks });
  const seed = (() => {
    const s = JSON.parse(backup);
    s.exercises['x-pull-up'] = { id: 'x-pull-up', name: 'Pull-up', step: 2.5, equip: 'bodyweight', updatedAt: 1 };
    s.sessions.push(sess('s2', '2026-10-21T18:00:00', [lift('x-pull-up', 'Pull-up', [[8, 0], [8, 0]])]));
    s.sessions.push(sess('s3', '2026-10-27T18:00:00', [lift('x-bench-press', 'Bench press', [[5, 65], [5, 65]]), lift('x-pull-up', 'Pull-up', [[10, 0], [9, 0]])]));
    s.weights = weights; s.settings = Object.assign({}, s.settings, { equipGuessed: true });
    return JSON.stringify(s);
  })();

  test('bodyweight is logged from Today, can be changed or deleted, and Settings picks the average', async ({ page }) => {
    const { tap } = await open(page, { seed });
    const row = page.locator('.wrow');
    await expect(row).toContainText('Bodyweight · 7-day average');
    await expect(row).toContainText('80 kg');
    await expect(row).toContainText('−0.5 kg/week');

    await page.getByRole('button', { name: 'Log today’s weight' }).click();
    await expect(page.locator('.sheet .padval'), 'the last weigh-in shows as a starting point').toContainText('80');
    await expect(page.locator('.sheet').getByRole('button', { name: 'Save' }), 'nothing typed yet').toBeDisabled();
    for (const k of '78.5') await page.locator(`.sheet .keys button[data-k="${k}"]`).click();
    await tap('Save');
    await expect(row).toContainText('79.8 kg'); // six days at 80 and today at 78.5
    await expect(row.getByRole('button', { name: 'Change today’s weight, 78.5 kg' })).toContainText('Logged');

    // Logging again changes today's weigh-in rather than adding another.
    await row.getByRole('button').click();
    await tap('Take off 0.5'); await tap('Save');
    await expect(row.getByRole('button')).toHaveAccessibleName('Change today’s weight, 78 kg');
    await row.getByRole('button').click();
    await tap('Delete this weigh-in');
    await expect(page.locator('.toast')).toContainText('Deleted 78 kg');
    await expect(row.getByRole('button')).toHaveAccessibleName('Log today’s weight');
    await tap('Undo');
    await expect(row.getByRole('button')).toHaveAccessibleName('Change today’s weight, 78 kg');

    // Settings: the weighted average, and a goal.
    await tap('Settings');
    await tap('Weighted');
    await expect(page.locator('.note2').first()).toContainText('the most recent the most');
    await tap('Goal weight', false);
    for (const k of '75') await page.locator(`.sheet .keys button[data-k="${k}"]`).click();
    await tap('Save');
    await expect(page.locator('.srow', { hasText: 'Goal weight' })).toContainText('75 kg');
    await tap('Today', false);
    await expect(row).toContainText('Bodyweight · weighted average');

    // The bodyweight page: the trend, the goal and every weigh-in.
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    await page.locator('.pcard', { hasText: 'Bodyweight' }).click();
    await expect(page.locator('.ptitle')).toHaveText('Bodyweight');
    await expect(page.locator('.goalbox')).toContainText('to your goal of 75 kg');
    await expect(page.locator('.chart')).toHaveCount(1);
    await expect(page.locator('.entry').first()).toContainText('78 kg');
    await page.goBack();
    await expect(page.locator('.h1')).toHaveText('Progress');
  });

  test('Progress shows the week and lifts by est. 1RM, and each page goes back where it came from', async ({ page }) => {
    const { tap } = await open(page, { seed });
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    const week = page.locator('.pcard', { hasText: 'This week' });
    await expect(week).toContainText('1 workout');
    await expect(week.locator('.chart'), 'workouts a week sit in the card').toHaveCount(1);
    // Bench: 5 × 65 kg is an est. 1RM of 75.8 kg. Pull-ups with no weight added go by reps, since their est. 1RM
    // counts your bodyweight and would fall on a cut; on its page it's there: 10 reps at 80 kg is 106.7 kg.
    await expect(page.locator('.lrow', { hasText: 'Bench press' })).toContainText('75.8 kg');
    await expect(page.locator('.lrow', { hasText: 'Pull-up' })).toContainText('10 reps');
    await expect(page.locator('.lrow', { hasText: 'Pull-up' })).toContainText('most reps');
    await expect(page.locator('.paperscreen'), 'no volume in kg').not.toContainText('kg lifted');
    await page.locator('.lrow', { hasText: 'Pull-up' }).click();
    await expect(page.locator('.chips2 button')).toHaveText(['Most reps', 'Est. 1RM', 'Volume']);
    await tap('Est. 1RM');
    await expect(page.locator('.hero-num')).toContainText('106.7');
    await expect(page.locator('.hero-cap')).toContainText('drops as you lose weight');
    await tap('Most reps');
    await page.goBack();

    await page.locator('.lrow', { hasText: 'Bench press' }).click();
    await expect(page.locator('.ptitle')).toHaveText('Bench press');
    await expect(page.locator('.hero-num')).toContainText('75.8');
    await expect(page.locator('.chips2 button')).toHaveText(['Est. 1RM', 'Top weight', 'Volume']);
    await tap('Top weight');
    await expect(page.locator('.hero-num b')).toHaveText('65');
    await page.goBack();
    await expect(page.locator('.h1')).toHaveText('Progress');
    await page.goBack();
    await expect(page.locator('.h1'), 'back from Progress is Today').toHaveText('Today');
  });

  test('a set in a finished workout can be fixed, and Progress follows', async ({ page }) => {
    const { tap } = await open(page, { seed });
    await page.locator('[data-a="openSession"]').first().click();
    await page.getByRole('button', { name: 'Fix Bench press, 5 × 65 kg' }).first().click();
    await page.locator('.sheet .keys button[data-k="7"]').click();
    await page.locator('.sheet .keys button[data-k="0"]').click();
    await tap('Reps');
    await page.locator('.sheet .keys button[data-k="6"]').click();
    await tap('Done');
    await expect(page.locator('.sheet .hsets').first()).toContainText('6 × 70');
    await tap('Done');
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    await expect(page.locator('.lrow', { hasText: 'Bench press' }), '6 × 70 kg is an est. 1RM of 84 kg').toContainText('84 kg');
    await page.reload();
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    await expect(page.locator('.lrow', { hasText: 'Bench press' }), 'the fix is saved').toContainText('84 kg');
  });

  test('an exercise opens its Progress page from a workout and from the editor, and back returns there', async ({ page }) => {
    const { tap } = await open(page, { seed });
    await tap('Edit');
    await page.getByRole('button', { name: /^Bench press/ }).click();
    await page.locator('.sheet').getByRole('button', { name: /^Progress/ }).click();
    await expect(page.locator('.ptitle')).toHaveText('Bench press');
    await expect(page.locator('.ptop')).toContainText('Routine');
    await page.goBack();
    await expect(page.locator('#e-name'), 'back in the exercise editor').toHaveValue('Bench press');
    await tap('Done'); await tap('Done');

    await tap('Start');
    await page.locator('[data-a="openEx"]').first().click();
    await expect(page.locator('.sheet')).toContainText('Notes');
    await page.locator('.sheet').getByRole('button', { name: /^Progress/ }).click();
    await expect(page.locator('.ptitle')).toHaveText('Bench press');
    await expect(page.locator('.ptop')).toContainText('Workout');
    await page.goBack();
    await expect(page.locator('.sheet'), 'the exercise sheet is open again').toContainText('Notes');
    await tap('Done');
    await expect(page.locator('#card'), 'and the workout carries on').toBeVisible();
  });

  test('waist is optional: on in Settings, logged on the Bodyweight page', async ({ page }) => {
    const { tap } = await open(page, { seed });
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    await page.locator('.pcard', { hasText: 'Bodyweight' }).click();
    await expect(page.locator('.secrow', { hasText: 'Waist' }), 'off until you turn it on').toHaveCount(0);
    await page.goBack(); await page.goBack();
    await tap('Settings');
    await page.locator('.srow', { hasText: 'Track waist' }).getByRole('button', { name: 'On' }).click();
    await tap('Today', false);
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    await page.locator('.pcard', { hasText: 'Bodyweight' }).click();
    await tap('Log waist');
    for (const k of '95.5') await page.locator(`.sheet .keys button[data-k="${k}"]`).click();
    await tap('Save');
    await expect(page.locator('.hero-num.sm')).toContainText('95.5');
    await page.goBack();
    await expect(page.locator('.pcard', { hasText: 'Bodyweight' })).toContainText('Waist 95.5 cm');
  });
});

test.describe('found in the UX pass', () => {
  test('the set type is picked from a short list, so a stray tap changes nothing', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Start');
    await page.getByRole('button', { name: /^Set 1\. Tap to change the set type/ }).click();
    await expect(page.locator('.sheet .menurow')).toHaveText(['Working set', 'Drop set', 'To failure']);
    await tap('Drop set');
    await expect(page.locator('#card .cardlab')).toHaveText('Set 1 · Drop set');
  });

  test('the summary compares the sets you did with the same sets last time, not skipped ones', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Start');
    await tap('Less weight'); // 60 kg, as last time
    await tap('Log set 1'); // 4 reps against last time's 6
    await tap('Finish'); await tap('Finish workout');
    await expect(page.locator('.xr', { hasText: 'Bench press' }).locator('.cmp')).toHaveText('−2 reps');
  });

  test('notes can be written in the routine editor and show in the workout', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Edit');
    await page.getByRole('button', { name: /^Bench press/ }).click();
    await page.locator('#notes').fill('Pause the first rep');
    await tap('Done'); await tap('Done');
    await tap('Start');
    await expect(page.locator('.notebtn')).toContainText('Pause the first rep');
  });

  test('the checklist says what comes next, sets and all', async ({ page }) => {
    const seed = JSON.parse(backup);
    seed.routines[0].blocks.unshift({ kind: 'check', name: 'Warm-up', items: [{ text: 'Bike', ticks: 1 }] });
    const { tap } = await open(page, { seed: JSON.stringify(seed) });
    await tap('Start');
    await expect(page.locator('.then')).toHaveText('Then Bench press: 4, 4, 4, 4 @ 62.5 kg');
  });
});

test.describe('at the gym', () => {
  // Bench as a heavy top set then back-offs: the same exercise twice, at different rep ranges.
  const topAndBackoffs = (() => {
    const s = JSON.parse(backup);
    s.exercises['x-bench-press'].equip = 'barbell';
    s.routines[0].blocks = [{ kind: 'lift', exId: 'x-bench-press', sets: 1, lo: 4, hi: 6, range: true, rest: 0, warm: 3 }, { kind: 'lift', exId: 'x-bench-press', sets: 3, lo: 8, hi: 10, range: true, rest: 0, warm: 3 }, { kind: 'lift', exId: 'x-back-squat', sets: 3, lo: 5, hi: 8, range: true, rest: 0, warm: 0 }];
    return JSON.stringify(s);
  })();

  test('back-off sets of a lift you have just done get no warm-ups, and start from your est. 1RM', async ({ page }) => {
    const { tap } = await open(page, { seed: topAndBackoffs });
    await tap('Start');
    for (let i = 1; i <= 3; i++) await tap('Log warm-up ' + i);
    await tap('Log top set'); // 4 × 62.5 kg
    await expect(page.locator('#card .cardlab')).toHaveText('Back-off 1'); // straight to the back-offs, no warm-up
    // 6 × 60 kg last time is an est. 1RM of 72 kg; the top of 8–10 at that is 54 kg, so 52.5 kg.
    await expect(page.getByRole('button', { name: 'Weight: 52.5, tap to type' })).toBeVisible();
  });

  test('a set logged too early can be put back as not done', async ({ page }) => {
    const { tap } = await open(page, { seed: topAndBackoffs });
    await tap('Start');
    for (let i = 1; i <= 3; i++) await tap('Log warm-up ' + i);
    await tap('Log top set');
    await tap('Log back-off 1'); // too early
    await page.getByRole('button', { name: /^Back-off 1, 8 × 52\.5\. Tap to edit/ }).click();
    await tap('Not done yet');
    await expect(page.locator('#card .cardlab')).toHaveText('Back-off 1');
    await expect(page.getByRole('button', { name: 'Log back-off 1' })).toBeVisible();
    await expect(page.locator('#card .fval').nth(1)).toHaveText('52.5');
  });

  test('a set added by mistake is removed, not counted as skipped', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Start');
    await tap('Add a set');
    for (let i = 1; i <= 4; i++) { await tap('Log set ' + i); await tap('Skip rest'); }
    await expect(page.locator('.actions .skip')).toHaveText('Remove');
    await tap('Remove');
    await expect(page.locator('.head')).toContainText('Back squat');
    await tap('Finish'); await tap('Finish workout');
    await expect(page.locator('.stats')).toContainText('4 sets');
    await expect(page.locator('.stats')).toContainText('3 skipped'); // the squats, not the extra bench set
  });

  test('an exercise can be swapped for today, and one added, without touching the routine', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Start');
    await page.locator('[data-a="openEx"]').first().click();
    await tap('Swap for today');
    await page.keyboard.type('Dumbbell press');
    await page.locator('.sheet [data-a="pickEx"]').last().click();
    await expect(page.locator('.head')).toContainText('Dumbbell press');
    await expect(page.locator('.toast')).toContainText('today only');
    await page.locator('[data-a="plan"]').click();
    await tap('Add an exercise');
    await page.keyboard.type('Face pull');
    await page.locator('.sheet [data-a="pickEx"]').last().click();
    await page.locator('[data-a="plan"]').click();
    await expect(page.locator('.plr .plm-t b')).toHaveText(['Dumbbell press', 'Back squat', 'Face pull']);
    await tap('Done');
    await tap('Finish'); await tap('Discard workout'); await tap('Tap again to discard');
    await tap('Edit');
    await expect(page.locator('.blk').first()).toContainText('Bench press'); // the routine is as it was
  });

  test('a workout you forgot to finish ends at your last set', async ({ page }) => {
    const { tap } = await open(page, { seed: backup });
    await tap('Start');
    await tap('Log set 1');
    await page.clock.fastForward('08:00:00');
    await page.reload();
    await page.getByRole('button', { name: 'Back to Today' }).click();
    await expect(page.locator('.wcard')).toContainText('Last set 8 h ago');
    await tap('Resume');
    await tap('Finish'); await tap('Finish workout');
    await expect(page.locator('.stats')).toContainText('1 min');
  });

  test('a timed hold runs one round at a time', async ({ page }) => {
    const seed = JSON.parse(backup);
    seed.routines[0].blocks.unshift({ kind: 'check', name: 'Handstand practice', items: [{ text: 'Wall hold', timer: 0.5, ticks: 3 }] });
    const { tap } = await open(page, { seed: JSON.stringify(seed) });
    await tap('Start');
    await tap('Start 0:30 · 1 of 3');
    await page.clock.fastForward('00:31');
    await expect(page.getByRole('button', { name: 'Start 0:30 · 2 of 3' })).toBeVisible();
  });
});

test.describe('the Android app', () => {
  // Capacitor's plugins, faked: every call is recorded.
  const fakeNative = page => page.addInitScript(() => {
    window.__calls = [];
    const reply = { checkPermissions: { display: 'granted' }, requestPermissions: { display: 'granted' }, checkExactNotificationSetting: { exact_alarm: 'denied' }, readdir: { files: [] }, writeFile: { uri: 'file:///cache/x.json' } };
    const plugin = name => new Proxy({}, { get: (_, m) => m === 'then' ? undefined : arg => { window.__calls.push([name, m, arg === undefined ? null : JSON.parse(JSON.stringify(arg))]); return Promise.resolve(reply[m] || {}); } });
    window.Capacitor = { isNativePlatform: () => true, registerPlugin: plugin };
  });
  const calls = (page, name, m) => page.evaluate(([n, k]) => window.__calls.filter(c => c[0] === n && c[1] === k).map(c => c[2]), [name, m]);

  test('backs up to Documents/Jim after a workout, alerts a locked phone at the end of a rest, and keeps the screen on', async ({ page }) => {
    await fakeNative(page);
    const { tap } = await open(page, { seed: backup });
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => !!r)), 'no service worker in the app').toBe(false);
    await tap('Start');
    expect((await calls(page, 'KeepAwake', 'keepAwake')).length).toBeGreaterThan(0);
    await tap('Log set 1'); // a 3-minute rest starts
    // Jim is put away: the end of the rest is scheduled as a notification; coming back cancels it.
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await expect.poll(async () => (await calls(page, 'LocalNotifications', 'schedule')).length).toBe(1);
    const [sched] = await calls(page, 'LocalNotifications', 'schedule');
    expect(sched.notifications[0].title).toBe('Rest is up');
    expect(sched.notifications[0].body).toBe('Next: Bench press, set 2: 4 × 62.5 kg');
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await tap('Skip rest');
    // Opening the app backed up once already (a backup a day); finishing a workout backs up again.
    const before = (await calls(page, 'Filesystem', 'writeFile')).length;
    expect(before).toBe(1);
    await tap('Finish'); await tap('Finish workout');
    await expect.poll(async () => (await calls(page, 'Filesystem', 'writeFile')).length).toBe(2);
    const w = (await calls(page, 'Filesystem', 'writeFile'))[1];
    expect(w.directory).toBe('DOCUMENTS');
    expect(w.path).toBe('Jim/jim-backup-2026-10-28.json');
    expect(JSON.parse(w.data).sessions).toHaveLength(2);
    await expect(page.locator('.nudge'), 'no nagging to back up in the app').toHaveCount(0);
    await tap('Done');
    await tap('Backup');
    await expect(page.locator('.sheet')).toContainText('Jim saves a backup to Documents/Jim after every workout');
    await tap('Close');
    await tap('Settings');
    await expect(page.locator('.version')).toHaveText('Jim 0.1.0 · Android app');
    await expect(page.locator('.srow', { hasText: 'Alerts when the phone’s locked' })).toContainText('Can be late');
  });
});

test('the version in app.js matches package.json, which the Android build and release tags use', () => {
  const v = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  expect(readFileSync(new URL('../app.js', import.meta.url), 'utf8')).toContain(`const APP_VERSION = '${v}';`);
});

test('pasted JSON can have timed holds with rounds, and the same lift twice for a top set and back-offs', async ({ page }) => {
  const { tap } = await open(page, { seed: backup });
  await tap('New routine');
  await page.keyboard.type('Day 1');
  await tap('Paste JSON');
  await page.locator('.pastebox').fill(JSON.stringify({ name: 'Day 1', items: [
    { checklist: 'Handstand', items: [{ text: 'Wall hold', timer: '30s', rounds: 3 }, { text: 'Bike', timer: 5 }, { text: 'Hollow hold', seconds: 45, rounds: 2 }] },
    { exercise: 'Bench press', sets: 1, reps: '4-6', warmups: 4 }, { exercise: 'Bench press', sets: 3, reps: '8-10' },
  ] }));
  await tap('Done');
  const rows = page.locator('.blk');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText('1 × 4–6');
  await expect(rows.nth(2)).toContainText('3 × 8–10');
  await rows.nth(0).click();
  await expect(page.locator('.ckchip')).toHaveText(['0:30 × 3', '5 min', '0:45 × 2']);
});

test.describe('from a week at the gym (0.0.2)', () => {
  const at = t => new Date(t).getTime();
  const withRoutine = (blocks, f) => { const s = JSON.parse(backup); s.routines = [{ id: 'rW', name: 'W', order: 0, updatedAt: 1, blocks }]; if (f) f(s); return JSON.stringify(s); };
  const warmUp = { kind: 'check', name: 'Warm-up', items: [{ text: 'Bike', detail: '', ticks: 1, timer: 0 }, { text: 'Band pull-aparts', detail: '', ticks: 2, timer: 0 }] };
  const bench = { kind: 'lift', exId: 'x-bench-press', sets: 3, lo: 4, hi: 6, range: true, rest: 0, warm: 2 };
  const squat = { kind: 'lift', exId: 'x-back-squat', sets: 3, lo: 5, hi: 8, range: true, rest: 0, warm: 0 };

  test('the app keeps clear of the status bar', async ({ page }) => {
    await open(page, { seed: backup });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 30, bottom: 0, left: 0, right: 0 } });
    await page.reload();
    await expect(page.locator('.app')).toHaveCSS('padding-top', '30px');
    expect((await page.locator('.h1').first().boundingBox()).y).toBeGreaterThanOrEqual(30);
  });

  test('a menu drags down to close; a short pull springs back, and a pull that starts on a button doesn’t press it', async ({ page }) => {
    const { tap } = await open(page, { seed: withRoutine([bench, squat, { ...squat, exId: 'x-bench-press' }]) });
    await tap('Start');
    const drag = async (from, dy) => { const b = await from.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + dy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(450); };
    await page.locator('button.pips').click();
    await drag(page.locator('.sheet h2'), 30);
    await expect(page.locator('.sheet')).toHaveCount(1);
    await drag(page.locator('.sheet .grab'), 300);
    await expect(page.locator('.sheet')).toHaveCount(0);
    await page.locator('button.pips').click();
    await drag(page.getByRole('button', { name: 'Do Back squat now' }), 300);
    await expect(page.locator('.sheet')).toHaveCount(0);
    await expect(page.locator('h1').first(), 'still on the bench').toContainText('Bench press');
    // a full-screen editor doesn't move
    await tap('Bench press', false);
    await drag(page.locator('.sheet .topbar b'), 300);
    await expect(page.locator('.sheet.form')).toHaveCount(1);
  });

  test('warm-ups can be added and taken out during a workout', async ({ page }) => {
    const { tap } = await open(page, { seed: withRoutine([bench]) });
    await tap('Start');
    const warms = () => page.locator('#scroll .row.warm, #scroll .card.warmcard').count();
    await expect.poll(warms).toBe(2);
    await tap('Add a warm-up');
    await expect.poll(warms).toBe(3);
    await expect(page.locator('.actions .skip'), 'a warm-up is removed, not skipped').toHaveText('Remove');
    await tap('Remove');
    await expect(page.locator('.toast')).toContainText('Warm-up removed.');
    await expect.poll(warms).toBe(2);
    await tap('Undo');
    await expect.poll(warms).toBe(3);
    for (let i = 1; i <= 3; i++) await tap('Log warm-up ' + i);
    await tap('Log set 1');
    await expect(page.getByRole('button', { name: 'Add a warm-up' }), 'not once the working sets have started').toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add a set' })).toHaveCount(1);
  });

  test('a checklist’s Done names it, can be undone, and a finished one reopens from the list', async ({ page }) => {
    const { tap } = await open(page, { seed: withRoutine([warmUp, bench]) });
    await tap('Start');
    await page.getByRole('button', { name: 'Bike' }).click();
    await expect(page.locator('.actions .primary')).toHaveText('Warm-up done');
    await tap('Warm-up done');
    await expect(page.locator('h1').first()).toContainText('Bench press');
    await expect(page.locator('.toast')).toContainText('Warm-up done.');
    await tap('Undo');
    await expect(page.locator('h1').first()).toHaveText('Warm-up');
    await expect(page.getByRole('button', { name: 'Bike' }), 'ticks as they were').toHaveAttribute('aria-pressed', 'true');
    await tap('Warm-up done');
    await tap('Log warm-up 1');
    await page.locator('button.pips').click();
    await tap('Reopen Warm-up');
    await expect(page.locator('h1').first()).toHaveText('Warm-up');
    await tap('Warm-up done');
    await expect(page.locator('#card'), 'back where you were').toContainText('Warm-up 2');
  });

  test('the workout list opens any exercise for its history and notes', async ({ page }) => {
    const { tap } = await open(page, { seed: withRoutine([bench, squat, { ...squat, exId: 'x-bench-press', sets: 2 }]) });
    await tap('Start');
    await page.locator('button.pips').click();
    await page.getByRole('button', { name: /^Back squat, 3 sets/ }).click();
    await expect(page.locator('.sheet')).toHaveAttribute('aria-label', 'Back squat');
    await expect(page.locator('.sheet .hrow')).toContainText(['6, 6, 6 @ 80 kg']);
    await expect(page.locator('.sheet')).toContainText('Band on.');
    await tap('Done');
    await expect(page.locator('.sheet')).toHaveAttribute('aria-label', 'This workout');
    // Reorder by dragging a row's grip: squat goes to the end.
    const grip = page.locator('.plr', { hasText: 'Back squat' }).locator('.grip');
    const box = await grip.boundingBox(), last = await page.locator('.plr').last().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
    await page.mouse.move(box.x + box.width / 2, last.y + last.height - 4, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator('.sheet'), 'still on the list').toHaveAttribute('aria-label', 'This workout');
    await expect(page.locator('.plr .plm-t b').last()).toContainText('Back squat');
    await expect(page.locator('.plr.cur'), 'what you were doing stays put').toContainText('Bench press');
  });

  test('a routine copies out as JSON, and Replace from JSON swaps its items but keeps it', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { tap } = await open(page, { seed: withRoutine([warmUp, bench, squat]) });
    await tap('Edit');
    await page.getByRole('button', { name: 'Routine options' }).click();
    await tap('Copy as JSON');
    await expect(page.locator('.toast')).toContainText('Copied as JSON');
    const o = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
    expect(o.name).toBe('W');
    expect(o.items[0]).toEqual({ checklist: 'Warm-up', items: [{ text: 'Bike' }, { text: 'Band pull-aparts', rounds: 2 }] });
    expect(o.items[1]).toMatchObject({ exercise: 'Bench press', sets: 3, reps: '4-6', rest: 0, warmups: 2 });

    // changed in a chat: no warm-up, squat for 5 sets, a new curl
    o.name = 'Upper'; o.items = [o.items[1], { ...o.items[2], sets: 5 }, { exercise: 'Curl', sets: 3, reps: '10-12', rest: 60 }];
    await page.getByRole('button', { name: 'Routine options' }).click();
    await tap('Replace from JSON');
    await expect(page.locator('.sheet')).toContainText('Everything in W is swapped for what you paste');
    await page.locator('.pastebox').fill(JSON.stringify({ plan: 'P', routines: [o, o] }));
    await expect(page.locator('#paste-status')).toContainText('Paste just the one routine');
    await page.locator('.pastebox').fill(JSON.stringify(o));
    await tap('Done');
    await expect(page.locator('.blk')).toHaveCount(3);
    await expect(page.locator('.blk').nth(1)).toContainText('5 × 5–8');
    await expect(page.locator('#r-name, .rname input, input').first()).toHaveValue('Upper');
    const r = await page.evaluate(() => JSON.parse(localStorage.getItem('jim.v3')).routines);
    expect(r.map(x => x.id), 'the same routine, so its history stays').toEqual(['rW']);
    await tap('Undo');
    await expect(page.locator('.blk')).toHaveCount(3);
    await expect(page.locator('.blk').first()).toContainText('Warm-up');
  });

  test('Volume, a measure that sticks per lift, and the lifts in the order you choose', async ({ page }) => {
    const lift = (exId, name, sets) => ({ kind: 'lift', exId, key: exId, name, step: 2.5, lo: 4, hi: 10, rest: 0, sets: sets.map(([reps, kg]) => ({ kind: 'work', reps, kg, done: true, skipped: false, touched: true, type: 0 })) });
    const sess = (id, when, blocks) => ({ id, routineId: 'rA', name: 'Day A', startedAt: at(when) - 3600e3, endedAt: at(when), updatedAt: at(when), blocks });
    const seed = withRoutine([bench, squat], s => {
      Object.assign(s.exercises, { 'x-curl': { id: 'x-curl', name: 'Curl', step: 1, updatedAt: 1 }, 'x-deadlift': { id: 'x-deadlift', name: 'Deadlift', step: 2.5, updatedAt: 1 }, 'x-row': { id: 'x-row', name: 'Row', step: 2.5, updatedAt: 1 } });
      const b = kg => lift('x-bench-press', 'Bench press', [[5, kg], [5, kg]]);
      s.sessions = [
        sess('a1', '2026-07-01T18:00:00', [lift('x-deadlift', 'Deadlift', [[5, 100]])]), sess('a2', '2026-07-08T18:00:00', [lift('x-deadlift', 'Deadlift', [[5, 100]])]), sess('a3', '2026-07-15T18:00:00', [lift('x-deadlift', 'Deadlift', [[5, 100]])]),
        sess('b1', '2026-10-13T18:00:00', [b(60)]), sess('b2', '2026-10-14T18:00:00', [lift('x-back-squat', 'Back squat', [[5, 80]])]), sess('b3', '2026-10-15T18:00:00', [b(60)]),
        sess('b4', '2026-10-20T18:00:00', [b(62.5)]), sess('b5', '2026-10-21T18:00:00', [lift('x-back-squat', 'Back squat', [[5, 80]])]),
        sess('b6', '2026-10-26T18:00:00', [lift('x-row', 'Row', [[8, 50]])]), sess('b7', '2026-10-27T18:00:00', [b(65), lift('x-curl', 'Curl', [[10, 12]])]),
      ];
    });
    const { tap } = await open(page, { seed });
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    const names = () => page.locator('.lrow .ln b').allInnerTexts();
    await expect.poll(names, 'most done lately first; an old favourite you dropped goes last').toEqual(['Bench press', 'Back squat', 'Curl', 'Row']);
    await tap('All 5');
    await expect.poll(names).toEqual(['Bench press', 'Back squat', 'Curl', 'Row', 'Deadlift']);
    await tap('A–Z');
    await expect.poll(names).toEqual(['Back squat', 'Bench press', 'Curl', 'Deadlift', 'Row']);
    await tap('Recent');
    await expect.poll(names).toEqual(['Bench press', 'Curl', 'Row', 'Back squat', 'Deadlift']);
    await page.reload();
    await page.locator('.tabbar').getByRole('button', { name: 'Progress' }).click();
    await tap('All 5');
    await expect.poll(names, 'the sort is remembered').toEqual(['Bench press', 'Curl', 'Row', 'Back squat', 'Deadlift']);

    // Bench volume: 1,200 kg the week of 12 Oct (two sessions), 625 the next, and 650 so far this week.
    await page.locator('.lrow', { hasText: 'Bench press' }).click();
    await tap('Volume');
    await expect(page.locator('.hero-num b')).toHaveText('625');
    await expect(page.locator('.hero-cap')).toContainText('Total kg × reps each week');
    await expect(page.locator('.hero-cap')).toContainText('This week so far: 650 kg');
    await expect(page.locator('.legend')).toContainText('This week so far');
    await expect(page.locator('.sess').first()).toContainText('650 kg');
    await page.goBack();
    await expect(page.locator('.lrow', { hasText: 'Bench press' }), 'the list shows the lift the way you last looked at it').toContainText('625 kg');
    await expect(page.locator('.lrow', { hasText: 'Bench press' })).toContainText('volume a week');
  });
});

test.describe('0.1.0: one layout, three themes', () => {
  const T = new Date('2026-10-28T08:00:00').getTime(), D = 864e5;
  const done = (l, kind = 'work') => l.map(([reps, kg]) => ({ kind, reps, kg, done: true, skipped: false, touched: true, type: 0 }));
  const blk = (exId, name, lo, hi, work) => ({ kind: 'lift', exId, key: exId, name, step: 2.5, lo, hi, rest: 120, sets: done(work) });
  const sess = (id, at, blocks) => ({ id, routineId: 'rP', name: 'Push', startedAt: at - 36e5, endedAt: at, updatedAt: at, blocks });
  const exs = () => Object.fromEntries([['x-bench', 'Bench press'], ['x-ohp', 'Overhead press'], ['x-dip', 'Weighted dips']].map(([id, name]) => [id, { id, name, step: 2.5, notes: '', updatedAt: 1 }]));
  // Push: a bench top set and 3 back-offs, then overhead press and dips. Overhead press is stuck at 50 kg.
  const push = { id: 'rP', name: 'Push', order: 0, updatedAt: 1, blocks: [
    { kind: 'lift', exId: 'x-bench', sets: 1, lo: 4, hi: 6, range: true, rest: 180, warm: 0 },
    { kind: 'lift', exId: 'x-bench', sets: 3, lo: 8, hi: 10, range: true, rest: 120, warm: 0 },
    { kind: 'lift', exId: 'x-ohp', sets: 3, lo: 6, hi: 8, range: true, rest: 120, warm: 0 },
    { kind: 'lift', exId: 'x-dip', sets: 3, lo: 8, hi: 12, range: true, rest: 90, warm: 0 }] };
  const history = [
    sess('s1', T - 9 * D, [blk('x-bench', 'Bench press', 4, 6, [[5, 90]]), blk('x-bench', 'Bench press', 8, 10, [[9, 72.5], [8, 72.5], [8, 72.5]]), blk('x-ohp', 'Overhead press', 6, 8, [[7, 50], [6, 50], [5, 50]])]),
    sess('s2', T - 5 * D, [blk('x-bench', 'Bench press', 4, 6, [[6, 90]]), blk('x-bench', 'Bench press', 8, 10, [[10, 72.5], [9, 72.5], [8, 72.5]]), blk('x-ohp', 'Overhead press', 6, 8, [[7, 50], [6, 50], [4, 50]])]),
  ];
  const seed = (settings = {}, f) => { const s = { exercises: exs(), routines: [push], sessions: history, settings: { sound: true, rangeMode: true, lastBackup: T - D, ...settings }, plans: [], weights: [] }; if (f) f(s); return JSON.stringify(s); };
  const stored = page => page.evaluate(() => ({ ...JSON.parse(localStorage.getItem('jim.v3')), sessions: JSON.parse(localStorage.getItem('jim.v3.sessions') || '[]') }));

  test('Jim is the theme to start with; Night and Iron are in Settings, and the choice sticks', async ({ page }) => {
    const { tap } = await open(page, { seed: seed() });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'jim');
    await tap('Settings');
    await expect(page.locator('button.throw', { hasText: 'Jim' })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('button.throw', { hasText: 'Iron' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'iron');
    await expect(page.locator('button.throw', { hasText: 'Iron' })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.fonts.load('600 16px "Zilla Slab"').then(f => f.length)), 'Iron’s slab face is bundled').toBeGreaterThan(0);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'iron');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#15120F');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.locator('button.throw', { hasText: 'Night' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
    expect(await page.evaluate(() => document.fonts.load('500 16px "JetBrains Mono"').then(f => f.length)), 'Night’s numbers face is bundled').toBeGreaterThan(0);
  });

  test('a top set and its back-offs are one exercise: one tab, one table with the last two times', async ({ page }) => {
    const { tap } = await open(page, { seed: seed() });
    await expect(page.locator('.hero4 .hx'), 'the routine says bench once').toHaveText('Bench press · Overhead press · Weighted dips');
    await tap('Start');
    await expect(page.locator('.tabs .tab')).toHaveCount(3);
    await expect(page.locator('.tabs .tab.cur')).toHaveText('Bench');
    await expect(page.locator('.thead')).toContainText('19 Oct');
    await expect(page.locator('.thead')).toContainText('23 Oct');
    await expect(page.locator('#card .cardlab')).toHaveText('Top set');
    const r = (await page.locator('#scroll .row').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
    expect(r).toEqual(['Back-off 1 9×72.5 10×72.5 10 × 72.5', 'Back-off 2 8×72.5 9×72.5 9 × 72.5', 'Back-off 3 8×72.5 8×72.5 8 × 72.5', 'VOLUME 2263 2498']);
    await tap('Log top set');
    await expect(page.locator('.screen')).toContainText('Top set: 4 × 92.5 kg');
    await expect(page.locator('.screen')).toContainText('Next: back-off 1, 10 × 72.5 kg');
    await tap('Skip rest');
    await expect(page.locator('#card .cardlab')).toHaveText('Back-off 1');
    await expect(page.locator('.tabs .tab.cur'), 'still the same tab').toHaveText('Bench');
    await expect(page.locator('#scroll .row.vol')).toContainText('370');
  });

  test('Swap is on the set screen; what you swapped to before comes first next time', async ({ page }) => {
    const { tap } = await open(page, { seed: seed() });
    await tap('Start');
    await page.locator('button.pips').click();
    await tap('Do Overhead press now');
    await page.getByRole('button', { name: 'Swap Overhead press for today' }).click();
    await expect(page.locator('.sheet')).toHaveAttribute('aria-label', 'Swap for today');
    await expect(page.locator('.sheet .pickh'), 'no swaps yet, so a plain list').toHaveCount(0);
    await expect(page.locator('.sheet .pickrow', { hasText: 'Overhead press' }), 'not itself').toHaveCount(0);
    await tap('Weighted dips');
    await expect(page.locator('h1').first()).toContainText('Weighted dips');
    expect((await stored(page)).exercises['x-ohp'].swaps).toEqual(['x-dip']);
  });

  test('your recent swaps are listed first', async ({ page }) => {
    const { tap } = await open(page, { seed: seed({}, s => { s.exercises['x-ohp'].swaps = ['x-dip']; }) });
    await tap('Start');
    await page.locator('button.pips').click();
    await tap('Do Overhead press now');
    await page.getByRole('button', { name: 'Swap Overhead press for today' }).click();
    await expect(page.locator('.sheet .pickh').first()).toHaveText('Your recent swaps');
    await expect(page.locator('.sheet .picklist > *').nth(1)).toHaveText('Weighted dips');
    await page.keyboard.type('bench');
    await expect(page.locator('.sheet .pickh'), 'searching shows matches only').toHaveCount(0);
  });

  test('an empty workout runs until you finish it, and can be kept as a routine', async ({ page }) => {
    const { tap } = await open(page, { seed: seed() });
    await tap('Start an empty workout');
    await expect(page.locator('h1').first()).toHaveText('Empty workout');
    await tap('Add an exercise');
    await tap('Overhead press');
    await expect(page.locator('h1').first()).toContainText('Overhead press');
    for (let i = 1; i <= 3; i++) { await tap('Log set ' + i); if (i < 3) await tap('Skip rest'); }
    await expect(page.locator('h1').first(), 'doesn’t finish by itself').toHaveText('What’s next?');
    await tap('Finish');
    await tap('Finish workout');
    await tap('Save as a routine');
    await expect(page.locator('.toast')).toContainText('Saved as a routine');
    await expect(page.getByRole('button', { name: 'Save as a routine' })).toHaveCount(0);
    const st = await stored(page), r = st.routines.find(x => x.id !== 'rP');
    expect(r.name).toBe('New routine');
    expect(r.blocks.map(b => [b.exId, b.sets, b.lo, b.hi])).toEqual([['x-ohp', 3, 6, 8]]);
    expect(st.sessions.find(s => s.name === 'Workout').routineId).toBe(r.id);
  });

  test('a past workout is filed at the day and time you give, with no rests', async ({ page }) => {
    const { tap } = await open(page, { seed: seed() });
    await expect(page.locator('.sechead', { hasText: 'This week' })).toContainText('This week · 0 workouts');
    await tap('Log a past workout');
    await page.locator('#past-d').fill('2026-10-26');
    await page.locator('#past-t').fill('17:30');
    await tap('Start logging');
    await expect(page.locator('.top-mid')).toContainText('Mon 26 Oct');
    await tap('Log top set');
    await expect(page.locator('#card .cardlab'), 'no rest timer').toHaveText('Back-off 1');
    await tap('Finish');
    await tap('Finish workout');
    await tap('Done');
    await expect(page.locator('.hist').first()).toContainText('Mon 26 Oct');
    await expect(page.locator('.hist').first()).toContainText('60 min, 1 sets');
    await expect(page.locator('.sechead', { hasText: 'This week' })).toContainText('This week · 1 workout');
    await expect(page.locator('.wd.on')).toHaveCount(1);
    const s = (await stored(page)).sessions.find(x => x.id !== 's1' && x.id !== 's2');
    expect(new Date(s.startedAt).getHours() * 60 + new Date(s.startedAt).getMinutes()).toBe(17 * 60 + 30);
    expect(s.endedAt - s.startedAt).toBe(60 * 60000);
  });

  test('a lift stuck at the same weight gets a note with ways out; dropping sets where it starts next time', async ({ page }) => {
    const { tap } = await open(page, { seed: seed() });
    await tap('Progress');
    await expect(page.locator('.lrow', { hasText: 'Bench press' }), 'a top set and back-offs are one session').toContainText('2 sessions');
    await page.locator('.lrow', { hasText: 'Overhead press' }).click();
    await expect(page.locator('.stall')).toContainText('Stuck at 50 kg');
    await expect(page.locator('.stall')).toContainText('Set 3 fell short of 6 reps');
    await expect(page.locator('.stall')).toContainText('Change to 4–6 reps');
    await page.locator('.stallb', { hasText: 'Drop to 45 kg' }).click();
    await expect(page.locator('.toast')).toContainText('Overhead press starts at 45 kg next time.');
    await expect(page.locator('.stall'), 'put away once decided').toHaveCount(0);
    await page.reload();
    await tap('Start');
    await page.locator('button.pips').click();
    await tap('Do Overhead press now');
    await expect(page.locator('#card .fval').nth(1)).toHaveText('45');
  });

  test('changing the range moves every routine that has the lift at that range', async ({ page }) => {
    const { tap } = await open(page, { seed: seed() });
    await tap('Progress');
    await page.locator('.lrow', { hasText: 'Overhead press' }).click();
    await page.locator('.stallb', { hasText: 'Change to 4–6 reps' }).click();
    await expect(page.locator('.toast')).toContainText('Now 4–6 reps in 1 place.');
    const ohp = (await stored(page)).routines[0].blocks.find(b => b.exId === 'x-ohp');
    expect([ohp.lo, ohp.hi]).toEqual([4, 6]);
  });

  test('the backup line shows only once a backup is over a week old', async ({ page }) => {
    await open(page, { seed: seed({ lastBackup: T - 8 * D }) });
    await expect(page.locator('.foot > span')).toContainText('Backed up');
  });
});
