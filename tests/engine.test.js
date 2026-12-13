/* No.001-A regression suite (the 18 original items).
   Three expectations moved because No.001-B adds the weapon damage multiplier
   (spear x1.10 / shield x0.75) and 4-line base 95 (was 170); the A base table is
   verified separately by "A base damage table 18/48/95/170 (no multiplier)". */
const {test}=require('node:test');const a=require('node:assert/strict');const {Game,WEAPONS,BOSSES,rotate}=require('../src/engine');const make=()=>new Game({rng:()=>.5});
test('seven unique four-cell weapons',()=>{a.equal(WEAPONS.length,7);for(const w of WEAPONS)a.equal(new Set(w.shape.map(String)).size,4);});
test('spawn at bottom; automatic gravity up',()=>{let g=make(),y=g.piece.y;g.tick(g.speed);a.equal(g.piece.y,y-1);});
test('walls reject movement',()=>{let g=make();while(g.move(-1));a.equal(g.move(-1),false);a.equal(g.piece.x,0);});
test('rotation preserves cells and full cycle',()=>{for(const w of WEAPONS){let s=w.shape;for(let i=0;i<4;i++)s=rotate(s);a.deepEqual(s.map(String).sort(),w.shape.map(String).sort());}});
test('launch locks at ceiling and new piece spawns',()=>{let g=make();g.launch();a.ok(g.board[0].some(v=>v>=0));a.ok(g.piece.y>10);});
test('ghost matches top landing',()=>{let g=make(),p=g.ghost();a.equal(p.y,0);a.equal(g.valid({...p,y:-1}),false);});
function clearOne(g){g.board[0].fill(0);g.board[0][0]=-1;g.board[0][1]=-1;g.piece={id:1,shape:WEAPONS[1].shape,x:0,y:0};g.lock();}
test('line clear pulls remaining blocks upward and attacks',()=>{let g=make();clearOne(g);a.equal(g.lines,1);a.equal(g.bossHP,80);a.equal(g.board[0][0],1);a.ok(g.board.at(-1).every(v=>v===-1));});
test('two lines simultaneous',()=>{let g=make();for(let y=0;y<2;y++){g.board[y].fill(0);g.board[y][0]=g.board[y][1]=-1;}g.piece={id:1,shape:WEAPONS[1].shape,x:0,y:0};g.lock();a.equal(g.lines,2);a.equal(g.bossHP,47);});
test('four lines simultaneous',()=>{let g=make();g.bossHP=90;for(let y=0;y<4;y++){g.board[y].fill(2);g.board[y][0]=-1;}g.piece={id:0,shape:[[0,0],[0,1],[0,2],[0,3]],x:0,y:0};g.lock();a.equal(g.lines,4);a.equal(g.lastAttack.special,true);a.equal(g.lastAttack.damage,170);a.equal(g.bossIndex,1);});
test('combo grows and nonclear resets',()=>{let g=make();clearOne(g);g.board[0].fill(-1);clearOne(g);a.equal(g.combo,2);a.equal(g.bossHP,56);g.launch();a.equal(g.combo,0);});
test('boss progression and victory',()=>{let g=make();for(let i=0;i<3;i++){a.equal(g.bossIndex,i);g.hitBoss(BOSSES[i].hp);}a.equal(g.status,'won');});
test('unguarded attack',()=>{let g=make();g.attackClock=g.boss.interval-1;g.tick(1);a.equal(g.playerHP,88);});
test('guard reduces damage',()=>{let g=make();g.setGuard(true);g.guardMs=1000;g.enemyAttack();a.equal(g.playerHP,97);});
test('perfect guard counters',()=>{let g=make();g.setGuard(true);g.enemyAttack();a.equal(g.playerHP,100);a.equal(g.bossHP,88);});
test('zero hp loses',()=>{let g=make();g.playerHP=1;g.enemyAttack();a.equal(g.status,'lost');});
test('blocked spawn loses',()=>{let g=make();g.board.at(-1).fill(0);g.spawn();a.equal(g.status,'lost');});
test('reset after loss',()=>{let g=make();g.playerHP=0;g.status='lost';g.reset();a.equal(g.playerHP,100);a.equal(g.status,'playing');});
test('bag yields all seven per cycle',()=>{let g=make();let ids=[g.piece.id,...g.queue];while(ids.length<7)ids.push(g.draw());a.equal(new Set(ids).size,7);});
