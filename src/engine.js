(function(root){'use strict';
const WEAPONS=[
 {name:'蒼晶剣',color:'#56c8e7',shape:[[0,0],[1,0],[2,0],[3,0]],symbol:'blade'},
 {name:'守護盾',color:'#c5a66b',shape:[[0,0],[1,0],[0,1],[1,1]],symbol:'shield'},
 {name:'紫鋼槌',color:'#a498cf',shape:[[0,0],[1,0],[2,0],[1,1]],symbol:'hammer'},
 {name:'紅銅斧',color:'#c67c62',shape:[[0,0],[0,1],[0,2],[1,2]],symbol:'axe'},
 {name:'銀鉤剣',color:'#a9b8cb',shape:[[1,0],[1,1],[0,2],[1,2]],symbol:'hook'},
 {name:'翡翠蛇剣',color:'#6cb89d',shape:[[1,0],[2,0],[0,1],[1,1]],symbol:'snake'},
 {name:'琥珀雷刃',color:'#e2c16e',shape:[[0,0],[1,0],[1,1],[2,1]],symbol:'bolt'}];
const BOSSES=[{name:'氷牙獣',rank:'小ボス',hp:100,interval:10500,damage:12,asset:'ice'},{name:'溶岩巨人',rank:'中ボス',hp:210,interval:8500,damage:18,asset:'lava'},{name:'紅蓮竜王',rank:'大ボス',hp:360,interval:7000,damage:23,asset:'dragon'}];
const normalize=s=>{let x=Math.min(...s.map(p=>p[0])),y=Math.min(...s.map(p=>p[1]));return s.map(p=>[p[0]-x,p[1]-y]);};
const rotate=s=>normalize(s.map(([x,y])=>[-y,x]));
class Game{
 constructor({width=9,height=16,rng=Math.random,onEvent=()=>{}}={}){Object.assign(this,{width,height,rng,onEvent});this.reset();}
 reset(){this.board=Array.from({length:this.height},()=>Array(this.width).fill(-1));this.bag=[];this.queue=[];this.score=0;this.lines=0;this.combo=0;this.bossIndex=0;this.bossHP=BOSSES[0].hp;this.playerHP=100;this.guard=false;this.guardMs=0;this.attackClock=0;this.fallClock=0;this.status='playing';this.elapsed=0;this.piece=null;this.spawn();this.emit('reset');}
 emit(type,data={}){this.onEvent({type,...data});}
 get boss(){return BOSSES[this.bossIndex];}
 get level(){return this.bossIndex+1;}
 get speed(){return Math.max(210,720-this.bossIndex*100-Math.floor(this.lines/6)*40);}
 draw(){if(!this.bag.length){this.bag=WEAPONS.map((_,i)=>i);for(let i=this.bag.length-1;i>0;i--){const j=Math.floor(this.rng()*(i+1));[this.bag[i],this.bag[j]]=[this.bag[j],this.bag[i]];}}return this.bag.pop();}
 spawn(){while(this.queue.length<4)this.queue.push(this.draw());const id=this.queue.shift(),shape=WEAPONS[id].shape.map(p=>p.slice());this.queue.push(this.draw());const w=1+Math.max(...shape.map(p=>p[0])),h=1+Math.max(...shape.map(p=>p[1]));this.piece={id,shape,x:Math.floor((this.width-w)/2),y:this.height-h};this.fallClock=0;if(!this.valid(this.piece)){this.status='lost';this.emit('lost',{reason:'spawn'});}}
 valid(p){return p.shape.every(([dx,dy])=>{let x=p.x+dx,y=p.y+dy;return x>=0&&x<this.width&&y>=0&&y<this.height&&this.board[y][x]===-1;});}
 move(dx,dy=0){if(this.status!=='playing')return false;let p={...this.piece,x:this.piece.x+dx,y:this.piece.y+dy};if(!this.valid(p))return false;this.piece=p;return true;}
 turn(){if(this.status!=='playing')return false;let shape=rotate(this.piece.shape);for(const [dx,dy] of [[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,1],[0,-1]]){const p={...this.piece,shape,x:this.piece.x+dx,y:this.piece.y+dy};if(this.valid(p)){this.piece=p;this.emit('rotate');return true;}}return false;}
 ghost(){let p={...this.piece};while(this.valid({...p,y:p.y-1}))p.y--;return p;}
 step(){if(this.status!=='playing')return;if(!this.move(0,-1))this.lock();}
 launch(){if(this.status!=='playing')return;let n=0;while(this.move(0,-1))n++;this.score+=n*2;this.lock();}
 setGuard(v){if(this.status!=='playing'){this.guard=false;return;}if(v&&!this.guard){this.guardMs=0;this.emit('guard');}this.guard=!!v;}
 lock(){if(this.status!=='playing'||!this.valid(this.piece))return;for(const [dx,dy] of this.piece.shape)this.board[this.piece.y+dy][this.piece.x+dx]=this.piece.id;this.emit('lock');let cleared=[],kept=[],clearRows=[];for(const [y,row] of this.board.entries()){if(row.every(v=>v>=0)){cleared.push(row);clearRows.push(y);}else kept.push(row);}let n=cleared.length;if(n){this.board=kept.concat(Array.from({length:n},()=>Array(this.width).fill(-1)));this.combo++;this.lines+=n;let counts=Array(7).fill(0);cleared.flat().forEach(v=>counts[v]++);const weapon=counts.indexOf(Math.max(...counts));const damage=Math.round(([0,18,48,95,170][Math.min(n,4)]+Math.max(0,n-4)*70)*(1+Math.min(5,this.combo-1)*.2));this.score+=damage*10;this.hitBoss(damage,{n,weapon,combo:this.combo,clearRows});}else this.combo=0;if(this.status==='playing')this.spawn();}
 hitBoss(damage,details={}){if(this.status!=='playing')return;this.bossHP=Math.max(0,this.bossHP-damage);this.emit('attack',{damage,...details});if(this.bossHP===0){this.emit('defeat',{boss:this.bossIndex});if(this.bossIndex===BOSSES.length-1){this.status='won';this.emit('won');}else{this.bossIndex++;this.bossHP=this.boss.hp;this.playerHP=Math.min(100,this.playerHP+20);this.attackClock=0;this.emit('nextBoss',{boss:this.bossIndex});}}}
 enemyAttack(){this.attackClock=0;let damage=this.boss.damage,perfect=this.guard&&this.guardMs<=520;if(this.guard)damage=perfect?0:Math.ceil(damage*.25);this.playerHP=Math.max(0,this.playerHP-damage);this.emit('enemy',{damage,guard:this.guard,perfect});if(this.playerHP===0){this.status='lost';this.emit('lost',{reason:'hp'});}else if(perfect)this.hitBoss(12,{weapon:1,n:0,combo:this.combo,counter:true});}
 tick(ms){if(this.status!=='playing')return;this.elapsed+=ms;this.attackClock+=ms;if(this.guard)this.guardMs+=ms;if(this.attackClock>=this.boss.interval)this.enemyAttack();if(this.status!=='playing')return;this.fallClock+=ms;while(this.fallClock>=this.speed&&this.status==='playing'){this.fallClock-=this.speed;this.step();}}
}
const api={Game,WEAPONS,BOSSES,rotate};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Monblo=api;
})(globalThis);
