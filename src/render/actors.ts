import {flow} from './flow'
import type {FighterEntity,MoveDef} from '../core/types'
import {transitions} from './transitions'
import {frames} from './frames'

const sheets:Record<string,HTMLImageElement>={}
for (const [kind,url] of Object.entries({
  flowSHIQI_YOUNG:'/assets/flow-SHIQI_YOUNG.png',
  flowGOUDIE_PUPPY:'/assets/flow-GOUDIE_PUPPY.png',
  flowWAIGUA_PUPPY:'/assets/flow-WAIGUA_PUPPY.png',
  flowWANZI_PUPPY:'/assets/flow-WANZI_PUPPY.png',
  flowHAHA_PUPPY:'/assets/flow-HAHA_PUPPY.png',
  flowGOUYE_PUPPY:'/assets/flow-GOUYE_PUPPY.png',
  HAHA_PUPPY:'/assets/HAHA_PUPPY.png',
  GOUYE_PUPPY:'/assets/GOUYE_PUPPY.png',
  plusHAHA_PUPPY:'/assets/plus-HAHA_PUPPY.png',
  plusGOUYE_PUPPY:'/assets/plus-GOUYE_PUPPY.png',
  plusSHIQI_YOUNG:'/assets/plus-SHIQI_YOUNG.png',
  plusGOUDIE_PUPPY:'/assets/plus-GOUDIE_PUPPY.png',
  plusWAIGUA_PUPPY:'/assets/plus-WAIGUA_PUPPY.png',
  plusWANZI_PUPPY:'/assets/plus-WANZI_PUPPY.png',
  SHIQI_YOUNG:'/assets/SHIQI_YOUNG.png',
  GOUDIE_PUPPY:'/assets/GOUDIE_PUPPY.png',
  WAIGUA_PUPPY:'/assets/WAIGUA_PUPPY.png',
  WANZI_PUPPY:'/assets/WANZI_PUPPY.png'
})){
  const img=new Image()
  img.src=url
  sheets[kind]=img
}

