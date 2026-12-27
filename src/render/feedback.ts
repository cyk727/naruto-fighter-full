import {fx} from './arenaArt';
import {fromFp} from '../core/constants'
import type {WorldState,MoveDef} from '../core/types'
import {isMobileDevice} from './actors'

type Brush=CanvasRenderingContext2D
type Impact={x:number,y:number,age:number,dir:number,power:number,color:string,charge:boolean,accent:boolean,guard?:boolean,skill?:boolean,duo?:boolean}
let impacts:Impact[]=[]
export function advanceFeedback(world:WorldState){
  if(world.frame<=1)impacts=[]
  impacts=impacts.filter(i=>++i.age<16)
  for(const ev of world.events){
    if(ev.type==='GUARD_SUCCESS'){
      impacts.push({
        x:fromFp(ev.x),y:250+fromFp(ev.z)-fromFp(ev.y),
        dir:world.fighters[ev.slot].facing,age:0,power:1.55,
        charge:false,accent:false,guard:true,color:'#7dd3fc'
      })
      continue
    }
    if(ev.type!=='HIT')continue
    const owner=world.fighters[ev.attackerSlot]
    const finisher=owner.currentMove==='A4'||owner.currentMove==='A5'||owner.currentMove==='A_EMPOWERED'||ev.isAir
    const charge=ev.chargeFacing!==undefined
    const mint=owner.ninjaId==='bohe_cat'
    const kun=owner.ninjaId==='xiaoheizi_kun'
    const thunder=owner.ninjaId==='sikong_thunder'
    const slash=owner.jingen && owner.currentMove?.startsWith('SKILL1') && !ev.blockedByArmor;
    const dunk=kun && !ev.blockedByArmor && (owner.kun?.dunk===world.frame || owner.kun?.good===world.frame);
    const panda=owner.ninjaId==='taidi_panda' && !ev.blockedByArmor
    const accent=(mint||kun||thunder||finisher||ev.heavyContact===true)&&!ev.blockedByArmor
    const heavy=ev.heavyContact
    const thrust=owner.ninjaId==='shiqi_young' && owner.currentMove==='A_EMPOWERED' && !!ev.skillImpactFacing
    const power=dunk?(ev.isUltimate?2.35:1.96):slash?(owner.currentMove==='SKILL1_C'?2.05:1.38):thrust?1.98:panda ? (heavy ? (ev.isUltimate ? 2.4 : 1.85) : ev.isUltimate ? 1.45 : 1.2)
      : heavy?(ev.isUltimate?2.15:1.8):ev.blockedByArmor?.82:charge?1.65:ev.isUltimate?1.42:finisher?1.35:1.08
    impacts.push({x:fromFp(ev.x),y:250+fromFp(ev.z)-fromFp(ev.y),dir:ev.skillImpactFacing??ev.chargeFacing??owner.facing,age:0,power,charge,accent,
      skill:!!ev.skillImpactFacing && !!heavy,duo:!!(slash||dunk),
      color:slash?'#80deff':thrust?'#ffc652':panda?(heavy?'#ffcf65':'#55eab2'):ev.blockedByArmor?'#a6cfff':mint?'#52f5c3':kun?'#ff883c':thunder?'#48d6ff':ev.isUltimate?'#77eeff':'#ffae46'})
  }
  const maxImpacts = isMobileDevice ? 3 : 8
  if(impacts.length > maxImpacts) impacts.splice(0, impacts.length - maxImpacts)
}
export function zoomImpact(ctx:Brush,cam:number,alpha=1){
  const i=impacts.at(-1)
  if(!i)return
  const age=Math.max(0,i.age-1+alpha)
  const scale=1+.042*i.power*(1-Math.min(1,age/16))**3
  const x=Math.max(0,Math.min(960,i.x-cam))
  ctx.translate(x*(1-scale),i.y*(1-scale))
  ctx.scale(scale,scale)
}
function shard(ctx:Brush,x:number,y:number,len:number,width:number){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len*.28,y+width)
  ctx.lineTo(x+len,y);ctx.lineTo(x+len*.32,y-width);ctx.closePath();ctx.fill()
}
export function paintImpact(ctx:Brush,cam:number,alpha=1){
  for(const i of impacts){
    const t=Math.max(0,Math.min(0.999,(i.age-1+alpha)/16)), size=i.power
    ctx.save()
    ctx.translate(i.x-cam,i.y);ctx.scale(size*i.dir,size)
    const hitSize=(i.guard?94:i.accent?79:66)*(.83+.46*Math.sqrt(t))
    if(fx(ctx,i.guard?2:i.accent?1:0,0,0,hitSize,hitSize,(1-t)**1.6,i.guard?0:.28*t)){
      ctx.restore();continue
    }
    ctx.globalCompositeOperation='lighter'
    ctx.globalAlpha=(i.duo?.43:.74)*(1-t)**2.2
    if(isMobileDevice){
      ctx.fillStyle=i.color+'66'
      ctx.beginPath();ctx.arc(0,0,46,0,Math.PI*2);ctx.fill()
      ctx.fillStyle='#ffffffaa'
      ctx.beginPath();ctx.arc(0,0,18,0,Math.PI*2);ctx.fill()
    }else{
      const flash=ctx.createRadialGradient(0,0,1,0,0,58)
      flash.addColorStop(0,'#ffffff');flash.addColorStop(.28,i.color+'cc');flash.addColorStop(1,i.color+'00')
      ctx.fillStyle=flash;ctx.fillRect(-58,-58,116,116)
    }
    // 双层扩散冲击波（主震环 + 滞后内环，强化打击爆发层次）
    ctx.lineWidth=2.6*(1-t);ctx.strokeStyle=i.color
    ctx.beginPath();ctx.arc(0,0,10+68*Math.sqrt(t),0,Math.PI*2);ctx.stroke()
    if(t>0.12){
      ctx.lineWidth=1.8*(1-t);ctx.strokeStyle='#fffbe8'
      ctx.beginPath();ctx.arc(0,0,6+44*Math.sqrt(t-0.12),0,Math.PI*2);ctx.stroke()
    }
    // 十字斩光星芒（强化瞬间命中高亮！）
    if(t<0.45){
      const flare=(1-t/0.45)
      ctx.fillStyle='#ffffff'
      shard(ctx,-44*flare,0,88*flare,3.2*flare)
      ctx.save();ctx.rotate(Math.PI/2);shard(ctx,-28*flare,0,56*flare,2.4*flare);ctx.restore()
    }
    if(i.guard){
      ctx.strokeStyle='#fef08a';ctx.lineWidth=3.2*(1-t)
      ctx.beginPath();ctx.ellipse(8*t,0,14+24*t,26+32*Math.sqrt(t),0,0,Math.PI*2);ctx.stroke()
    }
    if(i.accent){
      ctx.save()
      ctx.globalAlpha=(i.duo?.6:1)*(1-t)**2
      ctx.rotate(-.42)
      ctx.strokeStyle=i.color
      ctx.lineWidth=3*(1-t)
      ctx.beginPath()
      ctx.ellipse(22*t,0,6+19*t,11+49*Math.sqrt(t),0,0,Math.PI*2)
      ctx.stroke()
      for(let j=-2;j<=2;j++){
        ctx.rotate(.19)
        ctx.fillStyle=j%2?i.color:'#fffad3'
        shard(ctx,8+52*t,0,(j===0?78:42)*(1-t),2)
      }
      ctx.restore()
    }
    if(i.skill && t<.72){
      // A short pressure front travels out of the contact, clear of the caster.
      ctx.save()
      const u=t/.72
      ctx.globalAlpha*=1-u
      ctx.strokeStyle=i.color
      ctx.lineWidth=3*(1-u)
      ctx.beginPath()
      ctx.ellipse(8+32*u,0,5+15*u,14+38*Math.sqrt(u),0,-1.5,1.5)
      ctx.stroke()
      ctx.restore()
    }
    if(i.charge){
      // Direction comes from the runner even if the summoner has since turned around.
      ctx.save()
      ctx.strokeStyle='#ffc354'
      ctx.lineWidth=3*(1-t)
      const radius=14+45*Math.sqrt(t)
      ctx.beginPath();ctx.ellipse(6+27*t,0,radius*.34,radius,-.18,0,Math.PI*2);ctx.stroke()
      for(let j=-3;j<=3;j++){
        ctx.save()
        ctx.rotate(j*.24-.18)
        ctx.fillStyle=j%2?'#ff9941':'#fff3ae'
        shard(ctx,5+70*t,0,(j%2?45:69)*(1-t),2.8)
        ctx.restore()
      }
      ctx.restore()
    }
    const shardCount = isMobileDevice ? 6 : 15
    for(let n=0;n<shardCount;n++){
      ctx.save();ctx.rotate(n*2.399+i.x)
      ctx.fillStyle=n%3?i.color:'#fffde3'
      shard(ctx,4+(48+n*3)*Math.sqrt(t),0,(1-t)*(n%4===0?62:18+n),n%4===0?4:1.6)
      ctx.restore()
    }
    ctx.restore()
  }
}

