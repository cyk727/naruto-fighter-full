import {it,expect} from 'vitest';
import {createInitialWorld,stepWorld,InputBit as B,toFp,FIXED_FPS} from '../src/core';
import {getNinjaConfig} from '../src/content/registry';
import {getIntroBanter,getVictoryBanter} from '../src/content/fighterBanter';
function duel(first:number,other=0,gap=80,startHp?:number){
 const cat=getNinjaConfig('maodie'),enemy=getNinjaConfig('shiqi_young');
 const w=createInitialWorld(cat,enemy);const [a,b]=w.fighters;
 a.chakra=4;b.x=a.x+toFp(gap);
 if(startHp!==undefined)a.hp=startHp;
 const hits:number[]=[];
 const heals:number[]=[];
 let peakSlow=0;
 let cdAfterEat=0;
 for(let i=0;i<105;i++){
  stepWorld(w,{p1:i?0:first,p2:i?0:other},[cat,enemy]);
  if(b.slowFrames>peakSlow)peakSlow=b.slowFrames;
  if(i===22)cdAfterEat=a.skill2CooldownFrames;
  for(const e of w.events){
    if(e.type==='HIT' && !e.attackerSlot)hits.push(e.damage);
    if(e.type==='HEAL' && !e.slot)heals.push(e.amount);
  }
 }
 return {a,b,hits,heals,peakSlow,cdAfterEat};
}
it('哈气逼退并附带震慑减速',()=>{
 const {b,hits,peakSlow}=duel(B.SKILL1);
 expect(hits).toEqual([1980]);
 expect(b.x).toBeGreaterThan(toFp(550));
 expect(peakSlow).toBeGreaterThan(0);
});
it('护食未触发不会空放反击，而是干饭回血并缩减冷却',()=>{
 const {a,hits,heals,cdAfterEat}=duel(B.SKILL2,0,180,15000);
 expect(hits).toHaveLength(0);
 expect(heals).toEqual([1850]);
 expect(a.hp).toBe(16850);
 // 原冷却 7.0s (420f)，干饭缩减 3.0s (180f) 后第 22 帧剩余应小于 4.2s
 expect(cdAfterEat).toBeLessThan(Math.round(4.2*FIXED_FPS));
});
it('格挡后仅反击一次且不受伤',()=>{
 const {a,hits,heals}=duel(B.SKILL2,B.ATTACK,65,15000);
 expect(a.hp).toBe(15000);
 expect(heals).toHaveLength(0);
 expect(hits).toEqual([2380]);
});
it('三哈一重拍消耗四豆且末击最重',()=>{const {a,hits}=duel(B.ULTIMATE);expect(a.chakra).toBe(0);expect(hits).toHaveLength(4);expect(hits[3]).toBe(Math.max(...hits));});
it('远处不会隔空拍中',()=>expect(duel(B.ULTIMATE,0,400).hits).toHaveLength(0));
it('耄耋专属宿敌互动台词生效',()=>{
 const [l1,l2]=getIntroBanter('maodie','bohe_cat');
 expect(l1).toContain('薄荷小鱼干');
 expect(l2).toContain('圆头橘恶霸');
 expect(getVictoryBanter('maodie','goudie_puppy')).toContain('饭碗');
});
