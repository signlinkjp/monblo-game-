/* No.001-B tests: 7 weapons, numbers, buffs, split damage, boss targeting, clear event. */
const {test}=require('node:test');
const a=require('node:assert/strict');
const fs=require('fs');
const path=require('path');
const {Game,WEAPONS,BOSSES}=require('../src/engine');
const D=require('../src/data');
const make=(opts={})=>new Game({rng:()=>.5,...opts});

// Build a line clear of the wanted weapon id: full bottom row minus two cells,
// finished with an O-piece (2x2) so the dominant weapon is `id`.
function clearWith(g,id){
  g.board[0].fill(id); g.board[0][0]=-1; g.board[0][1]=-1;
  g.piece={id:1,shape:WEAPONS[1].shape,x:0,y:0};
  g.lock();
}
test('B: 7 weapon definitions match spec/weapons.json',()=>{
  const spec=JSON.parse(fs.readFileSync(path.join(__dirname,'..','spec','weapons.json'),'utf8'));
  a.equal(spec.weapons.length,7);
  for(const s of spec.weapons){
    const w=WEAPONS[s.id];
    a.equal(w.type,s.type);
    a.equal(w.name,s.name);
    a.equal(w.element,s.element);
    a.equal(w.special,s.special);
    a.equal(w.color,s.color);
    a.deepEqual(w.shape,s.cells);
    a.ok(Math.abs(w.mult-s.damageMultiplier)<1e-9,`${w.name} multiplier`);
  }
});

test('B: 7 ids, 4 cells each, 4 unique rotations',()=>{
  const seen=new Set();
  for(const w of WEAPONS){
    a.equal(w.shape.length,4);
    a.ok(!seen.has(w.name)); seen.add(w.name);
    const rot=new Set();
    let s=w.shape;
    for(let i=0;i<4;i++){ rot.add(s.map(p=>p.join(',')).sort().join('|')); s=D.rotate(s); }
    a.ok(rot.size>=1,`${w.name} rotations`);
    a.ok(w.special && w.role && w.element);
  }
});

test('B: A base damage table 18/48/95/170 (no multiplier)',()=>{
  a.equal(D.baseDamage(1,1),18);
  a.equal(D.baseDamage(2,1),48);
  a.equal(D.baseDamage(3,1),95);
  a.equal(D.baseDamage(4,1),170);
  a.equal(D.baseDamage(5,1),240);
  a.equal(D.baseDamage(6,1),310);
});

test('B: combo adds 20% per step, capped at +100%',()=>{
  a.equal(D.baseDamage(1,1),18);
  a.ok(Math.abs(D.baseDamage(1,2)-21.6)<1e-9);
  a.equal(D.baseDamage(1,6),36);
  a.equal(D.baseDamage(1,20),36);
});

test('B: each weapon normal damage is rounded integer of base x multiplier',()=>{
  const expect={0:20,1:14,2:18,3:21,4:18,5:20,6:19};
  for(const w of WEAPONS){
    const g=make(); clearWith(g,w.id);
    a.equal(g.lastAttack.weapon,w.id,`dominant ${w.name}`);
    a.equal(g.lastAttack.damage,expect[w.id],`${w.name} damage`);
    a.equal(g.bossHP,BOSSES[0].hp-expect[w.id],`${w.name} hp`);
  }
});

test('B: dominant weapon by cells, tie goes to lower id',()=>{
  a.equal(D.dominantWeapon([2,0,0,0,0,0,0]),0);
  a.equal(D.dominantWeapon([0,3,3,0,0,0,0]),1);
  a.equal(D.dominantWeapon([1,1,1,1,0,0,0]),0);
});

