import { expect, it } from 'vitest';
import { catchPose, curve, mirrorPose, scythePose } from '../src/render/fighters/duoTiming';
import { swingDrawing } from '../src/render/fighters/jingen';
import { sampleMotion } from '../src/render/fighters/mintKunMotion';
import { getNinjaConfig } from '../src/content/registry';
import { drawingFrame } from '../src/content/attackTempo';

it('interpolates half ticks without overshooting a change of direction',()=>{
  const track=[[0,0],[3,4],[7,5],[8,-2]];
  for(let i=0;i<track.length-1;i++){
    const [a,x]=track[i], [b,y]=track[i+1];
    for(let t=a;t<=b;t+=.5){
      expect(curve(track,t,1)).toBeGreaterThanOrEqual(Math.min(x,y));
      expect(curve(track,t,1)).toBeLessThanOrEqual(Math.max(x,y));
    }
  }
});

it.each([0,1,2])('anchors slash %i and its delayed mirror to contact',stage=>{
  const cfg=getNinjaConfig('jingen');
  const move=cfg.moves[(['SKILL1','SKILL1_B','SKILL1_C'] as const)[stage]]!;
  const [body,echo]=move.hitboxes;
  expect(echo.startFrame-body.startFrame).toBe(4);
  for(const hit of [body,echo]){
    const active=hit.startFrame;
    expect(swingDrawing(stage,0)).toBe(10);
    expect(scythePose(stage,0).extend).toBeGreaterThan(.9);
    for(let t=0;t<move.totalFrames;t+=.5){
      const p=scythePose(stage,t-active);
      expect(Object.values(p).every(Number.isFinite)).toBe(true);
      expect(swingDrawing(stage,t-active)).toBeLessThan(16);
    }
    expect(scythePose(stage,move.totalFrames-active).extend).toBe(0);
  }
});

it('plants both arrivals by the first cancel and settles the catch',()=>{
  expect(mirrorPose(2,true).lean).toBeLessThan(0);
  expect(mirrorPose(2,false).lean).toBeGreaterThan(0);
  for(const swap of [true,false])expect(mirrorPose(9,swap).brace).toBe(0);
  expect(catchPose(0).pose).toBe(6);
  expect(catchPose(8).height).toBeLessThan(1);
  expect(catchPose(18)).toEqual({pose:4,x:0,lift:0,tilt:0,height:1});
});

it.each(['A4','ULTIMATE'] as const)('keeps the %s dunk on the hit and eases its landing',id=>{
  const move=getNinjaConfig('xiaoheizi_kun').moves[id]!;
  const at=(t:number)=>sampleMotion(false,id,drawingFrame(move,t));
  expect(at(move.hitboxes.at(-1)!.startFrame).pose).toBe(30);
  for(let t=0;t<move.totalFrames;t+=.5){
    expect(Math.abs(at(t+.5).lift-at(t).lift)).toBeLessThan(7);
  }
  expect(at(move.totalFrames).lift).toBe(0);
});
