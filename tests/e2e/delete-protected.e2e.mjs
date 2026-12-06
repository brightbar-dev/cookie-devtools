// End-to-end: bulk deletes keep protected cookies. Drives the real popup in a real browser. Not run by Vitest.
// Usage: pnpm exec wxt build && PLAYWRIGHT_MODULE=<playwright-core index.mjs> CFT_EXE=<Chrome for Testing binary> \
//        node tests/e2e/delete-protected.e2e.mjs [.output/chrome-mv3]
// CFT_EXE is optional (Playwright's own chromium otherwise); E2E_OUT: screenshot folder. Runs headless.
import fs from 'node:fs';
import http from 'node:http';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const EXT = fs.realpathSync(process.argv[2] ?? '.output/chrome-mv3');
const OUT = process.env.E2E_OUT ?? 'e2e-evidence';
fs.mkdirSync(OUT, { recursive: true });
const server = http.createServer((q, r) => { r.end('ok'); }).listen(8124);
const URL_ = 'http://localhost:8124/';
const ctx = await chromium.launchPersistentContext('/tmp/e2e-delete-protected-' + Date.now(), {
  headless: true,
  ...(process.env.CFT_EXE ? { executablePath: process.env.CFT_EXE } : { channel: 'chromium' }),
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };

const seed = (names) => sw.evaluate(async ([u, list]) => {
  for (const c of await chrome.cookies.getAll({ url: u })) await chrome.cookies.remove({ url: u, name: c.name });
  await chrome.cookies.set({ url: u, name: 'x', value: '1' }); // keeps the list non-empty while seeding
  for (const n of list) await chrome.cookies.set({ url: u, name: n, value: 'v-' + n, expirationDate: 4102444800 });
  await chrome.cookies.remove({ url: u, name: 'x' });
  await chrome.storage.local.set({ rules: { protect: [], block: [] } });
}, [URL_, names]);
const names = () => sw.evaluate(async (u) => (await chrome.cookies.getAll({ url: u })).map((c) => c.name).sort().join(','), URL_);
const protectedNames = () => sw.evaluate(async () => (await chrome.storage.local.get({ rules: { protect: [] } })).rules.protect.map((r) => r.cookie.name).sort().join(','));

async function popup() {
  const p = await ctx.newPage();
  await p.setViewportSize({ width: 520, height: 640 });
  await p.addInitScript((tUrl) => {
    const tab = { id: 7, url: tUrl, active: true, windowId: 1, index: 0 };
    const orig = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = (qq, cb) => (qq && qq.active ? (cb ? (cb([tab]), undefined) : Promise.resolve([tab])) : orig(qq, cb));
  }, URL_);
  await p.goto(`chrome-extension://${id}/popup.html`);
  await p.waitForSelector('.cookie-item');
  return p;
}
const protect = (p, name) => p.evaluate(async ([u, n]) => {
  const [c] = (await chrome.cookies.getAll({ url: u, name: n }));
  return chrome.runtime.sendMessage({ action: 'setProtect', cookie: c, on: true });
}, [URL_, name]);
const toastText = async (p) => { await p.waitForSelector('.toast'); return p.textContent('.toast span'); };
const row = (p, name) => p.locator('.cookie-item', { has: p.locator(`.cookie-name[title="${name}"]`) });

// ---- Delete All keeps protected cookies and says so
await seed(['a', 'b', 'locked']);
let p = await popup();
await protect(p, 'locked');
await p.reload(); await p.waitForSelector('.cookie-item');
await p.click('#btn-delete-all');
ok((await p.textContent('#confirm-message')).includes('keeping 1 protected'), 'confirm says one protected cookie stays: ' + (await p.textContent('#confirm-message')));
await p.screenshot({ path: `${OUT}/1-confirm.png` });
await p.click('#btn-confirm-ok');
const t1 = await toastText(p);
ok(t1 === 'Deleted 2 cookies · kept 1 protected', 'toast: ' + t1);
ok(await names() === 'locked', 'only the protected cookie is left: ' + await names());
await p.screenshot({ path: `${OUT}/2-toast.png` });
await new Promise((r) => setTimeout(r, 1500));
ok(await names() === 'locked' && await protectedNames() === 'locked', 'still protected after the quiet window');

// ---- Undo restores what was deleted, not the protected cookie twice
await p.click('.toast button');
await p.waitForFunction(() => document.querySelectorAll('.cookie-item').length === 3);
ok(await names() === 'a,b,locked', 'undo restored the two deleted cookies: ' + await names());

// ---- Everything protected: nothing to delete, no dialog
await protect(p, 'a'); await protect(p, 'b');
await p.reload(); await p.waitForSelector('.cookie-item');
await p.click('#btn-delete-all');
const t2 = await toastText(p);
ok(t2 === 'Nothing deleted · kept 3 protected', 'toast when all are protected: ' + t2);
ok(await p.evaluate(() => !document.getElementById('confirm-dialog').open), 'no confirm dialog opened');
ok(await names() === 'a,b,locked', 'nothing removed');
await p.close();

// ---- Select-and-delete follows the same rule
await seed(['a', 'b', 'locked']);
p = await popup();
await protect(p, 'locked');
await p.reload(); await p.waitForSelector('.cookie-item');
await p.check('#select-all');
await p.click('#btn-delete-selected');
await p.click('#btn-confirm-ok');
const t3 = await toastText(p);
ok(t3 === 'Deleted 2 cookies · kept 1 protected', 'selected delete toast: ' + t3);
ok(await names() === 'locked', 'selected delete left the protected cookie: ' + await names());

// ---- A single, explicit delete of a protected cookie keeps today's behaviour
await row(p, 'locked').locator('.btn-delete').click();
const t4 = await toastText(p);
ok(t4.includes('ended its protection'), 'single delete says protection ended: ' + t4);
ok(await names() === '' && await protectedNames() === '', 'single delete removed it and ended protection');
await p.close();

await ctx.close(); server.close();
console.log(process.exitCode ? 'FAILED' : 'ALL PASSED');
