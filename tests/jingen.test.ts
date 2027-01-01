import {LockstepDriver} from '../src/net/lockstepDriver';
import {expect,it} from 'vitest';
import {getNinjaConfig} from '../src/content/registry';
import {getIntroBanter,getVictoryBanter} from '../src/content/fighterBanter';
import {createInitialWorld,stepWorld,InputBit as B,toFp,computeWorldHash,cloneWorldState} from '../src/core';

const j=getNinjaConfig('jingen'), target=getNinjaConfig('goudie_puppy');
function duel(gap=86){
  const w=createInitialWorld(j,target);
  const [a,b]=w.fighters;
  a.x=toFp(400); b.x=a.x+toFp(gap); a.chakra=4;
  const tick=(bits=0)=>stepWorld(w,{p1:bits,p2:0},[j,target]);
  function play(key:number,n=100){
    let hits=0;
    for(let i=0;i<n;i++){
      tick(i && key!==B.SKILL1?0:key);
      hits+=w.events.filter(e=>e.type==='HIT').length;
    }
    return hits;
  }
  return {w,a,b,tick,play};
}
it('lands three cuts alone or six with an active mirror',()=>{
  expect(duel().play(B.SKILL1)).toBe(3);
  const {a,w,play}=duel();
  play(B.SKILL2,50);
  const snapshot=cloneWorldState(w);
  expect(snapshot.fighters[0].jingen!.life).toBeGreaterThan(0);
  snapshot.fighters[0].jingen!.life=0;
  expect(computeWorldHash(snapshot)).not.toBe(computeWorldHash(w));
  expect(play(B.SKILL1)).toBe(6);
  expect(a.jingen!.life).toBe(0);
});
it('expires after five seconds',()=>{
  const {a,play}=duel();play(B.SKILL2,301);
  expect(a.jingen!.life).toBe(0);
  expect(play(B.SKILL1)).toBe(3);
});
it('launches then lands all six ultimate hits',()=>{
  const {a,b,play}=duel();
  expect(play(B.ULTIMATE,240)).toBe(6);
  expect(a.chakra).toBe(0);
  expect(b.maxHp-b.hp).toBe(5100);
});
it.each([-1,0,1])('checks strict 20 percent threshold before first damage (%i HP)',delta=>{
  const {a,b,tick}=duel();
  b.hp=b.maxHp/5+delta;
  tick(B.ULTIMATE);
  for(let n=0;n<40 && !a.moveHitIds.length;n++)tick();
  expect(a.moveHitIds).toContain('jg_moon0');
  if(delta<0)expect(b.hp).toBe(0);
  else {expect(b.hp).toBeGreaterThan(0);expect(b.vy).toBeGreaterThan(0);}
});
it('cannot execute through invulnerability or across the map',()=>{
  for(const gap of [85,600]){
    const {b,play}=duel(gap); b.hp=3000;
    if(gap===85)b.invulnFrames=240;
    play(B.ULTIMATE,240); expect(b.hp).toBe(3000);
  }
});

