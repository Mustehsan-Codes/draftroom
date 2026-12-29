import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { DEMO_PASSWORD } from '../src/shared/product';

export type DemoName = 'nadia' | 'tom' | 'grace' | 'luis';

let visitors = 0;

/** Opens a separate browser session signed in as a demo person. */
export async function openAs(browser: Browser, name: DemoName, server = 'http://localhost:3100'): Promise<Page> {
  visitors += 1;
  // Each session gets its own address, so the sign-in limit doesn't stop the suite.
  const address = `10.${process.pid % 250}.${Math.floor(visitors / 250)}.${visitors % 250}`;
  const context = await browser.newContext({ baseURL: server, extraHTTPHeaders: { 'x-forwarded-for': address } });
  const reply = await context.request.post('/api/auth/sign-in/email', {
    data: { email: `${name}@draftroom.test`, password: DEMO_PASSWORD }, headers: { origin: server },
  });
  expect(reply.ok(), await reply.text()).toBe(true);
  return context.newPage();
}

const headers = (page: Page) => ({ origin: new URL(page.url() === 'about:blank' ? 'http://localhost:3100' : page.url()).origin });

/** Creates a document through the API, for tests that are about something else. */
export async function createDocument(page: Page, title: string, shares: Partial<Record<DemoName, string>> = {}): Promise<string> {
  const created = await page.request.post('/api/documents', { data: { title }, headers: headers(page) });
  const { id } = (await created.json()) as { id: string };
  for (const [name, role] of Object.entries(shares)) {
    const shared = await page.request.post(`/api/documents/${id}/shares`, { data: { userId: `demo-${name}`, role }, headers: headers(page) });
    expect(shared.status()).toBe(201);
  }
  return id;
}

export const text = (page: Page): Locator => page.getByRole('textbox', { name: 'Document text' });

export async function openDocument(page: Page, id: string): Promise<Locator> {
  await page.goto(`/documents/${id}`);
  await expect(page.locator('[data-live="live"]')).toBeVisible();
  return text(page);
}

/** Waits until the server has confirmed every edit. */
export const saved = (page: Page) => expect(page.locator('[data-save="saved"]')).toBeVisible();

/** Selects words in the document the way a person would see them. */
export async function selectWords(page: Page, words: string): Promise<void> {
  await text(page).evaluate((root, wanted) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const start = node.textContent?.indexOf(wanted) ?? -1;
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + wanted.length);
      const selection = getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return;
    }
    throw new Error(`“${wanted}” is not in the document.`);
  }, words);
}
