// Monotone cubic interpolation: keep momentum between drawings without
// overshooting a planted foot, blade reversal or jump apex.
type Track = readonly (readonly number[])[];
export function curve(keys:Track,t:number,col:number) {
  let i=0;
  while(i+1<keys.length && keys[i+1][0]<=t)i++;
  if(i===keys.length-1 || t<=keys[i][0])return keys[i][col];
  const a=keys[i], b=keys[i+1], dt=b[0]-a[0], u=(t-a[0])/dt;
  const slope=(k:number)=>(keys[k+1][col]-keys[k][col])/(keys[k+1][0]-keys[k][0]);
  const tangent=(k:number)=>{
    if(k===0 || k===keys.length-1)return 0;
    const l=slope(k-1),r=slope(k);
    return l*r<=0?0:2*l*r/(l+r);
  };
  return a[col]+(b[col]-a[col])*u*u*(3-2*u)
    +dt*u*(1-u)*((1-u)*tangent(i)-u*tangent(i+1));
}

// Relative to blade contact. The echo uses its own hitbox clock.
// Columns: time, shaft rotation, extension, hip height, torso lean.
const cuts=[
  [[-6,-.86,0,0,0],[-3.5,-1.35,.14,-4,-.13],[-2,-1.1,.42,-3,-.06],
   [0,-.26,.94,1,.2],[2,.34,1,0,.29],[4,.12,.69,-3,.18],[6,-.86,0,0,0]],
  [[-6,-.86,0,0,0],[-3,.43,.29,-5,-.15],[-1,.15,.73,-3,.06],
   [0,-.25,1,0,.21],[2,-1.09,.94,3,.15],[4,-1.24,.49,1,.03],[6,-.86,0,0,0]],
  [[-6,-.86,0,0,0],[-3,.57,.26,-8,-.14],[-1,.33,.75,-5,.12],
   [0,-.12,1,0,.2],[2,-1.05,1,6,.04],[4,-1.52,.82,8,-.16],
   [7,-1.2,.56,2,-.09],[10,-.63,.23,-5,.13],[15,-.86,0,0,0]]
];
export function scythePose(stage:number,age:number) {
  const keys=cuts[stage];
  return {angle:curve(keys,age,1),extend:curve(keys,age,2),lift:curve(keys,age,3),lean:curve(keys,age,4)};
}

// Arrive on a bent knee, counterbalance with the blade, then push upright.
const step=[[0,1,-3,.04],[2,.84,-9,.29],[4,.53,-6,.22],[7,.15,1,-.04],
  [9,0,0,0],[13,0,-1,.025],[19,0,0,0]];
export function mirrorPose(t:number,swap:boolean){
  return {brace:curve(step,t,1),lift:curve(step,t,2),lean:curve(step,t,3)*(swap?-.72:1)};
}

const receive=[[0,6,8,0,7,1],[2,6,6,1,5,1],[5,24,1,0,1,.96],
  [8,5,-3,0,-4,.92],[11,5,-2,0,-3,.95],[14,4,-1,0,-1,.985],[18,4,0,0,0,1]];
export function catchPose(t:number){
  let i=0;
  while(i+1<receive.length && t>=receive[i+1][0])i++;
  return {pose:receive[i][1],x:curve(receive,t,2),lift:curve(receive,t,3),
    tilt:curve(receive,t,4),height:curve(receive,t,5)};
}
