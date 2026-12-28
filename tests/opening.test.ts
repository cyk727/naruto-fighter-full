import { expect, it } from 'vitest';
import { getNinjaConfig } from '../src/content/registry';
import { InputBit, computeWorldHash, type NinjaConfig } from '../src/core';
import { LocalSession } from '../src/net/localSession';
import { LockstepDriver } from '../src/net/lockstepDriver';

const pair: [NinjaConfig,NinjaConfig] = [getNinjaConfig('shiqi_young'),getNinjaConfig('goudie_puppy')];
it.each(['local2p','training'] as const)('%s freezes both players for 180 ticks including rematches', mode => {
  const session = new LocalSession(mode,pair);
  for(let match=0; match<2; match++) {
    const w=session.getWorld();
    const original=structuredClone(w.fighters);
    const timer=w.roundTimerFrames;
    for(let i=0;i<180;i++)session.tick(InputBit.RIGHT|InputBit.SKILL1,InputBit.ATTACK);
    expect(w.fighters).toEqual(original);
    expect(w.roundTimerFrames).toBe(timer);
    expect(w.frame).toBe(180);
    session.tick(InputBit.LEFT,0);
    expect(w.fighters[0].x).toBeLessThan(original[0].x);
    expect(w.fighters[0].currentMove).toBeNull();
    expect(w.roundTimerFrames).toBe(timer-1);
    session.requestRematch();
  }
});
it('replays across the online opening boundary and waits for missing packets',()=>{
  const driver=new LockstepDriver(pair,0,undefined,'STANDARD',true);
  const start=driver.world.fighters[0].x;
  for(let i=1;i<=190;i++){
    expect(driver.stepIfReady().stepped).toBe(false);
    driver.receiveBundle(i,{p1:InputBit.RIGHT,p2:0});
    driver.stepIfReady();
    if(i<=180)expect(driver.world.fighters[0].x).toBe(start);
  }
  expect(driver.world.fighters[0].x).toBeGreaterThan(start);
  const hash=computeWorldHash(driver.world);
  expect(driver.rollbackAndResimulate(151,190)).toBe(true);
  expect(computeWorldHash(driver.world)).toBe(hash);
});

it('re-triggers the 180-tick opening countdown at the start of every 3v3 round', () => {
  const t1 = [getNinjaConfig('shiqi_young'), getNinjaConfig('goudie_puppy'), getNinjaConfig('taidi_panda')];
  const t2 = [getNinjaConfig('goudie_puppy'), getNinjaConfig('naiwa_frog'), getNinjaConfig('bohe_cat')];
  const session = new LocalSession('local2p', [t1, t2]);
  const w = session.getWorld();
  // 跑完第 1 局开场倒计时
  for (let i = 0; i < 180; i++) session.tick(0, 0);
  // 强制让 P2 第 1 人阵亡进入换人过渡期
  w.fighters[1].hp = 1;
  w.fighters[0].x = w.fighters[1].x - 44 * 256;
  session.tick(InputBit.RIGHT | InputBit.ATTACK, 0);
  for (let i = 0; i < 260 && w.roundNumber === 1; i++) session.tick(0, 0);
  expect(w.roundNumber).toBe(2);
  const startFrame = w.frame;
  const p1StartX = w.fighters[0].x;
  expect(w.openingFrames).toBe(startFrame + 180);
  // 第 2 局开场 180 帧内双方再次冻结无法行动
  for (let i = 0; i < 180; i++) session.tick(InputBit.RIGHT | InputBit.SKILL1, InputBit.ATTACK);
  expect(w.fighters[0].x).toBe(p1StartX);
  session.tick(InputBit.RIGHT, 0);
  expect(w.fighters[0].x).toBeGreaterThan(p1StartX);
});
