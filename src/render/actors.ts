import { drawJingen } from './fighters/jingen';
import { prepareGaits, paintGait } from './gait';
import { skillTransition } from './skillTransition';
import { poseAt } from './links';
import { drawingFrame, drawingMove } from '../content/attackTempo';
import { stridePhase, joinStride, weightShift } from './stride';
import {paintMotion} from './fighters/mintKunMotion'
import {drawSikong} from './fighters/sikong'
import {drawMaodie} from './fighters/maodie';
import {drawTaidi} from './fighters/taidi'
import {drawCkSword,warmCkVfx} from './fighters/ckSword'
import {drawGoudieAdult,warmGoudieAdultVfx} from './fighters/goudieAdult'
import {drawGoudiePrince,warmGoudiePrinceVfx} from './fighters/goudiePrince'
import {BOHE_FRAMES} from './fighters/bohe'
import {XIAOHEIZI_FRAMES} from './fighters/xiaoheizi'
import {drawNaiwa} from './fighters/naiwa'
import {drawGoujun} from './fighters/goujun'
import {flow} from './flow'
import type {FighterEntity,MoveDef} from '../core/types'
import {transitions} from './transitions'
import {frames} from './frames'

const urls:Record<string,string>={
  plusJINGEN:'/assets/jingen-basic.png',
  flowJINGEN:'/assets/flowJINGEN.png',
  JINGEN:'/assets/JINGEN.png',
  skill:'/assets/skill-links.png',
  thunder:'/assets/thunder-links.png',
  buddies:'/assets/buddies-links.png',
  duo:'/assets/duo-links.png',
  flowMINT_KUN:'/assets/flow-MINT_KUN.png',
  SIKONG_THUNDER:'/assets/SIKONG_THUNDER.png',
  flowTAIDI_PANDA:'/assets/flow-TAIDI_PANDA.png',
  plusTAIDI_PANDA:'/assets/plus-TAIDI_PANDA.png',
  TAIDI_PANDA:'/assets/TAIDI_PANDA.png',
  CK_SWORD:'/assets/CK_SWORD.png',
  flowCK_SWORD:'/assets/CK_SWORD_FLOW.png',
  runCK_SWORD:'/assets/CK_SWORD_RUN.png',
  GOUDIE_ADULT:'/assets/GOUDIE_ADULT.png',
  flowGOUDIE_ADULT:'/assets/GOUDIE_ADULT_FLOW.png',
  GOUDIE_PRINCE:'/assets/GOUDIE_ADULT.png',
  flowGOUDIE_PRINCE:'/assets/GOUDIE_ADULT_FLOW.png',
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
export const isMobileDevice =
  typeof navigator !== 'undefined' &&
  ((navigator.maxTouchPoints > 0 &&
    (typeof screen === 'undefined' || Math.min(screen.width, screen.height) <= 1024)) ||
    /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent));

// 始终直接使用解码后的 HTMLImageElement（严禁在移动端转存离屏 canvas，
// 否则手机内存抖动/卡顿后离屏 canvas 纹理会被浏览器静默清空导致角色隐身！）
function load(key:string){
  if(key.endsWith('GOUDIE_PRINCE'))key=key.replace('GOUDIE_PRINCE','GOUDIE_ADULT')
  const cached=sheets.get(key)
  if(cached)return cached
  const img=new Image()
  const sheet:Atlas={image:img,ratio:1}
  sheets.set(key,sheet)
  img.decoding='async'
  img.src=urls[key]
  return sheet
}

export const jingenBasic=()=>load('plusJINGEN').image;
export const jingenFlow=()=>load('flowJINGEN').image;
export const jingenSheet=()=>load('JINGEN').image;
export const goudieAdultAtlas=()=>load('GOUDIE_ADULT');

