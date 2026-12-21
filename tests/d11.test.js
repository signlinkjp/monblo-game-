const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
test('D11: block-erase chime is bright, combo-climbing and has no sub-bass drop',()=>{
  const s=fs.readFileSync('src/audio.js','utf8');
  a.match(s,/impact\(id, special, combo = 0\)/);
  const imp=s.slice(s.indexOf('impact(id, special'),s.indexOf('guard()'));
  a.match(imp,/const base = 523\.25/);
  a.match(imp,/const scale = \[0, 2, 4, 5, 7, 9, 11, 12\]/);
  a.match(imp,/const step = scale\[/);
  a.doesNotMatch(imp,/heavy \? 130 : 200/);
  a.doesNotMatch(imp,/,\s*40,\s*heavy/);
  const app=fs.readFileSync('src/app.js','utf8');
  a.match(app,/pendingClear = \{ weapon: e\.weapon, special: e\.special, combo: e\.combo, cells \}/);
  a.match(app,/sound\.impact\(e\.weapon, !!pc\.special, pc\.combo\)/);
});
test('D11: BGM is a bright C-major loop with a light C3-A3 bass and no sub kick',()=>{
  const s=fs.readFileSync('src/audio.js','utf8');
  a.match(s,/static get BGM_PROG\(\)/);
  a.match(s,/root: 48, chord: \[60, 64, 67\]/);
  a.match(s,/unit=30\/\[126,144,162\]\[stage\]/);
  a.doesNotMatch(s,/note\(41,\.21,\.18,'sine',400,25\)/);
  a.doesNotMatch(s,/this\.osc\('sine', 40, 30/);
  const roots=[...s.matchAll(/root: (\d+)/g)].map(m=>+m[1]);
  a.equal(roots.length,8);
  a.ok(Math.min(...roots)>=48, roots.join(','));
  const mel=[...s.matchAll(/mel: \[([^\]]+)\]/g)].flatMap(m=>m[1].split(',')).map(Number);
  a.equal(mel.length,64);
  a.ok(mel.filter(n=>n>0).every(n=>n>=72&&n<=91),'melody stays in C5-C6');
});
test('D11: audio unlock, mute, ON/OFF and resume plumbing is unchanged',()=>{
  const s=fs.readFileSync('src/audio.js','utf8');
  a.match(s,/unlock\(\) \{\s*if \(!this\.ctx\)/);
  a.match(s,/if \(this\.ctx\.state !== 'running'\) this\.ctx\.resume\(\)/);
  a.match(s,/lock\(\) \{ if\(this\.sample\('lock'\)\)return/);
  a.match(s,/setBgmEnabled\(v\) \{ this\.bgmOn = !!v;/);
  a.match(s,/setSeEnabled\(v\) \{ this\.seOn=!!v;/);
  a.match(s,/setMuted\(m\) \{ this\.settings\.muted = !!m;/);
});
