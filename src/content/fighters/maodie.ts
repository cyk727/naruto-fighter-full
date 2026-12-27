import { pacedAttack, pacedSkill } from '../attackTempo';
import { FIXED_FPS } from '../../core/constants';
import type { HitboxDef,MoveSlot,NinjaConfig } from '../../core/types';

function hit(id:string,t:number,damage:number,extra:Partial<HitboxDef>={}):HitboxDef{
 return {id:'md_'+id,startFrame:t,endFrame:t+3,offsetX:48,offsetY:0,width:94,height:90,zHalfWidth:31,
 damage,hitstunFrames:20,hitstopFrames:3,knockbackX:1.8,launchY:0,hitsGrounded:false,chakraGain:0,...extra};
}
function normal(i:0|1|2|3){
 const id=(['A1','A2','A3','A4'] as const)[i];
 const next:MoveSlot[]=['SKILL1','SKILL2','ULTIMATE'];
 if(i<3)next.unshift((['A2','A3','A4'] as const)[i as 0|1|2]);
 return pacedAttack({id,name:['试探拍','亮爪','挑下巴','圆头飞扑'][i],visualStyle:'MINT_CLAW',totalFrames:i===3?25:18,
 cooldownFrames:0,chakraCost:0,motions:[{frame:3,vx:i===3?3:4}],
 cancelWindow:{startFrame:10,endFrame:17,nextMoves:next},
 hitboxes:[hit(id,i===3?7:5,[320,380,440,680][i],{launchY:i===3?8:i===2?9:0,
 knockbackX:i===3?8:1.5,hitstopFrames:i===3?6:3,hitsGrounded:i===3})]});
}
export const MAODIE_CONFIG:NinjaConfig={
 id:'maodie',name:'耄耋',title:'圆头恶霸',appearance:'MAODIE',
 portraitUrl:'/assets/MAODIE.png',portraitCrop:{x:.074,y:.274,size:.144},
 primaryColor:'#f7a638',accentColor:'#ffefd5',headbandColor:'#93471a',
 maxHp:20400,moveSpeedX:5.9,moveSpeedZ:4,hurtbox:{width:54,height:78,zHalfWidth:24},
 moves:{
  A1:normal(0),A2:normal(1),A3:normal(2),A4:normal(3),
  SKILL1:pacedSkill({id:'SKILL1',name:'一技能·哈气警告',visualStyle:'CLAW_FLURRY',totalFrames:28,
   cooldownFrames:7*FIXED_FPS,chakraCost:0,motions:[{frame:10,vx:-4}],
   hitboxes:[hit('hiss',8,1680,{width:146,offsetX:72,zHalfWidth:46,hitstunFrames:25,
    hitstopFrames:5,launchY:6,knockbackX:11,chakraGain:1,hitsGrounded:true})]}),
  SKILL2:pacedSkill({id:'SKILL2',name:'二技能·这碗我的',visualStyle:'MINT_CLAW',totalFrames:32,
   cooldownFrames:9*FIXED_FPS,chakraCost:0,motions:[],guardWindow:{startFrame:3,endFrame:16},
   cancelWindow:{startFrame:25,endFrame:30,nextMoves:['SKILL1','A1','ULTIMATE']},
   hitboxes:[hit('counter',19,1940,{width:136,offsetX:66,launchY:6,hitstunFrames:29,knockbackX:2,hitstopFrames:6})]}),
  ULTIMATE:pacedAttack({id:'ULTIMATE',name:'奥义·三哈一重拍',visualStyle:'CLAW_FLURRY',totalFrames:64,
   cooldownFrames:0,chakraCost:4,motions:[{frame:39,vx:5}],invulnWindow:{startFrame:1,endFrame:49},
   hitboxes:[9,19,29,45].map((t,i)=>hit('ult'+i,t,[1080,1220,1450,3200][i],{
     offsetX:73,width:168,height:130,zHalfWidth:54,knockbackX:i===3?12:0,
     launchY:i===3?9:0,forceKnockdown:i===3,hitsGrounded:true,hitstopFrames:i===3?8:4,hitstunFrames:32}))})
 }
};
