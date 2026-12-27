import {expect,it} from 'vitest';
import {pose,rectangles} from '../src/render/fighters/maodie';
import {MAODIE_CONFIG} from '../src/content/fighters/maodie';
import {drawingFrame} from '../src/content/attackTempo';
it('对齐命中时刻，护食落空不挥爪',()=>{
 const expected:Record<string,number[]>={A1:[6],A2:[11],A3:[7],A4:[8],SKILL1:[18],SKILL2:[23],ULTIMATE:[25,27,28,31]};
 for(const m of Object.values(MAODIE_CONFIG.moves)){
   expect(m.hitboxes.map(h=>pose('ATTACK',drawingFrame(m,h.startFrame),0,0,m.id,true).frame)).toEqual(expected[m.id]);
 }
 for(let t=0;t<40;t++)expect(pose('ATTACK',t,0,0,'SKILL2',false).frame).not.toBe(23);
});
it('每一张过渡图均能播放，图框不越界，步态连续循环',()=>{
 const used=new Set<number>();
 for(let t=0;t<96;t+=.5){
   for(const m of Object.values(MAODIE_CONFIG.moves))for(const ok of [false,true])
     used.add(pose('ATTACK',t,0,0,m.id,ok).frame);
   for(const state of ['MOVE','IDLE','KNOCKDOWN','WAKEUP','AIRBORNE','HITSTUN','VICTORY'])
     used.add(pose(state,t,0,t/24).frame);
 }
 expect(used.size).toBe(64);
 expect(pose('MOVE',0,0,0)).toEqual(pose('MOVE',0,0,1));
 for(const [x,y,w,h,px,py] of rectangles)
   expect(x>=0 && y>=0 && x+w<=1254 && y+h<=1254 && px>x && py>y && px<x+w && py<y+h).toBe(true);
});