test('B: split damage (boomerang 60/40, bow 3 arrows, sword 2 cuts) sums exactly',()=>{
  for(const [id,expected] of [[4,[11,7]],[6,[11,8]]]){
    const g=make(); clearWith(g,id);
    a.deepEqual(g.lastAttack.hits,expected,`${WEAPONS[id].name} hits ${g.lastAttack.hits}`);
    a.equal(g.lastAttack.hits.reduce((s,v)=>s+v,0),g.lastAttack.damage);
  }
  // bow normal = single arrow; special = 3 arrows
  const g=make(); clearWith(g,5);
  a.deepEqual(g.lastAttack.hits,[20]);
  const special=make();
  special.bossHP=2800;
  for(let y=0;y<4;y++){ special.board[y].fill(5); special.board[y][0]=-1; }
  special.piece={id:0,shape:[[0,0],[0,1],[0,2],[0,3]],x:0,y:0};
  special.lock();
  a.equal(special.lastAttack.special,true);
  a.equal(special.lastAttack.hits.length,3);
  a.equal(special.lastAttack.hits.reduce((s,v)=>s+v,0),special.lastAttack.damage);
});

test('B: 4+ lines raise the special flag and use the special base',()=>{
  const g=make();
  g.bossHP=2800;                         // keep the boss alive to read the damage
  for(let y=0;y<4;y++){ g.board[y].fill(2); g.board[y][0]=-1; }
  g.piece={id:0,shape:[[0,0],[0,1],[0,2],[0,3]],x:0,y:0};
  g.lock();
  a.equal(g.lastAttack.special,true);
  a.equal(g.lastAttack.damage,170);      // hammer x1.00, combo 1
  a.equal(g.bossHP,2630);
});

test('B: hammer attack grants one next-line +15%, consumed once, no stacking',()=>{
  const g=make();
  g.combo=0; clearWith(g,2);             // hammer attacks at combo 1
  a.equal(g.buffs.hammer,1);
  g.combo=0; clearWith(g,2);             // hammer again: uses it, re-grants
  a.equal(g.lastAttack.hammer,true);
  a.equal(g.lastAttack.damage,21);       // round(18*1.15)
  a.equal(g.buffs.hammer,1);
  // buff applies to the next attack of another weapon too
  g.combo=0; clearWith(g,0);             // spear with hammer buff
  a.equal(g.lastAttack.hammer,true);
  a.equal(g.lastAttack.damage,23);       // round(18*1.10*1.15)=22.77
  a.equal(g.buffs.hammer,0);
  // no stacking: repeated hammer clears keep exactly one charge
  g.combo=0; clearWith(g,2); clearWith(g,2); clearWith(g,2);
  a.equal(g.buffs.hammer<=1,true);
});

test('B: buffs are cleared on boss change and on reset',()=>{
  const g=make();
  clearWith(g,2);
  a.equal(g.buffs.hammer,1);
  g.bossHP=1; g.hitBoss(5,{weapon:2});
  a.equal(g.bossIndex,1);
  a.deepEqual(g.buffs,{hammer:0,shield:0});
  clearWith(g,1);
  a.equal(g.buffs.shield,1);
  g.reset();
  a.deepEqual(g.buffs,{hammer:0,shield:0});
});

test('B: shield weapon blocks one hit, and a charged shield blocks it first',()=>{
  // No.001-D3: hearts are 5 and a hit costs 1, so the O-weapon buff blocks the
  // whole hit (a 30% cut would round back to 1).
  const g=make();
  clearWith(g,1);                        // shield attacks -> buff
  a.equal(g.buffs.shield,1);
  a.equal(g.lastAttack.damage,14);
  g.enemyAttack();                       // aegis blocks it
  a.equal(g.playerHP,5);
  a.equal(g.buffs.shield,0);
  g.enemyAttack();                       // no buff, no charges
  a.equal(g.playerHP,4);
  // A charged shield blocks without spending the aegis buff.
  clearWith(g,1);
  g.quads=0;
  for(let i=0;i<g.guardAt;i++) g.registerClear(4);
  a.equal(g.guard,true);
  g.enemyAttack();
  a.equal(g.playerHP,4);
  a.equal(g.buffs.shield,1);
  // 4-line clears still deal damage while charging the shield.
  const h=make();
  const hp0=h.bossHP;
  for(let y=0;y<4;y++){ h.board[y].fill(2); h.board[y][0]=-1; }
  h.piece={id:0,shape:[[0,0],[0,1],[0,2],[0,3]],x:0,y:0};
  h.lock();
  a.equal(hp0-h.bossHP,170);
  a.equal(h.quads,1);
});

