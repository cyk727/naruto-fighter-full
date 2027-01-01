import {isMobileDevice} from './actors'
import {drawPortrait} from './hudRenderer'
import type {NinjaConfig} from '../core/types'
import {fromFp} from '../core/constants'
import type {WorldState,PlayerSlot} from '../core/types'

type C=CanvasRenderingContext2D
const palette:Record<string,string>={
  goudie_prince:'#facc15',goudie_adult:'#60a5fa',ck_sword:'#60e6ff',jingen:'#91e4ff',sikong_thunder:'#48d6ff',bohe_cat:'#5eead4',xiaoheizi_kun:'#ffad54',naiwa_frog:'#ffe683',goujun_bear:'#64cbff',shiqi_young:'#ffe294',goudie_puppy:'#ff573c',waigua_puppy:'#79f4ff',
  wanzi_puppy:'#ffbc64',haha_puppy:'#48c6ff',gouye_puppy:'#d595ff'
}
const tau=Math.PI*2
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
const ease=(v:number)=>1-(1-clamp(v))**3
function polygon(c:C,pts:number[]){
  c.beginPath()
  for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
  c.closePath();c.fill()
}
function paw(c:C,x:number,y:number,s:number){
  c.save();c.translate(x,y);c.scale(s,s);c.rotate(-.35)
  c.beginPath();c.ellipse(0,5,14,11,0,0,tau);c.fill()
  for(const i of [-1.5,-.5,.5,1.5]){
    c.beginPath();c.ellipse(i*10,-18+4*Math.abs(i),4,6,i*.28,0,tau);c.fill()
  }
  c.restore()
}

