import { expect, test, type Page } from '@playwright/test';
import { SERVERS } from '../playwright.config';
import { createDocument, openAs, openDocument, saved, selectWords, text } from './support';

const words = (page: Page) => text(page).evaluate((root) => [...root.children].map((block) => {
  // Other people's cursors are drawn inside the text, but aren't part of it.
  const copy = block.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.collaboration-carets__caret').forEach((caret) => caret.remove());
  return copy.textContent;
}).join('\n'));

test('two people on different servers type at once and end with the same text', async ({ browser }) => {
  const nadia = await openAs(browser, 'nadia', SERVERS[0]);
  const id = await createDocument(nadia, `Live ${Date.now()}`, { tom: 'editor' });
  const tom = await openAs(browser, 'tom', SERVERS[1]);
  await openDocument(nadia, id);
  await openDocument(tom, id);
  await text(nadia).click();
  await nadia.keyboard.type('Nadia starts.');
  await nadia.keyboard.press('Enter');
  // The new paragraph must have arrived too, or Tom would start in the first one.
  await expect(text(tom).locator('p')).toHaveCount(2);
  await expect(text(tom)).toContainText('Nadia starts.');
  await expect(tom.getByLabel('Nadia Rahman is here')).toBeVisible();

  await text(tom).click();
  await tom.keyboard.press('Control+End');
  const line = 'one two three four five six seven eight nine ten';
  await Promise.all([
    nadia.keyboard.type(line, { delay: 25 }),
    tom.keyboard.type(line.toUpperCase(), { delay: 25 }),
  ]);
  await saved(nadia);
  await saved(tom);
  await expect.poll(async () => (await words(nadia)) === (await words(tom))).toBe(true);
  // Their letters may be mixed, but each person's are all there, once, in the order they typed them.
  const mixed = (await words(nadia)).split('\n').at(-1) ?? '';
  expect(mixed.replace(/[^a-z]/g, '')).toBe(line.replaceAll(' ', ''));
  expect(mixed.replace(/[^A-Z]/g, '')).toBe(line.replaceAll(' ', '').toUpperCase());
  await expect(nadia.locator('.collaboration-carets__label')).toHaveText('Tom Becker');

  await nadia.reload();
  await expect.poll(async () => (await words(nadia)) === (await words(tom))).toBe(true);
});

test('edits made offline are kept, and saved after reconnecting', async ({ browser }) => {
  const nadia = await openAs(browser, 'nadia');
  const id = await createDocument(nadia, `Offline ${Date.now()}`, { tom: 'editor' });
  const tom = await openAs(browser, 'tom');
  await openDocument(nadia, id);
  await openDocument(tom, id);
  await text(nadia).click();
  await nadia.context().setOffline(true);
  await nadia.keyboard.type('Written on a train.');
  await expect(nadia.locator('[data-save="offline"]')).toBeVisible();
  await text(tom).click();
  await tom.keyboard.type('Written at a desk.');
  await saved(tom);
  await nadia.context().setOffline(false);
  await saved(nadia);
  await expect(text(nadia)).toContainText('Written at a desk.');
  await expect(text(tom)).toContainText('Written on a train.');
});

test('a changed role and removed access apply while the document is open', async ({ browser }) => {
  const nadia = await openAs(browser, 'nadia');
  const id = await createDocument(nadia, `Access ${Date.now()}`, { tom: 'editor' });
  const tom = await openAs(browser, 'tom');
  await openDocument(tom, id);
  await expect(tom.getByRole('toolbar', { name: 'Formatting' })).toBeVisible();

  await nadia.goto(`/documents/${id}`);
  await nadia.getByRole('button', { name: 'Share' }).click();
  await nadia.getByRole('combobox', { name: 'Role for Tom Becker' }).selectOption('Viewer');
  await expect(tom.getByText('You can read and export this document.')).toBeVisible();
  await expect(tom.getByRole('toolbar', { name: 'Formatting' })).toBeHidden();
  await expect(text(tom)).toHaveAttribute('contenteditable', 'false');

  await nadia.getByRole('button', { name: 'Remove Tom Becker' }).click();
  await expect(tom.getByRole('heading', { name: 'You no longer have access' })).toBeVisible();
  await tom.reload();
  await expect(tom.getByRole('heading', { name: 'This page isn’t available' })).toBeVisible();
});

