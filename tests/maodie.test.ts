import {it,expect} from 'vitest';
import {createInitialWorld,stepWorld,InputBit as B,toFp} from '../src/core';
import {getNinjaConfig} from '../src/content/registry';
function duel(first:number,other=0,gap=80){
 const cat=getNinjaConfig('maodie'),enemy=getNinjaConfig('shiqi_young');
 const w=createInitialWorld(cat,enemy);const [a,b]=w.fighters;
 a.chakra=4;b.x=a.x+toFp(gap);
 const hits:number[]=[];
 for(let i=0;i<105;i++){
  stepWorld(w,{p1:i?0:first,p2:i?0:other},[cat,enemy]);
  for(const e of w.events)if(e.type==='HIT' && !e.attackerSlot)hits.push(e.damage);
 }
 return {a,b,hits};
}
it('哈气逼退',()=>{const {b,hits}=duel(B.SKILL1);expect(hits).toEqual([1680]);expect(b.x).toBeGreaterThan(toFp(550));});
it('护食未触发不会空放反击',()=>expect(duel(B.SKILL2).hits).toHaveLength(0));
it('格挡后仅反击一次',()=>{const {a,hits}=duel(B.SKILL2,B.ATTACK,65);expect(a.hp).toBe(a.maxHp);expect(hits).toEqual([1940]);});
it('三哈一重拍消耗四豆且末击最重',()=>{const {a,hits}=duel(B.ULTIMATE);expect(a.chakra).toBe(0);expect(hits).toHaveLength(4);expect(hits[3]).toBe(Math.max(...hits));});
it('远处不会隔空拍中',()=>expect(duel(B.ULTIMATE,0,400).hits).toHaveLength(0));
