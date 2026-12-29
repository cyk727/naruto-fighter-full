import {expect,it} from 'vitest';
import {listNinjas, getNinjaConfig} from '../src/content/registry';
import {cloneWorldState,computeWorldHash,createInitialWorld,stepWorld} from '../src/core/simulation';
import {InputBit as B} from '../src/core/types';
import {FIXED_FPS} from '../src/core/constants';

const cd = 20 * FIXED_FPS;
const ck = getNinjaConfig('ck_sword');
for(const c of listNinjas()){
  it(c.id+' 奥义成功才进入20秒冷却，满豆不能绕过',()=>{
    const w=createInitialWorld(c,ck);
    const a=w.fighters[0];
    const tick=(p1:number)=>stepWorld(w,{p1,p2:0},[c,ck]);
    expect(c.moves.ULTIMATE.cooldownFrames).toBe(cd);
    a.chakra=0;
    tick(B.ULTIMATE);
    expect(a.ultimateCooldownFrames).toBe(0);
    tick(0);
    a.chakra=4;
    a.ultimateCooldownFrames=4;
    tick(B.ULTIMATE);
    expect(a.chakra).toBe(4);
    expect(a.currentMove).toBeNull();
    tick(0);tick(0);
    tick(B.ULTIMATE);
    expect(a.ultimateCooldownFrames).toBe(cd);
    expect(w.events.some(e=>e.type==='ULTIMATE_CAST')).toBe(true);
    tick(0);
    expect(a.ultimateCooldownFrames).toBe(cd-1);
  });
}
it('御剑态瞬发计入同一冷却，快照和状态哈希保留剩余帧',()=>{
  const w=createInitialWorld(ck,ck);
  const a=w.fighters[0];
  a.ck!.swordFormFrames=100;a.chakra=4;
  stepWorld(w,{p1:B.ULTIMATE,p2:0},[ck,ck]);
  expect(a.ck!.arrayFrames).toBeGreaterThan(0);
  expect(a.ultimateCooldownFrames).toBe(cd);
  const copy=cloneWorldState(w);
  expect(computeWorldHash(copy)).toBe(computeWorldHash(w));
  copy.fighters[0].ultimateCooldownFrames=0;
  expect(computeWorldHash(copy)).not.toBe(computeWorldHash(w));
  a.ck!.swordFormFrames=0;
  stepWorld(w,{p1:0,p2:0},[ck,ck]);
  a.chakra=4;
  stepWorld(w,{p1:B.ULTIMATE,p2:0},[ck,ck]);
  expect(a.chakra).toBe(4);
  expect(a.ultimateCooldownFrames).toBe(cd-2);
});
it('无限火力沿用双倍冷却速度，狂暴不额外缩短奥义',()=>{
  const w=createInitialWorld(ck,ck,undefined,'URF');
  w.fighters[0].ultimateCooldownFrames=cd;
  w.fighters[0].berserkFrames=30;
  stepWorld(w,{p1:0,p2:0},[ck,ck]);
  expect(w.fighters[0].ultimateCooldownFrames).toBe(cd-2);
});
it('车轮战每小局双方清空全部冷却，胜方保留奥义豆',()=>{
  const w=createInitialWorld([ck,ck],[ck,getNinjaConfig('maodie')]);
  for(const f of w.fighters){
    f.skill1CooldownFrames=f.skill2CooldownFrames=f.ultimateCooldownFrames=600;
    f.subCooldownFrames=f.scrollCooldownFrames=420;
  }
  w.fighters[0].chakra=3;
  w.teams[1].defeatedCount=1;
  w.pendingRoundWinner=0;w.roundTransitionFrames=1;
  stepWorld(w,{p1:0,p2:0},[ck,ck],getNinjaConfig);
  expect(w.fighters[0].chakra).toBe(3);
  expect(w.fighters[1].ninjaId).toBe('maodie');
  for(const f of w.fighters){
    expect([f.skill1CooldownFrames,f.skill2CooldownFrames,f.ultimateCooldownFrames,
      f.subCooldownFrames,f.scrollCooldownFrames]).toEqual([0,0,0,0,0]);
  }
});