test('a commenter comments and suggests, and the owner replies, accepts and resolves', async ({ browser }) => {
  const nadia = await openAs(browser, 'nadia');
  const id = await createDocument(nadia, `Review ${Date.now()}`, { grace: 'commenter' });
  await openDocument(nadia, id);
  await text(nadia).click();
  await nadia.keyboard.type('The office opens at nine every day.');
  await saved(nadia);

  const grace = await openAs(browser, 'grace');
  await openDocument(grace, id);
  await expect(text(grace)).toHaveAttribute('contenteditable', 'false');
  await selectWords(grace, 'every day');
  await grace.getByRole('button', { name: 'Comment', exact: true }).first().click();
  await grace.getByLabel('Comment on this text').fill('Weekends too?');
  await grace.getByRole('complementary').getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(grace.locator('.comment-mark')).toHaveText('every day');

  await selectWords(grace, 'nine');
  await grace.getByRole('button', { name: 'Suggest', exact: true }).first().click();
  await grace.getByLabel('Replace it with').fill('eight');
  await grace.getByRole('complementary').getByRole('button', { name: 'Suggest', exact: true }).click();
  await expect(grace.locator('.document .suggestion-new')).toHaveText('eight');

  await nadia.getByRole('button', { name: 'Review, 2 open' }).click();
  await nadia.getByRole('button', { name: 'Accept' }).click();
  await expect(text(nadia)).toContainText('The office opens at eight every day.');
  await expect(text(grace)).toContainText('The office opens at eight every day.');

  await nadia.getByRole('button', { name: 'Reply' }).click();
  await nadia.getByRole('textbox', { name: 'Reply' }).fill('Weekdays only.');
  await nadia.getByRole('textbox', { name: 'Reply' }).press('Control+Enter');
  await expect(grace.getByText('Weekdays only.')).toBeVisible();
  await nadia.getByRole('button', { name: 'Resolve' }).click();
  await expect(nadia.locator('.comment-mark')).toHaveCount(0);
  await nadia.getByRole('button', { name: 'Done (2)' }).click();
  await expect(nadia.getByText('Accepted by Nadia Rahman')).toBeVisible();
  await expect(nadia.getByText('Resolved by Nadia Rahman')).toBeVisible();
});

test('an earlier version can be opened and restored for everyone', async ({ browser }) => {
  const nadia = await openAs(browser, 'nadia');
  const id = await createDocument(nadia, `History ${Date.now()}`, { tom: 'editor' });
  const tom = await openAs(browser, 'tom');
  await openDocument(nadia, id);
  await openDocument(tom, id);
  await text(nadia).click();
  await nadia.keyboard.type('Keep this line.');
  await nadia.getByRole('button', { name: 'Version history' }).click();
  await nadia.getByRole('button', { name: 'Save a version now' }).click();
  await expect(nadia.getByRole('button', { name: /1\. Saved version/ })).toBeVisible();

  await text(nadia).click();
  await nadia.keyboard.press('Control+A');
  await nadia.keyboard.type('Everything was replaced.');
  await saved(nadia);
  await expect.poll(() => words(tom)).toBe('Everything was replaced.');

  await nadia.getByRole('button', { name: /1\. Saved version/ }).click();
  await expect(nadia.getByLabel('Text of this version')).toHaveText('Keep this line.');
  await nadia.getByRole('button', { name: 'Restore this version' }).click();
  await nadia.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect.poll(() => words(nadia)).toBe('Keep this line.');
  await expect.poll(() => words(tom)).toBe('Keep this line.');
  await expect(nadia.getByRole('button', { name: /3\. Restored from version 1/ })).toBeVisible();
  await expect(nadia.getByRole('button', { name: /2\. Automatic save point/ })).toBeVisible();

  await tom.getByRole('button', { name: 'Version history' }).click();
  await tom.getByRole('button', { name: /1\. Saved version/ }).click();
  await expect(tom.getByText('Only the owner can restore a version.')).toBeVisible();
});
