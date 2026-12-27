import { fromFp } from '../../core/constants';
import type { FighterEntity,WorldState } from '../../core/types';

type Brush=CanvasRenderingContext2D;
const tau=Math.PI*2;
function oval(c:Brush,x:number,y:number,w:number,h:number){
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
}
function comic(c:Brush,text:string,age:number,color:string){
  if(age<0||age>=44)return;
  c.save();
  c.translate(0,-121-18*Math.min(1,age/16));c.rotate(-.1);
  const s=1+.24*Math.sin(Math.min(1,age/10)*Math.PI);
  c.scale(s,s);c.globalAlpha*=Math.min(1,(44-age)/12);
  c.font='italic 1000 23px sans-serif';c.textAlign='center';c.lineJoin='round';
  c.strokeStyle='#181128';c.lineWidth=6;c.strokeText(text,0,0);
  c.fillStyle=color;c.fillText(text,0,0);c.restore();
}

function basket(c:Brush,x:number,y:number,age:number){
  c.save();c.translate(x,y);
  if(age<0){
    c.fillStyle='#bbefff60';c.strokeStyle='#efffff';c.lineWidth=3;
    c.fillRect(-51,-56,102,53);c.strokeRect(-51,-56,102,53);
    c.strokeStyle='#ff522a';c.strokeRect(-19,-27,38,23);
  }else{
    c.globalAlpha*=Math.max(0,1-age/30);
    for(let i=0;i<28;i++){
      c.save();c.translate(Math.sin(i*7)*(20+age*3),-20-age*(i%6)+age*age*.19);
      c.rotate(i+age*.17);c.fillStyle=i%2?'#dfffff':'#66c9ff';
      c.beginPath();c.moveTo(-6,-8);c.lineTo(6,1);c.lineTo(-3,7);c.fill();c.restore();
    }
  }
  c.lineWidth=1.6;c.strokeStyle='#f2faff';
  for(let i=-3;i<=3;i++){
    c.beginPath();c.moveTo(i*11,0);c.lineTo(i*7+6,28);c.lineTo(i*10+10,0);c.stroke();
  }
  oval(c,0,0,39,8);c.strokeStyle='#ff602c';c.lineWidth=5;c.stroke();c.restore();
}

export function kunShow(c:Brush,w:WorldState,f:FighterEntity,cam:number,ground:number,interp=1){
  const k=f.kun!;
  const t=w.frame-1+interp, d=f.facing, x=fromFp(f.x)-cam, y=ground+fromFp(f.z-f.y);
  const rival=w.fighters[1-f.slot];
  if(w.frame>=k.dunk && t-k.dunk<30){
    const age=Math.max(0,t-k.dunk);
    const rim=fromFp(k.rimX)-cam, floor=ground+fromFp(k.rimZ);
    basket(c,rim,floor-88+9*Math.sin(age*.67)*Math.exp(-age*.18),age);
    if(age<14){
      c.save();c.globalAlpha*=Math.pow(1-age/14,2);
      c.lineWidth=4;c.strokeStyle='#ffd16a';
      oval(c,rim,floor-86,23+age*6,11+age*2);c.stroke();c.restore();
    }
  }
  else if(t-k.victory>=72 && f.currentMove==='ULTIMATE' && f.state==='ATTACK' && f.moveHitIds.includes('kun_ult_super_shoulder'))
    basket(c,fromFp(rival.x)-cam,ground+fromFp(rival.z)-88,-1);
  c.save();c.translate(x,y);
  const win=t-k.victory, feather=t-k.feathers;
  if(win>=12 && win<72){
    const light=c.createLinearGradient(0,-240,0,0);
    light.addColorStop(0,'#fff9b699');light.addColorStop(1,'#ffde660d');
    c.fillStyle=light;c.beginPath();c.moveTo(-15,-240);c.lineTo(15,-240);c.lineTo(86,0);c.lineTo(-86,0);c.fill();
    for(let i=0;i<18;i++){
      c.fillStyle=['#ffc853','#67eeff','#ff89ac'][i%3];
      c.fillRect(Math.sin(i*9+win*.03)*88,(i*37+win*3)%210-210,4,7);
    }
    comic(c,k.victory%3===0?'真爱粉 +1':'全场最佳！',win-16,'#ffe579');
  }else if(t-k.low<44)comic(c,'哎呦～',t-k.low,'#ff9081');
  else if(t-k.fire<44)comic(c,'你干嘛！',t-k.fire,'#ffbe40');
  else comic(c,'好球！',t-k.good,'#fff088');
  if(feather<28){
    c.globalAlpha*=1-feather/28;
    for(let i=0;i<11;i++){
      c.save();c.translate(36*d+Math.sin(i*5)*feather*3,-54-(i%5+1)*feather+.14*feather**2);
      c.rotate(i+feather*.2);c.fillStyle=i%2?'#fff':'#ffd898';
      oval(c,0,0,3,9);c.fill();
      if(!i && k.feathers%4===0){c.strokeStyle='#222435';c.lineWidth=5;c.strokeRect(-4,-12,8,31);}
      c.restore();
    }
  }
  const miss=f.state==='ATTACK' && f.currentMove==='SKILL1' && f.stateFrame>16 &&
    !f.moveHitIds.length && t-k.fire>35;
  if(miss || (k.idle>210 && k.idle%96>72)){
    c.scale(d,1);c.strokeStyle='#fff6d6';c.lineWidth=6;c.lineCap='round';
    const wave=Math.sin(t*.6);
    c.beginPath();c.moveTo(23,-44);c.quadraticCurveTo(40,-55,miss?10+wave*9:14,miss?-90:-54+wave*4);c.stroke();
    if(miss){c.fillStyle='#91edff';oval(c,-25,-84+wave*3,3,6);c.fill();}
    else {c.strokeStyle='#292637';c.lineWidth=4;c.beginPath();c.moveTo(11,-63);c.lineTo(16,-54+wave*4);c.lineTo(9,-28);c.stroke();}
  }
  c.restore();
}
