import { expect, type Page } from '@playwright/test';
import { A4 } from '../src/shared/page';
import { createDocument, openAs, openDocument, saved, test, text } from './support';

const origin = (page: Page) => new URL(page.url()).origin;

/** Words that touch the edge of a page or the gap between two pages. */
const misplacedWords = (page: Page) => text(page).evaluate((root, { height, margin }) => {
  const step = height + 20;
  const start = root.getBoundingClientRect().top;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const found: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const word of node.textContent!.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const { top, bottom } = range.getBoundingClientRect();
      // Letters may stand a few pixels out of their line.
      const pageTop = Math.floor((top - start + 6) / step) * step;
      if (bottom - start > pageTop + height - 2 * margin + 6) found.push(word[0]);
    }
  }
  return found;
}, A4);

test('text flows over numbered A4 pages, and the PDF has the same number', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  const sentence = 'The first ferry leaves twenty minutes later with post, bread and a handful of commuters. ';
  const markdown = Array.from({ length: 12 }, (_, index) => `## Part ${index + 1}\n\n${sentence.repeat(9)}\n\n- ${sentence}\n- Close the gate\n`).join('\n');
  const imported = await page.request.post('/api/import', {
    multipart: { file: { name: 'Harbour guide.md', mimeType: 'text/markdown', buffer: Buffer.from(markdown) } }, headers: { origin: origin(page) },
  });
  const { id } = (await imported.json()) as { id: string };
  const editor = await openDocument(page, id);

  const numbers = page.locator('.sheet-foot');
  await expect(numbers.first()).toHaveText(/^Page 1 of [4-9]$/);
  const pages = await numbers.count();
  await expect(numbers.last()).toHaveText(`Page ${pages} of ${pages}`);
  expect(await page.locator('.sheet').boundingBox()).toMatchObject({ width: A4.width, height: pages * (A4.height + 20) - 20 });
  expect(await misplacedWords(page)).toEqual([]);

  const pdf = await (await page.request.get(`/api/documents/${id}/export?format=pdf`)).body();
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(pages);

  // Writing at the end shows where you are, and an emptied document is one page again.
  await expect(page.getByText(`Page 1 of ${pages}`).last()).toBeVisible();
  await editor.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' The end.');
  await expect(page.getByRole('contentinfo')).toContainText(`Page ${pages} of ${pages}`);
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await expect(numbers).toHaveText(['Page 1 of 1']);
  await saved(page);
});

test('search suggests documents while typing, in any order of words', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  const stamp = String(Date.now());
  const id = await createDocument(page, `Testing area ${stamp}`);
  const search = page.getByRole('combobox', { name: 'Search documents' });
  await search.pressSequentially(`${stamp} area te`);
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toContainText(`Testing area ${stamp}`);
  await expect(page.getByText('1–1 of 1')).toBeVisible();
  await search.press('Enter');
  await expect(page).toHaveURL(new RegExp(id));
});

test('a long list has numbered pages, sorts by its headings and shows cut names in full', async ({ browser }) => {
  const page = await openAs(browser, 'luis');
  await page.goto('/documents');
  const stamp = String(Date.now());
  const long = `Note 01 ${stamp}, with a name that is far too long for its column, ${'and longer '.repeat(9)}`.trim();
  const ids = await Promise.all([createDocument(page, long), ...Array.from({ length: 13 }, (_, index) => createDocument(page, `Note ${String(index + 2).padStart(2, '0')} ${stamp}`))]);
  await page.goto(`/documents?view=mine&search=${stamp}`);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  const names = page.getByRole('table', { name: 'Documents' }).getByRole('link');
  await expect(page.getByText('1–12 of 14')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();

  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click();
  await expect(names.first()).toContainText('Note 01');
  await names.nth(1).hover();
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await names.first().hover({ position: { x: 40, y: 8 } });
  await expect(page.getByRole('tooltip')).toHaveText(long);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(names).toHaveText([`Note 13 ${stamp}`, `Note 14 ${stamp}`]);
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  // A reload, or Back from a document, returns to the same page.
  await page.reload();
  await expect(names).toHaveText([`Note 13 ${stamp}`, `Note 14 ${stamp}`]);
  await names.first().click();
  await expect(text(page)).toBeVisible();
  await page.goBack();
  await expect(page.getByText('13–14 of 14')).toBeVisible();

  await page.getByRole('button', { name: 'Page 1', exact: true }).click();
  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click();
  await expect(names.first()).toContainText('Note 14');
  const headers = { origin: origin(page) };
  await Promise.all(ids.map(async (id) => {
    await page.request.delete(`/api/documents/${id}`, { headers });
    await page.request.delete(`/api/documents/${id}?permanent=1`, { headers });
  }));
});
