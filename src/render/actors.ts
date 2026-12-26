import {paintMotion} from './fighters/mintKunMotion'
import {drawSikong} from './fighters/sikong'
import {BOHE_FRAMES} from './fighters/bohe'
import {XIAOHEIZI_FRAMES} from './fighters/xiaoheizi'
import {drawNaiwa} from './fighters/naiwa'
import {drawGoujun} from './fighters/goujun'
import {flow} from './flow'
import type {FighterEntity,MoveDef} from '../core/types'
import {transitions} from './transitions'
import {frames} from './frames'

const urls:Record<string,string>={
  flowMINT_KUN:'/assets/flow-MINT_KUN.png',
  SIKONG_THUNDER:'/assets/SIKONG_THUNDER.png',
  BOHE_CAT:'/assets/BOHE_CAT.png',
  XIAOHEIZI_KUN:'/assets/XIAOHEIZI_KUN.png',
  NAIWA_FROG:'/assets/NAIWA_FROG.png',
  plusNAIWA_FROG:'/assets/plus-NAIWA_FROG.png',
  plusGOUJUN_BEAR:'/assets/plus-GOUJUN_BEAR.png',
  GOUJUN_BEAR:'/assets/GOUJUN_BEAR.png',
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
}
export type Atlas = {image:HTMLImageElement|HTMLCanvasElement; ratio:number}
const sheets=new Map<string,Atlas>()
const mobile=navigator.maxTouchPoints>0 && Math.min(screen.width,screen.height)<=960

// Only decode the active roster. On phones one prefiltered atlas replaces repeated
// high quality resampling of the original 1254px source for every draw and afterimage.
function load(key:string){
  const cached=sheets.get(key)
  if(cached)return cached
  const img=new Image()
  const sheet:Atlas={image:img,ratio:1}
  sheets.set(key,sheet)
  img.decoding='async'
  img.onload=()=>{
    if(!mobile||sheets.get(key)!==sheet)return
    const small=document.createElement('canvas')
    small.width=img.naturalWidth/2
    small.height=img.naturalHeight/2
    const c=small.getContext('2d')
    if(!c)return
    c.imageSmoothingQuality='high'
    c.drawImage(img,0,0,small.width,small.height)
    sheet.image=small
    sheet.ratio=.5
  }
  img.src=urls[key]
  return sheet
}

export function prepareActors(kinds:string[]){
  const wanted=new Set<string>()
  for(const kind of kinds){
    if(!urls[kind])continue
    if(kind==='BOHE_CAT'||kind==='XIAOHEIZI_KUN')wanted.add('flowMINT_KUN')
    for(const prefix of ['', 'flow', 'plus'])if(urls[prefix+kind])wanted.add(prefix+kind)
  }
  if(kinds.includes('GOUJUN_BEAR')||kinds.includes('GOUDIE_PUPPY')||kinds.includes('WANZI_PUPPY')){
    for(const dog of ['GOUDIE_PUPPY','WAIGUA_PUPPY','WANZI_PUPPY']){
      wanted.add(dog);wanted.add('flow'+dog)
    }
  }
  for(const key of sheets.keys())if(!wanted.has(key))sheets.delete(key)
  for(const key of wanted)load(key)
}

const origins=new WeakMap<FighterEntity,{
  frame:number,x:number,y:number,tilt:number,height:number,face:number,
  poseKey:string,ghost?:{img:HTMLImageElement|HTMLCanvasElement,sx:number,sy:number,sw:number,sh:number,left:number,top:number,w:number,h:number,tilt:number,stretch:number,ttl:number}
}>()

