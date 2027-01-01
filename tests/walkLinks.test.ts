import { expect, it } from 'vitest';
import { listNinjas } from '../src/content/registry';
import { createInitialWorld, stepWorld, InputBit as B, toFp } from '../src/core';
import { skillTransition } from '../src/render/skillTransition';
import { reachableDagger } from '../src/core/dagger';
import { advanceStride, stridePhase, joinStride } from '../src/render/stride';

const all=listNinjas().filter(c=>c.id!=='prototype');
const boy=all.find(c=>c.id==='shiqi_young')!;
function match(c=boy){
  const w=createInitialWorld(c,boy);
  const [a,b]=w.fighters;
  a.x=toFp(500);
  b.x=toFp(1400);
  const step=(p1=0)=>stepWorld(w,{p1,p2:0},[c,boy]);
  return {w,a,b,step};
}

it.each(all)('$id starts on input and exits in the latest stick direction', c=>{
  for(const [key,move] of [[B.ATTACK,'A1'],[B.SKILL1,'SKILL1'],[B.SKILL2,'SKILL2']] as const){
    const {a,step}=match(c);
    step(B.RIGHT);
    step(B.RIGHT | key);
    expect(a.currentMove).toBe(move);
    for(let t=0;t<c.moves[move]!.totalFrames+10 && a.state==='ATTACK';t++)step(B.LEFT|B.DOWN);
    expect(a.state).toBe('MOVE');
    expect(a.vx).toBeLessThan(0);
    expect(a.vz).toBeGreaterThan(0);
    const stopped=[a.x,a.z];
    step();
    expect([a.x,a.z]).toEqual(stopped);
  }
});

it('resumes the planted foot and blends one pose over 120 Hz subframes',()=>{
  const {a,step}=match();
  const prev={...a};
  step(B.RIGHT);
  advanceStride(a,prev,1);
  const phase=stridePhase(a,1);
  const walk={id:2,x:2,lift:3,tilt:0,height:1};
  const cut={id:5,x:10,lift:1,tilt:2,height:1};
  joinStride(a,1,1,walk);
  step(B.ATTACK);
  advanceStride(a,prev,2);
  const xs=[];
  for(let n=0;n<=8;n++){
    const sample=()=>joinStride(a,2+Math.floor(n/2),n%2/2,cut);
    const p=sample();
    expect(sample()).toEqual(p);
    xs.push(p.x);
  }
  expect(new Set(xs).size).toBe(9);
  expect(xs).toEqual([...xs].sort((a,b)=>a-b));
  a.currentMove=null; a.state='MOVE';
  advanceStride(a,{...a},3);
  expect(stridePhase(a,0)).toBeCloseTo(phase);
  expect(joinStride(a,7,0,walk).id).toBe(cut.id);
  expect(joinStride(a,8,.5,walk).x).toBeLessThan(cut.x);
});

function dropped(dx=144,dz=0){
  const m=match();
  const {a,w}=m;
  a.weaponDropped=true;
  w.groundItems.push({id:99,kind:'DAGGER',ownerSlot:0,x:a.x+toFp(dx),z:a.z+toFp(dz),
    y:0,remainingFrames:300,ageFrames:8});
  return m;
}
it.each([-1,1])('thrusts toward own blade once, including through hitstop (%i)',dir=>{
  const {a,w,step}=dropped(dir*144,48);
  const blade=w.groundItems[0];
  w.hitstopFrames=1;
  step(B.ATTACK | (dir===1?B.LEFT:B.RIGHT));
  step();
  expect(a.currentMove).toBe('A_EMPOWERED');
  expect(a.facing).toBe(dir);
  expect(w.groundItems).toHaveLength(0);
  expect(w.events.filter(e=>e.type==='WEAPON_PICKUP')).toHaveLength(1);
  for(let i=0;i<38;i++)step();
  expect((a.x-blade.x)*dir).toBeGreaterThan(0);
  expect(Math.abs(a.z-blade.z)).toBeLessThan(toFp(5));
  step(B.ATTACK);
  expect(a.currentMove).toBe('A1');
});
it('honors range, ownership, pickup age and skill priority',()=>{
  for(const [x,z] of [[145,0],[100,49],[90,0],[89,0]]){
    const {w,a,step}=dropped(x,z);
    if(x===90)w.groundItems[0].ownerSlot=1;
    if(x===89)w.groundItems[0].ageFrames=1;
    expect(reachableDagger(a,w.groundItems)).toBeUndefined();
    step(B.ATTACK);
    expect(a.currentMove).toBeNull();
  }
  const {a,step}=dropped();
  step(B.HOLD_ATTACK|B.SKILL2);
  expect(a.currentMove).toBe('SKILL2');
});
it('accepts a live hold when entering range and a dash cancel',()=>{
  const {a,step}=dropped(149);
  step(B.HOLD_ATTACK|B.RIGHT);
  expect(a.state).toBe('MOVE');
  step(B.HOLD_ATTACK|B.RIGHT);
  expect(a.currentMove).toBe('A_EMPOWERED');
  const m=dropped(120);
  m.a.currentMove='SKILL2';m.a.state='ATTACK';m.a.stateFrame=13;
  m.step(B.ATTACK);
  expect(m.a.currentMove).toBe('A_EMPOWERED');
});
it('hits once at close and extended range, including after regular pickup',()=>{
  for(const dx of [18,80,250,277,290,350,368,369,400]){
    const {a,b,step}=match();
    b.x=a.x+toFp(dx);
    a.empoweredBasicFrames=90;
    step(B.ATTACK);
    for(let i=0;i<44;i++)step();
    expect(b.maxHp-b.hp,String(dx)).toBe(dx<=368?1692:0);
  }
});

