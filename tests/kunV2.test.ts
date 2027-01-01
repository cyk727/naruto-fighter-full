import {expect,it} from 'vitest';
import {getNinjaConfig} from '../src/content/registry';
import {createInitialWorld,stepWorld,cloneWorldState,computeWorldHash} from '../src/core/simulation';
import {InputBit as B} from '../src/core/types';
import {toFp} from '../src/core/constants';

function arena(distance=500){
  const kun=getNinjaConfig('xiaoheizi_kun');
  const w=createInitialWorld(kun,kun);
  const [a,b]=w.fighters;
  a.x=toFp(300);b.x=toFp(300+distance);a.chakra=0;
  function tick(p1=0,p2=0){stepWorld(w,{p1,p2},[kun,kun]);}
  function wait(n:number){for(let i=0;i<n;i++)tick();}
  return {a,b,w,tick,wait};
}

it('再按召回，返回时命中，接球后保留冷却',()=>{
  const {a,b,w,tick,wait}=arena();
  tick(B.SKILL2);wait(26);
  const ball=w.projectiles[0];
  b.x=a.x+toFp(108);
  const cd=a.skill2CooldownFrames;
  tick(B.SKILL2);
  expect(ball.ballMode).toBe('return');
  expect(ball.vx).toBeLessThan(0);
  expect(a.skill2CooldownFrames).toBe(cd-1);
  wait(24);
  expect(b.hp).toBeLessThan(b.maxHp);
  expect(a.chakra).toBe(1);
  expect(w.projectiles).toHaveLength(0);
  expect(a.skill2CooldownFrames).toBeGreaterThan(0);
});
it('缓冲铁山靠撞球，强化只命中一次',()=>{
  const {w,b,tick,wait}=arena();
  tick(B.SKILL2);wait(4);tick(B.SKILL1);wait(19);
  expect(w.projectiles[0]?.ballMode).toBe('fire');
  wait(35);
  expect(b.maxHp-b.hp).toBe(1485);
  expect(w.projectiles).toHaveLength(0);
});
it('镜像对局不能召回对手的球，快照隔离',()=>{
  const {w,a,tick,wait}=arena();
  tick(B.SKILL2,B.SKILL2);wait(17);
  const copy=cloneWorldState(w);
  copy.fighters[0].kun!.fire=111;
  expect(a.kun!.fire).toBeLessThan(0);
  expect(computeWorldHash(copy)).toBe(computeWorldHash(w));
  copy.projectiles[0].ballMode='fire';
  expect(computeWorldHash(copy)).not.toBe(computeWorldHash(w));
  tick(B.SKILL2);
  expect(w.projectiles.map(p=>p.ballMode)).toEqual(['return',undefined]);
});
it('大招先挑空再向下暴扣',()=>{
  const {w,a,b,tick}=arena(100);
  a.chakra=4;tick(B.ULTIMATE);
  for(let i=0;i<200 && a.kun!.dunk<0;i++)tick();
  expect(a.kun!.dunk).toBe(w.frame);
  expect(b.vy).toBeLessThan(0);
  expect(a.chakra).toBe(0);
});
it('铁山靠落空不会触发命中羽毛',()=>{
  const {a,tick,wait}=arena();
  tick(B.SKILL1);wait(27);
  expect(a.kun!.feathers).toBeLessThan(0);
  expect(a.kun!.fire).toBeLessThan(0);
});
it('暴扣终结向下砸地，命中计数和胜利帧正确',()=>{
  const {a,b,w,tick}=arena(100);
  a.chakra=4;b.hp=5000;tick(B.ULTIMATE);
  for(let i=0;i<200 && b.state!=='KO';i++)tick();
  expect(b.state).toBe('KO');
  expect(b.comboCount).toBe(4);
  expect(b.vy).toBeLessThan(0);
  expect(a.kun!.dunk).toBe(w.frame);
  expect(a.kun!.victory).toBe(w.frame);
});
it('球已命中过一次，再召回不重置回豆次数和剩余段数',()=>{
  const {a,b,w,tick,wait}=arena(200);
  tick(B.SKILL2);
  for(let i=0;i<40 && b.hp===b.maxHp;i++)tick();
  const ball=w.projectiles[0];
  expect(ball.hitsRemaining).toBe(2);
  expect(a.chakra).toBe(1);
  b.x=a.x+toFp(54);b.vx=0;
  wait(7); // Let the ball travel beyond the target before recalling.
  tick(B.SKILL2);
  for(let i=0;i<26;i++){tick();expect(ball.y).toBeGreaterThanOrEqual(0);}
  expect(ball.ballMode).toBe('return');
  expect(ball.hitsRemaining).toBeLessThan(2);
  expect(a.chakra).toBe(1);
});
it('接回篮球后立即允许下一次出招',()=>{
  const {w,a,tick,wait}=arena();
  tick(B.SKILL2);wait(34);tick(B.SKILL2);
  for(let i=0;i<40 && w.projectiles.length;i++)tick();
  expect(a.kun!.caught).toBe(w.frame);
  tick(B.SKILL1);
  expect(a.currentMove).toBe('SKILL1');
});
