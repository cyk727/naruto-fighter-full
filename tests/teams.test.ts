import {describe,it,expect} from 'vitest'
import {DEFAULT_P1_TEAM_IDS,DEFAULT_P2_TEAM_IDS,getNinjaConfig} from '../src/content/registry'
import {cloneWorldState,computeWorldHash,createInitialWorld,stepWorld,InputBit} from '../src/core'
import {LockstepDriver} from '../src/net/lockstepDriver'
import {LocalSession} from '../src/net/localSession'

const red=DEFAULT_P1_TEAM_IDS.map(getNinjaConfig)
const blue=DEFAULT_P2_TEAM_IDS.map(getNinjaConfig)
const idle={p1:0,p2:0}
describe('Team rounds',()=>{
  it('replays a timeout and the whole handover identically on both clients',()=>{
    const drivers=[0,1].map(()=>new LockstepDriver([red,blue],0))
    for(const d of drivers){
      d.world.roundTimerFrames=4
      d.world.fighters[0].hp=5000
      d.world.fighters[1].hp=14000
      for(let frame=1;frame<=99;frame++){
        d.receiveBundle(frame,idle)
        expect(d.stepIfReady().stepped).toBe(true)
      }
      expect(d.world.roundNumber).toBe(2)
      expect(d.configs[0].id).toBe(red[1].id)
      expect(d.world.fighters[1].hp).toBe(17090)
    }
    const d=drivers[0]
    expect(d.rollbackAndResimulate(2,99)).toBe(true)
    expect(d.world).toEqual(drivers[1].world)
  })
  it('resolves a tie, clears summons and restores the initial lineups on rematch',()=>{
    const team=[blue[2],blue[0],blue[1]]
    const s=new LocalSession('local2p',[team,red])
    const w=s.getWorld()
    for(let i=0;i<180;i++)s.tick(0,0)
    w.fighters[0].chakra=4
    s.tick(InputBit.ULTIMATE,0)
    for(let i=0;i<75;i++)s.tick(0,0)
    expect(w.minions.length).toBe(3)
    w.fighters[0].hp=w.fighters[0].maxHp
    w.fighters[1].hp=w.fighters[1].maxHp
    w.hitstopFrames=0
    w.roundTimerFrames=1
    s.tick(0,0)
    expect(w.pendingRoundWinner).toBe(-1)
    expect(w.roundTransitionFrames).toBe(90)
    for(let i=0;i<90;i++)s.tick(InputBit.HOLD_ATTACK,0)
    expect(s.configs.map(c=>c.id)).toEqual([team[1].id,red[1].id])
    expect(w.projectiles).toHaveLength(0)
    expect(w.minions).toHaveLength(0)
    expect(w.fighters[0].currentMove).toBeNull()
    s.requestRematch()
    expect(s.configs.map(c=>c.id)).toEqual([team[0].id,red[0].id])
  })
  it('includes reserves and guard rewards in independent snapshots and checksums',()=>{
    const w=createInitialWorld(red,blue)
    const c=cloneWorldState(w)
    c.teams[1].rosterIds.reverse()
    expect(computeWorldHash(w)).not.toBe(computeWorldHash(c))
    c.teams[1].rosterIds.reverse()
    c.fighters[0].moveGrantedGuardChakra=true
    expect(computeWorldHash(w)).not.toBe(computeWorldHash(c))
  })
  it('preserves a single-round draw in 1v1',()=>{
    const w=createInitialWorld(red[0],blue[0])
    w.roundTimerFrames=1
    stepWorld(w,idle,[red[0],blue[0]])
    expect(w.winnerSlot).toBe(-1)
    expect(w.roundTransitionFrames).toBe(0)
  })
})
