import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const widgets = [
  { name: 'bathroom', dir: 'widgets/ubersicht/bathroom.widget' },
  { name: 'mood', dir: 'widgets/ubersicht/mood.widget' },
  { name: 'hide-toggle', dir: 'widgets/ubersicht/hide-toggle.widget' },
];

for (const { name, dir } of widgets) {
  test(`ubersicht ${name} widget exists and is a valid widget module`, () => {
    const src = read(`${dir}/index.jsx`);
    assert.match(src, /chloe-and-alex\.pages\.dev\/api\/trackers|.chloe-alex-widgets-hidden/, 'reads the public trackers summary or the hide flag');
    assert.match(src, /export const command/, 'exports command');
    assert.match(src, /export const refreshFrequency = 5000/, 'refreshes every 5 seconds');
    assert.match(src, /export const updateState/, 'exports updateState');
    assert.match(src, /export const initialState/, 'exports initialState');
    assert.match(src, /export const render/, 'exports render');
    assert.match(src, /export const className/, 'exports className (position)');
    assert.match(src, /from 'uebersicht'/, 'imports from the ubersicht module');
    assert.match(src, /#0d2c44/, 'uses the site navy');
  });

  test(`ubersicht ${name} widget has a downloadable zip`, () => {
    const zipPath = join(root, `${dir}.zip`);
    assert.ok(existsSync(zipPath), `${dir}.zip exists`);
    const buf = readFileSync(zipPath);
    assert.equal(buf.subarray(0, 2).toString('latin1'), 'PK', 'zip starts with PK magic');
    assert.ok(buf.length > 1000, 'zip is not empty');
    assert.ok(buf.includes(`${name}.widget/index.jsx`), 'zip contains the widget index.jsx');
  });
}

test('ubersicht bathroom widget toggles via a direct API POST', () => {
  const src = read('widgets/ubersicht/bathroom.widget/index.jsx');
  assert.match(src, /api\/question-room/, 'posts to the question-room API');
  assert.match(src, /action: 'bathroom'/, 'posts a bathroom action');
  assert.match(src, /user: USER/, 'posts for the configured user');
  assert.match(src, /const USER = 'Alex'/, 'configured for Alex');
  assert.match(src, /run\('curl -s -X POST /, 'runs the POST with curl on click');
  assert.match(src, /optimisticAway/, 'shows the new state immediately after a tap');
});

test('ubersicht mood widget opens the mood page on click', () => {
  const src = read('widgets/ubersicht/mood.widget/index.jsx');
  assert.match(src, /mood\.html/, 'knows the mood page');
  assert.match(src, /run\('open ' \+ MOOD_PAGE\)/, 'opens the mood page on click');
});

test('ubersicht mood widget logs a mood from the widget itself', () => {
  const src = read('widgets/ubersicht/mood.widget/index.jsx');
  assert.match(src, /api\/question-room/, 'posts to the question-room API');
  assert.match(src, /action: 'mood'/, 'posts a mood action');
  assert.match(src, /user: USER/, 'posts for the configured user');
  assert.match(src, /const USER = 'Alex'/, 'configured for Alex');
  assert.match(src, /run\('curl -s -X POST /, 'runs the POST with curl on tap');
  assert.match(src, /stopPropagation/, 'a mood tap does not also open the mood page');
  assert.match(src, /justLogged/, 'shows the logged mood right away');
  for (const emoji of ['🥰', '😊', '💛', '🌙', '🤔', '😤', '😔', '😢', '😰', '😠', '😞', '😶', '😭']) {
    assert.ok(src.includes(emoji), `picker includes ${emoji}`);
  }
});

test('ubersicht bathroom and mood widgets hide when the flag file exists', () => {
  for (const name of ['bathroom', 'mood']) {
    const src = read(`widgets/ubersicht/${name}.widget/index.jsx`);
    assert.match(src, /.chloe-alex-widgets-hidden/, `${name} knows the hide flag file`);
    assert.match(src, /test -f .*FLAG.*&& echo HIDDEN \|\| curl/, `${name} checks the flag before fetching`);
    assert.match(src, /if \(hidden\) return \(<div \/>\)/, `${name} renders nothing while hidden`);
  }
});

test('ubersicht hide-toggle widget flips the flag file', () => {
  const src = read('widgets/ubersicht/hide-toggle.widget/index.jsx');
  assert.match(src, /bottom: 100px;/, 'sits above the Dock (task bar) at the bottom of the desktop');
  assert.match(src, /left: 20px;/, 'sits at the left of the desktop');
  assert.match(src, /test -f .*FLAG.*&& rm .*FLAG.*\|\| touch .*FLAG/, 'tap writes or removes the flag file');
  assert.match(src, /Hide trackers/, 'offers to hide the trackers');
  assert.match(src, /Show trackers/, 'offers to show them again');
  const zipPath = join(root, 'widgets/ubersicht/hide-toggle.widget.zip');
  assert.ok(existsSync(zipPath), 'hide-toggle.widget.zip exists');
  const buf = readFileSync(zipPath);
  assert.equal(buf.subarray(0, 2).toString('latin1'), 'PK', 'zip starts with PK magic');
  assert.ok(buf.includes('hide-toggle.widget/index.jsx'), 'zip contains the widget index.jsx');
});

test('ubersicht bathroom and mood widgets use the site gold', () => {
  for (const name of ['bathroom', 'mood']) {
    assert.match(read(`widgets/ubersicht/${name}.widget/index.jsx`), /#f6d365/, `${name} uses the site gold`);
  }
});

test('widgets page offers the ubersicht widgets and setup', () => {
  const page = read('widgets.html');
  assert.match(page, /widgets\/ubersicht\/bathroom\.widget\.zip/, 'page links the bathroom zip');
  assert.match(page, /widgets\/ubersicht\/mood\.widget\.zip/, 'page links the mood zip');
  assert.match(page, /widgets\/ubersicht\/bathroom\.widget\/index\.jsx/, 'page offers the bathroom script copy');
  assert.match(page, /widgets\/ubersicht\/mood\.widget\/index\.jsx/, 'page offers the mood script copy');
  assert.match(page, /Set them up — Mac \(Übersicht\)/, 'page has Übersicht setup steps');
  assert.match(page, /interaction shortcut/, 'page explains the interaction shortcut');
  assert.match(page, /Accessibility/, 'page explains the Accessibility requirement');
  assert.match(page, /ScriptWidget/, 'page still documents ScriptWidget');
});

test('widgets page has a hide toggle for the install command', () => {
  const page = read('widgets.html');
  assert.match(page, /id="install-command"/, 'install section has an id to hide');
  assert.match(page, /id="installToggle"/, 'toggle button exists');
  assert.match(page, /position: fixed;\s+left: 16px;\s+bottom: 16px/, 'toggle stays fixed bottom-left');
  assert.match(page, /#install-command\.is-hidden \{\s+display: none;/, 'hidden state hides the section');
  assert.match(page, /chloe-alex-hide-install-command/, 'choice is remembered across visits');
  assert.match(page, /var\(--couple-panel, var\(--surface\)\)/, 'toggle follows the site theme');
  assert.match(page, /html\[data-quiet-days="on"\] \.install-toggle/, 'toggle follows quiet mode');
  assert.doesNotMatch(page, /dark-mode|darkMode/, 'no dark-mode rule left on the widgets page');
});

test('ubersicht one-command install script is safe and complete', () => {
  const src = read('widgets/ubersicht/install.sh');
  assert.match(src, /^#!\/bin\/bash/, 'has a bash shebang');
  assert.match(src, /set -e/, 'stops on the first failure');
  assert.match(src, /tracesof\.net\/uebersicht\/releases\/Uebersicht-1\.6\.82\.app\.zip/, 'downloads Übersicht from its official site');
  assert.match(src, /brew install --cask ubersicht/, 'prefers Homebrew when it is there');
  assert.match(src, /SITE="https:\/\/chloe-and-alex\.pages\.dev"/, 'points at our site');
  assert.match(src, /\$SITE\/widgets\/ubersicht\/bathroom\.widget\.zip/, 'downloads the bathroom widget from our site');
  assert.match(src, /\$SITE\/widgets\/ubersicht\/mood\.widget\.zip/, 'downloads the mood widget from our site');
  assert.match(src, /\$SITE\/widgets\/ubersicht\/hide-toggle\.widget\.zip/, 'downloads the hide-toggle widget from our site');
  assert.match(src, /sed -i '' "s\/const USER = 'Alex'\/const USER = '\$NAME'\/"/, 'sets the widgets up for the named person');
  assert.match(src, /GettingStarted\.jsx/, 'drops the example widget');
  assert.match(src, /open -a Übersicht/, 'launches Übersicht at the end');
  assert.match(src, /NAME.*Chloe.*Alex/, 'only accepts Chloe or Alex');
});

test('ubersicht zips match the widget folders (no stale Charlotte code)', async () => {
  // The zips are what the installer downloads, so they must be rebuilt
  // from the folders — the old zips still held the Charlotte- widgets
  // (charlotte-3ts.pages.dev, Luke/Charlotte) long after the folders
  // were renamed. This pins them equal and Charlotte-free.
  const { inflateRawSync } = await import('node:zlib');
  const { readdirSync, statSync } = await import('node:fs');
  const readZipText = (zipPath, entryName) => {
    const buf = readFileSync(zipPath);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    assert.notEqual(eocd, -1, 'no End Of Central Directory record found');
    const count = buf.readUInt16LE(eocd + 10);
    let p = buf.readUInt32LE(eocd + 16);
    for (let n = 0; n < count; n++) {
      const nameLen = buf.readUInt16LE(p + 28);
      const extraLen = buf.readUInt16LE(p + 30);
      const commentLen = buf.readUInt16LE(p + 32);
      const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
      const method = buf.readUInt16LE(p + 10);
      const compressedSize = buf.readUInt32LE(p + 20);
      const local = buf.readUInt32LE(p + 42);
      const dataStart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(dataStart, dataStart + compressedSize);
      if (name === entryName) return (method === 8 ? inflateRawSync(raw) : raw).toString('utf8');
      p += 46 + nameLen + extraLen + commentLen;
    }
    assert.fail(`zip is missing ${entryName}`);
  };
  for (const { name, dir } of widgets) {
    const folderSrc = read(`${dir}/index.jsx`);
    const zippedSrc = readZipText(join(root, `${dir}.zip`), `${name}.widget/index.jsx`);
    assert.equal(zippedSrc, folderSrc, `${name}.widget.zip does not match ${dir}/index.jsx — rebuild the zip`);
    for (const bad of ['charlotte', 'charlotte-3ts', 'couples-relationships.pages.dev']) {
      assert.ok(!folderSrc.toLowerCase().includes(bad), `${dir}/index.jsx still mentions ${bad}`);
    }
    assert.ok(folderSrc.includes('chloe-and-alex.pages.dev') || name === 'hide-toggle', `${dir}/index.jsx does not point at our site`);
  }
  // The ScriptWidget sources, KWGT builder, install script and widgets
  // page must be converted too — only the site's own session key
  // (charlotte-user) is deliberately kept.
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
  for (const file of walk(join(root, 'widgets'))) {
    if (/\.(zip|kwgt|jpg)$/.test(file)) continue;
    const src = readFileSync(file, 'utf8');
    for (const bad of ['charlotte-3ts', 'couples-relationships.pages.dev']) {
      assert.ok(!src.includes(bad), `${file} still mentions ${bad}`);
    }
    assert.ok(!/charlotte(?!-user)/i.test(src), `${file} still mentions Charlotte`);
  }
  const page = read('widgets.html');
  assert.ok(!/charlotte(?!-user)/i.test(page), 'widgets.html still mentions Charlotte');
  assert.ok(!page.includes('couples-relationships.pages.dev'), 'widgets.html still points at the old host');
});
