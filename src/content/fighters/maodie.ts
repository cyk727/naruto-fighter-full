import { pacedAttack, pacedSkill } from '../attackTempo';
import { FIXED_FPS } from '../../core/constants';
import type { HitboxDef,MoveSlot,NinjaConfig } from '../../core/types';

function hit(id:string,t:number,damage:number,extra:Partial<HitboxDef>={}):HitboxDef{
 return {id:'md_'+id,startFrame:t,endFrame:t+3,offsetX:50,offsetY:0,width:114,height:92,zHalfWidth:38,
 damage,hitstunFrames:24,hitstopFrames:3,knockbackX:2.0,launchY:0,hitsGrounded:false,chakraGain:0,...extra};
}
function normal(i:0|1|2|3){
 const id=(['A1','A2','A3','A4'] as const)[i];
 const next:MoveSlot[]=['SKILL1','SKILL2','ULTIMATE'];
 if(i<3)next.unshift((['A2','A3','A4'] as const)[i as 0|1|2]);
 return pacedAttack({id,name:['试探拍','亮爪','挑下巴','圆头飞扑'][i],visualStyle:'MINT_CLAW',totalFrames:i===3?25:18,
 cooldownFrames:0,chakraCost:0,motions:[{frame:3,vx:[4.2,4.0,4.0,5.2][i]}],
 cancelWindow:{startFrame:10,endFrame:17,nextMoves:next},
 hitboxes:[hit(id,i===3?7:5,[404,470,549,851][i],{launchY:i===3?13.2:i===2?9:0,
 knockbackX:i===3?6.4:1.6,hitstopFrames:i===3?6:3,hitsGrounded:true})]});
}
export const MAODIE_CONFIG:NinjaConfig={
 id:'maodie',name:'耄耋',title:'圆头恶霸',appearance:'MAODIE',
 portraitUrl:'/assets/MAODIE.png',portraitCrop:{x:.074,y:.274,size:.144},
 primaryColor:'#f7a638',accentColor:'#ffefd5',headbandColor:'#93471a',
 maxHp:22000,moveSpeedX:6.3,moveSpeedZ:4.3,hurtbox:{width:54,height:78,zHalfWidth:24},
 moves:{
  A1:normal(0),A2:normal(1),A3:normal(2),A4:normal(3),
  SKILL1:pacedSkill({id:'SKILL1',name:'一技能·哈气警告',visualStyle:'CLAW_FLURRY',totalFrames:28,
   cooldownFrames:Math.round(5.2*FIXED_FPS),chakraCost:0,
   superArmorWindow:{startFrame:2,endFrame:14},
   cancelWindow:{startFrame:16,endFrame:26,nextMoves:['A1','SKILL2','ULTIMATE']},
   motions:[{frame:2,vx:7.5},{frame:5,vx:4.5},{frame:13,vx:-1.8}],
   hitboxes:[hit('hiss',8,2277,{endFrame:12,width:198,offsetX:95,height:103,zHalfWidth:60,hitstunFrames:30,
    hitstopFrames:5,launchY:7.4,knockbackX:5.8,chakraGain:1,hitsGrounded:true,
    applySlowFrames:Math.round(2.0*FIXED_FPS)})]}),
  SKILL2:pacedSkill({id:'SKILL2',name:'二技能·这碗我的',visualStyle:'MINT_CLAW',totalFrames:64,
   cooldownFrames:Math.round(9.0*FIXED_FPS),chakraCost:0,motions:[],
   guardWindow:{startFrame:2,endFrame:16},
   superArmorWindow:{startFrame:16,endFrame:25},
   cancelWindow:{startFrame:24,endFrame:30,nextMoves:['SKILL1','A1','ULTIMATE']},
   mealCancelWindow:{startFrame:42,endFrame:48,nextMoves:['SKILL1','A1','ULTIMATE']},
   hitboxes:[hit('counter',19,2737,{endFrame:23,width:174,offsetX:78,height:104,zHalfWidth:52,
    launchY:7.5,hitstunFrames:34,knockbackX:3.0,hitstopFrames:6,hitsGrounded:true})]}),
  ULTIMATE:pacedAttack({id:'ULTIMATE',name:'奥义·三哈一重拍',visualStyle:'CLAW_FLURRY',totalFrames:64,
   cooldownFrames:0,chakraCost:4,
   motions:[{frame:4,vx:5.0},{frame:15,vx:4.5},{frame:25,vx:4.5},{frame:39,vx:8.0}],
   invulnWindow:{startFrame:0,endFrame:54},
   hitboxes:[9,19,29,45].map((t,i)=>hit('ult'+i,t,[920,1040,1180,2360][i],{
     endFrame:t+(i===3?5:4),offsetX:i===3?92:90,width:i===3?248:228,height:i===3?152:142,
     zHalfWidth:i===3?90:82,knockbackX:i===3?12.5:0,launchY:i===3?10.5:0,
     pullToOffsetX:i===3?undefined:76,forceKnockdown:i===3,hitsGrounded:true,
     hitstopFrames:i===3?8:4,hitstunFrames:i===3?38:34}))}, 2.1)
 }
};
