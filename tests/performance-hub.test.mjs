import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('hub defers hidden question panel, respects data saver and pauses the offscreen hero', () => {
  const observers = new Map(), listeners = {}, appended = [];
  const hero = {}, panel = { dataset: { questionModule: 'question.js' } };
  let paused;
  class Observer {
    constructor(fn) { this.fn = fn; }
    observe(target) { observers.set(target, this.fn); }
    disconnect() { observers.delete(panel); }
  }
  const document = {
    getElementById(id) {
      if (id === 'hero-calm') return hero;
      if (id === 'wyrQuestion') return { closest: () => panel };
      return null;
    },
    documentElement: { classList: { toggle(key, state) { paused = state; } } },
    addEventListener(key, fn) { listeners[key] = fn; },
    querySelectorAll: () => [],
    createElement: () => ({}),
    head: { appendChild: el => appended.push(el) }
  };
  const window = { IntersectionObserver: Observer, navigator: { connection: { saveData: true } } };
  vm.runInNewContext(read('assets/js/hub-shell.js'), { document, window, IntersectionObserver: Observer });
  listeners.mouseover({ target: { closest: () => ({ getAttribute: () => 'calendar.html' }) } });
  observers.get(panel)([{ isIntersecting: false }]);
  assert.equal(appended.length, 0);
  observers.get(panel)([{ isIntersecting: true }]);
  assert.equal(appended[0].src, 'question.js');
  assert.equal(observers.has(panel), false);
  observers.get(hero)([{ isIntersecting: false }]);
  assert.equal(paused, true);
  document.hidden = true;
  observers.get(hero)([{ isIntersecting: true }]);
  assert.equal(paused, true);
  document.hidden = false;
  listeners.visibilitychange();
  assert.equal(paused, false);
});

test('viewer shares profile reads, warms adjacent images only and clears on close', async () => {
  const source = read('assets/js/gallery.js');
  const images = [], profiles = [], timers = new Map();
  const element = { classList: { add() {}, remove() {} }, removeAttribute() {}, getAttribute() { return this.src; } };
  const context = {
    visiblePhotos: ['a','b','c','d'].map(url => ({ url, uploadedBy: 'A' })),
    currentIndex: 0, lightboxImg: { ...element }, lightboxVideo: element, lightbox: element,
    lightboxName: {}, lightboxPfp: {}, albumName: () => '', itemDate: () => null, itemAlbum: () => '',
    document: {}, navigator: { connection: {} },
    Image: class { set src(value) { images.push(value); } },
    setTimeout(fn) { timers.set(fn, fn); return fn; }, clearTimeout(id) { timers.delete(id); },
    fetch(url) { profiles.push(url); return Promise.resolve({ ok: true, json: () => ({ url: 'avatar' }) }); }
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('const neighbours ='), source.indexOf("document.getElementById('photoPrev').addEventListener")) +
    source.slice(source.indexOf('function closeLightbox()'), source.indexOf("document.getElementById('lightboxClose').addEventListener")), context);
  context.showLightboxPhoto();
  context.warmNeighbours();
  assert.deepEqual(images, ['b', 'd']);
  context.visiblePhotos[2].type = 'video';
  context.movePhoto(1);
  context.warmNeighbours();
  assert.deepEqual(images, ['b','d','a']);
  assert.equal(profiles.length, 1);
  context.navigator.connection.saveData = true;
  context.movePhoto(-1);
  context.warmNeighbours();
  assert.equal(images.length, 3);
  context.closeLightbox();
  assert.equal(timers.size, 0);
  assert.equal(vm.runInContext('neighbours.size + viewerProfiles.size', context), 0);
  context.showLightboxPhoto();
  assert.equal(profiles.length, 2);
});