// Frame numbers follow the painted sheet, left to right in each row.
// The active pose is anchored to the first hit or projectile release.
export function drawActor(ctx:CanvasRenderingContext2D,kind:string,time:number,f?:FighterEntity,m?:MoveDef,interp=1){
  if(!urls[kind])return
  if(kind==='SIKONG_THUNDER' && f){
    drawSikong(ctx,load(kind),f,m,time,interp)
    return
  }
  if((kind==='BOHE_CAT'||kind==='XIAOHEIZI_KUN') && f){
    const mint=kind==='BOHE_CAT'
    paintMotion(ctx,load(kind),load('flowMINT_KUN'),mint?BOHE_FRAMES:XIAOHEIZI_FRAMES,f,m,time,mint,interp)
    return
  }
  if(kind==='NAIWA_FROG' && f){
    const main=load(kind)
    if(main.image.width)drawNaiwa(ctx,main,load('plus'+kind),f,m,interp)
    return
  }
  if(kind==='GOUJUN_BEAR' && f){
    const {image,ratio}=load(kind)
    const extra=load('plusGOUJUN_BEAR')
    if(image.width)drawGoujun(ctx,image,ratio,extra,f,m,interp)
    return
  }
  const boy=kind==='SHIQI_YOUNG', t=f?.stateFrame??time, state=f?.state??'MOVE'
  const tFrac=t>0?Math.max(0,t-1+interp):0
  const timeFrac=time>0?Math.max(0,time-1+interp):time
  const style=m?.visualStyle
  const start=Math.max(1,m?.hitboxes[0]?.startFrame??m?.projectiles?.[0]?.frame??6)
  const end=Math.max(start+1,m?.hitboxes.at(-1)?.endFrame??start+6)
  const active=t>=start, recovering=t>end, idle=boy&&f?.weaponDropped?12:4
  const step=Math.floor(t/3)%4
  let id=idle, x=0, lift=0, tilt=0, stretch=1
  if(state==='KO'||state==='KNOCKDOWN')id=14
  else if(state==='WAKEUP'){id=t<4?14:boy?24:21;stretch=.94+.06*Math.min(1,tFrac/10)}
  else if(state==='HITSTUN'||state==='AIRBORNE'){
    id=13
    x=-7*Math.exp(-tFrac/5)
    tilt=-12*Math.exp(-tFrac/6)
    stretch=1+.05*Math.exp(-tFrac/4)
  }else if(state==='MOVE'||style==='DASH'){
    id=boy?step:[32,0,33,3,34,1,35,2][Math.floor(t/2)%8]
    // Match the vertical bounce to the actual stride, keeping contact poses grounded (120Hz continuous curve).
    lift=boy ? 3-3*Math.cos((tFrac-3)*Math.PI/6) : 4+4*Math.sin(tFrac*Math.PI/8)
    tilt=boy ? 4.5 : 3*Math.sin(tFrac*Math.PI/8)
    if(style==='DASH'){id=!active?25:recovering?27:[42,26,43,3][step];tilt=9;stretch=.95}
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
    const af=Math.max(0,Math.min(1,tFrac/start)),bf=Math.max(0,Math.min(1,(tFrac-start)/(end-start+1))),cf=Math.max(0,Math.min(1,(tFrac-end-1)/Math.max(1,m.totalFrames-end-1)))
    x=!active?-4*Math.sin(af*Math.PI)+9*ease(Math.max(0,(af-.35)/.65)):!recovering?10+4*Math.sin(Math.PI*bf):10*(1-ease(cf))
    tilt=!active?-6*Math.sin(af*Math.PI):!recovering?7*Math.sin(Math.PI*Math.min(1,bf+.25)):4*(1-ease(cf))
    stretch=!active?1-.065*Math.sin(af*Math.PI):!recovering?1+.045*Math.sin(Math.PI*bf):1-.02*Math.sin(Math.PI*cf)
  }else{
    stretch=1+.016*Math.sin(timeFrac*.095)
    if(!boy&&(time+37*(f?.slot??0))%153<6)id=12
  }
  const isFlow=id>=32
  const extra=id>=16
  const prefix=isFlow?'flow':extra?'plus':''
  let atlas=load(prefix+kind)
  if(!atlas.image.width && extra){
    atlas=load(kind)
    id=idle
  }
  if(!atlas.image.width)return
  const {image:sheet,ratio}=atlas
  const source=id>=32?flow:id>=16?transitions:frames
  id%=16
  const [sx,sy,w,h]=source[kind][id]
  const scale=boy?.495:isFlow?(kind==='WAIGUA_PUPPY'||kind==='GOUYE_PUPPY'?.37:.345):kind==='HAHA_PUPPY'?(extra?.325:.35):kind==='GOUYE_PUPPY'?.37:kind==='GOUDIE_PUPPY'?.374:kind==='WANZI_PUPPY'?(extra?.36:.343):.335
  const pad=Math.min(4,sx,sy,sheet.width/ratio-sx-w,sheet.height/ratio-sy-h)
  const width=(w+2*pad)*scale,height=(h+2*pad)*scale
  const rolling=style==='ROLL_BALL'&&t>=5&&t<=44
  if(rolling)x=0
  if(style==='DIZZY_ARMOR')x=5*Math.sin(t*.47)
  const poseKey=`${prefix}:${id}`
  let ghost:NonNullable<ReturnType<typeof origins.get>>['ghost']
  if(f){
    const prev=origins.get(f)
    // 全状态平滑过渡（IDLE ↔ MOVE ↔ ATTACK ↔ WAKEUP）：消除起跑/停步/收招/取消连段的所有 1 帧硬跳变
    if(prev && prev.face===f.facing && time>=prev.frame && time-prev.frame<5 &&
        state!=='KO' && state!=='KNOCKDOWN' && !rolling){
      const dt=Math.max(0,time-prev.frame)
      const weight=dt===0?1:1-Math.pow(.42,dt)
      x=prev.x+(x-prev.x)*weight
      lift=prev.y+(lift-prev.y)*weight
      tilt=prev.tilt+(tilt-prev.tilt)*weight
      stretch=prev.height+(stretch-prev.height)*weight
      ghost=prev.ghost
      if(dt>0 && ghost)ghost=ghost.ttl>dt?{...ghost,ttl:ghost.ttl-dt}:undefined
    }
  }
  const left=x-width*(boy&&!extra&&id===4?.43:.5)
  const top=-height+pad*scale-lift
  if(f){
    const prev=origins.get(f)
    if(prev && prev.face===f.facing && time>prev.frame && time-prev.frame<=2 &&
        prev.poseKey!==poseKey && !rolling && (state==='ATTACK'||state==='MOVE')){
      // 2 帧微溶图过渡残影（Micro-Crossfade），让相邻动作帧如高帧率手绘般顺滑衔接
      const pIsFlow=prev.poseKey.startsWith('flow:')
      const pIsPlus=prev.poseKey.startsWith('plus:')
      const pId=Number(prev.poseKey.split(':')[1])
      const pAtlas=load((pIsFlow?'flow':pIsPlus?'plus':'')+kind)
      if(pAtlas.image.width && !Number.isNaN(pId)){
        const pSrc=pIsFlow?flow:pIsPlus?transitions:frames
        const [psx,psy,pw,ph]=pSrc[kind][pId]
        const pScale=boy?.495:pIsFlow?(kind==='WAIGUA_PUPPY'||kind==='GOUYE_PUPPY'?.37:.345):kind==='HAHA_PUPPY'?(pIsPlus?.325:.35):kind==='GOUYE_PUPPY'?.37:kind==='GOUDIE_PUPPY'?.374:kind==='WANZI_PUPPY'?(pIsPlus?.36:.343):.335
        const pPad=Math.min(4,psx,psy,pAtlas.image.width/pAtlas.ratio-psx-pw,pAtlas.image.height/pAtlas.ratio-psy-ph)
        const pW=(pw+2*pPad)*pScale,pH=(ph+2*pPad)*pScale
        ghost={
          img:pAtlas.image,
          sx:(psx-pPad)*pAtlas.ratio,sy:(psy-pPad)*pAtlas.ratio,
          sw:(pw+2*pPad)*pAtlas.ratio,sh:(ph+2*pPad)*pAtlas.ratio,
          left:prev.x-pW*(boy&&!pIsFlow&&!pIsPlus&&pId===4?.43:.5),
          top:-pH+pPad*pScale-prev.y,w:pW,h:pH,
          tilt:prev.tilt,stretch:prev.height,ttl:2
        }
      }
    }
    origins.set(f,{frame:time,x,y:lift,tilt,height:stretch,face:f.facing,poseKey,ghost})
  }
  ctx.save()
  if(rolling){
    ctx.translate(0,-height/2)
    ctx.rotate((tFrac-5)*.42)
    ctx.translate(0,height/2)
  }
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality=mobile?'low':'high'
  const paint=(dx:number)=>{
    ctx.save()
    if(!rolling){
      ctx.translate(dx,0)
      ctx.scale(1/Math.sqrt(stretch),stretch)
      ctx.translate(0,-height/2)
      ctx.rotate(tilt*Math.PI/180)
      ctx.translate(0,height/2)
    }
    ctx.drawImage(sheet,(sx-pad)*ratio,(sy-pad)*ratio,(w+pad*2)*ratio,(h+pad*2)*ratio,rolling?left+dx:left,top,width,height)
    ctx.restore()
  }
  if(ghost && !rolling){
    ctx.save()
    ctx.globalAlpha*=ghost.ttl===2?.24:.11
    ctx.scale(1/Math.sqrt(ghost.stretch),ghost.stretch)
    ctx.translate(0,-ghost.h/2)
    ctx.rotate(ghost.tilt*Math.PI/180)
    ctx.translate(0,ghost.h/2)
    ctx.drawImage(ghost.img,ghost.sx,ghost.sy,ghost.sw,ghost.sh,ghost.left,ghost.top,ghost.w,ghost.h)
    ctx.restore()
  }
  const fastMove=style==='DASH'||style==='DAGGER_EMPOWERED'||m?.id==='A4'||m?.id==='A5'||m?.id==='SKILL1'||m?.id==='ULTIMATE'
  if(fastMove||(m&&active&&!recovering&&(extra?[3,5,7]:[6,7]).includes(id))){
    ctx.save()
    ctx.globalAlpha*=.13
    paint(-38)
    ctx.globalAlpha*=1.85
    paint(-18)
    ctx.restore()
  }
  ctx.shadowColor='rgba(6,12,30,.75)'
  ctx.shadowOffsetY=2
  ctx.shadowBlur=mobile?0:6
  paint(0)
  ctx.restore()
}