it('respects guard before checking execute',()=>{
  const bear=getNinjaConfig('goujun_bear');
  const w=createInitialWorld(j,bear);
  const [a,b]=w.fighters;
  a.chakra=4;b.hp=2000;b.x=a.x+toFp(80);
  for(let i=0;i<36;i++)stepWorld(w,{p1:i?0:B.ULTIMATE,p2:i===16?B.SKILL2:0},[j,bear]);
  expect(a.moveHitIds).toContain('jg_moon0');
  expect(b.hp).toBe(2000);
});
it('executes the active fighter only and hands over to the reserve',()=>{
  const w=createInitialWorld([j,target,j],[target,j,target]);
  const [a,b]=w.fighters;
  a.chakra=4;b.hp=2000;b.x=a.x+toFp(80);
  for(let i=0;i<150;i++)stepWorld(w,{p1:i?0:B.ULTIMATE,p2:0},[j,target],getNinjaConfig);
  expect(w.winnerSlot).toBeNull();
  expect(w.teams[1].activeIndex).toBe(1);
  expect(w.fighters[1].hp).toBe(j.maxHp);
});
it('replays a mirror chain on the original no-countdown driver',()=>{
  const d=new LockstepDriver([j,target],0);
  let hits=0;
  for(let i=1;i<=160;i++){
    const p1=i===60?B.SKILL2:i>=69?B.SKILL1:i<60?B.RIGHT:0;
    d.receiveBundle(i,{p1,p2:0});
    hits+=d.stepIfReady().events.filter(e=>e.type==='HIT').length;
  }
  expect(hits).toBe(6);
  const hash=computeWorldHash(d.world);
  expect(d.rollbackAndResimulate(65,160)).toBe(true);
  expect(computeWorldHash(d.world)).toBe(hash);
});
it('allows manual redirection, then times out into seven seconds of cooldown',()=>{
  const {a,tick}=duel(600);
  tick(B.SKILL1);
  for(let i=0;i<26;i++)tick();
  tick();
  expect(a.state).toBe('IDLE');
  expect(a.jingen!.stage).toBe(1);
  tick(B.LEFT|B.SKILL1);
  expect(a.facing).toBe(-1);
  expect(a.currentMove).toBe('SKILL1_B');
  for(let i=0;i<17;i++)tick();
  expect(a.jingen!.window).toBe(72);
  for(let i=0;i<72;i++)tick();
  expect(a.jingen!.stage).toBe(0);
  expect(a.skill1CooldownFrames).toBe(420);
});
it('leaves the mirror in place and swaps once without resetting cooldown',()=>{
  const {a,tick}=duel(400);
  const {x,z}=a;
  tick(B.SKILL2|B.UP);
  expect(a.z).toBeLessThan(z);
  expect(a.invulnFrames).toBe(10);
  for(let i=0;i<26;i++)tick(B.LEFT);
  expect(a.jingen!.x).toBe(x);
  tick(B.SKILL2);
  expect([a.x,a.z]).toEqual([x,z]);
  expect(a.jingen!.life).toBe(0);
  expect(a.invulnFrames).toBe(8);
  expect(a.skill2CooldownFrames).toBe(453);
});
it('cannot swap out of hitstun',()=>{
  const {a,tick}=duel();
  tick(B.SKILL2);tick();
  const x=a.x;
  a.state='HITSTUN';a.currentMove=null;a.stateFrame=0;a.hitstunFrames=25;
  tick(B.SKILL2);
  expect(a.x).toBe(x);expect(a.jingen!.life).toBeGreaterThan(0);
});
it('allows shadow-only normal hits from the original position, without chakra gain',()=>{
  const {a,b,tick,play}=duel();
  tick(B.SKILL2|B.LEFT);play(0,26);
  a.x=toFp(140); a.chakra=1;
  expect(play(B.ATTACK,26)).toBe(1);
  expect(b.maxHp-b.hp).toBe(55);
  expect(a.chakra).toBe(1);
});
it('does not double hits when shadow is far away',()=>{
  const {a,b,tick,play}=duel(480);
  tick(B.SKILL2);play(0,26);
  a.x=b.x-toFp(90);
  expect(play(B.SKILL1)).toBe(3);
});
it('supports two separate casts, a blink, then a mirrored third cut',()=>{
  const {a,tick}=duel(500);
  tick(B.SKILL1);
  for(let i=0;i<30;i++)tick();
  tick(B.SKILL1);
  for(let i=0;i<30;i++)tick();
  tick(B.SKILL2);
  for(let i=0;i<10;i++)tick();
  tick(B.SKILL1);
  expect(a.currentMove).toBe('SKILL1_C');
  expect(a.jingen!.echo).toBe(true);
  expect(a.jingen!.life).toBe(0);
  for(let i=0;i<37;i++)tick();
  expect(a.skill1CooldownFrames).toBeGreaterThan(400);
});
it('cancels the launcher into an ultimate without resetting the slash cooldown',()=>{
  const {a,b,tick}=duel();
  for(let i=0;i<120 && a.currentMove!=='SKILL1_C';i++)tick(B.SKILL1);
  for(let i=0;i<25 && a.stateFrame<12;i++)tick();
  expect(b.y).toBeGreaterThan(0);
  tick(B.ULTIMATE);
  expect(a.currentMove).toBe('ULTIMATE');
  expect(a.skill1CooldownFrames).toBe(420);
  for(let i=0;i<36;i++)tick();
  expect(a.moveHitIds).toContain('jg_moon0');
});
it('镜影留场时开大不产生虚假的同步挥镰',()=>{
  const {a,play,tick}=duel(500);
  play(B.SKILL2,32);
  tick(B.ULTIMATE);
  expect(a.currentMove).toBe('ULTIMATE');
  expect(a.jingen!.life).toBeGreaterThan(0);
  expect(a.jingen!.echo).toBe(false);
});
it('普攻结束后镜影回到待机，不残留攻击标记',()=>{
  const {a,play}=duel(500);
  play(B.SKILL2,32);play(B.ATTACK,j.moves.A1.totalFrames+10);
  expect(a.state).toBe('IDLE');
  expect(a.jingen!.life).toBeGreaterThan(0);
  expect(a.jingen!.echo).toBe(false);
});