export function prepareActors(kinds:string[]){
  prepareGaits(kinds)
  const wanted=new Set<string>()
  for(const kind of kinds){
    if(!urls[kind])continue
    if(kind==='BOHE_CAT'||kind==='XIAOHEIZI_KUN'){wanted.add('flowMINT_KUN');wanted.add('duo')}
    if(kind==='GOUJUN_BEAR'||kind==='NAIWA_FROG')wanted.add('buddies')
    if(kind==='SIKONG_THUNDER')wanted.add('thunder')
    if(kind==='CK_SWORD')warmCkVfx()
    if(kind==='GOUDIE_ADULT')warmGoudieAdultVfx()
    if(kind==='GOUDIE_PRINCE')warmGoudiePrinceVfx()
    if(['GOUJUN_BEAR','NAIWA_FROG','XIAOHEIZI_KUN','TAIDI_PANDA'].includes(kind))wanted.add('skill')
    for(const prefix of ['', 'flow', 'plus', 'run'])if(urls[prefix+kind])wanted.add(prefix+(kind==='GOUDIE_PRINCE'?'GOUDIE_ADULT':kind))
  }
  if(kinds.includes('GOUJUN_BEAR')||kinds.includes('GOUDIE_PUPPY')||kinds.includes('WANZI_PUPPY')){
    for(const dog of ['GOUDIE_PUPPY','WAIGUA_PUPPY','WANZI_PUPPY']){
      wanted.add(dog);wanted.add('flow'+dog)
    }
  }
  // 仅在缓存过多时清理非本局资源，绝不误删正在出场或即将换人的角色贴图
  if(sheets.size>24){
    for(const key of sheets.keys())if(!wanted.has(key))sheets.delete(key)
  }
  for(const key of wanted)load(key)
}

const origins=new WeakMap<FighterEntity,{
  frame:number,prevX:number,prevY:number,prevTilt:number,prevHeight:number,
  x:number,y:number,tilt:number,height:number,face:number
}>()

// Authored introductions, strikes and recoveries. Adjacent entries are tick/pose.
const skillSteps: Partial<Record<MoveDef['visualStyle'],number[]>> = {
  DAGGER_THROW:[0,32, 2,5, 4,10, 6,40, 7,41, 10,29, 13,11, 16,46, 19,30, 22,12],
  DASH:[0,32, 2,25, 4,42, 7,26, 10,43, 13,27, 16,3, 19,25, 22,32, 25,16],
  PUPPY_POUNCE:[0,16, 2,36, 4,17, 6,37, 8,18, 11,19, 14,38, 17,39, 20,20, 23,21, 25,16],
  TAIL_GRAB:[0,36, 2,39, 4,21, 6,40, 8,24, 11,25, 14,10, 17,41, 20,26, 23,27, 26,21, 29,16],
  WAIGUA_CHEAT:[0,16, 2,17, 4,44, 6,29, 8,45, 10,30, 12,21, 15,16],
  ICE_BREATH:[0,36, 2,17, 4,44, 6,29, 8,30, 12,46, 16,47, 20,31, 23,45, 26,21, 29,16],
  PUSH_SNOWBALL:[0,16, 2,17, 4,22, 6,42, 8,43, 11,23, 14,9, 17,42, 20,39, 23,21, 25,16],
  SPIT_DROOL:[0,36, 2,17, 4,44, 6,45, 8,46, 11,30, 14,47, 17,29, 20,21, 23,16],
  POUNCE_GRAB:[0,36, 2,17, 4,37, 6,19, 9,38, 12,7, 15,39, 18,20, 21,21, 24,16],
  TAIL_SWEEP:[0,39, 2,21, 4,40, 6,24, 9,25, 12,10, 15,41, 18,26, 21,27, 24,16],
  ROLL_BALL:[0,36, 2,17, 4,44, 5,28, 45,27, 47,21, 49,16],
};

