import { devices, expect, type Page } from '@playwright/test';
import { DEMO_PEOPLE } from '../src/shared/product';
import { saved, text, test } from './support';

const fitsScreen = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('every screen fits a phone, and a document can be written on one', async ({ page }) => {
  expect(devices['Pixel 7'].viewport.width).toBeLessThan(430);
  await page.goto('/sign-in');
  expect(await fitsScreen(page)).toBe(true);
  await page.getByRole('button', { name: new RegExp(DEMO_PEOPLE[0].name) }).click();
  await expect(page.getByRole('heading', { name: 'All documents' })).toBeVisible();
  expect(await fitsScreen(page)).toBe(true);

  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.locator('[data-live="live"]')).toBeVisible();
  await text(page).tap();
  // A4 would be unreadably small here, so the text fills the screen instead.
  await expect(page.locator('.sheet')).toHaveCount(0);
  await page.keyboard.type('Typed on a phone.');
  await saved(page);
  expect(await fitsScreen(page)).toBe(true);
  await page.getByRole('button', { name: /^Review/ }).tap();
  await expect(page.getByRole('complementary', { name: 'Review' })).toBeVisible();
  expect(await fitsScreen(page)).toBe(true);
});
