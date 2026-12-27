import {fromFp} from '../../core/constants'
import type {FighterEntity, MoveDef} from '../../core/types'
import {isMobileDevice} from '../actors'

type Brush = CanvasRenderingContext2D
const tau=Math.PI*2
const rects=[
  [39,27,253,261],[328,88,286,196],[643,65,285,208],[991,61,237,205],
  [24,333,280,259],[328,323,274,270],[625,370,317,181],[966,357,267,222],
  [85,624,184,288],[337,634,253,266],[631,771,302,130],[990,626,221,280],
  [29,940,245,291],[951,955,287,279]
]
// First two rows dive and launch. The bottom rows always have a bare head.
const extraRects=[
  [26,83,272,195],[361,92,245,188],[681,64,242,213],[1039,14,151,289],
  [40,419,233,172],[369,346,206,253],[683,318,212,269],[1002,382,202,214],
  [37,640,246,278],[360,645,230,269],[655,651,276,265],[981,667,217,248],
  [36,965,213,277],[322,968,243,270],[618,976,311,263],[975,966,225,277]
]
const unit=(n:number)=>Math.min(1,Math.max(0,n))
type Smooth={
  key:string;frame:number;x:number;y:number;tilt:number;height:number;
  bx:number;by:number;bt:number;bh:number;blend:number;
  poseTag:number;ghost?:{tag:number;x:number;y:number;tilt:number;height:number;ttl:number}
}
const smoothers=new WeakMap<FighterEntity,Smooth>()
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
function smoothPose(f:FighterEntity,poseTag:number,x:number,y:number,tilt:number,height:number,bypass:boolean){
  const key=f.state==='ATTACK'?`A:${f.currentMove??''}`:f.state
  if(bypass){
    smoothers.set(f,{key,frame:f.stateFrame,x,y,tilt,height,bx:0,by:0,bt:0,bh:0,blend:0,poseTag})
    return {x,y,tilt,height,ghost:undefined}
  }
  const prev=smoothers.get(f)
  let bx=0,by=0,bt=0,bh=0,blend=0
  let ghost=prev?.ghost
  const advanced=!prev||f.stateFrame!==prev.frame||prev.key!==key
  if(prev&&prev.key!==key){
    bx=clamp(prev.x-x,-24,24);by=clamp(prev.y-y,-16,16)
    bt=clamp(prev.tilt-tilt,-.24,.24);bh=clamp(prev.height-height,-.18,.18)
    blend=4
  }else if(prev&&prev.blend>0){
    blend=Math.max(0,prev.blend-(advanced?1:0))
    bx=prev.bx;by=prev.by;bt=prev.bt;bh=prev.bh
  }
  if(advanced&&ghost)ghost=ghost.ttl>1?{...ghost,ttl:ghost.ttl-1}:undefined
  if(prev&&advanced&&prev.poseTag!==poseTag&&(f.state==='ATTACK'||f.state==='MOVE')){
    ghost={tag:prev.poseTag,x:prev.x,y:prev.y,tilt:prev.tilt,height:prev.height,ttl:2}
  }
  const w=blend>0?(blend/4)*(blend/4):0
  const ox=x+bx*w,oy=y+by*w,ot=tilt+bt*w,oh=height+bh*w
  smoothers.set(f,{key,frame:f.stateFrame,x:ox,y:oy,tilt:ot,height:oh,bx,by,bt,bh,blend,poseTag,ghost})
  return {x:ox,y:oy,tilt:ot,height:oh,ghost}
}
function ring(c:Brush,x:number,y:number,w:number,h:number,color:string,width=2){
  c.strokeStyle=color
  c.lineWidth=width
  c.beginPath()
  c.ellipse(x,y,w,h,0,0,tau)
  c.stroke()
}
function tunnel(c:Brush,t:number,burst:boolean){
  const p=burst?unit(t/14):1
  const r=burst?30+50*p:39+3*Math.sin(t*.6)
  c.save()
  c.globalAlpha*=burst?1-p:unit(t/4)
  ring(c,0,0,r,10,'#542a20',8)
  c.fillStyle='#251f2e';c.fill()
  ring(c,0,0,r,11,'#ffb257',2)
  for(let i=0;i<17;i++){
    const a=i*2.4
    const u=burst?p:(i*.31+t*.086)%1
    const y=Math.sin(a)*9-Math.sin(Math.PI*u)*(burst?46+(i%5)*14:7+i%9)
    c.fillStyle=['#ffcb79','#a8562d','#e3863a'][i%3]
    c.beginPath()
    c.ellipse(Math.cos(a)*(r+u*16),y,2+i%4,2+i%3,a+u*5,0,tau)
    c.fill()
  }
  c.restore()
}
function vortex(c:Brush,t:number){
  const spit=t>=24
  c.save()
  c.globalAlpha*=unit((t-4)/3)*unit((33-t)/5)
  c.globalCompositeOperation='lighter'
  for(let i=0;i<14;i++){
    const u=(i*.31+t*.085)%1
    const v=spit?u:1-u
    const a=i*2.4+t*.28
    const x=49+v*(spit?86:150)
    const y=-42+Math.cos(a)*(14+v*30)
    c.strokeStyle=i%3?'#56baff95':'#ffbc6499'
    c.lineWidth=1+i%3
    c.beginPath();c.moveTo(x,y)
    c.quadraticCurveTo(x+12,y-6*Math.sin(a),x+23,y+9*Math.cos(a));c.stroke()
  }
  ring(c,49,-42,7,21+3*Math.sin(t*.8),'#90eeff',3)
  c.restore()
}

