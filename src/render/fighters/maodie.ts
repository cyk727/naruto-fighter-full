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

function drawSonicHiss(ctx:CanvasRenderingContext2D,prog:number,scale:number){
 const alpha=Math.max(0,1-prog);
 ctx.save();
 ctx.globalCompositeOperation='lighter';
 // 3 层金色哈气扩散音浪弧
 for(let r=0;r<3;r++){
   const rp=Math.max(0,Math.min(1,prog*1.35-r*0.18));
   if(rp<=0||rp>=1)continue;
   const rad=(34+rp*105)*scale;
   ctx.globalAlpha=(1-rp)*0.88;
   ctx.strokeStyle=r===0?'#fffbeb':r===1?'#fde047':'#f59e0b';
   ctx.lineWidth=(6.5-r*1.5)*(1-rp*0.45);
   ctx.beginPath();
   ctx.arc(24+rp*42*scale,-48,rad,-0.68,0.68);
   ctx.stroke();
 }
 // 尖锐哈气气浪纹
 ctx.globalAlpha=alpha*0.8;
 ctx.strokeStyle='#fbbf24';
 ctx.lineWidth=2.5;
 for(let i=-2;i<=2;i++){
   const ang=i*0.24;
   const r0=(38+prog*46)*scale;
   const r1=(68+prog*92)*scale;
   ctx.beginPath();
   ctx.moveTo(22+Math.cos(ang)*r0,-48+Math.sin(ang)*r0);
   ctx.lineTo(22+Math.cos(ang)*r1,-48+Math.sin(ang)*r1);
   ctx.stroke();
 }
 ctx.restore();
}

function drawGiantPawPrint(ctx:CanvasRenderingContext2D,x:number,y:number,scale:number,alpha:number){
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(scale,scale);
 ctx.globalAlpha=alpha;
 // 地面冲击波环
 ctx.save();
 ctx.globalCompositeOperation='lighter';
 ctx.strokeStyle='#fde047';
 ctx.lineWidth=4.5;
 ctx.beginPath();
 ctx.ellipse(0,44,86*(1.25-alpha*0.35),24*(1.25-alpha*0.35),0,0,Math.PI*2);
 ctx.stroke();
 ctx.restore();
 // 巨型橘金猫掌主肉垫 + 4 趾肉垫
 ctx.fillStyle='rgba(251, 191, 36, 0.84)';
 ctx.strokeStyle='#fffbeb';
 ctx.lineWidth=3.5;
 ctx.beginPath();
 ctx.ellipse(0,12,30,23,0,0,Math.PI*2);
 ctx.fill();
 ctx.stroke();
 const toes:[number,number,number,number,number][]=[
   [-32,-16,12,15,-0.32],
   [-11,-28,13,17,-0.1],
   [11,-28,13,17,0.1],
   [32,-16,12,15,0.32],
 ];
 for(const [tx,ty,rx,ry,rot] of toes){
   ctx.beginPath();
   ctx.ellipse(tx,ty,rx,ry,rot,0,Math.PI*2);
   ctx.fill();
   ctx.stroke();
 }
 // 内层暖橙肉垫高光
 ctx.fillStyle='rgba(234, 88, 12, 0.45)';
 ctx.beginPath();
 ctx.ellipse(0,14,18,13,0,0,Math.PI*2);
 ctx.fill();
 ctx.restore();
}

