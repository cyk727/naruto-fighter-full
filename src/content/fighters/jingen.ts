import { pacedAttack, pacedSkill } from '../attackTempo';
import { FIXED_FPS } from '../../core/constants';
import type { HitboxDef, MoveDef, MoveSlot, NinjaConfig } from '../../core/types';

function cut(id:string, frame:number, damage:number, extra:Partial<HitboxDef>={}):HitboxDef {
  return {
    id:'jg_'+id, startFrame:frame, endFrame:frame+2, offsetX:60, offsetY:0,
    width:126, height:102, zHalfWidth:36, damage, hitstunFrames:21,
    hitstopFrames:3, knockbackX:1.6, launchY:0, hitsGrounded:false, chakraGain:0, ...extra
  };
}

function basic(id:MoveSlot, name:string, next:MoveSlot|null, damage:number):MoveDef {
  return pacedAttack({
    id,name,visualStyle:'MOON_SCYTHE',totalFrames:next?19:24,cooldownFrames:0,chakraCost:0,
    motions:[{frame:3,vx:id==='A2'?4.3:id==='A3'?2.8:3.6}],
    cancelWindow:{startFrame:11,endFrame:17,nextMoves:[...(next?[next]:[]),'SKILL1','SKILL2','ULTIMATE']},
    hitboxes:[cut(id,5,damage,next?(id==='A3'?{pullToOffsetX:46,knockbackX:0,width:140,zHalfWidth:40,hitsGrounded:true}:{hitsGrounded:true}):{launchY:12.6,knockbackX:4.4,hitstopFrames:6,height:116,hitsGrounded:true}),
      // pacedAttack maps frame 8 to 11, six ticks after contact.
      cut(id+'_mirror',8,damage/5,{echoOnly:true,knockbackX:0,hitstunFrames:7,hitstopFrames:2,hitsGrounded:true})]
  });
}

function slash(i:0|1|2):MoveDef {
  const slots=['SKILL1','SKILL1_B','SKILL1_C'] as const;
  const damage=[1100,1260,1620][i];
  const last=i===2;
  const grounded=i>=1;
  return pacedSkill({
    id:slots[i],name:['一技能·三段斩','二段·回月斩','三段·破空斩'][i],
    visualStyle:'MOON_SCYTHE',totalFrames:last?27:20,
    cooldownFrames:7*FIXED_FPS,chakraCost:0,
    superArmorWindow:{startFrame:2,endFrame:last?10:i===1?8:7},
    motions:[{frame:2,vx:[12.5,11,10][i]}],
    cancelWindow:last?{startFrame:13,endFrame:19,nextMoves:['ULTIMATE']}:{startFrame:12,endFrame:19,nextMoves:['SKILL1','SKILL2','A1','ULTIMATE']},
    hitboxes:[
      cut('slash'+i,6,damage,{offsetX:66,knockbackX:last?4:2,launchY:last?10:0,hitsGrounded:grounded,
        width:last?178:i===1?150:146,zHalfWidth:last?52:i===1?46:44,...(i===1?{pullToOffsetX:52,knockbackX:0}:{}),hitstopFrames:last?6:i===1?5:4}),
      cut('echo'+i,10,damage/2,{echoOnly:true,offsetX:72,width:last?188:i===1?168:162,zHalfWidth:last?54:i===1?50:48,knockbackX:last?6:1,
        launchY:last?10:0,hitsGrounded:grounded,hitstopFrames:2})
    ]
  });
}

export const JINGEN_CONFIG:NinjaConfig={
  id:'jingen', name:'金根', title:'少年', appearance:'JINGEN',
  portraitUrl:'/assets/fighters/jingen-scythe.png', portraitCrop:{x:.207,y:0,size:.47},
  primaryColor:'#284981',accentColor:'#80eaff',headbandColor:'#e4f4ff',
  maxHp:20200, moveSpeedX:6.45,moveSpeedZ:4.45,hurtbox:{width:48,height:82,zHalfWidth:24},
  moves:{
    A1:basic('A1','平A·探锋','A2',350), A2:basic('A2','平A·回刃','A3',440),
    A3:basic('A3','平A·勾月','A4',520), A4:basic('A4','平A·挑月',null,780),
    SKILL1:slash(0), SKILL1_B:slash(1), SKILL1_C:slash(2),
    SKILL2:pacedSkill({
      id:'SKILL2',name:'二技能·镜影分身',visualStyle:'MIRROR_STEP',totalFrames:18,
      cooldownFrames:8*FIXED_FPS,chakraCost:0,
      motions:[],hitboxes:[],cancelWindow:{startFrame:9,endFrame:17,nextMoves:['SKILL1','A1','ULTIMATE']}
    }),
    ULTIMATE:pacedAttack({
      id:'ULTIMATE',name:'奥义·断月连斩',visualStyle:'MOON_REAPER',totalFrames:57,
      cooldownFrames:0,chakraCost:4,motions:[{frame:5,vx:5}],
      invulnWindow:{startFrame:0,endFrame:46},
      hitboxes:[9,16,22,28,34,41].map((t,i)=>cut('moon'+i,t,[640,700,760,820,900,1280][i],{
        offsetX:78,width:216,height:176,zHalfWidth:68,hitstopFrames:i===5?8:3,
        launchY:i===0?9:i===5?0:5,pullToOffsetX:i===5?undefined:68,
        hitsGrounded:true,forceKnockdown:i===5,knockbackX:i===5?11:0.5,
        executeBelowPct:i===0?20:undefined,breaksArmor:true
      }))
    }, 3.4)
  }
};
