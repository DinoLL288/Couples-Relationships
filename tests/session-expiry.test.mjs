import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('expired sign-in is unmissable on the login page', () => {
  const login = read('login.html');
  assert.ok(login.includes('id="expiredNotice"'), 'login page has an expired notice');
  assert.ok(login.includes('Your sign-in ran out'), 'notice says the sign-in ran out');
  const script = read('assets/js/login.js');
  assert.ok(script.includes("get('expired') === '1'"), 'notice shows on ?expired=1');
  assert.ok(script.includes("getElementById('expiredNotice').hidden = false"), 'notice is unhidden on ?expired=1');
});

test('gallery sends an expired sign-in to the login page with the reason', () => {
  const gallery = read('assets/js/gallery.js');
  const redirects = gallery.match(/location\.href = 'login\.html\?expired=1';/g) || [];
  assert.equal(redirects.length, 2, `gallery should redirect to login.html?expired=1 twice, found ${redirects.length}`);
  assert.ok(!gallery.includes("location.href = 'login.html';"), 'no bare login redirect left in gallery');
});

test('shell guard shouts about an expired sign-in on every page', () => {
  const guard = read('assets/js/site-shell-guard.js');
  assert.ok(guard.includes('Your sign-in expired'), 'banner names the expired sign-in');
  assert.ok(guard.includes('tap here to sign in again'), 'banner tells them to sign in again');
  assert.ok(guard.includes("link.href = '/login?next='"), 'banner links back to the page they were on');
  assert.ok(!guard.includes('__chloePreviewBypass'), 'no stale preview flag name left');
  assert.ok(guard.includes('__couplesPreviewBypass'), 'banner respects the preview bypass');
  assert.ok(guard.includes("response.status === 401"), 'banner fires on the expired-session 401');
});
