/* MONBLO!! single-file build: inlines CSS, images, icons and JS into
   dist/MONBLO.html. No external request remains after the build. */
const fs = require('fs');
const read = (p) => fs.readFileSync(p, 'utf8');
const b64 = (p) => fs.readFileSync(p).toString('base64');
const mime = (p) => p.endsWith('.webp') ? 'image/webp' : p.endsWith('.png') ? 'image/png' : 'image/jpeg';
const dataUri = (p) => `data:${mime(p)};base64,${b64(p)}`;

let html = read('index.html');
let css = read('src/style.css');
// inline the arena background used from CSS
css = css.replace(/url\('\.\.\/assets\/arena\.webp'\)/, `url('${dataUri('assets/arena.webp')}')`);
html = html.replace('<link rel="stylesheet" href="src/style.css">', `<style>${css}</style>`);

// page icons (favicon / apple-touch / in-game marks)
for (const f of ['favicon-16.png', 'favicon-32.png', 'icon-180.png', 'icon-192.webp', 'home-wordmark.webp']) {
  html = html.split(`assets/icon/${f}`).join(dataUri(`assets/icon/${f}`));
}

const art = {};
for (const n of ['ice', 'lava', 'dragon']) art[n] = dataUri('assets/' + n + '-hi.webp');
html = html.replace('<script src="src/data.js"></script>', `<script>window.MONBLO_ART=${JSON.stringify(art)};</script>\n<script>${read('src/data.js')}</script>`);
// Optional locally supplied, license-cleared D8 samples; no network dependency.
if (fs.existsSync('assets/se-map.json')) {
  const map=JSON.parse(read('assets/se-map.json')), sounds={};
  for(const name of new Set(Object.values(map).flat())) {
    if(!/^se[0-9]{2}\.mp3$/.test(name))throw Error('Invalid sample name');
    sounds[name]=b64('assets/se/'+name);
  }
  html=html.replace('<script src="src/audio.js"></script>', '<script>window.MONBLO_SE_MAP='+JSON.stringify(map)+';window.MONBLO_SE='+JSON.stringify(sounds)+';</script>\n<script src="src/audio.js"></script>');
}
for (const n of ['bridge', 'i18n', 'glyphs', 'art', 'engine', 'render', 'monsters', 'fx', 'audio', 'input', 'app']) {
  html = html.replace(`<script src="src/${n}.js"></script>`, `<script>${read('src/' + n + '.js')}</script>`);
}
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/MONBLO.html', html);
// Capacitor / WKWebView load webDir/index.html; keep that entry point one line.
fs.writeFileSync('dist/index.html',
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<title>MONBLO!!</title><style>html,body{margin:0;height:100%;background:#04080f}</style>' +
  '<script>location.replace("MONBLO.html")</script>\n');
console.log('dist/MONBLO.html', (fs.statSync('dist/MONBLO.html').size / 1048576).toFixed(2) + 'MB');
