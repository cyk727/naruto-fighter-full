type C=CanvasRenderingContext2D;
const tau=Math.PI*2;
// Head anchors in the two 1024px sheets. Angles follow the brow, not the weapon.
const socket=[
 [167,47,.18],[420,43,.12],[666,43,.12],[936,54,.22],
 [132,292,.02],[388,296,.04],[652,311,.15],[904,316,.18],
 [143,560,.13],[389,556,.14],[690,583,.32],[909,550,.12],
 [172,834,.32],[343,814,-.36],[734,959,1.45],[889,799,-.12],
 [165,99,.24],[420,44,.13],[666,43,.12],[933,54,.24],
 [155,320,.18],[382,303,.1],[674,358,.34],[904,316,.15],
 [146,571,-.14],[390,574,.08],[687,588,.34],[902,563,.08],
 [121,814,.06],[393,843,.17],[589,841,-.24],[918,839,.24]
];
export function crown(c:C,id:number,cx:number,cy:number,s:number){
 const pin=socket[id];if(!pin)return;
 c.save();c.translate((pin[0]-cx)*s,(pin[1]-cy)*s);c.rotate(pin[2]);c.scale(s,s);
 const metal=c.createLinearGradient(-15,0,14,0);
 for(const [v,color] of [[0,'#874219'],[.23,'#ffde73'],[.48,'#a85c17'],[.77,'#fff1a3'],[1,'#c78428']] as const)metal.addColorStop(v,color);
 c.fillStyle=metal;c.strokeStyle='#532813';c.lineWidth=1.7;
 c.beginPath();c.moveTo(-14,1);c.lineTo(-11,-8);c.bezierCurveTo(-14,-32,12,-32,11,-9);
 c.lineTo(15,1);c.quadraticCurveTo(0,6,-14,1);c.fill();c.stroke();
 c.fillStyle='#ffe693';c.fillRect(-17,-12,34,2);c.fillRect(-13,-3,26,2);
 c.beginPath();c.arc(3,-7,5,0,tau);c.fillStyle='#00877d';c.fill();c.strokeStyle='#fff5ad';c.stroke();
 c.fillStyle='white';c.fillRect(2,-10,2,2);c.restore();
}
export function seal(c:C,x:number,y:number,r:number,t:number,opacity:number,jade:boolean){
 c.save();c.translate(x,y);c.scale(1,.32);c.rotate(t);c.globalAlpha*=opacity;
 c.strokeStyle=jade?'#67ffdb':'#ffd767';c.lineWidth=1.7;
 for(const rr of [r*.73,r*.92,r]){c.beginPath();c.arc(0,0,rr,0,tau);c.stroke()}
 c.strokeStyle='#fff2b3';c.fillStyle=jade?'#4adeba':'#ffd66e';
 for(let i=0;i<12;i++){
   c.rotate(tau/12);c.beginPath();c.arc(0,0,r*.84,.04,.39);c.stroke();
   c.beginPath();c.moveTo(r+5,0);c.lineTo(r-4,3);c.lineTo(r-12,0);c.lineTo(r-4,-3);c.closePath();c.fill();
 }
 c.restore();
}
export function burst(c:C,x:number,y:number,t:number,jade:boolean){
 if(t<=0||t>=1)return;
 c.save();c.translate(x,y);c.globalAlpha*=Math.min(1,t*8)*(1-t*t);
 const radius=12+92*(1-(1-t)**3);
 c.lineWidth=2*(1-t)+.5;
 for(let i=0;i<14;i++){
   const a=i*2.4,dx=Math.cos(a),dy=Math.sin(a),v=.55+.45*Math.sin(11*i)**2;
   c.strokeStyle=i%2?'#ffefa3':jade?'#62ffdf':'#ffb236';
   c.beginPath();c.moveTo(dx*radius*v,dy*radius*v+22*t*t);
   c.lineTo(dx*(radius+23*(1-t))*v,dy*(radius+23*(1-t))*v+22*t*t);c.stroke();
 }
 c.restore();
}
export function wake(c:C,t:number,jade:boolean){
 c.save();const grad=c.createLinearGradient(-104,0,16,0);
 grad.addColorStop(0,'rgba(26,180,151,0)');grad.addColorStop(.7,jade?'#35e2bd99':'#f7b92799');grad.addColorStop(1,'#fffad9');
 c.fillStyle=grad;
 for(const sign of [-1,1]){
  c.beginPath();c.moveTo(-104,8*sign+Math.sin(t*.2)*4);c.quadraticCurveTo(-40,sign*13,18,0);
  c.lineTo(-36,sign*2);c.fill();
 }
 c.restore();
}
