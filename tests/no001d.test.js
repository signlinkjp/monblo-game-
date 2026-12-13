'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('D: every locked WebGL cell is opaque, active and ghost still drawn',()=>{
 const sandbox={MonbloData:require('../src/data.js')};vm.createContext(sandbox);vm.runInContext(read('src/render.js'),sandbox);
 const renderer=sandbox.BoardRenderer.prototype;
 const game={width:3,height:2,board:[[0,-1,5],[-1,3,-1]],status:'playing',piece:{id:1,x:0,y:1,shape:[[0,0]]},ghost(){return {id:1,x:1,y:0,shape:[[0,0]]}}};
 const data=renderer.build(game,0), types=[];for(let i=0;i<data.length;i+=78){types.push([data[i+7],data[i+8]]);}
 assert.equal(types.filter(x=>x[1]===1&&x[0]===1).length,3);
 assert.equal(types.filter(x=>x[1]===0).length,3);assert.equal(types.filter(x=>x[1]===2).length,1);assert.equal(types.filter(x=>x[1]===3).length,1);
});
test('D: seven weapon and special names are katakana, bosses too; shapes unchanged',()=>{
 const d=require('../src/data.js');for(const w of d.WEAPONS){assert.match(w.name,/^[ァ-ヺー]+$/u);assert.match(w.special,/^[ァ-ヺー]+$/u);assert.ok(w.nameEn&&w.specialEn);assert.equal(w.shape.length,4);}
 for(const b of d.BOSSES)assert.match(b.name,/^[ァ-ヺー]+$/u);
});
test('D: BGM oscillators do not use the SE voice gate',()=>{
 const sandbox={setTimeout:()=>0,clearInterval:()=>{},setInterval:()=>1};vm.createContext(sandbox);vm.runInContext(read('src/audio.js'),sandbox);
 const s=new sandbox.MonbloSound.Sound({});let started=0;
 const param={value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}};
 const gain=()=>({gain:param,connect(){return this}});
 s.ctx={state:'running',currentTime:1,createGain:gain,createOscillator(){return {frequency:param,detune:{value:0},connect(){return this},start(){started++},stop(){}}}};
 s.unlocked=true;s.seOn=false;s.bgmGain=gain();s.seGain=gain();
 s.osc('sine',110,110,.3,.1,0,0,s.bgmGain);assert.equal(started,1);
 s.osc('sine',110,110,.3,.1);assert.equal(started,1);
 s.nextNoteTime=-100;s.scheduleBgm();assert.ok(started>1&&started<20);
});
test('D: sword has only three active buttons; next uses shape without text',()=>{
 const h=read('index.html'),a=read('src/app.js'),s=h.match(/<div class="swordPad"[\s\S]*?<\/div>/)[0];
 assert.equal((s.match(/<button /g)||[]).length,3);
 for(const id of ['left','right','launch'])assert.ok(s.includes('id="'+id+'"'));
 assert.ok(a.includes('row.append(cv);'));assert.ok(!a.includes('row.append(cv, sp)'));
});
