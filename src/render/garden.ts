import { isMobileDevice } from './actors';

const garden = typeof Image !== 'undefined' ? new Image() : null;
if (garden) garden.src='/assets/moon.png';
const maple = typeof Path2D !== 'undefined' ? new Path2D('M0 1L-9 -1L-6 -3L-8 -8L-2 -5L0 -13L3 -5L9 -8L7 -2L10 0L1 2L0 6Z') : null;
const still = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
export function paintGarden(c:CanvasRenderingContext2D, camera:number, frame:number){
  c.save();
  c.fillStyle='#112b41';
  c.fillRect(-16,-16,992,572);
  if(garden?.naturalWidth){
    const x=-48-(camera-220)*.14;
    // Match the terrace edge to z=0 and leave overscan for camera shake.
    const split=Math.round(garden.naturalHeight*.55);
    c.drawImage(garden,0,0,garden.naturalWidth,split,x,-14,1056,264);
    c.drawImage(garden,0,split,garden.naturalWidth,garden.naturalHeight-split,x,250,1056,306);
  }
  const t=still.matches?0:frame/60;
  const leafCount = isMobileDevice ? 10 : 24;
  if(maple)for(let i=0;i<leafCount;i++){
    const phase=i*2.4+t*(.65+i%3*.14);
    const depth=.45+i%5*.16;
    const y=(i*127+t*depth*32)%565-24;
    const x=((i*223+1100+t*depth*48+Math.sin(phase)*32-camera*depth)%1080)-60;
    c.save();c.translate(x,y);c.rotate(phase);
    c.scale(.62*depth,.6*depth*Math.cos(phase*.73));
    c.fillStyle=i%2?'#e24a29cf':'#ff9f52cf';c.fill(maple);c.restore();
  }
  c.restore();
}