// Cinematic accents run on the simulation clock. They never stop control or move hitboxes.
export function finisher(c:C,w:WorldState,slot:PlayerSlot,cfg:NinjaConfig,cam:number,rawT:number,duration=139){
  const f=w.fighters[slot],id=cfg.id,color=palette[id]??'#ffeeac'
  const t=rawT*(44/Math.max(44,duration))
  const p=t/44
  c.save()
  c.globalAlpha=.62*clamp((44-t)/12)
  const shade=c.createRadialGradient(480,300,42,480,300,510)
  shade.addColorStop(0,'#08142899');shade.addColorStop(1,'#010714')
  c.fillStyle=shade;c.fillRect(-20,-20,1000,580)
  c.translate(fromFp(f.x)-cam,250+fromFp(f.z)-fromFp(f.y))
  c.scale(f.facing,1)
  c.globalCompositeOperation='lighter'
  c.fillStyle=color;c.strokeStyle=color
  if(id==='shiqi_young'){
    for(let i=-3;i<=3;i++){
      c.save();c.translate(0,-78);c.rotate(i*.23)
      c.translate(-105+90*ease(t/10)+1100*clamp((t-12-Math.abs(i)*2)/18),0)
      polygon(c,[-138,-1,-22,-4,-22,4,-138,1])
      polygon(c,[-26,-9,31,0,-26,9,-19,0])
      c.fillStyle='white';polygon(c,[-20,0,31,0,-22,7]);c.restore()
    }
  }else if(id==='goudie_puppy'){
    for(let j=0;j<5;j++){
      c.save();c.translate(90,0);c.rotate(j*1.256+t*.06)
      c.beginPath();c.arc(0,0,52+p*120,0,.92);c.lineWidth=4;c.stroke();c.restore()
    }
    for(let i=-1;i<=1;i++){
      const x=45+i*53,y=-245+310*ease((t-4-i*2)/17)
      polygon(c,[x+125,y-270,x+63,y-87,x,y,x+40,y-110])
    }
  }else if(id==='waigua_puppy'){
    for(let i=0;i<11;i++){
      const x=112+(i-5)*38,h=(60+(i*71)%125)*ease((t-8-Math.abs(i-5)*2)/12)
      c.fillStyle=i%2?'#399cf2':'#7feaff'
      polygon(c,[x-21,0,x+i*8-40,-h,x+20,0])
      c.fillStyle='#b0fcff';polygon(c,[x,0,x+i*8-40,-h,x+8,-h*.44])
    }
  }else if(id==='wanzi_puppy'){
    for(let i=0;i<3;i++){
      const a=t*.16+i*tau/3
      c.fillStyle=['#ffa861','#67c8ff','#ffe68d'][i]
      for(let j=0;j<4;j++){
        const r=(202-140*ease(t/25))+j*19
        paw(c,100+r*Math.cos(a-j*.19),-80+r*.61*Math.sin(a-j*.19),1.8-j*.35)
      }
    }
  }else if(id==='haha_puppy'){
    for(let i=0;i<32;i++){
      const a=i*2.4+t*.12,r=18+(i*37%135)*(1-ease(t/20))
      const x=44+Math.cos(a)*r+clamp((t-20)/19)*(190+i*13)
      c.lineWidth=1+i%3;c.beginPath();c.arc(x,-58+Math.sin(a)*(r+Math.max(0,t-19)*2),2+i%8,0,tau);c.stroke()
    }
    for(let j=0;j<5;j++){
      const x=45+clamp((t-18)/21)*j*102
      c.beginPath();c.ellipse(x,-58,10+2*j,26+j*11,0,0,tau);c.stroke()
    }
  }else if(id==='xiaoheizi_kun'){
    for(const beat of [10,23,37]){
      const u=clamp((t-beat+2)/12)
      if(!u||u===1)continue
      c.save()
      c.globalAlpha*=Math.sin(Math.PI*u)
      c.translate(45,-48)
      for(let j=0;j<10;j++){
        c.rotate(tau/10)
        const r=36+u*88
        c.fillStyle=j%2?'#ffc444':'#ff7133'
        polygon(c,[r,-3,r+48*(1-u),0,r,3])
      }
      c.restore()
    }
  }else if(id==='naiwa_frog'){
    for(let j=0;j<3;j++){
      const u=clamp((t-6-j*12)/18)
      if(u===0||u===1)continue
      c.save()
      c.globalAlpha*=Math.sin(Math.PI*u)
      for(let k=0;k<12;k++){
        c.save();c.translate(0,-65);c.rotate(k*tau/12+.18*j)
        c.fillStyle=k%2?'#69eea9':'#ffb93d'
        const d=45+ease(u)*(80+18*j)
        polygon(c,[d,-2,d+62*u,0,d,2]);c.restore()
      }
      c.restore()
    }
  }else if(id==='goujun_bear'){
    for(let i=0;i<8;i++){
      const u=clamp((t-4-i*2)/19)
      const x=-110+690*u,y=-38+(i%4-1.5)*42
      c.fillStyle=i%2?'#ffad52':color
      c.save();c.globalAlpha*=Math.sin(u*Math.PI)
      polygon(c,[x-230,y,x-22,y-4,x,y,x-22,y+4])
      c.translate(x,y);c.rotate(1.9)
      paw(c,0,0,.75+u*.45);c.restore()
    }
  }else if(id==='sikong_thunder'){
    for(const beat of [12,24,38]){
      const u=clamp((t-beat+2)/14)
      if(!u||u===1)continue
      c.save()
      c.globalAlpha*=Math.sin(Math.PI*u)
      c.translate(55,-76)
      for(let j=0;j<12;j++){
        c.rotate(tau/12)
        const r=32+u*105
        c.fillStyle=j%2?'#e0f2fe':'#38bdf8'
        polygon(c,[r,-3,r+64*(1-u),0,r,3])
      }
      c.restore()
    }
  }else if(id==='gouye_puppy'){
    for(let j=0;j<14;j++){
      c.save();c.translate(115,0);c.scale(1,.41);c.rotate(j*2.4)
      const l=ease((t-9-j*.5)/16)*(122+j*12)
      polygon(c,[0,-3,l*.42,-12,l*.6,3,l,-9,l*.62,10,l*.38,-2,0,4]);c.restore()
      const a=j*2.4,x=115+Math.cos(a)*l*.6,y=-(j%5+2)*35*Math.sin(Math.PI*clamp((t-10-j*.4)/30))
      polygon(c,[x-10,y,x+3,y-24,x+13,y-9,x+2,y+7])
    }
  }else if(id==='jingen'){
    // 金根奥义·断月连斩专属天幕：银青满月升空、多段月痕斩裂，终结段一镰将满月斜斩为两半！
    const ult=cfg.moves.ULTIMATE
    const inUlt=f.state==='ATTACK' && f.currentMove==='ULTIMATE'
    const jf=inUlt ? f.stateFrame : rawT
    const lastHit=ult.hitboxes.at(-1)?.startFrame ?? 139
    const mx=76,my=-148+26*(1-ease(jf/22))
    const mr=88*ease(jf/18)
    const split=ease((jf-lastHit)/26)
    const cleaveAng=-0.52
    // 满月外晕与星尘光环
    const halo=c.createRadialGradient(mx,my,mr*.35,mx,my,mr*2.15)
    halo.addColorStop(0,'rgba(186,230,253,0.48)')
    halo.addColorStop(0.5,'rgba(56,189,248,0.18)')
    halo.addColorStop(1,'rgba(14,165,233,0)')
    c.fillStyle=halo
    c.beginPath();c.arc(mx,my,mr*2.15,0,tau);c.fill()
    // 旋转月轮符环
    c.save();c.translate(mx,my);c.rotate(jf*.018)
    c.strokeStyle='rgba(125,211,252,0.55)';c.lineWidth=2
    c.setLineDash([16,12])
    c.beginPath();c.arc(0,0,mr*1.26,0,tau);c.stroke()
    c.setLineDash([])
    c.restore()
    // 两半满月：前 5 刀合为整月，第 6 刀命中瞬间沿斜线裂开缓缓错位！
    for(const side of [-1,1]){
      c.save()
      c.translate(mx,my)
      const drift=split*26
      c.translate(side*Math.cos(cleaveAng+Math.PI/2)*drift+side*split*9,side*Math.sin(cleaveAng+Math.PI/2)*drift-side*split*6)
      c.rotate(cleaveAng)
      c.beginPath()
      if(side<0)c.rect(-mr*1.5,-mr*1.5,mr*3,mr*1.5)
      else c.rect(-mr*1.5,0,mr*3,mr*1.5)
      c.clip()
      const mg=c.createRadialGradient(-mr*.2,-mr*.2,4,0,0,mr)
      mg.addColorStop(0,'#ffffff')
      mg.addColorStop(0.55,'#dbeafe')
      mg.addColorStop(0.88,'#7dd3fc')
      mg.addColorStop(1,'#38bdf8')
      c.fillStyle=mg
      c.beginPath();c.arc(0,0,mr,0,tau);c.fill()
      c.restore()
    }
    // 前 5 段连斩精确对齐命中帧，在月面与夜空留下交叉青白月痕
    for(let i=0;i<ult.hitboxes.length-1;i++){
      const u=clamp((jf-ult.hitboxes[i].startFrame)/22)
      if(u<=0||u>=1)continue
      c.save()
      c.translate(mx+(i%2?14:-14),my+56+(i-2)*16)
      c.rotate((i%2?-0.55:0.48)+(i-2)*0.12)
      c.globalAlpha*=Math.sin(Math.PI*u)
      c.fillStyle=i%2?'#bae6fd':'#38bdf8'
      const len=138+u*78
      polygon(c,[-len,0,0,-5.5*(1-u*.4),len,0,0,5.5*(1-u*.4)])
      c.fillStyle='#ffffff'
      polygon(c,[-len*.8,0,0,-2.4,len*.8,0,0,2.4])
      c.restore()
    }
    // 终结段第 6 刀：金白断月巨裂光刃横贯满月！
    if(split>0){
      const flash=Math.sin(Math.PI*clamp((jf-lastHit)/30))
      c.save()
      c.translate(mx,my);c.rotate(cleaveAng)
      c.globalAlpha*=Math.max(0.28,flash)
      c.fillStyle='#fde047'
      const span=268*ease((jf-lastHit)/10)
      polygon(c,[-span,0,0,-15*flash-3,span,0,0,15*flash+3])
      c.fillStyle='#ffffff'
      polygon(c,[-span*.92,0,0,-5.5*flash-1.5,span*.92,0,0,5.5*flash+1.5])
      c.restore()
      for(let k=0;k<12;k++){
        const a=cleaveAng+(k-5.5)*0.26
        const d=28+split*(102+(k%4)*34)
        c.save()
        c.translate(mx+Math.cos(a)*d,my+Math.sin(a)*d)
        c.rotate(a)
        c.globalAlpha*=(1-split*.72)
        c.fillStyle=k%3===0?'#fde047':'#e0f2fe'
        polygon(c,[-12,0,0,-3.5,12,0,0,3.5])
        c.restore()
      }
    }
  }
  c.restore()
}

