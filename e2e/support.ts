import { test as base, expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { SERVERS } from '../playwright.config';
import { DEMO_PASSWORD } from '../src/shared/product';

export type DemoName = 'nadia' | 'tom' | 'grace' | 'luis';

/**
 * Every test closes the sessions it opened. An open document holds a live connection, and over plain HTTP a browser
 * allows only about six per server, so documents left open would hold up the tests after them.
 */
export const test = base.extend<{ closeSessions: null }>({
  closeSessions: [async ({ browser }, use) => {
    await use(null);
    await Promise.all(browser.contexts().map((context) => context.close()));
  }, { auto: true }],
});

type SignedIn = Awaited<ReturnType<BrowserContext['storageState']>>;
const signedIn = new Map<string, SignedIn>();

/** Opens a separate browser session as a demo person. Signs in once per person and server, to stay under the sign-in limit. */
export async function openAs(browser: Browser, name: DemoName, server = SERVERS[0]): Promise<Page> {
  const key = `${name} ${server}`;
  const context = await browser.newContext({ baseURL: server, storageState: signedIn.get(key) });
  if (!signedIn.has(key)) {
    // Its own address for every sign-in: locally, all browsers would otherwise share one limit.
    const reply = await context.request.post('/api/auth/sign-in/email', {
      data: { email: `${name}@draftroom.test`, password: DEMO_PASSWORD },
      headers: { origin: server, 'x-forwarded-for': `10.${process.pid % 250}.0.${signedIn.size + 1}` },
    });
    expect(reply.ok(), await reply.text()).toBe(true);
    signedIn.set(key, await context.storageState());
  }
  return context.newPage();
}

const headers = (page: Page) => ({ origin: page.url() === 'about:blank' ? SERVERS[0] : new URL(page.url()).origin });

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

/** Opens one of our dropdowns by its name and picks an item. */
export async function pickFrom(page: Page, list: string, item: string): Promise<void> {
  await page.getByRole('combobox', { name: list }).click();
  await page.getByRole('option', { name: item }).click();
}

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