it.each([60,100,145])('勾月挑月接三段斩，距离 %i 全套回两豆',gap=>{
  const {a,tick}=duel(gap);
  a.chakra=0;
  for(let t=0;t<120;t++)tick(B.ATTACK|B.HOLD_ATTACK);
  expect(a.chakra).toBe(1);
  expect(a.jingen!.gainSource).toBe('勾月');
  for(let t=0;t<70;t++)tick(B.SKILL1);
  expect(a.chakra).toBe(2);
});

it('第一刀落空后可用第二刀补豆，第三刀不重复给豆',()=>{
  const {a,b,tick,play}=duel(600);
  a.chakra=0;
  play(B.SKILL1,12);
  expect(a.chakra).toBe(0);
  b.x=a.x+toFp(80);
  for(let t=0;t<30 && a.chakra===0;t++)tick(B.SKILL1);
  expect(a.currentMove).toBe('SKILL1_B');
  expect(a.chakra).toBe(1);
  play(B.SKILL1,70);
  expect(a.chakra).toBe(1);
});

it('镜影同招夹击每影只回一豆，普通三刀和分身共回两豆',()=>{
  const {a,play}=duel();
  a.chakra=0;
  play(B.SKILL2,30);
  expect(a.chakra).toBe(0);
  expect(play(B.SKILL1)).toBe(6);
  expect(a.chakra).toBe(2);
  expect(a.jingen!.mirrorPaid).toBe(true);
});

it('换影后普攻从勾月起手，接挑月只回一豆',()=>{
  const {a,play,tick}=duel();
  a.chakra=0;
  play(B.SKILL2,26);play(B.SKILL2,12);
  expect(a.chakra).toBe(0);
  tick(B.ATTACK);
  expect(a.currentMove).toBe('A3');
  expect(a.jingen!.swapFrames).toBe(0);
  for(let t=0;t<40;t++)tick(B.HOLD_ATTACK);
  expect(a.currentMove).toBe('A4');
  expect(a.chakra).toBe(1);
});

it('换影超时恢复一段普攻，远距离空挥不回豆',()=>{
  const {a,play,tick}=duel(600);
  a.chakra=0;
  play(B.SKILL2,26);play(B.SKILL2,91);
  tick(B.ATTACK);
  expect(a.currentMove).toBe('A1');
  for(let t=0;t<130;t++)tick(B.HOLD_ATTACK);
  play(0,45);play(B.SKILL1);
  expect(a.chakra).toBe(0);
});

it('格挡不计入三段斩回豆，满豆时也不会存下奖励',()=>{
  const bear=getNinjaConfig('goujun_bear');
  const w=createInitialWorld(j,bear);
  const [a,b]=w.fighters;
  a.chakra=0;b.x=a.x+toFp(80);
  for(let i=0;i<14;i++)stepWorld(w,{p1:i?0:B.SKILL1,p2:i?0:B.SKILL2},[j,bear]);
  expect(a.moveHitIds).toContain('jg_slash0');
  expect(a.jingen!.slashPaid).toBe(false);
  expect(a.chakra).toBe(0);
  const full=duel();
  full.play(B.SKILL1,12);
  expect(full.a.chakra).toBe(4);
  full.a.chakra=3;
  full.play(B.SKILL1,70);
  expect(full.a.chakra).toBe(3);
});

it('换影和回豆状态参与回滚校验',()=>{
  const {w}=duel();
  for(const key of ['bodyHit','hooked','mirrorPaid','slashPaid','executeBonusHeal'] as const){
    const other=cloneWorldState(w);
    other.fighters[0].jingen![key]=true;
    expect(computeWorldHash(other)).not.toBe(computeWorldHash(w));
  }
  const other=cloneWorldState(w);
  other.fighters[0].jingen!.swapFrames=1;
  expect(computeWorldHash(other)).not.toBe(computeWorldHash(w));
});

