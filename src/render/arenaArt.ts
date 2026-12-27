import type {StageId} from './stages';
import type {ScrollId} from '../core/scrolls';

type Brush=CanvasRenderingContext2D;
const cache=new Map<string,HTMLImageElement>();
function asset(key:string){
 if(typeof Image==='undefined')return;
 let img=cache.get(key);
 if(!img){
   img=new Image();img.decoding='async';img.src='/assets/arena/'+key+'.webp';cache.set(key,img);
 }
 return img.complete && img.naturalWidth ? img : undefined;
}
const scenes:Record<StageId,[string,number]>={
 MOON_GARDEN:['moon',487],THUNDER_PALACE:['thunder',490],
 KUN_COURT:['court',475],SNOW_FOREST:['snow',477]
};
// The ground boundary in the source art projects to the farthest playable lane.
export function backdrop(c:Brush,id:StageId,cam:number,t:number){
 const scene=scenes[id];
 if(!scene)return false;
 const [key,split]=scene,img=asset(key);
 if(!img)return false;
 const x=-68-Math.max(-220,Math.min(220,cam-220))*.19;
 c.save();c.imageSmoothingEnabled=true;
 c.drawImage(img,0,0,img.width,split,x,-20,1096,270);
 c.drawImage(img,0,split,img.width,img.height-split,x,250,1096,310);
 const mobile=c.canvas.width<=960;
 if(key==='moon'||key==='snow'){
   const snow=key==='snow';
   for(let i=0;i<(mobile?12:24);i++){
     const d=.42+(i%6)*.11,a=i*2.4+t*(.62+i%3*.13);
     const y=(i*127+t*d*(snow?30:39))%590-30;
     const px=((i*223+1300+t*d*(snow?10:38)+Math.sin(a)*24-cam*d)%1060)-50;
     const s=(snow?10:20)*d;
     fx(c,snow?16:15,px,y,s,s*(snow?1:.7+.26*Math.sin(a)),snow?.65:.86,a);
   }
 }else if(key==='court'){
   for(const u of [353,1321]){
     fx(c,17,x+u*1096/img.width,53,72,64,.44+.2*Math.sin(t*2+u));
   }
 }else{
   const pulse=.16+.2*Math.pow(Math.max(0,Math.sin(t*1.5)),6);
   fx(c,17,x+858*1096/img.width,27,135,130,pulse);
   for(let i=0;i<9;i++)fx(c,17,(i*157+1180-cam*.22+t*14)%1080-60,220+24*Math.sin(i+t*.8),9,9,.55);
 }
 c.restore();return true;
}

// Numeric IDs 0..8 use the impact atlas; 9..17 use the scroll atlas.
// Isolate each cell once and soften its outer glow at the crop edges.
const cells=new Map<number,HTMLCanvasElement>();
function cell(id:number){
 const prior=cells.get(id);if(prior)return prior;
 const sheet=asset(id<9?'effects':'scrolls');
 if(!sheet || typeof document==='undefined')return;
 const n=id%9, s=418;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=s;
 const g=canvas.getContext('2d');if(!g)return;
 g.drawImage(sheet,(n%3)*s,Math.floor(n/3)*s,s,s,0,0,s,s);
 g.globalCompositeOperation='destination-in';
 for(let axis=0;axis<2;axis++){
   const fade=g.createLinearGradient(0,0,axis?0:s,axis?s:0);
   fade.addColorStop(0,'transparent');fade.addColorStop(.055,'black');
   fade.addColorStop(.945,'black');fade.addColorStop(1,'transparent');
   g.fillStyle=fade;g.fillRect(0,0,s,s);
 }
 cells.set(id,canvas);return canvas;
}
export function fx(c:Brush,id:number,x:number,y:number,w:number,h:number,opacity=1,angle=0,facing=1){
 const art=cell(id);if(!art)return false;
 if(opacity<=0)return true;
 c.save();c.imageSmoothingEnabled=true;c.globalAlpha*=Math.min(opacity,1);
 c.translate(x,y);c.scale(facing,1);c.rotate(angle);
 c.drawImage(art,-w/2,-h/2,w,h);c.restore();return true;
}
export function scrollArt(c:Brush,id:ScrollId,x:number,y:number,q:number){
 const bloom=Math.min(1,.55+q*3);
 switch(id){
 case 'LIGHTNING_STRIKE':return fx(c,9,x,y-135,160+32*q,330,.94);
 case 'FROST_SNOW':return fx(c,10,x,y-73*bloom,240*bloom,182*bloom,.94);
 case 'WIND_VORTEX':return fx(c,14,x,y,206*bloom,105*bloom,.8);
 case 'CYCLONE':return fx(c,14,x,y-35,100+220*q,90+135*q);
 case 'SUPER_ARMOR':return fx(c,12,x,y-59*bloom,152*bloom,166*bloom,.82);
 case 'CHAKRA_SURGE':return fx(c,13,x,y-92*bloom,142,242*bloom,.88);
 default:return false;
 }
}
export function projectileArt(c:Brush,kind:string,x:number,y:number,w:number,h:number,t:number,dir:number){
 switch(kind){
 case 'THUNDER_ORB':return fx(c,4,x,y,w*1.52,h*1.52,1,t*.1,dir);
 case 'SNOWBALL':return fx(c,5,x,y,w*1.13,h*1.3,1,t*.085,dir);
 case 'ICE_BREATH':return fx(c,6,x,y,w*1.07,h*1.25,.95,0,dir);
 case 'DROOL_SHOT':return fx(c,7,x-dir*w*.1,y,w*1.32,h*1.7,1,0,dir);
 default:return false;
 }
}
export function warmArena(){
 if(typeof Image!=='undefined'){
   asset('effects');asset('scrolls');
 }
}
