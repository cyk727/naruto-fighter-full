import {fromFp} from '../core/constants'
import type {WorldState,MoveDef} from '../core/types'

type Brush=CanvasRenderingContext2D
type Impact={x:number,y:number,age:number,dir:number,power:number,color:string,charge:boolean}
let impacts:Impact[]=[]
let audio:AudioContext|undefined
let noise:AudioBuffer|undefined
let muted=false
export function toggleSound(){
  muted=!muted
  return muted
}
function unlock(){
  if(muted||!window.AudioContext)return
  audio??=new AudioContext()
  if(audio.state==='suspended')void audio.resume().catch(()=>{})
}
window.addEventListener('pointerdown',unlock)
window.addEventListener('keydown',unlock)

function sound(power:number,whoosh=false,charge=false){
  const a=audio
  if(!a||a.state!=='running'||muted)return
  const t=a.currentTime
  if(!noise){
    noise=a.createBuffer(1,Math.floor(a.sampleRate*.3),a.sampleRate)
    const samples=noise.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  const src=a.createBufferSource(),filter=a.createBiquadFilter(),volume=a.createGain()
  src.buffer=noise
  filter.type='bandpass'
  filter.frequency.setValueAtTime(whoosh?650:4500,t)
  filter.frequency.exponentialRampToValueAtTime(whoosh?2600:300,t+.1)
  volume.gain.setValueAtTime(.001,t)
  volume.gain.linearRampToValueAtTime(whoosh?.095:.22*power,t+(whoosh?.055:.003))
  volume.gain.exponentialRampToValueAtTime(.001,t+(whoosh?.16:.115*power))
  src.connect(filter).connect(volume).connect(a.destination)
  src.start(t);src.stop(t+.28)
  if(whoosh)return
  const thump=a.createOscillator(),gain=a.createGain()
  thump.frequency.setValueAtTime(charge?128:195,t)
  thump.frequency.exponentialRampToValueAtTime(charge?34:42,t+(charge?.175:.085))
  gain.gain.setValueAtTime(.16*power,t)
  gain.gain.exponentialRampToValueAtTime(.001,t+.13*power)
  thump.connect(gain).connect(a.destination)
  thump.start(t);thump.stop(t+.29)
}
// Three short breathy vowel bursts, synchronized with the combat clock.
function laughBurst(wave:number){
  const a=audio
  if(!a||muted||a.state!=='running')return
  const t=a.currentTime
  const voice=a.createOscillator()
  voice.type='sawtooth'
  voice.frequency.setValueAtTime(152+wave*22,t)
  voice.frequency.exponentialRampToValueAtTime(242+wave*28,t+.045)
  voice.frequency.exponentialRampToValueAtTime(112+wave*10,t+.18)
  const env=a.createGain()
  env.gain.setValueAtTime(.001,t)
  env.gain.linearRampToValueAtTime(.26,t+.032)
  env.gain.exponentialRampToValueAtTime(.001,t+.205)
  for(const hz of [780,1180,2580]){
    const band=a.createBiquadFilter()
    band.type='bandpass';band.frequency.value=hz;band.Q.value=5
    voice.connect(band).connect(env)
  }
  env.connect(a.destination)
  voice.start(t);voice.stop(t+.21)
}
export function advanceFeedback(world:WorldState){
  if(world.frame<=1)impacts=[]
  impacts=impacts.filter(i=>++i.age<15)
  for(const ev of world.events){
    if(ev.type==='LAUGH_WAVE')laughBurst(ev.wave)
  }
  let chargePower=0
  for(const ev of world.events){
    if(ev.type==='ULTIMATE_CAST')sound(1.6,true)
    if(ev.type!=='HIT')continue
    const owner=world.fighters[ev.attackerSlot]
    const finisher=owner.currentMove==='A5'||owner.currentMove==='A_EMPOWERED'||ev.isAir
    const charge=ev.chargeFacing!==undefined
    const power=ev.blockedByArmor?.7:charge?2.12:ev.isUltimate?1.9:finisher?1.48:1.05
    impacts.push({x:fromFp(ev.x),y:250+fromFp(ev.z)-fromFp(ev.y),dir:ev.chargeFacing??owner.facing,age:0,power,charge,
      color:ev.blockedByArmor?'#a6cfff':ev.isUltimate?'#77eeff':'#ffae46'})
    if(charge)chargePower=Math.max(chargePower,power)
    else sound(power)
  }
  // Simultaneous runners share a single bass transient.
  if(chargePower)sound(chargePower,false,true)
  if(!world.hitstopFrames&&world.fighters.some(f=>f.state==='ATTACK'&&f.stateFrame===1))sound(1,true)
}
export function zoomImpact(ctx:Brush,cam:number){
  const i=impacts.at(-1)
  if(!i)return
  const scale=1+.032*i.power*(1-i.age/15)**3
  const x=Math.max(0,Math.min(960,i.x-cam))
  ctx.translate(x*(1-scale),i.y*(1-scale))
  ctx.scale(scale,scale)
}
function shard(ctx:Brush,x:number,y:number,len:number,width:number){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len*.28,y+width)
  ctx.lineTo(x+len,y);ctx.lineTo(x+len*.32,y-width);ctx.closePath();ctx.fill()
}
export function paintImpact(ctx:Brush,cam:number){
  for(const i of impacts){
    const t=i.age/15, size=i.power
    ctx.save()
    ctx.translate(i.x-cam,i.y);ctx.scale(size*i.dir,size)
    ctx.globalCompositeOperation='lighter'
    ctx.globalAlpha=.75*(1-t)**2
    const flash=ctx.createRadialGradient(0,0,1,0,0,51)
    flash.addColorStop(0,'#fffbed');flash.addColorStop(.32,i.color+'99');flash.addColorStop(1,i.color+'00')
    ctx.fillStyle=flash;ctx.fillRect(-52,-52,104,104)
    ctx.lineWidth=2*(1-t);ctx.strokeStyle=i.color
    ctx.beginPath();ctx.arc(0,0,10+61*Math.sqrt(t),0,Math.PI*2);ctx.stroke()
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
    for(let n=0;n<15;n++){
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
  ctx.shadowColor=color;ctx.shadowBlur=9
  const tip=from+(to-from)*Math.min(1,.25+q*1.4)
  const tail=from+(to-from)*Math.max(0,q*1.8-.85)
  for(const core of [false,true]){
    ctx.fillStyle=core?'#ffffea':color
    ctx.beginPath()
    for(let j=0;j<=48;j++){
      const u=j<=24?j/24:2-j/24
      const a=tail+u*(tip-tail)
      const radius=r-(j>24?Math.sin(u*Math.PI)*(core?3:11):0)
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
    sweep(ctx,5,-78,90,1.49*sign,-1.2*sign,q,sign===1?gold:ice)
    sweep(ctx,12,-74,69,1.25*sign,-1.04*sign,q*.92,'#fff2c2')
  }else if(id==='CLAW_FLURRY'){
    for(let n=0;n<3;n++)sweep(ctx,18+n*6,-67+n*12,52,-1.2,.87,(q*2)%1,gold)
  }else if(id==='TAIL_SWEEP'){
    ctx.scale(1,.43);sweep(ctx,4,-96,85,-2.6,2.2,q,ice)
  }else if(id==='DASH'||id==='DAGGER_EMPOWERED'||id==='DAGGER_THRUST'){
    const dash=id==='DASH'
    ctx.shadowColor=ice;ctx.shadowBlur=10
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
