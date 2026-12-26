import type {FighterEntity,MoveDef} from '../core/types'
import {frames} from './frames'

const sheets:Record<string,HTMLImageElement>={}
for (const [kind,url] of Object.entries({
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
  const sheet=sheets[kind]
  if(!sheet?.naturalWidth)return
  const boy=kind==='SHIQI_YOUNG', t=f?.stateFrame??time, state=f?.state??'MOVE'
  const style=m?.visualStyle
  const start=Math.max(1,m?.hitboxes[0]?.startFrame??m?.projectiles?.[0]?.frame??6)
  const end=Math.max(start+1,m?.hitboxes.at(-1)?.endFrame??start+6)
  const active=t>=start, recovering=t>end, idle=boy&&f?.weaponDropped?12:4
  const step=Math.floor(time/4)%4
  let id=idle, x=0, lift=0
  if(state==='KO'||state==='KNOCKDOWN')id=14
  else if(state==='WAKEUP')id=t<4?14:boy?12:5
  else if(state==='HITSTUN'||state==='AIRBORNE')id=13
  else if(state==='MOVE'||style==='DASH'){
    id=step
    lift=[4,0,3,7][step]
    if(style==='DASH'&&active&&!recovering)id=3
  }else if(m){
    const strike=(prep:number,contact:number,finish:number)=>!active?prep:!recovering?contact:t<(end+m.totalFrames)/2?finish:idle
    switch(style){
      case 'DAGGER_THRUST':case 'DAGGER_EMPOWERED':id=strike(5,6,5);break
      case 'DAGGER_UPSLASH':id=strike(9,7,8);break
      case 'DAGGER_DOWNSLASH':id=strike(8,9,5);break
      case 'DAGGER_THROW':id=strike(10,11,12);break
      case 'ULTIMATE':id=strike(12,15,11);break
      case 'PUPPY_POUNCE':case 'BROTHERS_BRAWL':
        id=strike(5,t<start+3?6:7,5)
        lift=active&&!recovering?14+8*Math.sin(Math.PI*(t-start)/(end-start)):0
        break
      case 'TAIL_SWEEP':case 'TAIL_GRAB':id=strike(5,10,8);break
      case 'CLAW_FLURRY':id=strike(8,t%6<4?9:8,5);break
      case 'ICE_BREATH':id=strike(5,15,5);break
      case 'PUSH_SNOWBALL':id=strike(5,9,8);break
      default:id=strike(5,11,15)
    }
    x=active&&!recovering?10:-3
  }else if(!boy&&(time+37*(f?.slot??0))%153<6)id=12
  const [sx,sy,w,h]=frames[kind][id]
  const scale=boy?.495:kind==='GOUDIE_PUPPY'?.374:kind==='WANZI_PUPPY'?.343:.335
  const pad=4
  const width=(w+2*pad)*scale,height=(h+2*pad)*scale
  const left=x-width*(boy&&id===4?.43:.5)
  const top=-height+pad*scale-lift
  ctx.save()
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality='high'
  const paint=(dx:number)=>ctx.drawImage(sheet,sx-pad,sy-pad,w+pad*2,h+pad*2,left+dx,top,width,height)
  if(style==='DASH'||(m&&active&&!recovering&&[6,7].includes(id))){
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
