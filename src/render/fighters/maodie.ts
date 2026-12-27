import {drawingFrame} from '../../content/attackTempo';
import type {FighterEntity,MoveDef} from '../../core/types';
import {stridePhase} from '../stride';

// Source bounds, then foot pivot X and Y in the original atlas. Draw facing right.
const frames=[
 [1,52,316,234,160,277],[322,66,307,222,477,280],[631,67,311,220,793,279],[944,48,310,202,1102,241],
 [13,338,277,276,156,605],[315,403,315,205,469,599],[636,339,305,271,764,602],[956,322,287,291,1083,604],
 [1,653,320,240,151,884],[327,664,274,251,465,906],[620,675,315,243,769,909],[936,660,318,258,1067,909],
 [8,1021,302,213,157,1225],[319,957,283,276,454,1224],[606,1054,336,164,774,1210],[950,954,272,282,1093,1228]
] as const;
const special=[
 [5,66,307,218,159,275],[314,65,297,219,465,275],[614,68,328,216,756,274],[943,69,311,215,1080,274],
 [10,347,278,245,151,582],[302,344,285,248,444,582],[606,345,286,244,742,578],[910,351,344,241,1040,581],
 [4,667,285,220,151,877],[292,665,308,222,433,877],[601,665,297,222,751,878],[907,665,347,222,1049,878],
 [3,945,318,269,135,1205],[322,926,242,289,439,1206],[571,920,346,303,730,1210],[919,963,333,258,1060,1209]
] as const;
const flow=[
 [14,58,306,225,167,275],[323,66,304,218,476,276],[629,65,302,218,777,274],[937,54,317,193,1092,238],
 [10,342,282,273,158,607],[316,381,304,232,474,604],[630,373,294,240,772,604],[947,316,281,300,1085,607],
 [19,664,297,244,161,898],[325,639,298,254,474,883],[626,662,304,256,776,908],[940,685,306,234,1088,908],
 [11,953,286,277,154,1218],[302,993,302,236,452,1216],[607,1060,335,158,776,1208],[944,992,303,232,1089,1211]
] as const;
const cast=[
 [7,67,301,217,155,275],[317,64,289,220,462,274],[610,69,320,215,753,274],[934,68,312,215,1076,274],
 [8,349,281,251,147,591],[302,345,283,256,444,592],[603,346,305,255,743,590],[911,351,334,249,1045,590],
 [6,669,278,217,148,877],[290,666,311,221,436,877],[602,665,302,222,756,877],[908,667,330,220,1050,877],
 [1,949,292,267,140,1206],[305,919,261,300,440,1209],[568,924,346,311,730,1223],[917,957,319,266,1064,1212]
] as const;
export const rectangles=[...frames,...special,...flow,...cast];
// Sheet indices: 0 base, 16 skills, 32 locomotion links, 48 skill links.
// Timeline keys use authored pose ticks, not simulation tick numbers.
const tracks:Record<string,number[]>={
 A1:[0,4,1,36,3,37,5,6,9,38,12,37,15,36,17,4],
 A2:[0,36,2,37,4,5,5,11,9,38,12,43,14,47,17,4],
 A3:[0,47,2,37,4,39,5,7,9,39,12,36,14,37,17,4],
 A4:[0,36,2,40,4,5,5,41,7,8,11,42,14,43,17,12,20,47,23,4],
 SKILL1:[0,47,1,48,2,16,3,17,5,10,6,49,7,50,8,18,13,50,15,19,18,51,21,48,24,47,26,4],
 SKILL2:[0,52,2,20,3,53,6,21,17,53,20,20,25,52,28,47,30,4],
 COUNTER:[0,52,2,20,3,53,6,21,16,22,17,54,19,23,23,55,26,53,28,47,30,4],
 ULTIMATE:[0,47,2,5,4,24,7,56,9,25,13,57,16,26,18,58,19,27,23,57,25,26,27,58,29,28,
   34,59,36,60,38,29,40,61,42,62,43,30,45,31,50,63,54,43,57,47,60,36,62,4],
 WAKEUP:[0,14,3,46,7,12,10,43,13,47,16,4],
 KNOCKDOWN:[0,45,3,14],SUBSTITUTION:[0,40,2,5,5,47,8,4],
 HITSTUN:[0,13,4,44,9,9,15,47],AIRBORNE:[0,13,5,44,12,45],
};
const run=[0,32,1,33,2,34,3,35];
function sample(keys:number[],t:number){
 let i=0;
 while(i+2<keys.length && keys[i+2]<=t)i+=2;
 return keys[i+1];
}
function arc(t:number,start:number,end:number){
 const q=Math.max(0,Math.min(1,(t-start)/(end-start)));
 return 4*q*(1-q);
}
export function pose(state:string,t:number,clock:number,stride:number,id='',guard=false){
 let frame=4,x=0,lift=0,tilt=0;
 const phase=((stride%1)+1)%1;
 if(state==='MOVE'){
   frame=run[Math.floor(phase*8)];
   lift=7*arc(phase<.25?phase+1:phase,.625,1.125);
 }else if(state==='ATTACK' && tracks[id]){
   frame=sample(tracks[id==='SKILL2' && guard?'COUNTER':id],t);
   if(id==='A4'){lift=14*arc(t,4,14);x=13*arc(t,4,18);}
   else if(id==='A3'){lift=4*arc(t,3,12);x=4*arc(t,2,13);}
   else if(id==='A1'||id==='A2'){x=7*arc(t,2,12);tilt=.045*arc(t,3,11);}
   else if(id==='SKILL1')x=-4*arc(t,8,19);
   else if(id==='ULTIMATE'){
     lift=17*arc(t,38,45);
     x=10*arc(t,38,54);
   }
 }else if(state==='KO')frame=14;
 else if(state==='VICTORY')frame=15;
 else if(tracks[state]){
   frame=sample(tracks[state],t);
   if(state==='HITSTUN')x=-5*Math.exp(-t/5);
   if(state==='AIRBORNE')tilt=-.14*arc(t,0,16);
 }else {
   const wave=Math.sin(clock*Math.PI/48);
   lift=.55*(wave+1);tilt=.012*wave;
 }
 return {frame,x,lift,tilt};
}
export function paintPose(c:CanvasRenderingContext2D,images:CanvasImageSource[],p:ReturnType<typeof pose>){
 const [x,y,w,h,px,py]=rectangles[p.frame];
 c.save();c.translate(p.x,-p.lift);c.rotate(p.tilt);c.scale(.36,.36);
 c.drawImage(images[p.frame>>4],x,y,w,h,x-px,y-py,w,h);c.restore();
}
let atlas:HTMLImageElement[]|undefined;
export function drawMaodie(ctx:CanvasRenderingContext2D,f:FighterEntity,m:MoveDef|undefined,time:number,interp=1){
 if(!atlas)atlas=['MAODIE','MAODIE_SKILLS','MAODIE_FLOW','MAODIE_CAST'].map(key=>{
   const img=new Image();img.src='/assets/'+key+'.png';return img;
 });
 if(!atlas[0].naturalWidth)return;
 const tick=Math.max(0,f.stateFrame-1+interp);
 const impact=m?.hitboxes.some(h=>h.startFrame===f.stateFrame);
 const u=m?drawingFrame(m,impact?f.stateFrame:tick):tick;
 const phase=f.state==='MOVE'?stridePhase(f,interp):0;
 const p=pose(f.state,u,time+interp,phase,m?.id,f.moveGrantedGuardChakra);
 if(!atlas[p.frame>>4].naturalWidth)p.frame=4;
 paintPose(ctx,atlas,p);
}
