/* No.001-C security / packaging checks: no network, no dynamic code, no
   foreign email, storage keys always namespaced, built HTML self-contained. */
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'src');
const sources = fs.readdirSync(srcDir).filter((f) => f.endsWith('.js'))
  .map((f) => ({ file: 'src/' + f, text: fs.readFileSync(path.join(srcDir, f), 'utf8') }));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(srcDir, 'style.css'), 'utf8');

test('C: sources make no network calls', () => {
  const bad = [/\bfetch\s*\(/, /XMLHttpRequest/, /\bWebSocket\b/, /sendBeacon/, /importScripts/, /EventSource/];
  for (const { file, text } of sources) {
    for (const re of bad) a.ok(!re.test(text), file + ' matches ' + re);
  }
});

test('C: no dynamic code evaluation or document.write', () => {
  const bad = [/\beval\s*\(/, /new\s+Function\s*\(/, /document\.write\s*\(/, /setTimeout\s*\(\s*['"]/];
  for (const { file, text } of sources) {
    for (const re of bad) a.ok(!re.test(text), file + ' matches ' + re);
  }
});

test('C: no external URL anywhere in the game', () => {
  for (const { file, text } of sources) a.ok(!/https?:\/\//.test(text), file);
  a.ok(!/https?:\/\//.test(html), 'index.html');
  a.ok(!/https?:\/\//.test(css), 'style.css');
});

test('C: innerHTML only receives static strings or dictionary text', () => {
  for (const { file, text } of sources) {
    for (const line of text.split('\n')) {
      const m = line.match(/\.innerHTML\s*=\s*(.*)$/);
      if (!m) continue;
      const rhs = m[1].trim();
      a.ok(/^('|this\.t\()/.test(rhs), file + ': ' + line.trim());
    }
  }
});

test('C: every localStorage key is namespaced with monblo.', () => {
  for (const { file, text } of sources) {
    for (const m of text.matchAll(/localStorage\.(?:get|set|remove)Item\(\s*'([^']+)'/g)) {
      a.ok(m[1].startsWith('monblo.'), file + ' key ' + m[1]);
    }
  }
});

test('C: the Content-Security-Policy blocks network access', () => {
  const m = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
  a.ok(m, 'CSP meta present');
  a.ok(/connect-src 'none'/.test(m[1]));
  a.ok(/default-src 'none'/.test(m[1]));
  a.ok(/script-src[^;]*'self'/.test(m[1]), 'local source scripts allowed, remote not');
  a.ok(!/https?:/.test(m[1]), 'no remote origin in the policy');
});

test('C: built single file is self-contained', () => {
  const dist = path.join(root, 'dist', 'MONBLO.html');
  if (!fs.existsSync(dist)) {
    require('child_process').execFileSync(process.execPath, [path.join(root, 'build.js')], { cwd: root });
  }
  a.ok(fs.existsSync(dist), 'dist/MONBLO.html should exist');
  const built = fs.readFileSync(dist, 'utf8');
  a.ok(!/<script[^>]+src=/.test(built), 'no external script');
  a.ok(!/<link[^>]+href="assets\//.test(built), 'no external stylesheet/assets');
  a.ok(!/src="assets\//.test(built), 'no external image src');
  a.ok(/data:image\/webp;base64,/.test(built), 'art inlined');
  a.ok(built.includes('MONBLO_NATIVE_CONTRACT') || built.includes('MonbloBridge'), 'bridge inlined');
  a.ok(!/https?:\/\//.test(built), 'no external URL in the build');
});
