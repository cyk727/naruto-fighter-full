import { expect, it } from 'vitest';
import { catchPose, curve, mirrorPose, scythePose } from '../src/render/fighters/duoTiming';
import { createInitialWorld } from '../src/core/simulation';
import { bridge, walkPose, swingDrawing } from '../src/render/fighters/jingen';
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
    expect(swingDrawing(stage,0)).toBe(stage===2?10:29);
    expect(scythePose(stage,0).extend).toBeGreaterThan(.9);
    for(let t=0;t<move.totalFrames;t+=.5){
      const p=scythePose(stage,t-active);
      expect(Object.values(p).every(Number.isFinite)).toBe(true);
      expect(swingDrawing(stage,t-active)).toBeLessThan(32);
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

it('keeps a continuous eight-pose walk across the phase wrap',()=>{
  const ids=new Set<number>();
  for(let i=0;i<64;i++)ids.add(walkPose(i/64).id);
  expect(ids.size).toBe(8);
  expect(walkPose(0)).toEqual(walkPose(1));
  expect(walkPose(.9999).lift).toBeCloseTo(walkPose(0).lift);
});

it('carries walking weight into A1 and the next slash without delaying contact',()=>{
  const cfg=getNinjaConfig('jingen');
  const f=createInitialWorld(cfg,cfg).fighters[0];
  f.state='MOVE';
  let previous=bridge(f,0,walkPose(.33));
  f.state='ATTACK';
  let time=0;
  for(const id of ['A1','SKILL1','SKILL1_B','SKILL1_C'] as const){
    f.currentMove=id;
    f.stateFrame=0;
    const contact=cfg.moves[id]!.hitboxes[0].startFrame;
    const target={id:id==='SKILL1_C'?10:29,x:6,height:1,lift:0,tilt:.03};
    time+=.5;
    expect(bridge(f,time,target,contact).id).toBe(previous.id);
    for(let i=1;i<=contact*2;i++){
      time+=.5;
      f.stateFrame=Math.floor(i/2);
      previous=bridge(f,time,target,contact);
    }
    expect(previous).toEqual(target);
  }
});
