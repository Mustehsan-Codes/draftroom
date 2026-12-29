/**
 * How long does one person's typing take to reach another person's screen?
 *
 *   npm run measure:live -- https://draftroom-wine.vercel.app
 *
 * Two browsers on this computer, so both read the same clock, open one document as two demo people. One types numbered
 * marks; each browser notes when a mark appears in its own page. The delay is the difference. The document is deleted afterwards.
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import { DEMO_PASSWORD } from '../src/shared/product';

const SAMPLES = 30;
const site = new URL(process.argv[2] ?? 'http://localhost:3000').origin;

async function openAs(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: site, extraHTTPHeaders: { origin: site } });
  const reply = await context.request.post('/api/auth/sign-in/email', { data: { email: `${name}@draftroom.test`, password: DEMO_PASSWORD } });
  if (!reply.ok()) throw new Error(`Couldn’t sign in as ${name}: ${reply.status()}`);
  return context.newPage();
}

async function openAndWatch(page: Page, id: string): Promise<void> {
  await page.goto(`/documents/${id}`);
  await page.locator('[data-live="live"]').waitFor();
  await page.evaluate(() => {
    const seen: Record<string, number> = {};
    Object.assign(window, { seen });
    const text = document.querySelector('.document')!;
    new MutationObserver(() => {
      for (const [mark] of text.textContent.matchAll(/<\d+>/g)) seen[mark] ??= performance.timeOrigin + performance.now();
    }).observe(text, { childList: true, characterData: true, subtree: true });
  });
}

const seenBy = (page: Page) => page.evaluate(() => (window as unknown as { seen: Record<string, number> }).seen);

const browser = await chromium.launch();
try {
  const writer = await openAs(browser, 'nadia');
  const reader = await openAs(browser, 'tom');
  const created = await writer.request.post('/api/documents', { data: { title: 'Live delay measurement' } });
  const { id } = (await created.json()) as { id: string };
  try {
    await writer.request.post(`/api/documents/${id}/shares`, { data: { userId: 'demo-tom', role: 'viewer' } });
    await openAndWatch(writer, id);
    await openAndWatch(reader, id);
    await writer.getByRole('textbox', { name: 'Document text' }).click();
    for (let mark = 1; mark <= SAMPLES; mark += 1) {
      await writer.keyboard.insertText(`<${mark}> `);
      // Uneven gaps, so the marks don't fall into step with the server's checks.
      await writer.waitForTimeout(500 + ((mark * 137) % 700));
    }
    await reader.getByText(`<${SAMPLES}>`).waitFor();
    const [sent, received] = [await seenBy(writer), await seenBy(reader)];
    const delays = Object.keys(sent).map((mark) => received[mark]! - sent[mark]!).sort((a, b) => a - b);
    const at = (share: number) => Math.round(delays[Math.min(delays.length - 1, Math.floor(delays.length * share))]!);
    console.log(`${site}: ${delays.length} edits. Median ${at(0.5)} ms, 90% within ${at(0.9)} ms, slowest ${at(1)} ms.`);
  } finally {
    await writer.request.delete(`/api/documents/${id}`);
    await writer.request.delete(`/api/documents/${id}?permanent=1`);
  }
} finally {
  await browser.close();
}
