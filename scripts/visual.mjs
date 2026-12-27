// Browser layout and behaviour checks. All requests are intercepted; no account or remote server is used.
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const folder = process.env.VISUAL_DIR || path.join(os.tmpdir(), 'chloe-visual');
fs.mkdirSync(folder, { recursive: true });
const update = process.argv.includes('--update');
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
});
const changed = [];
try {
  const page = await browser.newPage({
    reducedMotion: 'reduce',
    locale: 'en-AU',
    timezoneId: 'Australia/Perth',
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(4000);
  const errors = [],
    items = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-21T13:30:00Z'));
  await page.addInitScript(() => {
    localStorage.setItem('charlotte-user', 'Alex');
    let seed = 9876;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  });
  await page.route('**/*', (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.hostname !== 'fixture.test') return route.abort();
    const file = url.pathname.slice(1);
    if (file === 'preview')
      return route.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><style>*{margin:0;border:0}iframe{width:100vw;height:100vh;display:block}</style><iframe src="/' +
          url.search.slice(1) +
          '.html"></iframe>',
      });
    if (file.startsWith('api/')) {
      return route.fulfill({
        json:
          {
            'api/gallery': {
              photos: [
                {
                  url: '/assets/images/alex-chloe-banner.jpg',
                  name: 'test.jpg',
                  album: 'December',
                  uploadedAt: '2026-12-01',
                },
              ],
            },
            'api/apart': { entries: [] },
            'api/auth/session': { user: 'Alex' },
            'api/plant': { totalWaters: 6 },
          }[file] || {},
      });
    }
    const local = path.resolve(root, file);
    if (!local.startsWith(root) || !/^(assets\/|[\w-]+\.html$)/.test(file) || !fs.existsSync(local))
      return route.abort();
    return route.fulfill({ path: local });
  });
  async function visit(name) {
    await page.goto('https://fixture.test/preview?' + name);
    const frame = page.frames()[1];
    await frame.locator('body').waitFor();
    await frame.evaluate(() => document.fonts.ready);
    return frame;
  }
  async function compare(frame, name) {
    await frame.addStyleTag({
      content: '#surpriseLayer,#fidgetSpinner,#stressBall{display:none!important}',
    });
    const size = await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(size <= 1, name + ' horizontal overflow: ' + size);
    const output = path.join(folder, name + '.png');
    const image = await page.screenshot({
      animations: 'disabled',
      maskColor: '#24435d',
      mask: [frame.locator('#littleTools,.together,#syncInfo')],
    });
    if (update) {
      fs.writeFileSync(output, image);
      return;
    }
    if (!fs.existsSync(output))
      throw Error('Create local references with npm run test:visual -- --update');
    const old = await sharp(output).removeAlpha().raw().toBuffer(),
      fresh = await sharp(image).removeAlpha().raw().toBuffer();
    let diff = 0;
    for (let i = 0; i < fresh.length; i++) if (Math.abs(old[i] - fresh[i]) > 20) diff++;
    if (old.length !== fresh.length || diff / fresh.length > 0.008) {
      fs.writeFileSync(path.join(folder, name + '-actual.png'), image);
      changed.push(name);
    }
  }
  for (const name of ['index']) {
    const frame = await visit(name);
    await frame.waitForTimeout(500);
    for (const width of [320, 390, 1250]) {
      await page.setViewportSize({ width, height: 850 });
      for (const mode of ['normal', 'quiet']) {
        await frame.evaluate((quiet) => {
          if (quiet) document.documentElement.dataset.quietDays = 'on';
          else delete document.documentElement.dataset.quietDays;
        }, mode === 'quiet');
        await frame.waitForTimeout(120);
        await compare(frame, name + '-' + mode + '-' + width);
      }
    }
    if (name === 'index') await frame.locator('#openFinder').click();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(changed, [], 'Review visual differences in ' + folder + ': ' + changed.join(', '));
  console.log('6 visual checks passed.', folder);
} finally {
  await browser.close();
}