export function drawGoujun(c:Brush,sheet:CanvasImageSource,ratio:number,extra:{image:HTMLImageElement|HTMLCanvasElement;ratio:number},f:FighterEntity,m?:MoveDef,interp=1){
  const t=f.stateFrame
  const tf=t>0?Math.max(0,t-1+interp):0
  const tp=Math.floor(tf+.5)
  let id=0,x=0,y=0,pose=-1,tilt=0,height=1,trail=false
  const style=m?.visualStyle
  const burrow=style==='BURROW_HIDE'||style==='BURROW_ERUPT'
  c.save()
  if(f.state==='MOVE'){
    const stride=tp%18
    const arc=Math.sin((tf%18)*Math.PI/18)
    id=stride<4?1:stride<10?2:stride<15?3:1
    y=-6.5*arc
    tilt=.06+.03*arc
    height=.97+.05*arc
  }else if(f.state==='KO'||f.state==='KNOCKDOWN'){
    id=10;height=.93
  }else if(f.state==='AIRBORNE'||f.state==='HITSTUN'){
    id=9
    const jolt=tf<4?1-tf/4:0
    tilt=-.13-.07*jolt
    height=1-.09*jolt
  }else if(f.state==='WAKEUP'){
    id=t<4?10:1;height=t<4?.93:1.05
  }else if(style==='BURROW_HIDE'){
    tunnel(c,t,false)
    c.beginPath();c.rect(-90,-140,180,144);c.clip()
    // Let the paws enter first and keep the last hind leg above the rim until frame 9.
    if(t<10){
      pose=t<2?0:t<4?1:t<6?2:3
      y=[-4,0,4,10,21,32,64,77,90,101][t]
      x=[9,6,3,0,-5,-8,0,0,0,0][t]
    }else if(t>=115){
      pose=4;y=62*unit((120-t)/5)
    }else{
      c.restore()
      return
    }
    id=7
  }else if(style==='BURROW_ERUPT'){
    // Keep the crater fixed on the floor while physics moves the bear upwards.
    const heightY=fromFp(f.y)
    c.save();c.translate(0,heightY);tunnel(c,t,true);c.restore()
    c.beginPath();c.rect(-110,-180,220,184+heightY);c.clip()
    if(t<3){
      pose=4;y=[61,44,26][t]
    }else if(t<6){
      pose=5;y=[36,17,5][t-3]
    }else if(t<9||(t>=14&&t<18))pose=6
    else if(t<14)id=8
    else if(t<21)pose=5
    else if(t<24)pose=7
    else pose=0
    x=7*Math.sin(Math.PI*unit(t/24))
    trail=t>=4&&t<=14
  }else if(style==='CAP_SUCTION'||style==='CAP_GUARD'){
    const suction=style==='CAP_SUCTION'
    const remaining=m!.totalFrames-t
    id=12
    if(t<2||remaining<=1)id=12
    else if(t<4||remaining<=3)pose=8
    else if(t<5||remaining<=5)pose=9
    else if(suction){
      pose=t<7?12:t<11?13:t<15?14:t<19?13:t<24?14:t<28?15:t<32?13:12
      x=t<24?2*Math.sin(t*.55):-6*Math.sin(Math.PI*unit((t-23)/9))
      tilt=t<24?-.05:.11
      height=t<24?1.04:.95
    }else{
      pose=t<8||remaining<=7?10:11
      x=f.moveGrantedGuardChakra?-4:0
      height=f.moveGrantedGuardChakra?.93:1
    }
  }else if(style==='DOG_ARMY_CALL'){
    id=t<6?1:t<14?11:t<37?13:t<46?11:0
    y=-6*Math.sin(Math.PI*unit(t/14))
    tilt=t<14?-.08:.07
    height=t<14?1.08:1+.03*Math.sin(t*.4)
  }else if(m){
    const start=m.hitboxes[0]?.startFrame??4
    const p=unit(tf/start),q=unit((tf-start)/(m.totalFrames-start))
    id=t<start-2?1:q>.78?1:m.id==='A1'?4:m.id==='A2'?5:6
    x=14*p*(1-q)-4.5*Math.sin(p*Math.PI)
    y=id===6?-9*Math.sin(q*Math.PI):0
    tilt=tf<start?-.09*Math.sin(p*Math.PI):(.13+(id===6?.05:0))*Math.sin(Math.PI*q)
    height=tf<start?1-.07*Math.sin(p*Math.PI):1+.08*Math.sin(Math.PI*q)
    trail=id===6&&q<.65
  }else{
    y=-1.8*(1-Math.cos(tf*.095))
    height=1+.018*Math.sin(tf*.095)
  }
  const useExtra=pose>=0 && extra.image.width>0
  const curTag=useExtra?100+pose:id
  const sp=smoothPose(f,curTag,x,y,tilt,height,burrow)
  x=sp.x;y=sp.y;tilt=sp.tilt;height=sp.height
  const scale=.36
  const drawSprite=(tag:number,ox:number,oy:number,ot:number,oh:number,alpha:number)=>{
    const isEx=tag>=100 && extra.image.width>0
    const [sx,sy,w,h]=isEx?extraRects[tag-100]:rects[tag%100]
    const img=isEx?extra.image:sheet
    const rt=isEx?extra.ratio:ratio
    c.save()
    c.globalAlpha*=alpha
    c.translate(ox,oy)
    c.rotate(ot)
    c.scale(1/Math.sqrt(oh),oh)
    c.drawImage(img,(sx-3)*rt,(sy-3)*rt,(w+6)*rt,(h+6)*rt,
      -(w+6)*scale/2,-(h+3)*scale,(w+6)*scale,(h+6)*scale)
    c.restore()
  }
  if(sp.ghost&&!burrow&&!isMobileDevice)drawSprite(sp.ghost.tag,sp.ghost.x,sp.ghost.y,sp.ghost.tilt,sp.ghost.height,sp.ghost.ttl===2?.24:.11)
  if(trail)drawSprite(curTag,x-12,y+(style==='BURROW_ERUPT'?14:0),tilt,height,.26)
  drawSprite(curTag,x,y,tilt,height,1)
  if(style==='CAP_SUCTION'){
    c.save()
    c.translate(x+(pose===14?-3:-16),-1)
    vortex(c,t)
    c.restore()
  }
  if(style==='CAP_GUARD'&&t>=2&&t<=34){
    const flash=f.moveGrantedGuardChakra
    // The shield follows the lifted cap down to the blocking position.
    const lift=pose===8?1:pose===9?.38:pose===10?.26:0
    c.translate(x-6,-3-28*lift)
    c.translate(28,-34)
    c.scale(1-.36*lift,1-.47*lift)
    c.translate(-28,34)
    ring(c,28,-34,31,38,flash?'#fff9c4':'#49c8ff',flash?6:2)
    ring(c,28,-34,34,41,'#99eefe80')
    c.fillStyle=flash?'#ffba4566':'#27aaff30';c.fill()
  }
  c.restore()
}
