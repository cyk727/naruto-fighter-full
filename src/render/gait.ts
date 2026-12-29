import type { FighterEntity } from '../core/types';

// Trimmed art bounds. Each row has four unique drawings. Pivots are measured
// from the torso, independent of trailing cloth, outstretched paws or the ball.
const bounds = [
  [
    [47, 81, 212, 165], [382, 80, 190, 161], [666, 80, 215, 151], [979, 82, 218, 164],
    [65, 360, 210, 224], [378, 359, 190, 225], [685, 359, 207, 215], [1000, 358, 197, 227],
    [65, 675, 182, 215], [384, 675, 171, 208], [690, 673, 184, 217], [1007, 673, 182, 217],
    [61, 988, 201, 242], [397, 988, 156, 235], [676, 992, 210, 239], [996, 988, 200, 227],
  ],
  [
    [60, 49, 190, 243], [361, 48, 186, 244], [663, 48, 194, 244], [953, 48, 275, 227],
    [76, 362, 174, 244], [386, 360, 161, 246], [667, 360, 190, 245], [954, 357, 274, 230],
    [31, 665, 227, 258], [357, 664, 205, 257], [647, 666, 234, 255], [945, 670, 270, 243],
    [88, 1015, 155, 165], [389, 1013, 150, 163], [689, 1013, 160, 157], [995, 1011, 177, 142],
  ],
  [
    [51, 86, 185, 161], [302, 58, 211, 164], [574, 91, 236, 133], [892, 70, 189, 177],
    [41, 363, 192, 152], [304, 328, 208, 162], [572, 359, 247, 133], [875, 339, 212, 177],
    [46, 630, 194, 156], [311, 589, 205, 162], [578, 620, 236, 148], [881, 605, 198, 177],
    [39, 885, 200, 184], [308, 847, 205, 182], [578, 880, 234, 151], [878, 871, 197, 196],
    [31, 1172, 223, 177], [305, 1139, 215, 181], [569, 1164, 249, 159], [872, 1156, 217, 193],
  ],
] as const;

const urls=['/assets/stride-companions.png','/assets/stride-heroes.png','/assets/stride-pups.png'];
const sheets: HTMLImageElement[]=[];
type Track={sheet:number;row:number;length:number;scale:number;pivot:number[];rise:number;beats:number};
function cycle(sheet:number,row:number,length:number,scale:number,pivot:number[],rise:number,beats=2):Track{
  return {sheet,row,length,scale,pivot,rise,beats};
}
const tracks:Record<string,Track>={
  goujun_bear: cycle(0,0,150,.46,[-3,1,-4,-4],4,1),
  naiwa_frog: cycle(0,1,113,.46,[0,-4,0,-4],4),
  xiaoheizi_kun: cycle(0,2,136,.46,[0,-2,-3,-4],3),
  taidi_panda: cycle(0,3,151,.478,[0,2,0,-2],3.6),
  shiqi_young: cycle(1,0,147,.59,[0,-5,-1,5],3.4),
  unarmed: cycle(1,1,147,.59,[3,-8,-1,5],3.4),
  sikong_thunder: cycle(1,2,155,.514,[0,-1,-2,-5],3.1),
  bohe_cat: cycle(1,3,128,.53,[0,-2,-4,-7],4.2,1),
  goudie_puppy: cycle(2,0,147,.46,[1,-2,-5,0],3,1),
  gouye_puppy: cycle(2,1,151,.448,[0,-1,-5,-1],3.5,1),
  waigua_puppy: cycle(2,2,139,.414,[0,-2,-3,0],2.9,1),
  wanzi_puppy: cycle(2,3,148,.44,[0,-1,-4,0],3.6,1),
  haha_puppy: cycle(2,4,145,.433,[-2,0,-3,-1],4,1),
};

export function prepareGaits(kinds:string[]){
  for(const kind of kinds){
    const track=tracks[kind.toLowerCase()];
    if(!track || sheets[track.sheet])continue;
    const img=new Image();
    img.decoding='async';
    img.src=urls[track.sheet];
    sheets[track.sheet]=img;
  }
}

export function strideLength(id:string){return id==='jingen'?158:id==='ck_sword'||id==='goudie_adult'||id==='goudie_prince'?155:tracks[id]?.length??138;}

type StepArt={image:HTMLImageElement;rect:readonly number[];scale:number;pivot:number};
export type Body={id:number;span?:number;link?:number;special?:number;x:number;lift:number;tilt:number;height:number;art?:StepArt};

export function gaitPose(f:FighterEntity,phase:number,base:Body):Body{
  const track=tracks[f.ninjaId==='shiqi_young' && f.weaponDropped?'unarmed':f.ninjaId];
  if(!track)return base;
  const {sheet,row,scale,pivot,rise,beats}=track;
  const image=sheets[sheet];
  if(!image?.naturalWidth)return base;
  const index=Math.floor(phase*4)%4;
  const cells=bounds[sheet];
  const rect=cells[row*4+index];
  const span=rect[3]*scale;
  const stride=phase*2*Math.PI;
  const flight=(1-Math.cos(stride*beats))*.5;
  const lean=Math.sin(stride);
  const radians=f.ninjaId==='goujun_bear'||f.ninjaId==='naiwa_frog';
  // The shortest silhouette is in flight. Match its crown to the planted
  // pose and leave the extra clearance below the feet.
  const planted=Math.max(cells[row*4][3],cells[row*4+1][3],cells[row*4+3][3])*scale;
  const compression=phase<.25 && sheet===2 ? .058 : .035;
  const height=1-.012*Math.cos(stride*beats)+Math.min(compression,(planted-span)*.006);
  const lift=Math.max(0,planted-span*height-1.2+rise*flight);
  const tilt=(beats===1?1.65*lean:1.2-.85*Math.cos(stride*2))*(radians?Math.PI/180:1);
  return {id:base.id,art:{image,rect,scale,pivot:pivot[index]},span,
    x:-1.7*Math.sin(stride*beats),lift,tilt,height};
}

export function paintGait(c:CanvasRenderingContext2D,p:Body,radians=false){
  if(!p.art)return false;
  const {image,rect,scale,pivot}=p.art;
  const [sx,sy,w,h]=rect;
  const pad=4;
  const width=(w+2*pad)*scale, height=(h+2*pad)*scale;
  c.save();
  c.translate(p.x+pivot,-p.lift);
  c.scale(1/Math.sqrt(p.height),p.height);
  c.translate(0,-h*scale/2);
  c.rotate(radians?p.tilt:p.tilt*Math.PI/180);
  c.drawImage(image,sx-pad,sy-pad,w+2*pad,h+2*pad,-width/2,-height/2,width,height);
  c.restore();
  return true;
}
