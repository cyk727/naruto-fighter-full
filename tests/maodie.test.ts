import {it,expect} from 'vitest';
import {createInitialWorld,stepWorld,InputBit as B,toFp,FIXED_FPS} from '../src/core';
import {getNinjaConfig} from '../src/content/registry';
import {getIntroBanter,getVictoryBanter} from '../src/content/fighterBanter';
function duel(first:number,other=0,gap=80,startHp?:number,frames=105){
 const cat=getNinjaConfig('maodie'),enemy=getNinjaConfig('shiqi_young');
 const w=createInitialWorld(cat,enemy);const [a,b]=w.fighters;
 a.chakra=4;b.x=a.x+toFp(gap);
 if(startHp!==undefined)a.hp=startHp;
 const hits:number[]=[];
 const heals:number[]=[];
 let peakSlow=0;
 let cdAfterEat=0;
 for(let i=0;i<frames;i++){
  stepWorld(w,{p1:i?0:first,p2:i?0:other},[cat,enemy]);
  if(b.slowFrames>peakSlow)peakSlow=b.slowFrames;
  if(i===40)cdAfterEat=a.skill2CooldownFrames;
  for(const e of w.events){
    if(e.type==='HIT' && !e.attackerSlot)hits.push(e.damage);
    if(e.type==='HEAL' && !e.slot)heals.push(e.amount);
  }
 }
 return {a,b,hits,heals,peakSlow,cdAfterEat};
}
it('哈气逼退并附带震慑减速',()=>{
 const {b,hits,peakSlow}=duel(B.SKILL1);
 expect(hits).toEqual([2049]);
 expect(b.x).toBeGreaterThan(toFp(550));
 expect(peakSlow).toBeGreaterThan(0);
});
it('护食未触发不会空放反击，而在第36帧干饭回血1400且自身正常冷却',()=>{
 const cat=getNinjaConfig('maodie'),enemy=getNinjaConfig('shiqi_young');
 const s2=cat.moves.SKILL2;
 expect(s2.totalFrames).toBe(69); // 64 + 5 自动收招
 expect(s2.cancelWindow).toMatchObject({startFrame:24,endFrame:35});
 expect(s2.mealCancelWindow).toMatchObject({startFrame:42,endFrame:53});

 const w=createInitialWorld(cat,enemy);
 const [a,b]=w.fighters;
 b.x=a.x+toFp(180);
 a.hp=15000;
 stepWorld(w,{p1:B.SKILL2,p2:0},[cat,enemy]);
 for(let i=1;i<36;i++)stepWorld(w,{p1:0,p2:0},[cat,enemy]);
 // 第 35 帧时尚未吃到饭
 expect(a.hp).toBe(15000);
 // 第 36 帧吃到饭回复 1400
 stepWorld(w,{p1:0,p2:0},[cat,enemy]);
 expect(a.hp).toBe(16400);

 const {a:a2,hits,heals,cdAfterEat}=duel(B.SKILL2,0,180,15000);
 expect(hits).toHaveLength(0);
 expect(heals).toEqual([1400]);
 expect(a2.hp).toBe(16400);
 expect(cdAfterEat).toBe(9*FIXED_FPS-40);
});
it('干饭只给一技能和奥义各减3秒，反击不减，剩余冷却不为负',()=>{
 const cat=getNinjaConfig('maodie'), enemy=getNinjaConfig('shiqi_young');
 for(const counter of [true,false]){
  const w=createInitialWorld(cat,enemy);
  const [a,b]=w.fighters;
  b.x=a.x+toFp(65);
  a.skill1CooldownFrames=120;
  a.ultimateCooldownFrames=600;
  for(let i=0;i<40;i++)stepWorld(w,{p1:i?0:B.SKILL2,p2:!i&&counter?B.ATTACK:0},[cat,enemy]);
  const elapsed=9*FIXED_FPS-a.skill2CooldownFrames+1;
  expect(a.skill1CooldownFrames).toBe(counter?120-elapsed:0);
  expect(a.ultimateCooldownFrames).toBe(600-elapsed-(counter?0:3*FIXED_FPS));
 }
});
it('干饭分支需吃到饭后在第42–53帧才能取消接招，格挡反击分支仍可在第24–35帧取消',()=>{
 const cat=getNinjaConfig('maodie'), enemy=getNinjaConfig('shiqi_young');
 // 1. 干饭分支：第 28 帧（未到第 42 帧）按 1 技无法提前取消，到第 42 帧后可顺利取消进 1 技/平A/奥义
 for (const [btn, nextMove] of [[B.SKILL1,'SKILL1'],[B.ATTACK,'A1'],[B.ULTIMATE,'ULTIMATE']] as const) {
  const w=createInitialWorld(cat,enemy);
  const [a,b]=w.fighters;
  a.chakra=4;b.x=a.x+toFp(180);
  stepWorld(w,{p1:B.SKILL2,p2:0},[cat,enemy]);
  for(let i=1;i<28;i++)stepWorld(w,{p1:0,p2:0},[cat,enemy]);
  stepWorld(w,{p1:btn,p2:0},[cat,enemy]);
  // 未到第 42 帧，绝不能在 24-35 帧被取消
  expect(a.currentMove).toBe('SKILL2');
  // 推进到第 42 帧，此时吃到饭并进入 mealCancelWindow (42..53)，立刻取消成功
  for(let i=29;i<=42 && a.currentMove==='SKILL2';i++){
   stepWorld(w,{p1:i===42?btn:0,p2:0},[cat,enemy]);
  }
  expect(a.currentMove).toBe(nextMove);
 }
 // 2. 格挡反击分支：仍在第 24–35 帧即可取消接 1 技
 {
  const w=createInitialWorld(cat,enemy);
  const [a,b]=w.fighters;
  b.x=a.x+toFp(65);
  stepWorld(w,{p1:B.SKILL2,p2:B.ATTACK},[cat,enemy]);
  for(let i=0;i<30 && a.currentMove==='SKILL2';i++){
   const want=a.stateFrame>=24?B.SKILL1:0;
   stepWorld(w,{p1:want,p2:0},[cat,enemy]);
  }
  expect(a.currentMove).toBe('SKILL1');
 }
});
it('干饭回血不溢出，满血时不产生治疗事件',()=>{
 const hp=getNinjaConfig('maodie').maxHp;
 const result=duel(B.SKILL2,0,180,hp-120);
 expect(result.a.hp).toBe(hp);
 expect(result.heals).toEqual([120]);
 expect(duel(B.SKILL2,0,180,hp).heals).toEqual([]);
});
it('格挡后仅反击一次且不受伤',()=>{
 const {a,hits,heals}=duel(B.SKILL2,B.ATTACK,65,15000);
 expect(a.hp).toBe(15000);
 expect(getNinjaConfig('maodie').moves.SKILL2.cooldownFrames).toBe(9*FIXED_FPS);
 expect(a.skill2CooldownFrames).toBeGreaterThan(6*FIXED_FPS);
 expect(heals).toHaveLength(0);
 expect(hits).toEqual([2463]);
});
it('三哈一重拍消耗四豆且末击最重',()=>{const {a,hits}=duel(B.ULTIMATE,0,80,undefined,220);expect(a.chakra).toBe(0);expect(hits).toHaveLength(4);expect(hits[3]).toBe(Math.max(...hits));});
it('远处不会隔空拍中',()=>expect(duel(B.ULTIMATE,0,400,undefined,220).hits).toHaveLength(0));
it('耄耋专属宿敌互动台词生效',()=>{
 const [l1,l2]=getIntroBanter('maodie','bohe_cat');
 expect(l1).toContain('薄荷小鱼干');
 expect(l2).toContain('圆头橘恶霸');
 expect(getVictoryBanter('maodie','goudie_puppy')).toContain('饭碗');
});
