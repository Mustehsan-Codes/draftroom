import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { expect, test } from '@playwright/test';
import { settingsFor } from '../playwright.config';
import { createDocument, openAs, openDocument, saved } from './support';

const PORT = '3400';
const SERVER = `http://localhost:${PORT}`;

async function start(): Promise<ChildProcess> {
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PORT], {
    env: { ...process.env, ...settingsFor(SERVER) }, stdio: 'ignore',
  });
  await expect.poll(() => fetch(`${SERVER}/sign-in`).then((reply) => reply.ok, () => false), { timeout: 20_000 }).toBe(true);
  return child;
}

async function stop(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null || server.signalCode !== null) return;
  // At once, like a crash. A polite stop would first wait for the open live connections to end.
  server.kill('SIGKILL');
  await once(server, 'exit');
}

test('text typed while the server restarts is kept and saved', async ({ browser }) => {
  test.skip(!!process.env.E2E_URL, 'Needs a server that it may stop.');
  let server = await start();
  try {
    const page = await openAs(browser, 'nadia', SERVER);
    await page.goto('/documents');
    const id = await createDocument(page, `Restart ${Date.now()}`);
    const editor = await openDocument(page, id);
    await editor.click();
    await page.keyboard.type('Before the restart.');
    await saved(page);

    await stop(server);
    await page.keyboard.type(' While it was down.');
    await expect(page.locator('[data-save="offline"]')).toBeVisible();
    server = await start();
    await saved(page);
    await page.reload();
    await expect(editor).toHaveText('Before the restart. While it was down.');
  } finally {
    await stop(server);
  }
});