// A tapered trail following the attack, with a luminous leading edge.
function sweep(ctx:Brush,x:number,y:number,r:number,from:number,to:number,q:number,color:string){
  ctx.save();ctx.translate(x,y)
  if(!isMobileDevice){ctx.shadowColor=color;ctx.shadowBlur=9}
  const tip=from+(to-from)*Math.min(1,.25+q*1.4)
  const tail=from+(to-from)*Math.max(0,q*1.8-.85)
  const segs = isMobileDevice ? 12 : 24
  for(const core of [false,true]){
    ctx.fillStyle=core?'#ffffea':color
    ctx.beginPath()
    for(let j=0;j<=segs*2;j++){
      const u=j<=segs?j/segs:2-j/segs
      const a=tail+u*(tip-tail)
      const radius=r-(j>segs?Math.sin(u*Math.PI)*(core?3:11):0)
      ctx.lineTo(Math.cos(a)*radius,Math.sin(a)*radius)
    }
    ctx.closePath();ctx.fill()
  }
  ctx.restore()
}
export function paintSkill(ctx:Brush,m:MoveDef,t:number){
  const id=m.visualStyle
  const start=m.hitboxes[0]?.startFrame??m.projectiles?.[0]?.frame??6
  const stop=m.hitboxes.at(-1)?.endFrame??start+6
  const q=Math.max(0,Math.min(1,(t-start+1)/(stop-start+4)))
  const gold='#ffb544',ice='#63dfff'
  ctx.save()
  let replaced=true
  if(id==='DAGGER_UPSLASH'||id==='DAGGER_DOWNSLASH'){
    const sign=id==='DAGGER_UPSLASH'?1:-1
    if(fx(ctx,8,56,-70,112,119,Math.sin(q*Math.PI)**.55,sign*(q-.5)*2.2)){
      ctx.restore();return true
    }
    sweep(ctx,5,-78,90,1.49*sign,-1.2*sign,q,sign===1?gold:ice)
    sweep(ctx,12,-74,69,1.25*sign,-1.04*sign,q*.92,'#fff2c2')
  }else if(id==='CLAW_FLURRY'){
    for(let n=0;n<3;n++)sweep(ctx,18+n*6,-67+n*12,52,-1.2,.87,(q*2)%1,gold)
  }else if(id==='TAIL_SWEEP'){
    ctx.scale(1,.43);sweep(ctx,4,-96,85,-2.6,2.2,q,ice)
  }else if(id==='DAGGER_EMPOWERED'){
    // Keep the glint at the point. No duplicate body or persistent speed lines.
    const drive=Math.min(1,Math.max(0,(t-start+2)/3),Math.max(0,(stop+2-t)/4))
    ctx.globalAlpha*=drive
    ctx.translate(59+6*Math.sin(q*Math.PI),-84+11*Math.sin(q*Math.PI))
    ctx.rotate(-.045)
    ctx.fillStyle='#ffbc42b0'
    shard(ctx,-17,0,68,3.2)
    ctx.fillStyle='#fffce3'
    shard(ctx,-8,0,53,1.55)
    ctx.rotate(Math.PI/2)
    shard(ctx,-7,0,14,1.15)
  }else if(id==='DASH'||id==='DAGGER_THRUST'){
    const dash=id==='DASH'
    if(!isMobileDevice){ctx.shadowColor=ice;ctx.shadowBlur=10}
    for(let n=-3;n<=3;n++){
      ctx.fillStyle=n===0?'#ffffff':n%2?'#87e6ff99':'#ffda8766'
      shard(ctx,dash?-112+q*39:20+q*22,(dash?-54:-87)+n*(dash?13:4),n===0?98:66-7*Math.abs(n),n===0?3:1)
    }
  }else if(id==='ROLL_BALL'||id==='SPIN_ATTACK'){
    const spin=id==='SPIN_ATTACK'
    ctx.translate(0,spin?-38:-40)
    if(spin)ctx.scale(1,.47)
    for(let n=0;n<3;n++){
      const a=t*.39+n*2.094
      sweep(ctx,0,0,(spin?63:43)+n*3,a,a+1.98,.55,n===0?gold:ice)
    }
  }else if(id==='ULTIMATE'||id==='DROOL_CANNON'||id==='RIFT_BLAST'||id==='GROUND_SLAM'||id==='POUNCE_GRAB'||id==='BERSERK_ROAR'||id==='ICE_PILLAR'||id==='WAIGUA_CHEAT'||id==='BROTHERS_BRAWL'||id==='PUSH_SNOWBALL'||id==='ICE_BREATH'||id==='TAIL_GRAB'){
    const tone=id==='RIFT_BLAST'?'#b582ff':id==='BERSERK_ROAR'?'#ff6837':id==='ULTIMATE'?gold:ice
    const p=t/m.totalFrames
    ctx.globalAlpha*=Math.sin(Math.PI*p)*.8
    ctx.scale(1,.34)
    for(let j=0;j<3;j++)sweep(ctx,0,-22,52+24*p,t*.16+j*2.1,t*.16+j*2.1+1.8,.51,tone)
    ctx.scale(1,1/.34)
    ctx.fillStyle=tone
    for(let j=0;j<14;j++){
      const u=((j*17+t*2)%47)/47
      ctx.save();ctx.translate(Math.cos(j*2.4)*(50+u*18),-100*u);ctx.rotate(-1.35)
      shard(ctx,0,0,5+9*u,1.6);ctx.restore()
    }
    replaced=false
  }else replaced=false
  ctx.restore()
  return replaced
}
