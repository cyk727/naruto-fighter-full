import {describe,it,expect} from 'vitest'
import {NAIWA_FROG_CONFIG as frog} from '../src/content/fighters/naiwaFrog'
import {GOUJUN_BEAR_CONFIG as bear} from '../src/content/fighters/goujunBear'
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
  return {a,b,run,events}
}
describe('Naiwa',()=>{
  it('pulls and heals once on a tongue hit',()=>{
    const {a,b,run,events}=fight(200)
    run(30,B.SKILL2)
    expect(a.hp).toBe(a.maxHp-1480)
    expect(b.x-a.x).toBeLessThan(toFp(110))
    expect(events.filter(e=>e.type==='HEAL')).toHaveLength(1)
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
  it('guards while inflating and repels an attacker behind the frog',()=>{
    const {a,b,run,events}=fight(48)
    a.chakra=0
    run(11,B.SKILL1,B.ATTACK)
    expect(events.some(e=>e.type==='GUARD_SUCCESS')).toBe(true)
    expect(a.chakra).toBe(1)
    b.x=a.x-toFp(45)
    run(12)
    expect(b.vx).toBeLessThan(0)
    expect(b.hp).toBeLessThan(b.maxHp)
  })
  it('casts three waves with slow, spending four charges and healing once',()=>{
    const {a,b,run,events}=fight(75)
    a.chakra=4
    run(90,B.ULTIMATE)
    expect(a.chakra).toBe(0)
    expect(a.hp).toBe(a.maxHp-1250)
    expect(events.filter(e=>e.type==='LAUGH_WAVE')).toHaveLength(3)
    expect(events.filter(e=>e.type==='HIT')).toHaveLength(3)
    expect(b.slowFrames).toBeGreaterThan(0)
  })
})
