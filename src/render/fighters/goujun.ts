import type {FighterEntity, MoveDef} from '../../core/types'

type Brush = CanvasRenderingContext2D
const tau=Math.PI*2
const rects=[
  [39,27,253,261],[328,88,286,196],[643,65,285,208],[991,61,237,205],
  [24,333,280,259],[328,323,274,270],[625,370,317,181],[966,357,267,222],
  [85,624,184,288],[337,634,253,266],[631,771,302,130],[990,626,221,280],
  [29,940,245,291],[320,965,297,264],[642,962,265,269],[951,955,287,279]
]
const unit=(n:number)=>Math.min(1,Math.max(0,n))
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

export function drawGoujun(c:Brush,sheet:CanvasImageSource,ratio:number,f:FighterEntity,m?:MoveDef){
  const t=f.stateFrame
  let id=0,x=0,y=0
  const style=m?.visualStyle
  c.save()
  if(f.state==='MOVE'){
    const stride=t%14
    id=stride<3?1:stride<8?2:stride<12?3:1
    y=-7*Math.sin(stride*Math.PI/14)
  }else if(f.state==='KO'||f.state==='KNOCKDOWN')id=10
  else if(f.state==='AIRBORNE'||f.state==='HITSTUN')id=9
  else if(f.state==='WAKEUP')id=t<4?10:1
  else if(style==='BURROW_HIDE'){
    tunnel(c,t,false)
    c.beginPath();c.rect(-90,-140,180,144);c.clip()
    id=7;y=85*unit(t/6)*unit((120-t)/6)
  }else if(style==='BURROW_ERUPT'){
    tunnel(c,t,true)
    id=t<3?7:t<16?8:t<21?5:1
    if(t<3){c.beginPath();c.rect(-90,-140,180,144);c.clip();y=66-22*t}
  }else if(style==='CAP_SUCTION'){
    id=t<5?12:t<32?13:t<37?12:0
    x=t<24?-3:9*Math.sin(Math.PI*unit((t-23)/10))
  }else if(style==='CAP_GUARD'){
    id=t<2||t>34?12:14
  }else if(style==='DOG_ARMY_CALL'){
    id=t<6?1:t<14?11:t<37?15:t<46?11:0
    y=-6*Math.sin(Math.PI*unit(t/14))
  }else if(m){
    const start=m.hitboxes[0]?.startFrame??4
    const p=unit(t/start),q=unit((t-start)/(m.totalFrames-start))
    id=t<start-2?1:q>.78?1:m.id==='A1'?4:m.id==='A2'?5:6
    x=13*p*(1-q)-4*Math.sin(p*Math.PI)
    y=id===6?-8*Math.sin(q*Math.PI):0
  }else y=-1.6*(1-Math.cos(t*.095))
  const [sx,sy,w,h]=rects[id]
  const scale=.36
  c.drawImage(sheet,(sx-3)*ratio,(sy-3)*ratio,(w+6)*ratio,(h+6)*ratio,
    x-(w+6)*scale/2,y-(h+3)*scale,(w+6)*scale,(h+6)*scale)
  if(style==='CAP_SUCTION')vortex(c,t)
  if(style==='CAP_GUARD'&&t>=2&&t<=34){
    const flash=f.moveGrantedChakra
    ring(c,28,-34,31,38,flash?'#fff9c4':'#49c8ff',flash?6:2)
    ring(c,28,-34,34,41,'#99eefe80')
    c.fillStyle=flash?'#ffba4566':'#27aaff30';c.fill()
  }
  c.restore()
}
