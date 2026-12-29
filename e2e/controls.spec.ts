import { expect, type Page } from '@playwright/test';
import { createDocument, openAs, openDocument, saved, text, test } from './support';

const press = (page: Page, name: string) => page.getByRole('toolbar', { name: 'Formatting' }).getByRole('button', { name, exact: true }).click();

async function choose(page: Page, menu: string, item: string): Promise<void> {
  await press(page, menu);
  await page.getByRole('menu').getByText(item, { exact: true }).click();
}

test('every formatting control changes the text', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  const editor = await openDocument(page, await createDocument(page, `Controls ${Date.now()}`));
  await editor.click();
  await page.keyboard.type('Plain words');
  await page.keyboard.press('Control+A');

  for (const [name, tag] of [['Bold', 'strong'], ['Italic', 'em'], ['Underline', 'u']] as const) {
    await press(page, name);
    // At once, without waiting: a key pressed right after the click must reach the text.
    expect(await editor.evaluate((element) => element === document.activeElement)).toBe(true);
    await expect(editor.locator(tag)).toHaveText('Plain words');
  }
  await choose(page, 'More formatting', 'Strikethrough');
  await expect(editor.locator('s')).toHaveText('Plain words');
  await choose(page, 'More formatting', 'Clear formatting');
  await expect(editor.locator('strong, em, u, s')).toHaveCount(0);
  // Changes less than half a second apart are undone together. After a pause, this one stands alone.
  await page.waitForTimeout(700);
  await choose(page, 'More formatting', 'Code');
  await expect(editor.locator('p code')).toHaveText('Plain words');
  await press(page, 'Undo');
  await expect(editor.locator('code')).toHaveCount(0);
  await expect(editor).toHaveText('Plain words');
  await press(page, 'Redo');
  await expect(editor.locator('code')).toHaveText('Plain words');
  await choose(page, 'More formatting', 'Clear formatting');
  await expect(editor.locator('code')).toHaveCount(0);

  for (const [name, tag] of [['Bulleted list', 'ul > li'], ['Numbered list', 'ol > li'], ['Quote', 'blockquote']] as const) {
    await press(page, name);
    await expect(editor.locator(tag)).toHaveText('Plain words');
    await press(page, name);
    await expect(editor.locator(tag)).toHaveCount(0);
  }
  for (const [name, tag] of [['Heading 1', 'h1'], ['Heading 2', 'h2'], ['Heading 3', 'h3'], ['Code block', 'pre'], ['Paragraph', 'p']] as const) {
    await choose(page, 'Text style', name);
    await expect(editor.locator(tag)).toHaveText('Plain words');
  }
  for (const [name, side] of [['Align center', 'center'], ['Align right', 'right'], ['Justify', 'justify'], ['Align left', 'left']] as const) {
    await choose(page, 'Alignment', name);
    await expect(editor.locator('p')).toHaveCSS('text-align', side === 'left' ? /left|start/ : side);
  }

  await press(page, 'Link');
  await page.getByLabel('Link address').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Add link' }).click();
  await expect(page.getByText('Enter a web or email address.')).toBeVisible();
  await page.getByLabel('Link address').fill('example.com');
  await page.getByRole('button', { name: 'Add link' }).click();
  await expect(editor.locator('a')).toHaveAttribute('href', 'https://example.com');
  await press(page, 'Link');
  await page.getByRole('button', { name: 'Remove link' }).click();
  await expect(editor.locator('a')).toHaveCount(0);

  // The keyboard is back in the text once the link window has closed.
  await expect(editor).toBeFocused();
  await page.keyboard.press('End');
  await choose(page, 'More formatting', 'Dividing line');
  await expect(editor.locator('hr')).toHaveCount(1);
  await saved(page);
  await page.reload();
  await expect(editor.locator('hr')).toHaveCount(1);
  await expect(editor.locator('p').first()).toHaveText('Plain words');
});

test('a file dropped on the import dialog becomes a document', async ({ browser }) => {
  const page = await openAs(browser, 'nadia');
  await page.goto('/documents');
  await page.getByRole('button', { name: 'Import' }).click();
  const dataTransfer = await page.evaluateHandle(() => {
    const files = new DataTransfer();
    files.items.add(new File(['# Dropped here\n\nOne **bold** word.'], 'dropped.md', { type: 'text/markdown' }));
    return files;
  });
  await page.getByText('Drop a file here').dispatchEvent('drop', { dataTransfer });
  await expect(text(page).getByRole('heading', { level: 1, name: 'Dropped here' })).toBeVisible();
  await expect(text(page).locator('strong')).toHaveText('bold');
});

test('a copied link opens only for people with access', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chrome lets a test read the clipboard.');
  const page = await openAs(browser, 'nadia');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const id = await createDocument(page, `Link ${Date.now()}`, { grace: 'viewer' });
  await openDocument(page, id);
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied. It opens only for people with access.')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  const grace = await openAs(browser, 'grace');
  await grace.goto(link);
  await expect(text(grace)).toBeVisible();
  const tom = await openAs(browser, 'tom');
  await tom.goto(link);
  await expect(tom.getByRole('heading', { name: 'This page isn’t available' })).toBeVisible();
});