it('extends travel without enlarging the dagger pickup or raising peak speed',()=>{
  const {a,step}=match();
  const start=a.x;
  a.empoweredBasicFrames=200;
  step(B.ATTACK);
  for(let i=0;i<40;i++){
    const x=a.x;
    step();
    expect(a.x-x).toBeLessThanOrEqual(toFp(16.5));
  }
  expect(a.x-start).toBeGreaterThan(toFp(265));
  expect(a.x-start).toBeLessThan(toFp(275));
});

it.each([B.ATTACK,B.HOLD_ATTACK,B.SKILL1,B.SKILL2])('links a confirmed thrust into %i',key=>{
  for(const dir of [-1,1] as const)for(const distance of [30,110,210,305,365]){
    const {w,a,b,step}=match();
    a.facing=dir;
    b.x=a.x+dir*toFp(distance);
    a.empoweredBasicFrames=200;
    const hits=[];
    let tap=false;
    for(let tick=0;tick<60;tick++){
      step(tick===0 ? B.ATTACK : key===B.HOLD_ATTACK || tap ? key : 0);
      tap=false;
      for(const e of w.events)if(e.type==='HIT'){
        hits.push(a.currentMove);
        if(hits.length===1){
          expect(w.hitstopFrames).toBe(7);
          expect(e.skillImpactFacing).toBe(dir);
          expect(e.damage).toBe(1692);
          tap=true;
        }
      }
      if(hits.length===2)break;
    }
    expect(hits).toEqual(['A_EMPOWERED',key===B.SKILL1?'SKILL1':key===B.SKILL2?'SKILL2':'A2']);
  }
});

it('does not latch a released hold or bypass the thrown knife cooldown',()=>{
  const {a,b,step}=dropped();
  a.skill1CooldownFrames=150;
  b.x=a.x+toFp(330);
  step(B.HOLD_ATTACK);
  for(let i=0;i<60;i++)step(i===21?B.SKILL1:0);
  expect(a.state).toBe('IDLE');
  expect(b.maxHp-b.hp).toBe(1692);
  expect(a.skill1CooldownFrames).toBeGreaterThan(0);
});

it.each(['A2','SKILL1','SKILL2'] as const)('moves the extended blade into %s over five ticks',slot=>{
  const {a}=match();
  const out={id:6,x:12,lift:2,tilt:4,height:1};
  const dest={id:5,x:-4,lift:0,tilt:-3,height:.96};
  skillTransition(a,boy.moves.A_EMPOWERED,10,12,out);
  const xs=[];
  for(let t=0;t<=5;t+=.5){
    const p=skillTransition(a,boy.moves[slot],11+Math.floor(t),t,dest);
    xs.push(p.x);
    if(t===1.5)expect(p.id).toBe(slot==='A2'?35:slot==='SKILL1'?34:18);
  }
  expect(new Set(xs).size).toBe(11);
  expect(xs).toEqual([...xs].sort((a,b)=>b-a));
  expect(xs.at(-1)).toBe(dest.x);
});
