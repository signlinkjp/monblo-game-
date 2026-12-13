'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const load=(p,ctx)=>{vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..',p),'utf8'),ctx);return ctx;};
test('D1: fixed and active cells render on all seven weapon IDs',()=>{
 const c=load('src/render.js',{MonbloData:require('../src/data.js')});
 const game={width:9,height:16,board:Array.from({length:16},()=>Array(9).fill(-1)),status:'playing',piece:{id:0,x:2,y:15,shape:[[0,0],[1,0],[2,0],[3,0]]},ghost(){return {...this.piece,y:1}}};
 for(let x=0;x<7;x++)game.board[0][x]=x;
 const v=c.BoardRenderer.prototype.build(game,0);
 for(let id=0;id<7;id++)assert.ok(Array.from({length:v.length/78},(_,k)=>k*78).some(k=>v[k+7]===1&&v[k+8]===1&&v[k+10]===id));
});
test('D1: BGM stops queued notes and does not duplicate timers',()=>{
 let starts=0,stops=0,timers=0;
 const c=load('src/audio.js',{setInterval:()=>++timers,clearInterval(){},setTimeout(){}});
 const snd=new c.MonbloSound.Sound({});
 const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const gain=()=>({gain:param(),connect(){return this},disconnect(){}});
 snd.ctx={state:'running',currentTime:1,createGain:gain,createOscillator(){return {frequency:param(),detune:{},connect(){return this},start(){starts++},stop(at){if(at===undefined)stops++},disconnect(){}}}};
 snd.unlocked=true;snd.bgmGain=gain();snd.seGain=gain();snd.seOn=false;
 snd.startBgm(0);assert.ok(starts>0);snd.startBgm(0);assert.equal(timers,1);
 snd.startBgm(1);assert.equal(timers,2);assert.ok(stops>0);assert.equal(snd.bgmIndex,1);
 snd.stopBgm();assert.equal(snd.bgmNodes.size,0);assert.equal(snd.bgmGain.gain.value,0);
 snd.setBgmVolume(.8);assert.equal(snd.bgmGain.gain.value,0);
});
test('D1: fallback initialization caught, handle not a button, NEXT still shape only',()=>{
 const rd=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
 assert.match(rd('src/render.js'),/try \{ this.initGL\(\); \} catch/);
 assert.match(rd('src/style.css'),/\.boardFallback\{position:absolute/);
 assert.equal((rd('index.html').match(/<div class="swordPad"[\s\S]*?<\/div>/)[0].match(/<button /g)||[]).length,3);
 assert.ok(rd('src/app.js').includes('row.append(cv);'));
});