import { expect, it } from 'vitest';
import { listNinjas } from '../src/content/registry';
import { createInitialWorld } from '../src/core/simulation';
import { advanceStride, stridePhase, joinStride } from '../src/render/stride';

it.each(listNinjas().filter(cfg => cfg.id !== 'prototype'))('$id 步态按位移推进，停步和换人后重置', cfg => {
  const f = createInitialWorld(cfg, cfg).fighters[0];
  f.state = 'MOVE';
  f.stateFrame = 135;
  const start = { ...f };
  f.x += 500;
  const snapshot = { ...f };
  advanceStride(f, start, 136);
  const end = stridePhase(f, 1);
  expect(end).toBeGreaterThan(0);
  expect(stridePhase(f, 0)).toBe(0);
  expect(stridePhase(f, 0.5)).toBeCloseTo(end / 2);
  advanceStride(f, start, 136);
  expect(stridePhase(f, 1)).toBe(end);
  expect(f).toEqual(snapshot);

  // Pushing against a wall must not cycle the legs.
  advanceStride(f, snapshot, 137);
  expect(stridePhase(f, 1)).toBe(end);
  f.x -= 500;
  advanceStride(f, snapshot, 138);
  expect(stridePhase(f, 1)).toBeCloseTo(end * 2);
  f.state = 'IDLE';
  advanceStride(f, start, 139);
  expect(stridePhase(f, 1)).toBe(0);
  f.state = 'MOVE';
  f.z += 300;
  advanceStride(f, start, 140);
  expect(stridePhase(f, 1)).toBeGreaterThan(0);
  advanceStride(f, { ...start, ninjaId: 'replacement' }, 141);
  expect(stridePhase(f, 1)).toBe(0);
});

it('plants the feet at the boundary, but keeps the running pose through hitstop',()=>{
  const cfg=listNinjas().find(c=>c.id==='shiqi_young')!;
  const f=createInitialWorld(cfg,cfg).fighters[0];
  const pose={id:1,x:0,lift:0,tilt:0,height:1};
  f.state='MOVE';
  for(let t=1;t<21;t++){
    const prev={...f};
    if(t===1||t>14)f.x+=600;
    advanceStride(f,prev,t,t>=2 && t<9);
    const id=joinStride(f,t,1,pose).id;
    if(t<9||t>=19)expect(id).toBe(1);
    if(t===14)expect(id).toBe(4);
  }
});
