import {describe,expect,it} from 'vitest'
import {GOUJUN_BEAR_CONFIG as bear} from '../src/content/fighters/goujunBear'
import {GOUDIE_PUPPY_CONFIG as dog} from '../src/content/fighters/goudiePuppy'
import {cloneWorldState,computeWorldHash,createInitialWorld,InputBit as B,isFighterInvulnerable,
  resolveCombatCollisions,stepWorld,toFp,type NinjaConfig} from '../src/core'

function duel(gap=900){
  const cfg:[NinjaConfig,NinjaConfig]=[bear,dog]
  const w=createInitialWorld(...cfg)
  const [a,b]=w.fighters
  a.x=toFp(150); b.x=toFp(150+gap)
  const run=(n:number,p1=0,p2=0)=>{
    for(let i=0;i<n;i++)stepWorld(w,{p1,p2},cfg)
  }
  return {cfg,w,a,b,run}
}
describe('Goujun',()=>{
  it('cycles through all five normals while held',()=>{
    const {a,run}=duel()
    const seq=[]
    for(let i=0;i<220 && seq.length<6;i++){
      run(1,B.HOLD_ATTACK)
      if(a.currentMove && !a.stateFrame)seq.push(a.currentMove)
    }
    expect(seq).toEqual(['A1','A2','A3','A4','A5','A1'])
  })
  it('can steer, stop and re-press attack to erupt',()=>{
    const {a,run}=duel()
    for(let i=0;i<115 && a.currentMove!=='A4';i++)run(1,B.HOLD_ATTACK)
    const start=a.z
    run(17,B.DOWN)
    expect(a.z).toBeGreaterThan(start)
    expect(isFighterInvulnerable(a,bear)).toBe(true)
    const z=a.z
    run(5)
    expect(a.z).toBe(z)
    run(1,B.ATTACK)
    expect(a.currentMove).toBe('A5')
  })
  it('pulls a distant opponent twice before launching',()=>{
    const {a,b,run}=duel(182)
    run(1,B.SKILL1)
    run(21)
    expect(b.x-a.x).toBeLessThan(toFp(80))
    run(14)
    expect(b.y).toBeGreaterThan(0)
    expect(a.moveHitIds.length).toBe(3)
  })
  it('awards only one chakra per successful guard and allows grabs through',()=>{
    const {a,b,w,cfg,run}=duel(46)
    a.chakra=0
    run(4,B.SKILL2)
    for(const slot of ['A1','A1','SKILL2'] as const){
      b.state='ATTACK';b.currentMove=slot;b.moveHitIds=[]
      b.stateFrame=dog.moves[slot].hitboxes[0].startFrame
      resolveCombatCollisions(w,cfg)
      if(slot==='A1')expect(a.hp).toBe(a.maxHp)
    }
    expect(a.chakra).toBe(1)
    expect(a.hp).toBeLessThan(a.maxHp)
  })
  it('spawns eight runners and three allies, with deterministic pursuit and expiry',()=>{
    const {a,b,w,cfg,run}=duel()
    a.chakra=4
    run(1,B.ULTIMATE);run(70)
    expect(a.chakra).toBe(0)
    expect(w.projectiles).toHaveLength(8)
    expect(w.minions).toHaveLength(3)
    const copy=cloneWorldState(w)
    expect(copy.minions[0]).not.toBe(w.minions[0])
    w.projectiles=[];copy.projectiles=[]
    for(let i=0;i<280;i++){
      run(1)
      stepWorld(copy,{p1:0,p2:0},cfg)
      expect(computeWorldHash(w)).toBe(computeWorldHash(copy))
    }
    expect(b.hp).toBeLessThan(b.maxHp)
    // Hitstop freezes ally lifetime and the round timer together.
    const left=Math.max(...w.minions.map(m=>m.remainingFrames))
    const until=w.roundTimerFrames-left
    for(let i=0;i<500 && w.roundTimerFrames>until+1;i++)run(1)
    expect(w.minions).toHaveLength(1)
    run(1)
    expect(w.minions).toHaveLength(0)
  })
  it('keeps charge impacts aligned with the runner after the caster turns',()=>{
    const {a,b,w,cfg,run}=duel()
    a.chakra=4
    run(1,B.ULTIMATE);run(60)
    expect(w.projectiles.map(p=>p.hitstopFrames)).toEqual([3,3,3,3,4,4,4,6])
    const last=w.projectiles.at(-1)!
    w.projectiles=[last]
    a.facing=-1
    last.x=b.x;last.z=b.z
    w.events=[]
    resolveCombatCollisions(w,cfg)
    expect(w.events.find(e=>e.type==='HIT')).toMatchObject({chargeFacing:1,damage:1140})
    expect(w.hitstopFrames).toBe(6)
    expect(b.hp).toBe(b.maxHp-1140)
  })
  it('can defeat an ally while its owner is invulnerable',()=>{
    const {a,b,w,cfg,run}=duel()
    a.chakra=4;run(1,B.ULTIMATE);run(70)
    const ally=w.minions[0]
    ally.hp=1;ally.x=b.x-toFp(40);ally.z=b.z
    b.state='ATTACK';b.currentMove='A1';b.stateFrame=dog.moves.A1.hitboxes[0].startFrame
    resolveCombatCollisions(w,cfg)
    expect(ally.hp).toBe(0)
    run(1)
    expect(w.minions.length).toBe(2)
  })
})