it('奥义击杀返还 1 豆，金根斩杀额外再获 1 豆且下回合额外回复 5% 血量',()=>{
  const shiqi=getNinjaConfig('shiqi_young');
  const ally2=getNinjaConfig('goujun_bear');
  const ally3=getNinjaConfig('goudie_puppy');

  // 1. 通用角色大招击杀：返还 1 豆并带入 3v3 下一回合，下回合仅按常规 15% 回血
  {
    const team1=[shiqi,ally2,ally3];
    const team2=[ally3,ally2,shiqi];
    const w=createInitialWorld(team1,team2);
    const [a,b]=w.fighters;
    a.x=toFp(400);b.x=toFp(490);
    a.chakra=4;
    a.hp=10000;
    b.hp=2400;
    stepWorld(w,{p1:B.ULTIMATE,p2:0},[shiqi,ally3]);
    for(let i=0;i<140 && w.roundTransitionFrames===0;i++){
      stepWorld(w,{p1:0,p2:0},[shiqi,ally3]);
    }
    expect(w.fighters[1].state).toBe('KO');
    expect(w.fighters[0].chakra).toBe(1);
    expect(w.roundTransitionFrames).toBeGreaterThan(0);
    // 推进至下一回合：保留 1 豆，血量回复 15%（10000 + 20000*15% = 13000）
    for(let i=0;i<100 && w.roundNumber===1;i++){
      stepWorld(w,{p1:0,p2:0},[shiqi,ally3]);
    }
    expect(w.roundNumber).toBe(2);
    expect(w.fighters[0].chakra).toBe(1);
    expect(w.fighters[0].hp).toBe(10000+Math.trunc((shiqi.maxHp*15)/100));
  }

  // 2. 金根 <20% 血量奥义斩杀：共获 2 豆（大招击杀 1 豆 + 斩杀额外 1 豆），下回合额外多回 5%（共 20%）并清零标记
  {
    const team1=[j,ally2,ally3];
    const team2=[ally3,ally2,shiqi];
    const w=createInitialWorld(team1,team2);
    const [a,b]=w.fighters;
    a.x=toFp(400);b.x=toFp(486);
    a.chakra=4;
    a.hp=10000;
    b.hp=Math.trunc(b.maxHp*0.18);
    stepWorld(w,{p1:B.ULTIMATE,p2:0},[j,ally3]);
    for(let i=0;i<160 && w.roundTransitionFrames===0;i++){
      stepWorld(w,{p1:0,p2:0},[j,ally3]);
    }
    expect(w.fighters[1].state).toBe('KO');
    expect(w.fighters[0].jingen!.executionAt).toBeGreaterThanOrEqual(0);
    expect(w.fighters[0].jingen!.executeBonusHeal).toBe(true);
    // 大招击杀 +1 豆 + 斩杀额外 +1 豆 = 2 豆
    expect(w.fighters[0].chakra).toBe(2);
    for(let i=0;i<100 && w.roundNumber===1;i++){
      stepWorld(w,{p1:0,p2:0},[j,ally3]);
    }
    expect(w.roundNumber).toBe(2);
    expect(w.fighters[0].chakra).toBe(2);
    // 常规 15% + 斩杀额外 5% = 20% 回复
    expect(w.fighters[0].hp).toBe(10000+Math.trunc((j.maxHp*20)/100));
    // 进入新回合后额外回血标记清零，不会重复生效
    expect(w.fighters[0].jingen!.executeBonusHeal).toBe(false);
  }
});

it('镜影分身追加斩不计入连击衰减与红保计数',()=>{
  const {b,play}=duel();
  play(B.SKILL2,30);
  expect(play(B.SKILL1)).toBe(6);
  // 本体 3 刀 + 分身 3 刀共 6 次命中，但连击数仅计入本体 3 刀，不反噬连击补正与 12-Hit 红保
  expect(b.comboCount).toBe(3);
  expect(b.protectionActive).toBe(false);
});

it('金根专属宿敌彩蛋台词生效',()=>{
  const [l1,l2]=getIntroBanter('jingen','shiqi_young');
  expect(l1).toContain('镜影');
  expect(l2).toContain('影子');
  expect(getVictoryBanter('jingen','maodie')).toContain('饭碗');
});
