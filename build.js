const fs=require('fs');
const read=p=>fs.readFileSync(p,'utf8');
const b64=p=>fs.readFileSync(p).toString('base64');
const mime=p=>p.endsWith('.webp')?'image/webp':p.endsWith('.png')?'image/png':'image/jpeg';

let html=read('index.html');
let css=read('src/style.css');
// inline the arena background used from CSS
css=css.replace(/url\('assets\/arena\.webp'\)/,`url('data:${mime('assets/arena.webp')};base64,${b64('assets/arena.webp')}')`);
html=html.replace('<link rel="stylesheet" href="src/style.css">',`<style>${css}</style>`);

const art={};
for(const n of ['ice','lava','dragon']) art[n]=`data:${mime('assets/'+n+'-hi.webp')};base64,${b64('assets/'+n+'-hi.webp')}`;
html=html.replace('<script src="src/data.js"></script>',`<script>window.MONBLO_ART=${JSON.stringify(art)};</script>\n<script>${read('src/data.js')}</script>`);
for(const n of ['i18n','glyphs','art','engine','render','monsters','fx','audio','input','app']){
  html=html.replace(`<script src="src/${n}.js"></script>`,`<script>${read('src/'+n+'.js')}</script>`);
}
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/MONBLO.html',html);
console.log('dist/MONBLO.html', (fs.statSync('dist/MONBLO.html').size/1048576).toFixed(2)+'MB');
