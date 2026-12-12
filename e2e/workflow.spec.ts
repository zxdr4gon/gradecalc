import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
});
test.afterEach(() => expect(errors).toEqual([]));

const need = (page: Page) => page.locator('.need');

test('a full student workflow', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start a blank class' }).click();
  await page.getByRole('button', { name: 'Category weights' }).click();
  await page.getByRole('button', { name: 'Add category' }).click();
  await page.locator('.cat-name input').nth(2).fill('Labs');
  for (const [i, [w, e, p]] of [['50', '180', '200'], ['20', '45', '50'], ['30', '85', '100']].entries()) {
    await page.getByLabel('Weight').nth(i).fill(w);
    await page.getByLabel('Earned').nth(i).fill(e);
    await page.getByLabel('Possible').nth(i).fill(p);
  }
  await expect(page.locator('.current-num')).toHaveText('88.50%');

  const add = page.getByRole('button', { name: 'Add assignment' });
  await add.click();
  await add.click();
  const rows = page.locator('.row.work');
  await rows.nth(1).getByLabel('Category').selectOption({ label: 'Labs' });
  await rows.nth(1).getByRole('button', { name: '50' }).click();
  await rows.nth(1).getByRole('button', { name: 'Lock a score' }).click();
  await rows.nth(1).getByLabel('Score earned').fill('45');
  await page.getByLabel('Target grade', { exact: true }).fill('90');

  // 50·(180+100x)/300 + 18 + 30·130/150 = 90, so x = 0.96
  await expect(need(page)).toHaveText('96%');
  await expect(page.locator('.message')).toContainText('You need 96% on your remaining assignment');
  // Changing to 200 points: 50·(180+200x)/400 = 46, so x = 0.94
  await rows.nth(0).getByLabel('Points').fill('200');
  await expect(need(page)).toHaveText('94%');

  await page.reload();
  await expect(need(page)).toHaveText('94%');
  await expect(rows).toHaveCount(2);

  await page.getByRole('button', { name: 'Total points' }).click();
  // Points: (310 + 45 + 200x) / 600 = 0.9, so x = 0.925
  await expect(need(page)).toHaveText('92.5%');

  await page.getByLabel('Theme').selectOption('light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('keeps data saved by the old site', async ({ page }) => {
  // Create the data with the real old page on the same origin, then open the new app.
  const old = readFileSync(new URL('./legacy-v1.html', import.meta.url), 'utf8')
    .replace(/<script src="https[^>]*><\/script>/, '')
    .replace(/<link[^>]*https[^>]*>/g, '');
  await page.route('**/old.html', (r) => r.fulfill({ contentType: 'text/html', body: old }));
  await page.goto('./old.html');
  await page.locator('#empty [data-act=example]').click();
  await page.locator('#cname').fill('Old AP Chem');
  await page.locator('[data-f=earned]').first().fill('530');
  await page.locator('#tIn').fill('90');
  const before = await page.evaluate(() => localStorage.getItem('gradeCalc.v1'));
  const oldGrade = await page.locator('#gPct').textContent();
  const oldNeed = parseFloat((await page.locator('#rPct').textContent())!);

  await page.goto('./');
  await expect(page.getByLabel('Name')).toHaveValue('Old AP Chem');
  await expect(page.locator('.current-num')).toHaveText(oldGrade!);
  const newNeed = parseFloat((await need(page).textContent())!);
  expect(Math.abs(newNeed - oldNeed)).toBeLessThanOrEqual(0.1);
  expect(await page.evaluate(() => localStorage.getItem('gradeCalc.v1'))).toBe(before);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

for (const width of [320, 390, 768, 1280]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await page.getByRole('button', { name: 'Try a sample class' }).click();
    await page.getByLabel('Name').fill('A very long class name that goes on and on and on');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
