import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('hub hero shows Alex and Chloe banner photo', () => {
  assert.ok(existsSync(path.join(root, 'assets/images/alex-chloe-banner.jpg')), 'banner image is missing');
  const polish = read('assets/css/site-polish.css');
  assert.ok(polish.includes('url(/assets/images/alex-chloe-banner.jpg?v=1)'), 'hero photo does not use the banner image');
  // The photo is 4:3 with the two faces at opposite corners, so it is
  // shown whole (contain) — cover cropped Chloe out of frame.
  assert.ok(polish.includes('background-size: contain'), 'hero photo is not shown whole');
  assert.ok(!polish.includes('background-size: cover'), 'hero still crops the banner');
  assert.ok(!polish.includes('background: linear-gradient(180deg, #f6d9e8, #fdeef4)'), 'hero still has the plain gradient instead of the photo');
  const bundle = read('assets/css/site-bundle.css');
  assert.ok(bundle.includes('url(/assets/images/alex-chloe-banner.jpg?v=1)'), 'bundle does not carry the banner rule');
});

test('banner image is precached and the bundle version matches the pages', () => {
  const sw = read('sw.js');
  assert.ok(sw.includes("'/assets/images/alex-chloe-banner.jpg?v=1'"), 'precache is missing the banner image');
  assert.ok(sw.includes("'/assets/css/site-bundle.css?v=7'"), 'precache still points at the old bundle');
  assert.ok(read('index.html').includes('site-bundle.css?v=7'), 'index still loads the old bundle');
});