export function drawMaodieMoveVisual(
 ctx:CanvasRenderingContext2D,
 moveId:string,
 frame:number,
 guarded:boolean
){
 // 普攻 4A：暖橘金猫爪弧光
 if(moveId==='A1'||moveId==='A2'||moveId==='A3'||moveId==='A4'){
   const start=moveId==='A4'?6:4;
   const end=moveId==='A4'?14:10;
   if(frame<start||frame>end)return;
   const p=(frame-start)/(end-start);
   ctx.save();
   ctx.globalCompositeOperation='lighter';
   ctx.globalAlpha=(1-p)*0.9;
   const cx=moveId==='A4'?58:42;
   const cy=moveId==='A3'?-58:-44;
   const rad=moveId==='A4'?58:42;
   for(let k=-1;k<=1;k++){
     ctx.strokeStyle=k===0?'#fffbeb':'#fbbf24';
     ctx.lineWidth=k===0?4.5:2.8;
     ctx.beginPath();
     if(moveId==='A3'){
       ctx.arc(cx,cy+k*8,rad,-Math.PI*0.75+p*0.4,-Math.PI*0.1+p*0.4);
     }else{
       ctx.arc(cx,cy+k*9,rad,-0.85+p*0.35,0.75+p*0.35);
     }
     ctx.stroke();
   }
   ctx.restore();
   return;
 }

 // 1技能·哈气警告：金色哈气音浪
 if(moveId==='SKILL1'){
   if(frame>=7&&frame<=18){
     drawSonicHiss(ctx,(frame-7)/11,1.08);
   }
   return;
 }

 // 2技能·这碗我的：护食金碗光盾 + (反击金爪 / 干饭回血星光)
 if(moveId==='SKILL2'){
   // 护食金碗光盾 (frames 2..16)
   if(frame>=2&&frame<=16){
     const pulse=Math.sin(frame*0.55)*3;
     ctx.save();
     ctx.globalCompositeOperation='lighter';
     ctx.fillStyle='rgba(251, 191, 36, 0.18)';
     ctx.beginPath();
     ctx.arc(4,-42,50+pulse,0,Math.PI*2);
     ctx.fill();
     ctx.strokeStyle='#fde047';
     ctx.lineWidth=3.2;
     ctx.beginPath();
     ctx.arc(4,-42,50+pulse,-Math.PI*0.88,Math.PI*0.22);
     ctx.stroke();
     ctx.strokeStyle='#fffbeb';
     ctx.lineWidth=1.8;
     ctx.beginPath();
     ctx.arc(4,-42,42+pulse*0.6,-Math.PI*0.65,0.12);
     ctx.stroke();
     // 脚下金碗护罩底环
     ctx.strokeStyle='rgba(253, 224, 71, 0.72)';
     ctx.lineWidth=2.5;
     ctx.beginPath();
     ctx.ellipse(4,-4,44+pulse,12,0,0,Math.PI*2);
     ctx.stroke();
     ctx.restore();
   }

   if(guarded){
     // 格挡反击爆裂金环 (frames 16..22)
     if(frame>=16&&frame<=22){
       const bp=(frame-16)/6;
       ctx.save();
       ctx.globalCompositeOperation='lighter';
       ctx.globalAlpha=1-bp;
       ctx.strokeStyle='#fef08a';
       ctx.lineWidth=6*(1-bp*0.5);
       ctx.beginPath();
       ctx.arc(10,-46,32+bp*76,0,Math.PI*2);
       ctx.stroke();
       ctx.restore();
     }
     // 霸体护食暴怒四爪挥击 (frames 18..26)
     if(frame>=18&&frame<=26){
       const cp=(frame-18)/8;
       ctx.save();
       ctx.globalCompositeOperation='lighter';
       ctx.globalAlpha=(1-cp)*0.95;
       for(let k=-1.5;k<=1.5;k+=1){
         ctx.strokeStyle=Math.abs(k)<1?'#fffbeb':k<0?'#facc15':'#fb923c';
         ctx.lineWidth=Math.abs(k)<1?5.5:3.5;
         ctx.beginPath();
         ctx.arc(52+cp*22,-48+k*10,64+cp*16,-0.95+cp*0.3,0.85+cp*0.3);
         ctx.stroke();
       }
       ctx.restore();
     }
   }else if(frame>=17&&frame<=29){
     // 未触发格挡：干饭回血星光 (frames 17..29)
     const ep=(frame-17)/12;
     ctx.save();
     ctx.globalCompositeOperation='lighter';
     // 饭碗周围暖金翠绿光晕
     ctx.globalAlpha=Math.sin(ep*Math.PI)*0.45;
     ctx.fillStyle='#86efac';
     ctx.beginPath();
     ctx.ellipse(8,-18,36+ep*12,14,0,0,Math.PI*2);
     ctx.fill();
     // 飘升回血星光十字
     const stars:[number,number,number][]=[
       [-22,-24,0],[-6,-36,0.15],[14,-28,0.08],[28,-22,0.22],[2,-44,0.3],
     ];
     for(let i=0;i<stars.length;i++){
       const [sx,sy,delay]=stars[i];
       const sp=Math.max(0,Math.min(1,(ep-delay)/0.7));
       if(sp<=0||sp>=1)continue;
       const y=sy-sp*42;
       const r=(5.5-i*0.4)*(1-sp*0.35);
       ctx.globalAlpha=Math.sin(sp*Math.PI)*0.95;
       ctx.strokeStyle=i%2===0?'#86efac':'#fde047';
       ctx.lineWidth=2.4;
       ctx.beginPath();
       ctx.moveTo(sx-r,y);ctx.lineTo(sx+r,y);
       ctx.moveTo(sx,y-r);ctx.lineTo(sx,y+r);
       ctx.stroke();
     }
     ctx.restore();
   }
   return;
 }

 // 3技能·三哈一重拍：三声递增金色哈气音浪 + 奥义巨型猫爪重拍
 if(moveId==='ULTIMATE'){
   if(frame>=8&&frame<=16)drawSonicHiss(ctx,(frame-8)/8,1.05);
   if(frame>=18&&frame<=26)drawSonicHiss(ctx,(frame-18)/8,1.22);
   if(frame>=28&&frame<=36)drawSonicHiss(ctx,(frame-28)/8,1.4);
   if(frame>=43&&frame<=57){
     const sp=(frame-43)/14;
     const drop=sp<0.22?sp/0.22:1;
     const alpha=sp<0.22?0.5+0.5*drop:Math.max(0,1-(sp-0.22)/0.78);
     const scale=1.35-0.25*drop+sp*0.25;
     drawGiantPawPrint(ctx,96,-54+(1-drop)*-48,scale,alpha);
   }
 }
}
