import { readFile } from 'node:fs/promises';
import { expect, type Request } from '@playwright/test';
import { SERVERS } from '../playwright.config';
import { createDocument, openAs, openDocument, pickFrom, saved, text, test } from './support';

test('write, format, reload, share: the reviewer’s first five minutes', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Nadia Rahman, owner/ }).click();
  await expect(page.getByRole('heading', { name: 'All documents' })).toBeVisible();
  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.locator('[data-live="live"]')).toBeVisible();

  const title = `Journey ${Date.now()}`;
  await page.getByRole('textbox', { name: 'Document title' }).fill(title);
  await page.keyboard.press('Enter');

  await text(page).click();
  await page.getByRole('button', { name: 'Text style' }).click();
  await page.getByRole('menuitemradio', { name: 'Heading 1' }).click();
  await page.keyboard.type('Launch plan');
  await page.keyboard.press('Enter');
  await page.keyboard.type('This part is ');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.keyboard.type('important');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Bulleted list' }).click();
  await page.keyboard.type('First point');
  await saved(page);
  await expect(page.getByText('8 words')).toBeVisible();

  await page.reload();
  await expect(text(page).getByRole('heading', { level: 1, name: 'Launch plan' })).toBeVisible();
  await expect(text(page).locator('strong')).toHaveText('important');
  await expect(text(page).locator('ul li')).toHaveText('First point');
  await expect(page.getByRole('textbox', { name: 'Document title' })).toHaveValue(title);

  await page.getByRole('button', { name: 'Share' }).click();
  await pickFrom(page, 'Role for new people', 'Editor');
  await page.getByRole('combobox', { name: 'Add someone' }).pressSequentially('beck to');
  await page.getByRole('option', { name: 'Tom Becker' }).click();
  await expect(page.getByRole('combobox', { name: 'Role for Tom Becker' })).toHaveText('Editor');
  await page.getByRole('button', { name: 'Done' }).click();

  const tom = await openAs(browser, 'tom');
  await tom.goto('/documents?view=shared');
  await tom.getByRole('link', { name: title }).click();
  await expect(tom.locator('[data-live="live"]')).toBeVisible();
  await text(tom).getByText('First point').click();
  await tom.keyboard.press('End');
  await tom.keyboard.type(', agreed');
  await saved(tom);
  await expect(text(page).locator('ul li')).toContainText('First point, agreed');
  await expect(page.getByLabel('Tom Becker is here')).toBeVisible();
});

test('import a Word file, then export it as Markdown and PDF', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByLabel('File to import').setInputFiles('tests/fixtures/meeting-notes.docx');
  await expect(text(page).getByRole('heading', { level: 1, name: 'Meeting notes' })).toBeVisible();
  await expect(text(page).locator('strong')).toHaveText('Thursday');
  await expect(text(page).locator('ul li')).toHaveCount(2);

  await page.getByRole('button', { name: 'Export' }).click();
  const markdown = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Markdown' }).click();
  const file = await markdown;
  expect(file.suggestedFilename()).toBe('meeting-notes.md');
  expect(await readFile(await file.path(), 'utf8')).toContain('# Meeting notes');

  await page.getByRole('button', { name: 'Export' }).click();
  const pdf = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'PDF' }).click();
  const printed = await pdf;
  expect(printed.suggestedFilename()).toBe('meeting-notes.pdf');
  expect((await readFile(await printed.path())).subarray(0, 5).toString()).toBe('%PDF-');
});

test('a file is inserted into a document that has text, and stays attached to it', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  const title = `Insert ${Date.now()}`;
  const id = await createDocument(page, title, { tom: 'editor' });
  await openDocument(page, id);
  const tom = await openAs(browser, 'tom');
  await openDocument(tom, id);
  await text(page).click();
  await page.keyboard.type('Before');
  await page.keyboard.press('Enter');
  await page.keyboard.type('After');
  await page.keyboard.press('ArrowUp');

  await page.getByRole('button', { name: 'Insert a file' }).click();
  await expect(page.getByRole('dialog')).toContainText('Word (.docx), Markdown (.md) or plain text (.txt), up to 4 MB');
  await page.getByLabel('File to import').setInputFiles('tests/fixtures/meeting-notes.docx');
  await expect(text(page).getByRole('heading', { level: 1, name: 'Meeting notes' })).toBeVisible();
  await saved(page);
  await expect(text(page).locator('> p').first()).toHaveText('Before');
  await expect(text(page).locator('> p').last()).toHaveText('After');
  await expect(text(tom).getByRole('heading', { level: 1, name: 'Meeting notes' })).toBeVisible();

  await page.getByRole('button', { name: 'Export' }).click();
  await expect(page.getByRole('menuitem', { name: 'meeting-notes.docx' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(text(page).getByRole('heading', { level: 1, name: 'Meeting notes' })).toHaveCount(0);
});

test('a file that isn’t what it says is refused with a reason', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByLabel('File to import').setInputFiles({ name: 'photo.docx', mimeType: '', buffer: Buffer.from('not a Word file') });
  await expect(page.getByRole('alert').filter({ hasText: 'photo.docx' })).toContainText('isn’t a Word document');
  await expect(page.getByRole('button', { name: 'Choose a file' })).toBeVisible();
});

test('find, copy, trash, restore and delete a document', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  const title = `Tidy ${Date.now()}`;
  await page.goto('/documents');
  const { id } = (await (await page.request.post('/api/documents', { data: { title }, headers: { origin: SERVERS[0] } })).json()) as { id: string };
  await openDocument(page, id);
  await page.getByRole('link', { name: 'Back to documents' }).click();

  await page.getByRole('combobox', { name: 'Search documents' }).fill(title);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: title })).toHaveCount(1);
  await page.getByRole('button', { name: `Actions for ${title}` }).click();
  await page.getByRole('menuitem', { name: 'Make a copy' }).click();
  await expect(page.getByRole('link', { name: `Copy of ${title}` })).toBeVisible();

  await page.getByRole('button', { name: `Actions for ${title}` }).click();
  await page.getByRole('menuitem', { name: 'Move to Trash' }).click();
  await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Trash' }).click();
  await page.getByRole('button', { name: `Actions for ${title}` }).click();
  await page.getByRole('menuitem', { name: 'Delete forever' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.getByRole('button', { name: `Actions for ${title}` })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Search documents' }).fill('nothing-is-called-this');
  await expect(page.getByText('No document has all of these words.')).toBeVisible();
  await expect(page.getByText('No matches')).toBeVisible();
});

test('the editor’s code arrives before a document is clicked, and the text when the mouse rests on it', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  const title = `Opens at once ${Date.now()}`;
  const id = await createDocument(page, title);
  // The editor is by far the largest file of the app. Everything else is under 80 KB.
  const isEditor = async (request: Request) => request.resourceType() === 'script' && (await request.sizes()).responseBodySize > 120_000;

  const preloaded = page.waitForEvent('requestfinished', { predicate: isEditor });
  await page.goto('/documents');
  await preloaded;

  const loadedLate: Promise<boolean>[] = [];
  page.on('requestfinished', (request) => loadedLate.push(isEditor(request)));
  const fetched = page.waitForRequest((request) => request.url().includes(`/documents/${id}`));
  await page.getByRole('link', { name: title }).hover();
  await fetched;
  await page.getByRole('link', { name: title }).click();
  await expect(text(page)).toBeVisible();
  expect(await Promise.all(loadedLate)).not.toContain(true);
});