// Frame numbers follow the painted sheet, left to right in each row.
// The active pose is anchored to the first hit or projectile release.
export function drawActor(ctx:CanvasRenderingContext2D,kind:string,time:number,f?:FighterEntity,m?:MoveDef){
  let sheet=sheets[kind]
  if(!sheet?.naturalWidth)return
  const boy=kind==='SHIQI_YOUNG', t=f?.stateFrame??time, state=f?.state??'MOVE'
  const style=m?.visualStyle
  const start=Math.max(1,m?.hitboxes[0]?.startFrame??m?.projectiles?.[0]?.frame??6)
  const end=Math.max(start+1,m?.hitboxes.at(-1)?.endFrame??start+6)
  const active=t>=start, recovering=t>end, idle=boy&&f?.weaponDropped?12:4
  const step=Math.floor(t/3)%4
  let id=idle, x=0, lift=0
  if(state==='KO'||state==='KNOCKDOWN')id=14
  else if(state==='WAKEUP')id=t<4?14:boy?24:21
  else if(state==='HITSTUN'||state==='AIRBORNE'){
    id=13
    x=-6*Math.exp(-t/5)
  }else if(state==='MOVE'||style==='DASH'){
    id=boy?step:[32,0,33,3,34,1,35,2][Math.floor(t/2)%8]
    lift=3-3*Math.cos((t-3)*Math.PI/6)
    if(style==='DASH')id=!active?25:recovering?27:[42,26,43,3][step]
    else if(boy&&f?.weaponDropped)id=[42,26,43,27][step]
  }else if(m){
    // 0..15 original sheet, 16..31 handoff and recovery poses.
    const a=t/start,b=(t-start)/(end-start+1),c=(t-end-1)/Math.max(1,m.totalFrames-end-1)
    const sample=(seq:number[],q:number)=>seq[Math.max(0,Math.min(seq.length-1,Math.floor(q*seq.length)))]
    const sequence=(wind:number[],hit:number[],exit:number[])=>!active?sample(wind,a):!recovering?sample(hit,b):sample(exit,c)
    switch(style){
      case 'DAGGER_THRUST':case 'DAGGER_EMPOWERED':id=sequence([32,17,5,18],[19,35,6],[34,18,25,32,16,4]);break
      case 'DAGGER_UPSLASH':id=sequence([35,36,33,20,9],[37,21,7],[38,22,8,5,32]);break
      case 'DAGGER_DOWNSLASH':id=sequence([7,38,22,8],[39,23,36,9],[24,20,33,25,32,4]);break
      case 'DAGGER_THROW':id=sequence([32,5,10,40,28],[41,29,11],[29,46,30,12]);break
      case 'ULTIMATE':id=sequence([12,44,30,45,46],[47,31,15],[15,47,46,45,30,12,idle]);break
      case 'BROTHERS_BRAWL':
        id=sequence([16,44,45,18,46],[47,39,7,23,42,43,38,7],[20,27,21,16])
        lift=30*Math.sin(Math.PI*Math.min(1,t/start))
        break
      case 'PUPPY_POUNCE':
        id=sequence([36,17,5,37],m.id==='A5'?[18,19,38,7,15]:m.id==='A4'?[18,6,38,7,19]:[6,38,19,7],[39,20,27,36,21,16])
        lift=24*Math.sin(Math.PI*Math.max(0,Math.min(1,(t-start+1)/(end-start+3))))
        break
      case 'TAIL_SWEEP':case 'TAIL_GRAB':id=sequence([39,21,40,24],[25,10,41],[26,27,36,21,16]);break
      case 'CLAW_FLURRY':id=sequence([26,17,22,42],[43,9,8,42,23,43,9],[42,22,39,20,21,16]);break
      case 'SPIN_ATTACK':
        id=sequence([17,24],[40,24,25,10,41,26,40,25,10,41,26],[27,21,16]);break
      case 'DIZZY_ARMOR':
        id=sequence([26,21,28],[28,12,28],[28,21,16]);break
      case 'SPIT_DROOL':case 'DROOL_CANNON':
        id=sequence([36,17,44,29,45],[46,30,15,47],[31,47,29,21,16]);break
      case 'POUNCE_GRAB':
        id=sequence([16,36,17,5,37,18],[19,38,7,6],[39,20,27,21,16]);break
      case 'ROLL_BALL':
        id=t<5?17:t<=44?28:t<48?27:21;break
      case 'SKY_GRAB':
        id=sequence([36,17,5,18],[45,29,22,23],[8,46,20,21]);break
      case 'GROUND_SLAM':
        id=sequence([45,29,46,30],[47,31,27],[39,21,17,16]);break
      case 'RIFT_BLAST':
        id=sequence([17,44,22,45,29,46,30],[47,31,15,47,31,15],[27,21,16]);break
      case 'ICE_BREATH':id=sequence([17,44,28,45,29],[30,47,15],[30,46,29,21,16]);break
      case 'PUSH_SNOWBALL':id=sequence([17,44,22,8],[23,43,9],[39,20,27,21,16]);break
      default:id=sequence([17,44,28,45,29],[30,46,31,47,11],[31,46,29,21,16])
    }
    const ease=(u:number)=>u*u*(3-2*u)
    x=!active?-5*Math.sin(a*Math.PI)+10*a**5:!recovering?10+4*Math.sin(Math.PI*b):10*(1-ease(c))
  }else if(!boy&&(time+37*(f?.slot??0))%153<6)id=12
  const isFlow=id>=32
  const extra=id>=16
  if(extra){
    sheet=sheets[(isFlow?'flow':'plus')+kind]
    if(!sheet.naturalWidth)return
    id%=16
  }
  const [sx,sy,w,h]=(isFlow?flow:extra?transitions:frames)[kind][id]
  const scale=boy?.495:isFlow?(kind==='WAIGUA_PUPPY'||kind==='GOUYE_PUPPY'?.37:.345):kind==='HAHA_PUPPY'?(extra?.325:.35):kind==='GOUYE_PUPPY'?.37:kind==='GOUDIE_PUPPY'?.374:kind==='WANZI_PUPPY'?(extra?.36:.343):.335
  const pad=Math.min(4,sx,sy,sheet.naturalWidth-sx-w,sheet.naturalHeight-sy-h)
  const width=(w+2*pad)*scale,height=(h+2*pad)*scale
  const rolling=style==='ROLL_BALL'&&t>=5&&t<=44
  if(rolling)x=0
  if(style==='DIZZY_ARMOR')x=5*Math.sin(t*.47)
  const left=x-width*(boy&&!extra&&id===4?.43:.5)
  const top=-height+pad*scale-lift
  ctx.save()
  if(rolling){
    ctx.translate(0,-height/2)
    ctx.rotate((t-5)*.42)
    ctx.translate(0,height/2)
  }
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality='high'
  const paint=(dx:number)=>ctx.drawImage(sheet,sx-pad,sy-pad,w+pad*2,h+pad*2,left+dx,top,width,height)
  if(style==='DASH'||(m&&active&&!recovering&&(extra?[3,5,7]:[6,7]).includes(id))){
    ctx.save()
    ctx.globalAlpha*=.12
    paint(-37)
    ctx.globalAlpha*=1.8
    paint(-18)
    ctx.restore()
  }
  ctx.shadowColor='rgba(6,12,30,.75)'
  ctx.shadowOffsetY=2
  ctx.shadowBlur=6
  paint(0)
  ctx.restore()
}