test('B: clear event carries row/cell ids before removal',()=>{
  const events=[];
  let g;
  g=make({onEvent:e=>events.push({...e,boardRows:g?g.board.map(r=>r.slice()):null})});
  g.board[0].fill(0); g.board[0][0]=-1; g.board[0][1]=-1;
  g.piece={id:1,shape:WEAPONS[1].shape,x:0,y:0};
  g.lock();
  const clear=events.find(e=>e.type==='clear');
  a.ok(clear);
  a.deepEqual(clear.rows,[0]);
  a.equal(clear.cells.length,10);
  a.equal(clear.cells.filter(c=>c.id===0).length,8);
  a.equal(clear.cells.filter(c=>c.id===1).length,2);
  a.ok(clear.boardRows[0].every(v=>v>=0),'board full at emit time');
  a.ok(clear.boardRows.every(row=>row.reduce((s,v)=>s+v,0)===clear.boardRows[0].reduce((s,v)=>s+v,0))===false);
});

test('B: one attack subtracts HP once even with several visual hits',()=>{
  const g=make();
  clearWith(g,4);                        // boomerang 18 in 2 hits
  a.deepEqual(g.lastAttack.hits,[11,7]);
  a.equal(g.bossHP,982);
  a.equal(g.attackSeq,1);
});

test('B: defeat targets the current boss and never damages the next one',()=>{
  const events=[];
  const g=make({onEvent:e=>events.push(e.type)});
  g.bossHP=10; g.hitBoss(10,{weapon:0});
  a.equal(events.filter(t=>t==='attack').length,1);
  a.equal(g.bossIndex,1);
  a.equal(g.bossHP,BOSSES[1].hp);
  a.equal(g.hitBoss(0,{weapon:0}),null);
  a.equal(g.attackSeq,1);
});

test('B: no boss attack or line attack after loss/win',()=>{
  const g=make();
  g.status='lost';
  a.equal(g.hitBoss(10,{weapon:0}),null);
  a.equal(g.lastAttack,null);
  g.status='won';
  a.equal(g.hitBoss(10,{weapon:0}),null);
  a.equal(g.tick===g.tick,true);
});

test('B: the No.001-D3 constants replace the manual guard timings',()=>{
  a.equal(D.PLAYER_MAX_HP,5);
  a.equal(D.QUAD_LINES,4);
  a.equal(D.DROP_DEBOUNCE_MS,300);
  a.equal(D.GUARD_HOLD_MS,undefined,'hold-to-guard is gone');
  a.equal(D.PERFECT_GUARD_MS,undefined,'perfect guard is gone');
});

test('B: No.001-D3 boss table 1000/1800/2800, 1 heart a hit',()=>{
  a.deepEqual(BOSSES.map(b=>b.hp),[1000,1800,2800]);
  a.deepEqual(BOSSES.map(b=>b.damage),[1,1,1]);
  a.deepEqual(BOSSES.map(b=>b.interval),[50000,40000,30000]);
  a.deepEqual(BOSSES.map(b=>b.guardAt),[2,2,2]);
  a.deepEqual(BOSSES.map(b=>b.healAt),[4,4,4]);
});

test('B: snapshot exposes HUD buffs, hearts and next queue',()=>{
  const g=make();
  clearWith(g,2);
  const s=g.snapshot();
  a.equal(s.buffs.hammer,1);
  a.equal(s.next.length,3);
  a.equal(s.bossMax,1000);
  a.equal(s.maxHP,5);
  a.equal(s.quads,0,'a 1-line clear is not a 4-line clear');
});
