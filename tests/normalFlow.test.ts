import {it,expect} from 'vitest';
import {listNinjas} from '../src/content/registry';
import {drawingMove,drawingFrame} from '../src/content/attackTempo';
import {basicPose} from '../src/render/fighters/jingen';

it('uses a unique contact drawing per normal and recovers smoothly at half ticks',()=>{
  const contacts=new Set<number>();
  for(let k=0;k<4;k++){
    contacts.add(basicPose(k,0).id);
    for(let t=-5;t<45;t+=.5){
      const a=basicPose(k,t),b=basicPose(k,t+.5);
      expect(a.id).toBeLessThan(48);
      expect(Math.abs(b.x-a.x)).toBeLessThan(6);
      expect(Math.abs(b.lift-a.lift)).toBeLessThan(4);
    }
    expect(basicPose(k,45).id).toBe(1);
  }
  expect(contacts.size).toBe(4);
});

it.each(listNinjas().filter(cfg=>cfg.id!=='prototype'))('$id extends normal recovery and preserves contact',cfg=>{
  for(const m of Object.values(cfg.moves)){
    if(!/^A[1-5]$/.test(m.id) || m.visualStyle==='BURROW_HIDE')continue;
    if(m.visualStyle==='BURROW_ERUPT'){
      expect(m.totalFrames).toBe(34);
      continue;
    }
    const src=drawingMove(m);
    const start=src.hitboxes[0].startFrame;
    const old=src.totalFrames+Math.round((src.totalFrames-start)*.88);
    expect(m.totalFrames).toBeGreaterThanOrEqual(old+4);
    expect(m.hitboxes[0].startFrame).toBe(start);
    expect(drawingFrame(m,m.totalFrames)).toBe(src.totalFrames);
  }
});
