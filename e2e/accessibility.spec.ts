import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openAs, text } from './support';

async function expectNoViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
}

test('sign-in and register pages', async ({ page }) => {
  await page.goto('/sign-in');
  await expectNoViolations(page);
  await page.goto('/register');
  await expectNoViolations(page);
});

test('documents page, its menu and dialogs', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  await expect(page.getByRole('link', { name: 'Weekly notes' })).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByRole('button', { name: 'Actions for Weekly notes' }).click();
  await page.getByRole('menuitem', { name: 'Share' }).click();
  await expect(page.getByRole('combobox', { name: 'Role for Tom Becker' })).toBeVisible();
  await expectNoViolations(page);
});

test('editor with the review and history panels', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  await page.getByRole('link', { name: 'Booking relaunch: project brief' }).click();
  await expect(text(page)).toBeVisible();
  await page.getByRole('button', { name: /^Review/ }).click();
  await expect(page.getByText('Can this go out before 6 pm?')).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole('button', { name: 'Version history' }).click();
  await expect(page.getByRole('button', { name: /First draft/ })).toBeVisible();
  await expectNoViolations(page);
});

test('formatting works from the keyboard', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  await page.getByRole('button', { name: 'New document' }).click();
  await text(page).focus();
  await page.keyboard.press('Control+Alt+2');
  await page.keyboard.type('Heading');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Control+B');
  await page.keyboard.type('bold');
  await page.keyboard.press('Control+B');
  await expect(text(page).getByRole('heading', { level: 2, name: 'Heading' })).toBeVisible();
  await expect(text(page).locator('strong')).toHaveText('bold');
  await page.keyboard.press('Control+Z');
  await expect(text(page).locator('strong')).toHaveCount(0);
});
