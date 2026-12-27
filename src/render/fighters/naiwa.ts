import { drawingFrame } from '../../content/attackTempo';
import { buddiesLinks, poseAt, skillLinks } from '../links';
import { paintGait } from '../gait';
import { stridePhase, joinStride, weightShift } from '../stride';
import type {FighterEntity, MoveDef} from '../../core/types'

type Brush=CanvasRenderingContext2D
type Atlas={image:HTMLImageElement|HTMLCanvasElement;ratio:number}
const frames=[
  [16,28,278,280],[325,56,285,242],[657,40,257,249],[974,42,252,256],
  [20,348,267,264],[324,345,289,265],[657,343,247,270],[957,342,264,274],
  [17,715,248,215],[343,629,233,267],[640,656,270,213],[952,723,273,207],
  [16,997,283,235],[330,953,277,234],[638,1079,291,150],[954,1005,280,223],
  [16,26,261,282],[323,36,266,270],[634,19,269,287],[950,20,294,286],
  [17,342,265,274],[322,342,268,273],[637,329,269,289],[948,374,288,244],
  [19,647,258,282],[324,652,276,277],[634,678,267,212],[941,729,298,167],
  [16,994,267,245],[317,1011,275,225],[635,949,270,265],[941,973,285,269]
]
const unit=(x:number)=>Math.min(1,Math.max(0,x))
const tau=Math.PI*2
type Smooth={
  key:string;frame:number;
  px:number;py:number;pt:number;ph:number;
  x:number;y:number;tilt:number;height:number;
  bx:number;by:number;bt:number;bh:number;blend:number
}
const smoothers=new WeakMap<FighterEntity,Smooth>()
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
function smoothPose(f:FighterEntity,x:number,y:number,tilt:number,height:number,interp:number){
  const key=f.state==='ATTACK'?`A:${f.currentMove??''}`:f.state
  const prev=smoothers.get(f)
  const advanced=!prev||f.stateFrame!==prev.frame||prev.key!==key
  if(!advanced&&prev){
    return {
      x:prev.px+(prev.x-prev.px)*interp,
      y:prev.py+(prev.y-prev.py)*interp,
      tilt:prev.pt+(prev.tilt-prev.pt)*interp,
      height:prev.ph+(prev.height-prev.ph)*interp
    }
  }
  let bx=0,by=0,bt=0,bh=0,blend=0
  if(prev&&prev.key!==key){
    bx=clamp(prev.x-x,-24,24);by=clamp(prev.y-y,-18,18)
    bt=clamp(prev.tilt-tilt,-.24,.24);bh=clamp(prev.height-height,-.18,.18)
    blend=4
  }else if(prev&&prev.blend>0){
    blend=Math.max(0,prev.blend-1)
    bx=prev.bx;by=prev.by;bt=prev.bt;bh=prev.bh
  }
  const w=blend>0?(blend/4)*(blend/4):0
  const ox=x+bx*w,oy=y+by*w,ot=tilt+bt*w,oh=height+bh*w
  const px=prev?prev.x:ox,py=prev?prev.y:oy,pt=prev?prev.tilt:ot,ph=prev?prev.height:oh
  smoothers.set(f,{key,frame:f.stateFrame,px,py,pt,ph,x:ox,y:oy,tilt:ot,height:oh,bx,by,bt,bh,blend})
  return {
    x:px+(ox-px)*interp,
    y:py+(oy-py)*interp,
    tilt:pt+(ot-pt)*interp,
    height:ph+(oh-ph)*interp
  }
}
function pulse(c:Brush,u:number,x:number,y:number,r:number,aspect:number){
  if(u<0||u>=1)return
  c.save()
  c.globalCompositeOperation='lighter'
  c.globalAlpha*=(1-u)**1.5
  for(let i=0;i<3;i++){
    const d=(.25+Math.sqrt(u)*.8)*r*(1-i*.11)
    c.strokeStyle=['#ffe68d','#ff9a32','#9efac0'][i]
    c.lineWidth=(1-u)*(i===0?4:2)
    c.beginPath();c.ellipse(x,y,d,d*aspect,0,0,tau);c.stroke()
  }
  c.restore()
}
function tongue(c:Brush,t:number,skill:boolean,mouthX:number,mouthY:number){
  const end=skill?15:14
  const u=unit((t-4)/3)*unit((end+6-t)/6)
  if(!u)return
  const x=29+(skill?181:118)*u
  const y=skill?-49:-54-24*Math.sin((t-6)*.32)
  c.save()
  c.lineCap='round'
  c.beginPath();c.moveTo(mouthX,mouthY)
  c.bezierCurveTo(45,-69,x*.78,y+12*Math.sin(t*.67),x,y)
  for(const [color,w] of [['#6d2039',11],['#ff5981',8],['#ffbdd3',2]] as const){
    c.strokeStyle=color;c.lineWidth=w;c.stroke()
  }
  c.fillStyle='#ff7295';c.beginPath();c.ellipse(x,y,9,6,0,0,tau);c.fill()
  c.restore()
}
function laugh(c:Brush,t:number){
  for(let n=0;n<3;n++){
    const u=(t-10-n*12)/16
    if(u<0||u>=1)continue
    pulse(c,u,20,-64,130+n*25,.65)
    c.save()
    c.globalAlpha*=Math.sin(Math.PI*u)
    c.font='900 '+(26+n*5)+'px KaiTi,serif'
    c.textAlign='center';c.lineWidth=4;c.strokeStyle='#7b271d'
    c.fillStyle='#ffe991'
    for(const side of [-1,1]){
      c.save();c.translate(side*(56+u*103),-98-38*u-14*n)
      c.rotate(side*(.15+.23*u));c.strokeText('哈',0,0);c.fillText('哈',0,0)
      c.restore()
    }
    c.restore()
  }
}
const frogSteps: Partial<Record<MoveDef['id'],number[]>> = {
  A1:[0,8, 3,9, 5,-1, 10,9, 13,8, 16,-1],
  A2:[1,8, 3,10, 6,-1, 14,10, 17,8, 20,-1],
  A3:[4,11, 7,-1, 15,8, 19,9, 22,-1],
  A4:[0,12, 3,10, 5,-1, 22,8, 25,-1],
  ULTIMATE:[1,12, 5,13, 9,-1, 13,14, 17,15, 20,13, 22,-1,
    26,14, 29,15, 32,12, 34,14, 38,-1, 41,15, 44,-1],
}
export function drawNaiwa(c:Brush,base:Atlas,plus:Atlas,f:FighterEntity,m?:MoveDef,interp=1,links?:Atlas,skill?:Atlas,time=f.stateFrame){
  const tf=drawingFrame(m,Math.max(0,f.stateFrame-1+interp))
  const t=m?Math.floor(tf):f.stateFrame
  let id=0,x=0,y=0,tilt=0,height=1
  c.save()
  if(f.state==='MOVE'){
    const phase=stridePhase(f,interp)
    id=phase<.5?2:3
    y=-(id===2?2.8:0)-1.25*(1-Math.cos(phase*tau*2))
    x=weightShift(phase,0,-1,-3,-1)
    tilt=.027*Math.sin(phase*tau)
    height=1-.024*Math.cos(phase*tau*2)
  }else if(f.state==='AIRBORNE'||f.state==='HITSTUN'){
    id=13
    const jolt=tf<4?1-tf/4:0
    tilt=-.12-.07*jolt
    height=1-.09*jolt
  }else if(f.state==='KNOCKDOWN'||f.state==='KO'){
    id=14;height=.93
  }else if(f.state==='WAKEUP'){
    id=t<4?15:29
    height=t<4?.94:1.05
  }else switch(m?.visualStyle){
    case 'FROG_PALM':
      id=t<5?4:t<12?5:1
      x=14*Math.sin(Math.PI*unit(tf/13))
      tilt=t<4?-.08:t<11?.11:.02
      height=t<4?.95:t<11?1.05:1
      pulse(c,(tf-5)/8,62,-80,26,1.3);break
    case 'BELLY_BUMP':
      id=t<3?8:t<6?6:t<13?7:t<17?6:1
      x=12*Math.sin(Math.PI*unit(tf/15))
      tilt=t<5?-.1:t<13?.14:.02
      height=t<5?.91:t<13?1.08:1
      pulse(c,(tf-6)/10,44,-51,39,1);break
    case 'FROG_STOMP':
      id=t<3?8:t<8?9:t<13?10:t<17?11:1
      y=tf>=3&&tf<11?-10*Math.sin(Math.PI*unit((tf-3)/8)):0
      tilt=t<9?-.06:t<15?.12:0
      height=t<4?.92:t<11?1.09:t<15?.88:1
      pulse(c,(tf-11)/12,23,-3,88,.24);break
    case 'TONGUE_PULL':
      id=t<5?17:t<21?12:t<25?17:1
      tilt=t<4?-.07:t<18?.08:0
      height=t<4?.94:t<12?1.06:1;break
    case 'BELLY_BOUNCE':
      id=t<4?16:t<9?17:t<16?18:t<24?19:t<27?18:t<30?16:1
      height=tf<16?.96+.05*Math.sin(tf*.36):t<24?1.12:1
      tilt=t<16?-.05:.08
      if(t>=2&&t<16){
        c.strokeStyle=f.moveGrantedGuardChakra?'#fffdeb':'#99ffc7'
        c.lineWidth=3;c.beginPath();c.arc(10,-54,41+tf,0,tau);c.stroke()
      }
      pulse(c,(tf-16)/16,10,-48,104,.84)
      pulse(c,(tf-16)/13,10,-3,112,.32);break
    case 'FROG_LAUGH':
      if(t<10){id=t<4?16:t<7?20:21;height=.94+.04*unit(tf/10)}
      else if(t<44){
        id=[22,24,21,23][Math.floor((t-10)%20/5)]
        y=-5*Math.abs(Math.sin((tf-10)*Math.PI/6))
        x=Math.sin(tf*.52)*1.2
        height=1+.06*Math.sin((tf-10)*.7)
      }else{
        id=[25,26,27,28,29,30,31][Math.floor((t-44)/3)]??31
        y=-12*Math.sin(Math.PI*unit((tf-58)/6))
        height=1.06
      }
      break
    default:
      y=-1.8*(1-Math.cos(tf*.1))
      height=1+.018*Math.sin(tf*.1)
  }
  if(id>=16&&!plus.image.width)id=0
  const pose=f.state==='MOVE'?{x,y,tilt,height}:smoothPose(f,x,y,tilt,height,interp)
  x=pose.x;y=pose.y;tilt=pose.tilt;height=pose.height
  const nextLink=links?.image.width && m ? poseAt(frogSteps[m.id],tf) : undefined
  const special=skill?.image.width && m?.id==='SKILL1'
    ? poseAt([0,4, 3,-1, 6,6, 9,-1, 12,5, 16,-1, 24,5, 27,6, 30,4, 33,-1],tf)
    : skill?.image.width && m?.id==='SKILL2'
      ? poseAt([0,4, 3,6, 4,7, 8,-1, 18,7, 21,6, 25,4, 29,-1],tf) : undefined
  const span=special!==undefined?skillLinks[special][3]*.416:
    nextLink!==undefined?buddiesLinks[nextLink][3]*.42:frames[id][3]*.405
  const joined=joinStride(f,time,interp,{id,span,link:nextLink,special,x,lift:-y,tilt,height},m?.hitboxes[0]?.startFrame)
  const {link,special:step}=joined
  id=joined.id;x=joined.x;y=-joined.lift;tilt=joined.tilt;height=joined.height
  const s=step!==undefined ? .416 : link===undefined ? .405 : .42
  const drawSprite=(pid:number,ox:number,oy:number,ot:number,oh:number,alpha:number)=>{
    const {image,ratio}=step!==undefined?skill!:link!==undefined?links!:pid>=16?plus:base
    const [sx,sy,w,h]=step!==undefined?skillLinks[step]:link!==undefined?buddiesLinks[link]:frames[pid]
    c.save()
    c.globalAlpha*=alpha
    c.translate(ox,oy)
    c.rotate(ot)
    c.scale(1/Math.sqrt(oh),oh)
    c.drawImage(image,(sx-3)*ratio,(sy-3)*ratio,(w+6)*ratio,(h+6)*ratio,
      -(w+6)*s/2,-(h+3)*s,(w+6)*s,(h+6)*s)
    c.restore()
  }
  if(!paintGait(c,joined,true)) drawSprite(id,x,y,tilt,height,1)
  if(m?.visualStyle==='TONGUE_PULL'){
    // Attach the tongue to the mouth in each drawing, including the forward lean.
    const mx=(step===7?30:27)/Math.sqrt(height)
    const my=(step===7?-86:-73)*height
    tongue(c,tf,m.id==='SKILL2',x+mx*Math.cos(tilt)-my*Math.sin(tilt),
      y+my*Math.cos(tilt)+mx*Math.sin(tilt))
  }
  if(m?.visualStyle==='FROG_LAUGH')laugh(c,tf)
  c.restore()
}