export function cutIn(c:C,cfg:NinjaConfig,rawT:number,slot:PlayerSlot){
  if(rawT>=56)return
  const t=rawT*(31/56)
  const e=ease((t+1)/7),exit=clamp((t-19)/12)**2,color=palette[cfg.id]??'#ffeeac'
  c.save()
  c.translate(slot?960:0,86-98*exit);c.scale(slot?-1:1,1)
  c.translate(-690*(1-e),0)
  const g=c.createLinearGradient(0,0,705,0)
  g.addColorStop(0,color);g.addColorStop(.33,'#101931');g.addColorStop(.8,'#061021ee');g.addColorStop(1,'#07102000')
  c.fillStyle=g
  polygon(c,[-10,18,729,0,641,97,-10,146])
  c.clip()
  const streakCount = isMobileDevice ? 16 : 35
  for(let i=0;i<streakCount;i++){
    c.fillStyle=color+(i%2?'4a':'80')
    const x=(i*121+t*28)%930,y=i*31%147
    polygon(c,[x,y,x-186,y+12,x-33,y+4])
  }
  c.save()
  const size=267+t*1.3
  c.translate(140+t*.9,82)
  if(cfg.id!=='ck_sword'&&cfg.id!=='jingen'&&cfg.id!=='sikong_thunder'&&cfg.id!=='bohe_cat'&&cfg.id!=='xiaoheizi_kun'&&cfg.id!=='shiqi_young'&&cfg.id!=='naiwa_frog'&&cfg.id!=='goujun_bear')c.scale(-1,1)
  drawPortrait(c,cfg.id,-size/2,-size*.56,size)
  c.restore()
  c.fillStyle=color;polygon(c,[0,140,660,94,0,153])
  c.translate(422,79);if(slot)c.scale(-1,1)
  c.textAlign='center';c.rotate(slot?.055:-.055)
  const ultTitle = cfg.moves.ULTIMATE.name.split('·').pop()!
  c.font='italic 900 44px STKaiti,KaiTi,serif'
  if(isMobileDevice){
    c.fillStyle='#000000cc'
    c.fillText(ultTitle,2,13,296)
  }else{
    c.shadowColor='#000';c.shadowBlur=8
  }
  c.fillStyle='#fff8de'
  c.fillText(ultTitle,0,11,296)
  c.font='bold 15px sans-serif';c.fillStyle=color;c.fillText(cfg.name+'   /   奥 义',0,-34)
  c.restore()
}
