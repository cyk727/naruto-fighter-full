import type { FighterEntity } from '../core/types';

type Snapshot = Pick<FighterEntity,'x'|'z'|'ninjaId'>;
type Step = { from:number, to:number, frame:number };
const steps=new WeakMap<FighterEntity,Step>();
// Only measure resolved ground travel. Idling, hitstop and pushing into
// the wall should not advance the foot cycle. Never write simulation data.
export function advanceStride(f:FighterEntity, prev:Snapshot|null, frame:number){
  if(f.state!=='MOVE'||!prev||prev.ninjaId!==f.ninjaId){
    steps.delete(f);
    return;
  }
  const last=steps.get(f);
  if(last?.frame===frame)return;
  const from=last && last.frame===frame-1 ? last.to%1 : 0;
  const travel=Math.hypot(f.x-prev.x,(f.z-prev.z)*1.35)/100;
  const length=f.ninjaId==='naiwa_frog'?87:f.ninjaId.endsWith('_puppy')?130:123;
  steps.set(f,{from,to:from+(travel<18?travel/length:0),frame});
}
export function stridePhase(f:FighterEntity,alpha:number){
  const s=steps.get(f);
  return s?(s.from+(s.to-s.from)*alpha)%1:0;
}
