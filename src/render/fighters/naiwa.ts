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
function tongue(c:Brush,t:number,skill:boolean){
  const end=skill?15:14
  const u=unit((t-4)/3)*unit((end+6-t)/6)
  if(!u)return
  const x=29+(skill?181:118)*u
  const y=skill?-49:-54-24*Math.sin((t-6)*.32)
  c.save()
  c.lineCap='round'
  c.beginPath();c.moveTo(28,-74)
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
export function drawNaiwa(c:Brush,base:Atlas,plus:Atlas,f:FighterEntity,m?:MoveDef){
  const t=f.stateFrame
  let id=0,x=0,y=0
  c.save()
  if(f.state==='MOVE'){
    id=[2,2,1,3,3,1][Math.floor(t/2)%6]
    y=-6*Math.abs(Math.sin((t+1)*Math.PI/6))
  }else if(f.state==='AIRBORNE'||f.state==='HITSTUN')id=13
  else if(f.state==='KNOCKDOWN'||f.state==='KO')id=14
  else if(f.state==='WAKEUP')id=t<4?15:29
  else switch(m?.visualStyle){
    case 'FROG_PALM':
      id=t<3?4:t<5?31:t<11?5:1
      x=13*Math.sin(Math.PI*unit(t/13))
      pulse(c,(t-5)/8,62,-80,26,1.3);break
    case 'BELLY_BUMP':
      id=t<3?8:t<6?6:t<13?7:t<17?6:1
      x=10*Math.sin(Math.PI*unit(t/15))
      pulse(c,(t-6)/10,44,-51,39,1);break
    case 'FROG_STOMP':
      id=t<3?8:t<8?9:t<13?10:t<17?11:1
      pulse(c,(t-11)/12,23,-3,88,.24);break
    case 'TONGUE_PULL':
      id=t<3?4:t<5?17:t<21?12:t<24?17:1;break
    case 'BELLY_BOUNCE':
      id=t<4?16:t<9?17:t<16?18:t<24?19:t<27?18:t<30?16:1
      if(t>=2&&t<16){
        c.strokeStyle=f.moveGrantedGuardChakra?'#fffdeb':'#99ffc7'
        c.lineWidth=3;c.beginPath();c.arc(10,-54,41+t,0,tau);c.stroke()
      }
      pulse(c,(t-16)/16,10,-48,104,.84)
      pulse(c,(t-16)/13,10,-3,112,.32);break
    case 'FROG_LAUGH':
      if(t<10)id=t<4?16:t<7?20:21
      else if(t<44){
        id=[22,24,21,23][Math.floor((t-10)%12/3)]
        y=-5*Math.abs(Math.sin((t-10)*Math.PI/6))
        x=Math.sin(t*1.4)*2
      }else{
        id=[25,26,27,27,26,25,28,29,30,31][Math.floor((t-44)/2)]??31
        y=-12*Math.sin(Math.PI*unit((t-58)/6))
      }
      break
    default:y=-1.5*(1-Math.cos(t*.1))
  }
  if(id>=16&&!plus.image.width)id=0
  const {image,ratio}=id>=16?plus:base
  const [sx,sy,w,h]=frames[id]
  const s=.405
  c.drawImage(image,(sx-3)*ratio,(sy-3)*ratio,(w+6)*ratio,(h+6)*ratio,
    x-(w+6)*s/2,y-(h+3)*s,(w+6)*s,(h+6)*s)
  if(m?.visualStyle==='TONGUE_PULL')tongue(c,t,m.id==='SKILL2')
  if(m?.visualStyle==='FROG_LAUGH')laugh(c,t)
  c.restore()
}