// Frame numbers follow the painted sheet, left to right in each row.
// The active pose is anchored to the first hit or projectile release.
const thrustSteps=[0,17, 2,18, 4,19, 7,6, 11,35, 15,6, 18,19, 20,34, 22,18, 24,17, 26,32, 28,16]
export function drawActor(ctx:CanvasRenderingContext2D,kind:string,time:number,f?:FighterEntity,m?:MoveDef,interp=1,ballAway=false){
  if(kind==='JINGEN' && f)return drawJingen(ctx,f,m,time,interp,jingenSheet(),jingenFlow(),jingenBasic());
  if(kind==='MAODIE' && f)return drawMaodie(ctx,f,m,time,interp);
  if(!urls[kind])return
  if(kind==='SIKONG_THUNDER' && f){
    drawSikong(ctx,load(kind),f,m,time,interp,load('thunder'))
    return
  }
  if(kind==='TAIDI_PANDA' && f){
    drawTaidi(ctx,load(kind),f,m,time,interp,load('plus'+kind),load('flow'+kind),load('skill'))
    return
  }
  if(kind==='CK_SWORD' && f){
    drawCkSword(ctx,load(kind),f,m,time,interp,load('flow'+kind),load('run'+kind))
    return
  }
  if(kind==='GOUDIE_ADULT' && f){
    drawGoudieAdult(ctx,load(kind),f,m,time,interp,load('flow'+kind))
    return
  }
  if(kind==='GOUDIE_PRINCE' && f){
    drawGoudiePrince(ctx,load(kind),f,m,time,interp,load('flow'+kind))
    return
  }
  if((kind==='BOHE_CAT'||kind==='XIAOHEIZI_KUN') && f){
    const mint=kind==='BOHE_CAT'
    paintMotion(ctx,load(kind),load('flowMINT_KUN'),mint?BOHE_FRAMES:XIAOHEIZI_FRAMES,f,m,time,mint,interp,load('duo'),mint?undefined:load('skill'),ballAway)
    return
  }
  if(kind==='NAIWA_FROG' && f){
    const main=load(kind)
    if(main.image.width)drawNaiwa(ctx,main,load('plus'+kind),f,m,interp,load('buddies'),load('skill'),time)
    return
  }
  if(kind==='GOUJUN_BEAR' && f){
    const {image,ratio}=load(kind)
    const extra=load('plusGOUJUN_BEAR')
    if(image.width)drawGoujun(ctx,image,ratio,extra,f,m,interp,load('buddies'),load('skill'),time)
    return
  }
  const boy=kind==='SHIQI_YOUNG', t=f?.stateFrame??time, state=f?.state??'MOVE'
  const walking=f && state==='MOVE'
  const tFrac=walking ? stridePhase(f,interp)*(boy?16:24) : drawingFrame(m,Math.max(0,t-1+interp))
  if(m)m=drawingMove(m)
  const tPose=Math.floor(tFrac)
  const timeFrac=time>0?Math.max(0,time-1+interp):time
  const style=m?.visualStyle
  const start=Math.max(1,m?.hitboxes[0]?.startFrame??m?.projectiles?.[0]?.frame??6)
  const end=Math.max(start+1,m?.hitboxes.at(-1)?.endFrame??start+6)
  const active=tPose>=start, recovering=tPose>end, idle=boy&&f?.weaponDropped?12:4
  const step=Math.floor(tPose/4)%4
  let id=idle, x=0, lift=0, tilt=0, stretch=1
  if(state==='KO'||state==='KNOCKDOWN')id=14
  else if(state==='WAKEUP'){id=tPose<4?14:boy?24:21;stretch=.94+.06*Math.min(1,tFrac/10)}
  else if(state==='HITSTUN'||state==='AIRBORNE'){
    id=13
    x=-7*Math.exp(-tFrac/5)
    tilt=-12*Math.exp(-tFrac/6)
    stretch=1+.05*Math.exp(-tFrac/4)
  }else if(walking){
    const phase=tFrac/(boy?16:24)
    const beat=Math.cos(phase*Math.PI*4)
    stretch=1-.009*beat
    tilt=boy?1.2-.85*beat:1.5*Math.sin(phase*Math.PI*2)
    if(boy){
      id=f.weaponDropped?[42,26,43,27][step]:step
      x=weightShift(phase,0,-1,-3,-1)
      lift=(f.weaponDropped?[0,18,5,27][step]:[0,1,0,15][step])+1.4*(1-Math.cos(tFrac*Math.PI/4))
    }else{
      id=[2,3,0,1][Math.floor(tFrac/6)%4]
      x=weightShift(phase,3,-1,-2,1)
      lift=1.3*(1-Math.cos(tFrac*Math.PI/12))
    }
  }else if(state==='MOVE'){
    id=boy?step:[32,0,33,3,34,1,35,2][Math.floor(tPose/3)%8]
    // 舒展自然的奔跑步频（与 120Hz 亚帧位置严格同相，告别急促小碎步）
    lift=boy ? 3-3*Math.cos((tFrac-4)*Math.PI/8) : 3.5+3.5*Math.sin(tFrac*Math.PI/12)
    tilt=boy ? 4.5 : 3*Math.sin(tFrac*Math.PI/12)
    if(boy&&f?.weaponDropped)id=[42,26,43,27][step]
  }else if(m){
    // Use the authored clock for the original, recovery and transition sheets.
    const a=tFrac/start,b=(tFrac-start)/(end-start+1),c=(tFrac-end-1)/Math.max(1,m.totalFrames-end-1)
    // Keep two ticks per drawing for fast attacks, three for longer flourishes.
    // Always show the first contact pose and the end of a longer recovery.
    const sample=(seq:number[],q:number,duration:number)=>{
      const count=Math.min(seq.length,Math.max(1,Math.floor(duration/(m.id==='ULTIMATE'?3:2))))
      const step=Math.max(0,Math.min(count-1,Math.floor(q*count)))
      return seq[count===1?0:Math.round(step*(seq.length-1)/(count-1))]
    }
    const sequence=(wind:number[],hit:number[],exit:number[])=>!active
      ? sample(wind,a,start)
      : !recovering ? sample(hit,b,end-start+1) : sample(exit,c,m.totalFrames-end-1)
    switch(style){
      case 'DAGGER_EMPOWERED':
        // Set the rear foot, extend the blade, lower the shoulder and recover.
        id=poseAt(thrustSteps,tFrac)??4
        break
      case 'DAGGER_THRUST':id=sequence([32,17,5,18],[19,35,6],[34,18,25,32,16,4]);break
      case 'DAGGER_UPSLASH':id=sequence([35,36,33,20,9],[37,21,7],[38,22,8,5,32]);break
      case 'DAGGER_DOWNSLASH':id=sequence([7,38,22,8],[39,23,36,9],[24,20,33,25,32,4]);break
      case 'DAGGER_THROW':id=sequence([32,5,10,40,28],[41,29,11],[29,46,30,12]);break
      case 'ULTIMATE':
        id=sequence([12,44,30,45,46],[47,31,15],[15,47,46,45,30,12,idle])
        lift=4*Math.sin(Math.PI*Math.min(1,tFrac/26))
        break
      case 'BERSERK_ROAR':
        id=sequence([16,17,28,29],[30,46,31,47],[47,31,46,30,29,21,16])
        lift=5*Math.sin(Math.PI*Math.min(1,tFrac/19))
        break
      case 'ICE_PILLAR':
        id=sequence([16,36,17,44,29],[45,30,46,31,47,15],[31,46,30,29,21,16])
        break
      case 'BROTHERS_BRAWL':
        id=sequence([16,44,45,18,46],[47,39,7,23,42,43,38,7],[20,27,21,16])
        lift=24*Math.sin(Math.PI*Math.min(1,tFrac/start))
        break
      case 'PUPPY_POUNCE':
        id=sequence([36,17,5,37],m.id==='A5'?[18,19,38,7,15]:m.id==='A4'?[18,6,38,7,19]:[6,38,19,7],[39,20,27,36,21,16])
        lift=17*Math.sin(Math.PI*Math.max(0,Math.min(1,(tFrac-start+1)/(end-start+3))))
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
    if(m.id.startsWith('SKILL')){
      const poseTime=style==='DAGGER_THROW' && t===7 ? 7 : tFrac
      id=poseAt(skillSteps[m.visualStyle],poseTime)??id
      if(style==='DASH' && f?.weaponDropped && (tFrac<2||tFrac>=19))id=12
      if(style==='DAGGER_THROW' && !f?.weaponDropped && tFrac>=21)id=32
    }
    const ease=(u:number)=>u*u*(3-2*u)
    const af=Math.max(0,Math.min(1,tFrac/start)),bf=Math.max(0,Math.min(1,(tFrac-start)/(end-start+1))),cf=Math.max(0,Math.min(1,(tFrac-end-1)/Math.max(1,m.totalFrames-end-1)))
    x=!active?-4*Math.sin(af*Math.PI)+9*ease(Math.max(0,(af-.35)/.65)):!recovering?10+4*Math.sin(Math.PI*bf):10*(1-ease(cf))
    tilt=!active?-5*Math.sin(af*Math.PI):!recovering?6*Math.sin(Math.PI*bf):0
    stretch=!active?1-.04*Math.sin(af*Math.PI):!recovering?1+.045*Math.sin(Math.PI*bf):1-.02*Math.sin(Math.PI*cf)
    if(style==='DAGGER_EMPOWERED'){
      const drive=ease(Math.min(1,Math.max(0,(tFrac-2)/4)))*(1-ease(cf))
      const brace=Math.sin(af*Math.PI)
      x=12*drive-5*brace+2*Math.sin(bf*Math.PI)
      tilt=3.5*drive-4*brace
      stretch=1-.035*brace-.022*drive+.012*Math.sin(cf*Math.PI)
      lift=2.2*Math.sin(bf*Math.PI)
    }
    if(style==='DASH'){
      const drive=Math.sin(Math.PI*Math.min(1,tFrac/26))
      lift=4*drive
      tilt=7*drive
      stretch=1-.04*drive
    }
    if(m.id==='ULTIMATE'){
      // Separate the recoil of successive blows, including repeated claw waves.
      for(const h of m.hitboxes){
        const age=tFrac-h.startFrame
        if(age<0||age>8)continue
        const pulse=Math.sin(Math.PI*age/8)
        x-=4*pulse
        tilt-=3*pulse
        stretch-=.035*pulse
      }
    }
  }else{
    stretch=1+.016*Math.sin(timeFrac*.095)
    if(!boy&&(time+37*(f?.slot??0))%153<6)id=12
  }
  if(f){
    const body=skillTransition(f,m,time,tFrac,{id,x,lift,tilt,height:stretch})
    const rects=body.id>=32?flow:body.id>=16?transitions:frames
    const h=rects[kind][body.id%16][3]
    const pupScale=kind==='GOUDIE_PUPPY'?.374:kind==='GOUYE_PUPPY'?.37:kind==='WANZI_PUPPY'?.343:kind==='HAHA_PUPPY'?.35:.335
    const span=boy?h*.495:h*pupScale
    const joined=joinStride(f,time,interp,{...body,span},start)
    if(paintGait(ctx,joined))return
    id=joined.id; x=joined.x; lift=joined.lift; tilt=joined.tilt; stretch=joined.height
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
  if(!boy&&!extra&&id<4){
    // Tucked paws shorten the visible bounds. Keep the head at the same height.
    const r=frames[kind]
    const tallest=Math.max(r[0][3],r[1][3],r[2][3],r[3][3])
    lift+=Math.max(0,tallest-h)*scale*.9
  }
  const rolling=style==='ROLL_BALL'&&tFrac>=5&&tFrac<45
  if(rolling)x=0
  if(style==='DIZZY_ARMOR')x=5*Math.sin(tFrac*.47)
  if(f && (walking||m))origins.delete(f)
  else if(f){
    const prev=origins.get(f)
    if(!prev || prev.frame!==time){
      let px=x,py=lift,pt=tilt,ph=stretch
      let cx=x,cy=lift,ct=tilt,ch=stretch
      if(prev && prev.face===f.facing && time>prev.frame && time-prev.frame<5 &&
          state!=='KO' && state!=='KNOCKDOWN' && !rolling){
        const dt=time-prev.frame
        const weight=1-Math.pow(.42,dt)
        px=prev.x;py=prev.y;pt=prev.tilt;ph=prev.height
        cx=px+(x-px)*weight
        cy=py+(lift-py)*weight
        ct=pt+(tilt-pt)*weight
        ch=ph+(stretch-ph)*weight
      }
      origins.set(f,{frame:time,prevX:px,prevY:py,prevTilt:pt,prevHeight:ph,x:cx,y:cy,tilt:ct,height:ch,face:f.facing})
      x=px+(cx-px)*interp
      lift=py+(cy-py)*interp
      tilt=pt+(ct-pt)*interp
      stretch=ph+(ch-ph)*interp
    }else{
      x=prev.prevX+(prev.x-prev.prevX)*interp
      lift=prev.prevY+(prev.y-prev.prevY)*interp
      tilt=prev.prevTilt+(prev.tilt-prev.prevTilt)*interp
      stretch=prev.prevHeight+(prev.height-prev.prevHeight)*interp
    }
  }
  const left=x-width*(boy&&!extra&&id===4?.43:.5)
  const top=-height+pad*scale-lift
  ctx.save()
  if(rolling){
    ctx.translate(0,-height/2)
    ctx.rotate((tFrac-5)*Math.PI/20)
    ctx.translate(0,height/2)
  }
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality=isMobileDevice?'low':'high'
  if(!rolling){
    ctx.scale(1/Math.sqrt(stretch),stretch)
    ctx.translate(0,-height/2)
    ctx.rotate(tilt*Math.PI/180)
    ctx.translate(0,height/2)
  }
  if(!isMobileDevice&&!walking&&!m){
    ctx.shadowColor='rgba(6,12,30,.75)'
    ctx.shadowOffsetY=2
    ctx.shadowBlur=6
  }
  ctx.drawImage(sheet,(sx-pad)*ratio,(sy-pad)*ratio,(w+pad*2)*ratio,(h+pad*2)*ratio,left,top,width,height)
  ctx.restore()
}
