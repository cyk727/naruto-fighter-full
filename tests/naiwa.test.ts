import {describe,it,expect} from 'vitest'
import {NAIWA_FROG_CONFIG as frog} from '../src/content/fighters/naiwaFrog'
import {GOUJUN_BEAR_CONFIG as bear} from '../src/content/fighters/goujunBear'
import {GOUDIE_PUPPY_CONFIG as goudie} from '../src/content/fighters/goudiePuppy'
import {CK_SWORD_CONFIG as ck} from '../src/content/fighters/ckSword'
import {createInitialWorld,stepWorld,toFp,InputBit as B,type GameEvent} from '../src/core'

function fight(distance:number){
  const w=createInitialWorld(frog,bear)
  const [a,b]=w.fighters
  a.x=toFp(420);b.x=toFp(420+distance)
  a.hp-=2000
  const events:GameEvent[]=[]
  function run(n:number,p1=0,p2=0){
    for(let i=0;i<n;i++){
      stepWorld(w,{p1,p2},[frog,bear])
      events.push(...w.events)
    }
  }
  return {w,a,b,run,events}
}
describe('Naiwa',()=>{
  it('pulls and heals 720 once on a tongue hit, reaching far edge 273px',()=>{
    const {a,b,run,events}=fight(270)
    run(30,B.SKILL2)
    expect(a.hp).toBe(a.maxHp-1280)
    expect(b.x-a.x).toBeLessThan(toFp(140))
    expect(events.filter(e=>e.type==='HEAL')).toHaveLength(1)
    const hb=frog.moves.SKILL2.hitboxes[0]
    expect(hb.offsetX).toBe(145)
    expect(hb.width).toBe(256)
  })
  it('clamps healing to missing HP',()=>{
    const {a,run,events}=fight(145)
    a.hp=a.maxHp-17
    run(18,B.SKILL2)
    expect(a.hp).toBe(a.maxHp)
    expect(events.find(e=>e.type==='HEAL')).toMatchObject({amount:17})
  })
  it('cannot heal through a guard or on a miss',()=>{
    for(const distance of [130,480]){
      const {a,b,run}=fight(distance)
      run(32,B.SKILL2,distance===130?B.SKILL2:0)
      expect(a.hp).toBe(a.maxHp-2000)
      expect(b.hp).toBe(b.maxHp)
    }
  })
  it('pulls through armor without triggering a tail grab',()=>{
    const {b,run}=fight(130)
    b.berserkFrames=60
    run(9,B.SKILL2,B.ATTACK)
    expect(b.state).toBe('HITSTUN')
    expect(b.grabbedByTailFrames).toBe(0)
  })
  it('guards while inflating, reflects 50% damage (min 700, 16f stun) once, and repels behind',()=>{
    const {a,b,run,events}=fight(48)
    a.chakra=0
    run(11,B.SKILL1,B.ATTACK)
    expect(events.some(e=>e.type==='GUARD_SUCCESS')).toBe(true)
    expect(a.chakra).toBe(1)
    // 近战普攻伤害 <1400 时按最低 700 反弹并附带硬直击退
    expect(b.maxHp-b.hp).toBe(700)
    expect(b.state).toBe('HITSTUN')
    b.x=a.x-toFp(45)
    run(12)
    expect(b.vx).toBeLessThan(0)
    expect(b.hp).toBeLessThan(b.maxHp-700)
  })
  it('reflects projectiles, scrolls, minions, and CK sword array once per cast (clamped 700..1400), while grabs bypass',()=>{
    // 1. 飞行道具（ck 裂空剑气 1600 -> 反弹 800）+ 仅反弹一次
    {
      const w=createInitialWorld(frog,ck)
      const [a,b]=w.fighters
      a.x=toFp(420);b.x=toFp(620)
      stepWorld(w,{p1:0,p2:B.SKILL2},[frog,ck])
      for(let i=0;i<12;i++)stepWorld(w,{p1:i===8?B.SKILL1:0,p2:0},[frog,ck])
      for(let i=0;i<10;i++)stepWorld(w,{p1:0,p2:0},[frog,ck])
      expect(b.maxHp-b.hp).toBe(800)
      expect(b.state).toBe('HITSTUN')
      expect(b.hitstunFrames).toBeGreaterThan(0)
    }
    // 2. 高伤招式（ck 太虚巨剑 6000 -> 反弹上限 1400）
    {
      const w=createInitialWorld(frog,ck)
      const [a,b]=w.fighters
      a.x=toFp(420);b.x=toFp(535);b.chakra=4
      stepWorld(w,{p1:0,p2:B.ULTIMATE},[frog,ck])
      for(let i=0;i<42;i++)stepWorld(w,{p1:0,p2:0},[frog,ck])
      stepWorld(w,{p1:B.SKILL1,p2:0},[frog,ck])
      for(let i=0;i<20;i++)stepWorld(w,{p1:0,p2:0},[frog,ck])
      expect(b.maxHp-b.hp).toBe(1400)
    }
    // 3. 秘卷（雷电击 880 -> 下限 700）
    {
      const w=createInitialWorld(frog,bear,['SUPER_ARMOR','LIGHTNING_STRIKE'])
      const [a,b]=w.fighters
      a.x=toFp(420);b.x=toFp(560)
      stepWorld(w,{p1:0,p2:B.SCROLL},[frog,bear])
      for(let i=0;i<6;i++)stepWorld(w,{p1:0,p2:0},[frog,bear])
      stepWorld(w,{p1:B.SKILL1,p2:0},[frog,bear])
      for(let i=0;i<6;i++)stepWorld(w,{p1:0,p2:0},[frog,bear])
      expect(b.maxHp-b.hp).toBe(700)
      expect(b.state).toBe('HITSTUN')
    }
    // 4. 助战小狗（420 -> 下限 700）
    {
      const w=createInitialWorld(frog,bear)
      const [a,b]=w.fighters
      a.x=toFp(420);b.x=toFp(660)
      w.minions.push({
        id:99,ownerSlot:1,kind:'DOG_ARMY_ALLY',x:a.x+toFp(18),z:a.z,y:0,vx:0,vz:0,vy:0,facing:-1,
        hp:500,maxHp:500,remainingFrames:120,maxLifetimeFrames:120,moveSpeedX:toFp(5),moveSpeedZ:toFp(3),
        damage:420,flankOffsetZ:0,aiState:'POUNCE',stateFrame:0,hasHitCurrentPounce:false,hurtCooldownFrames:0,
      })
      stepWorld(w,{p1:B.SKILL1,p2:0},[frog,bear])
      for(let i=0;i<5;i++)stepWorld(w,{p1:0,p2:0},[frog,bear])
      expect(b.maxHp-b.hp).toBe(700)
      expect(b.state).toBe('HITSTUN')
    }
    // 5. ck 四剑剑阵（420 -> 下限 700，且同次施放后续剑阵命中不再二次反弹）
    {
      const w=createInitialWorld(frog,ck)
      const [a,b]=w.fighters
      a.x=toFp(420);b.x=toFp(680)
      b.ck!.arrayFrames=100;b.ck!.arrayX=a.x;b.ck!.arrayZ=a.z;b.ck!.arrayTickFrames=4
      stepWorld(w,{p1:B.SKILL1,p2:0},[frog,ck])
      for(let i=0;i<6;i++)stepWorld(w,{p1:0,p2:0},[frog,ck])
      expect(b.maxHp-b.hp).toBe(700)
      expect(b.state).toBe('HITSTUN')
      // 强制在同一格挡窗内再来一剑：不会二次反弹
      b.ck!.arrayTickFrames=1
      stepWorld(w,{p1:0,p2:0},[frog,ck])
      expect(b.maxHp-b.hp).toBe(700)
    }
    // 6. 抓取（狗爹尾巴缠绕）仍不可格挡且不反弹
    {
      const w=createInitialWorld(frog,goudie)
      const [a,b]=w.fighters
      a.x=toFp(420);b.x=toFp(490)
      stepWorld(w,{p1:B.SKILL1,p2:B.SKILL2},[frog,goudie])
      for(let i=0;i<14;i++)stepWorld(w,{p1:0,p2:0},[frog,goudie])
      expect(b.hp).toBe(b.maxHp)
      expect(a.hp).toBeLessThan(a.maxHp)
    }
  })
  it('casts three waves with slow, spending four charges and healing 640 per wave (1920 total)',()=>{
    const {a,b,run,events}=fight(75)
    a.chakra=4
    run(195,B.ULTIMATE)
    expect(a.chakra).toBe(0)
    expect(a.hp).toBe(a.maxHp-80)
    expect(events.filter(e=>e.type==='LAUGH_WAVE')).toHaveLength(3)
    expect(events.filter(e=>e.type==='HIT')).toHaveLength(3)
    expect(events.filter(e=>e.type==='HEAL')).toHaveLength(3)
    expect(b.slowFrames).toBeGreaterThan(0)
  })
})
