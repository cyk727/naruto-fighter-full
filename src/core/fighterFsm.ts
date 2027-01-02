import { outbound } from './basketball';
import { extraRecovery, WALK_PERCENT } from './spacing';
import {
  ARENA_MAX_X,
  ARENA_MAX_Z,
  ARENA_MIN_X,
  ARENA_MIN_Z,
  BERSERK_SPEED_PCT,
  CHEAT_INVULN_FRAMES,
  CHEAT_SPEED_FRAMES,
  FIXED_FPS,
  MAX_CHAKRA,
  PROTECTION_DECAY_DELAY_FRAMES,
  PROTECTION_DECAY_PER_FRAME,
  PROTECTION_HIT_DECAY_INTERVAL_FRAMES,
  SLOW_SPEED_PCT,
  SPEED_BOOST_PCT,
  SUB_CHAKRA_COST,
  SUB_COOLDOWN_FRAMES,
  ULTIMATE_COOLDOWN_FRAMES,
  SUB_INVULN_FRAMES,
  SUB_LOG_LIFETIME_FRAMES,
  SUB_STATE_FRAMES,
  SUB_TELEPORT_OFFSET_PX,
  WAKEUP_FRAMES,
  WAKEUP_INVULN_FRAMES,
  toFp,
} from './constants';
import { beginMirrorAction, tickMirror, finishSlashes, isSlash, FOLLOW_UP } from './jingen';
import { activateSwordForm, cancelSwordForm, castSwordArrayUltimate } from './ckSword';
import { resolvePrinceSkillSlot, tickPrinceState, tryFirePrinceSword } from './goudiePrince';
import { beginLink, readyLink, stepLink } from './skillChains';
import { reachableDagger } from './dagger';
import { applyScrollHit, type PendingScrollHit, type ScrollHitOptions } from './combat';
import { getScrollDef, SCROLL_WINDUP_FRAMES } from './scrolls';
import { getDepthAxis, getHorizontalAxis, isJustPressed } from './input';
import { clampInt } from './physics';
import type {
  FighterEntity,
  MoveSlot,
  NinjaConfig,
  WorldState,
} from './types';
import { InputBit } from './types';

// Only slow automatic repeats. Tap edges and skill cancels retain their original timing.
const AUTO_LINK_DELAY = 3;
const AUTO_RESTART_DELAY = 4;

function isNormalMoveSlot(slot: MoveSlot): boolean {
  return (
    slot === 'A1' ||
    slot === 'A2' ||
    slot === 'A3' ||
    slot === 'A4' ||
    slot === 'A5' ||
    slot === 'A_EMPOWERED'
  );
}

function canUseMove(fighter: FighterEntity, config: NinjaConfig, slot: MoveSlot): boolean {
  const move = config.moves[slot];
  if (!move) return false;
  if (fighter.chakra < move.chakraCost) return false;
  if (slot === 'ULTIMATE' && fighter.ultimateCooldownFrames > 0) return false;
  if (slot === 'SKILL1' && !(fighter.ck && fighter.ck.swordFormFrames > 0) && fighter.skill1CooldownFrames > 0) return false;
  if (slot === 'SKILL2' && !fighter.jingen?.life && fighter.skill2CooldownFrames > 0) return false;
  if (slot === 'SKILL2_B' && fighter.skill2Stage2Frames <= 0) return false;
  if (config.disableNormalWithoutWeapon && fighter.weaponDropped) {
    if (isNormalMoveSlot(slot) || slot === 'SKILL1') {
      return false;
    }
  }
  return true;
}

function nextWorldRandomInt(world: WorldState, maxExclusive: number): number {
  let x = world.rngState | 0;
  if (x === 0) x = 0x5f5bdded;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  world.rngState = x >>> 0;
  return (x >>> 0) % maxExclusive;
}

function walkSpeed(f: FighterEntity, cfg: NinjaConfig, bits: number) {
  const dx=getHorizontalAxis(bits), dz=getDepthAxis(bits);
  let pct=100;
  if(f.berserkFrames>0)pct=Math.trunc(pct*BERSERK_SPEED_PCT/100);
  if(f.speedBoostFrames>0)pct=Math.trunc(pct*SPEED_BOOST_PCT/100);
  if(f.slowFrames>0)pct=Math.trunc(pct*SLOW_SPEED_PCT/100);
  const factor=pct*(dx && dz ? 71 : 100);
  return {
    x:Math.trunc(dx*toFp(cfg.moveSpeedX)*factor/10000),
    z:Math.trunc(dz*toFp(cfg.moveSpeedZ)*factor/10000)
  };
}

function walk(f:FighterEntity,cfg:NinjaConfig,bits:number){
  const v=walkSpeed(f,cfg,bits);
  f.state=v.x||v.z?'MOVE':'IDLE';
  if(v.x)f.facing=v.x<0?-1:1;
  // Increase free movement only, never the attacker’s authored lunge or pursuit.
  f.vx=Math.trunc(v.x*WALK_PERCENT/100);
  f.vz=Math.trunc(v.z*WALK_PERCENT/100);
}

// Only add footwork where it cannot replace a move's authored impulse.
function attackFootwork(f:FighterEntity,cfg:NinjaConfig,bits:number){
  if(f.state!=='ATTACK'||!f.currentMove||f.y!==0||f.vy!==0)return;
  const m=cfg.moves[f.currentMove];
  if(!m||m.id==='ULTIMATE')return;
  const t=f.stateFrame;
  if(m.steerable && t <= m.steerable.endFrame)return;
  // Preserve the full dagger thrust even if the thumb is still steering away.
  if(cfg.id==='shiqi_young' && m.id==='A_EMPOWERED' && t<=m.hitboxes[0].endFrame)return;
  const light=isNormalMoveSlot(m.id);
  const v=walkSpeed(f,cfg,bits);
  const first=Math.min(m.motions[0]?.frame??Infinity,m.hitboxes[0]?.startFrame??Infinity,
    m.projectiles?.[0]?.frame??Infinity);
  const last=Math.max(m.hitboxes.at(-1)?.endFrame??0,m.motions.at(-1)?.frame??0,
    m.projectiles?.at(-1)?.frame??0);
  const extra = extraRecovery(m,f);
  const baseExit = m.footworkEndFrame ?? m.totalFrames;
  const exit = baseExit + extra;
  if(extra && t>last && t>=baseExit-6 && t<exit-6){
    f.vx=0;
    f.vz=0;
    return;
  }
  if(t>last && t>=exit-6){
    // Return control on the first recovery tick. Releasing the stick stops sliding.
    const pct=100-Math.max(0,exit-t)*10;
    f.vx=Math.trunc(v.x*pct/100);
    f.vz=Math.trunc(v.z*pct/100);
  }else if(!light && !m.steerable && t<first && t<=3){
    // Carry the current direction into the plant, before any authored motion.
    const pct=[48,30,14,0][t];
    f.vx=Math.trunc(v.x*pct/100);
    f.vz=Math.trunc(v.z*pct/100);
  }else if(light){
    // Keep the thumb in control between authored lunges without adding speed to them.
    if(t<first && Number.isFinite(first))f.vx=Math.trunc(v.x*52/100);
    else if(t>first && !m.motions.some(pulse=>pulse.frame===t) && v.x){
      const stride=Math.trunc(v.x*38/100);
      if(Math.abs(f.vx)<Math.abs(stride)||f.vx*v.x<0)f.vx=stride;
    }
    f.vz=Math.trunc(v.z*(t<first ? 62 : 44)/100);
  }
}

function queueMove(f:FighterEntity,slot:MoveSlot,bits:number){
  if(f.bufferedMove && !isNormalMoveSlot(f.bufferedMove) && isNormalMoveSlot(slot))return;
  f.bufferedMove=slot;
  f.bufferedFacing=getHorizontalAxis(bits)||f.stopFacing;
}

function startMove(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  config: NinjaConfig,
  slot: MoveSlot,
  bits = 0
): void {
  const j=fighter.jingen;
  let swapSlide=false;
  // Resolve the shortcut at execution, including a press buffered during swap.
  if(j && slot==='A1' && j.swapFrames>0){
    slot='A3';
    j.swapFrames=0;
    swapSlide=true;
  }
  if(j)j.hooked=slot==='A4' && fighter.currentMove==='A3' && j.bodyHit;
  if(j && slot==='SKILL1' && j.window>0)slot=j.stage===1?'SKILL1_B':'SKILL1_C';
  // Arm the timer before CK's instant sword-array branch returns.
  if (slot === 'ULTIMATE') fighter.ultimateCooldownFrames = ULTIMATE_COOLDOWN_FRAMES;
  // ck设计稿双形态自动分流：
  // - 御剑态下再次点按 1 技能：随时手动取消御剑态（收剑归鞘，零后摇且不重置冷却）
  // - 御剑态下 2 技能自动转为「御剑冲霄」(SKILL2_B)，奥义自动无后摇瞬发「四剑诛仙阵」
  if (fighter.ck && fighter.ck.swordFormFrames > 0) {
    if (slot === 'SKILL1') {
      cancelSwordForm(world, fighter);
      return;
    }
    if (slot === 'ULTIMATE') {
      const ultDef = config.moves.ULTIMATE;
      castSwordArrayUltimate(world, fighter, opponent, ultDef.chakraCost);
      return;
    }
    if (slot === 'SKILL2' && config.moves.SKILL2_B) {
      slot = 'SKILL2_B';
    }
  }
  if (fighter.prince) {
    slot = resolvePrinceSkillSlot(world, fighter, slot);
    if (slot === 'A1' || slot === 'A2' || slot === 'A3' || slot === 'A4' || slot === 'A5') {
      tryFirePrinceSword(world, fighter);
    }
  }
  const move = config.moves[slot];
  if (!move) return;

  if(j?.stage===3 && fighter.currentMove==='SKILL1_C')finishSlashes(fighter,config);
  const swapping = slot==='SKILL2' && !!j?.life;
  beginLink(world,fighter,opponent,isSlash(slot)?'SKILL1':slot);
  if (fighter.ck && slot === 'SKILL1') {
    activateSwordForm(world, fighter);
  }
  if (fighter.goudieAdult && slot === 'ULTIMATE') {
    const dx = clampInt(opponent.x - fighter.x, -toFp(320), toFp(320));
    fighter.goudieAdult.ultCenterX = clampInt(fighter.x + dx, ARENA_MIN_X, ARENA_MAX_X);
    fighter.goudieAdult.ultCenterZ = clampInt(opponent.z, ARENA_MIN_Z, ARENA_MAX_Z);
    if (opponent.x !== fighter.x) {
      fighter.facing = opponent.x > fighter.x ? 1 : -1;
    }
  }
  fighter.state = 'ATTACK';
  fighter.stateFrame = 0;
  fighter.currentMove = slot;
  if(j) beginMirrorAction(fighter,opponent,slot,bits);
  fighter.moveHitIds = [];
  fighter.moveCastId = world.nextEntityId++;
  fighter.moveGrantedChakra = false;
  fighter.moveGrantedGuardChakra = false;
  fighter.bufferedMove = null;
  fighter.bufferedFacing = 0;
  fighter.vx = 0;
  fighter.vz = 0;
  if (swapSlide) {
    const gapX = (opponent.x - fighter.x) * fighter.facing;
    if (gapX > toFp(48) && gapX <= toFp(210)) {
      fighter.vx = fighter.facing * clampInt(gapX - toFp(46), 0, toFp(10));
    }
  }

  if (slot === 'A_EMPOWERED') {
    // 若同时持有「大招强化普攻」与「技能强化普攻」，触发双层叠加增伤，并消耗技能层（大招层在觉醒期内持续保留供下次技能再叠！）
    fighter.stackedEmpoweredActive =
      fighter.empoweredBasicFrames > 0 && fighter.ultEmpoweredBasicFrames > 0;
    fighter.empoweredBasicFrames = 0;
  } else {
    fighter.stackedEmpoweredActive = false;
  }

  if (move.chakraCost > 0) {
    fighter.chakra = Math.max(0, fighter.chakra - move.chakraCost);
  }
  if ((slot === 'SKILL1' || (slot === 'SKILL1_B' && fighter.prince)) && !j) {
    fighter.skill1CooldownFrames = move.cooldownFrames;
  } else if (slot === 'SKILL2') {
    if(!swapping) fighter.skill2CooldownFrames = move.cooldownFrames;
  } else if (slot === 'SKILL2_B') {
    fighter.skill2Stage2Frames = 0;
    if (move.cooldownFrames > 0) {
      fighter.skill2CooldownFrames = Math.max(fighter.skill2CooldownFrames, move.cooldownFrames);
    }
  }

  if (move.grantBerserkFrames && move.grantBerserkFrames > 0) {
    fighter.berserkFrames = Math.max(fighter.berserkFrames, move.grantBerserkFrames);
    world.events.push({
      type: 'BERSERK_START',
      slot: fighter.slot,
      x: fighter.x,
      z: fighter.z,
    });
  }

  if (move.grantSuperArmorFrames && move.grantSuperArmorFrames > 0) {
    fighter.scrollArmorFrames = Math.max(fighter.scrollArmorFrames, move.grantSuperArmorFrames);
  }

  if (move.grantEmpoweredBasicFrames && move.grantEmpoweredBasicFrames > 0) {
    if (slot === 'ULTIMATE') {
      fighter.ultEmpoweredBasicFrames = Math.max(
        fighter.ultEmpoweredBasicFrames,
        move.grantEmpoweredBasicFrames
      );
    } else {
      fighter.empoweredBasicFrames = Math.max(
        fighter.empoweredBasicFrames,
        move.grantEmpoweredBasicFrames
      );
    }
  }

  // 歪瓜 1 技能·外挂：确定性随机三选一（无敌2.2s / 直接瞬身至敌人身后 / 加速5s）
  if (move.randomCheatEffect) {
    const roll = nextWorldRandomInt(world, 3);
    if (roll === 0) {
      fighter.invulnFrames = Math.max(fighter.invulnFrames, CHEAT_INVULN_FRAMES);
      world.events.push({
        type: 'CHEAT_TRIGGERED',
        slot: fighter.slot,
        effect: 'INVULN_3S',
        x: fighter.x,
        z: fighter.z,
      });
    } else if (roll === 1) {
      const behindX = clampInt(
        opponent.x - opponent.facing * toFp(88),
        ARENA_MIN_X,
        ARENA_MAX_X
      );
      fighter.x = behindX;
      fighter.z = opponent.z;
      fighter.y = 0;
      fighter.facing = fighter.x === opponent.x ? opponent.facing : fighter.x < opponent.x ? 1 : -1;
      fighter.invulnFrames = Math.max(fighter.invulnFrames, 14);
      world.events.push({
        type: 'CHEAT_TRIGGERED',
        slot: fighter.slot,
        effect: 'TELEPORT_BEHIND',
        x: fighter.x,
        z: fighter.z,
      });
    } else {
      fighter.speedBoostFrames = Math.max(fighter.speedBoostFrames, CHEAT_SPEED_FRAMES);
      world.events.push({
        type: 'CHEAT_TRIGGERED',
        slot: fighter.slot,
        effect: 'SPEED_5S',
        x: fighter.x,
        z: fighter.z,
      });
    }
  }

  if (slot === 'ULTIMATE') {
    // 施放奥义（如刀分裂）时自动召回掉在地上的短刀，确保绝不卡手
    if (fighter.weaponDropped) {
      fighter.weaponDropped = false;
      world.groundItems = world.groundItems.filter((g) => g.ownerSlot !== fighter.slot);
      world.projectiles = world.projectiles.filter(
        (p) => !(p.ownerSlot === fighter.slot && p.isWeaponThrow)
      );
    }
    world.events.push({
      type: 'ULTIMATE_CAST',
      slot: fighter.slot,
      moveName: move.name,
    });
  }
}

function tryTriggerSubstitution(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  bits: number
): boolean {
  if (!isJustPressed(bits, fighter.prevInputBits, InputBit.SUBSTITUTE)) {
    return false;
  }
  if (fighter.subCooldownFrames > 0 || fighter.chakra < SUB_CHAKRA_COST) {
    return false;
  }
  const canSub =
    fighter.state === 'HITSTUN' ||
    fighter.state === 'AIRBORNE' ||
    fighter.state === 'KNOCKDOWN';
  if (!canSub) {
    return false;
  }

  fighter.chakra = Math.max(0, fighter.chakra - SUB_CHAKRA_COST);

  const fromX = fighter.x;
  const fromZ = fighter.z;

  // 原地留下替身木桩
  world.decoys.push({
    id: world.nextEntityId++,
    ownerSlot: fighter.slot,
    x: fromX,
    z: fromZ,
    y: fighter.y,
    remainingFrames: SUB_LOG_LIFETIME_FRAMES,
  });

  // 瞬移至对手背后安全位
  const desiredX = opponent.x - opponent.facing * toFp(SUB_TELEPORT_OFFSET_PX);
  fighter.x = clampInt(desiredX, ARENA_MIN_X, ARENA_MAX_X);
  fighter.z = opponent.z;
  fighter.y = 0;
  fighter.vx = 0;
  fighter.vz = 0;
  fighter.vy = 0;
  fighter.facing = fighter.x === opponent.x ? opponent.facing : fighter.x < opponent.x ? 1 : -1;

  fighter.state = 'SUBSTITUTION';
  fighter.stateFrame = 0;
  fighter.currentMove = null;
  fighter.bufferedMove = null;
  fighter.invulnFrames = SUB_INVULN_FRAMES;
  fighter.subCooldownFrames = SUB_COOLDOWN_FRAMES;
  fighter.grabbedByTailFrames = 0;
  fighter.bambooTrapFrames = 0;
  resetAllProtection(fighter);

  world.events.push({
    type: 'SUBSTITUTION',
    slot: fighter.slot,
    fromX,
    fromZ,
    toX: fighter.x,
    toZ: fighter.z,
  });

  return true;
}

function tryDaggerThrust(world:WorldState,f:FighterEntity,opponent:FighterEntity,cfg:NinjaConfig,bits:number){
  if(!f.weaponDropped || !cfg.moves.A_EMPOWERED ||
      !(isJustPressed(bits,f.prevInputBits,InputBit.ATTACK) || (bits & InputBit.HOLD_ATTACK)))return false;
  const blade=reachableDagger(f,world.groundItems,false);
  if(!blade)return false;
  world.groundItems.splice(world.groundItems.indexOf(blade),1);
  f.weaponDropped=false;
  f.facing=blade.x===f.x ? getHorizontalAxis(bits)||f.facing : blade.x>f.x ? 1 : -1;
  world.events.push({type:'WEAPON_PICKUP',slot:f.slot,x:blade.x,z:blade.z,empowered:true});
  startMove(world,f,opponent,cfg,'A_EMPOWERED');
  // Depth velocity decays under ordinary attack friction, converging on the blade's lane.
  f.vz=Math.trunc((blade.z-f.z)*16/100);
  return true;
}

function pickRequestedAttack(
  fighter: FighterEntity,
  config: NinjaConfig,
  bits: number,
  allowed?: MoveSlot[],
  allowHold = false
): MoveSlot | null {
  const skill2Slot: MoveSlot =
    fighter.skill2Stage2Frames > 0 && config.moves.SKILL2_B ? 'SKILL2_B' : 'SKILL2';
  const candidates: Array<[InputBit, MoveSlot]> = [
    [InputBit.ULTIMATE, 'ULTIMATE'],
    [InputBit.SKILL2, skill2Slot],
    [InputBit.SKILL1, 'SKILL1'],
  ];

  for (const [bit, slot] of candidates) {
    if (isJustPressed(bits, fighter.prevInputBits, bit)) {
      const slotAllowed =
        !allowed ||
        allowed.includes(slot) ||
        (slot === 'SKILL2_B' && allowed.includes('SKILL2'));
      if (slotAllowed && canUseMove(fighter, config, slot)) {
        return slot;
      }
    }
  }

  if (!allowed && fighter.jingen?.window && (bits & InputBit.SKILL1) &&
      canUseMove(fighter,config,'SKILL1'))return 'SKILL1';

  if (isJustPressed(bits, fighter.prevInputBits, InputBit.ATTACK) ||
      (allowHold && (bits & InputBit.HOLD_ATTACK))) {
    // 若持有强化平A Buff（技能强化或大招持续强化），且当前允许起手或取消接强化平A，优先释放强化平A
    const hasEmpowered =
      fighter.empoweredBasicFrames > 0 || fighter.ultEmpoweredBasicFrames > 0;
    if (
      hasEmpowered &&
      config.moves.A_EMPOWERED &&
      (!allowed || allowed.includes('A_EMPOWERED') || allowed.includes('A1')) &&
      canUseMove(fighter, config, 'A_EMPOWERED')
    ) {
      return 'A_EMPOWERED';
    }
    if (!allowed) {
      return canUseMove(fighter, config, 'A1') ? 'A1' : null;
    }
    const nextNormal = allowed.find(
      (m) => m === 'A1' || m === 'A2' || m === 'A3' || m === 'A4' || m === 'A5'
    );
    if (nextNormal && canUseMove(fighter, config, nextNormal)) {
      return nextNormal;
    }
  }

  return null;
}

/** 仅清空当前可见连击数/单套连伤显示（断连时保留保护记忆，防止对手停手断连洗保护） */
function resetComboStreak(fighter: FighterEntity): void {
  fighter.comboCount = 0;
  fighter.comboDamage = 0;
}

/** 完全清空所有连击与黄/红保累计（仅在红保触发完毕起身或交替身脱困时调用） */
function resetAllProtection(fighter: FighterEntity): void {
  fighter.comboCount = 0;
  fighter.comboDamage = 0;
  fighter.protectionDamage = 0;
  fighter.protectionHits = 0;
  fighter.protectionHoldFrames = 0;
  fighter.airHitsTaken = 0;
  fighter.protectionActive = false;
}

/**
 * 保护值延迟衰减：
 * - 受击/浮空/倒地/起身无敌期间绝不衰减；
 * - 脱离受击且无敌结束后进入自由态，先锁定 2.5 秒（150 帧），期满后再缓慢回落至 0。
 */
function tickProtectionDecay(fighter: FighterEntity): void {
  if (fighter.protectionActive) return;
  if (fighter.protectionDamage <= 0 && fighter.protectionHits <= 0 && fighter.airHitsTaken <= 0) {
    fighter.protectionHoldFrames = 0;
    return;
  }
  if (
    (fighter.state !== 'IDLE' && fighter.state !== 'MOVE' && fighter.state !== 'ATTACK') ||
    fighter.invulnFrames > 0
  ) {
    return;
  }
  if (fighter.protectionHoldFrames > 0) {
    fighter.protectionHoldFrames -= 1;
    return;
  }
  if (fighter.protectionDamage > 0) {
    fighter.protectionDamage = Math.max(0, fighter.protectionDamage - PROTECTION_DECAY_PER_FRAME);
  }
  if (
    fighter.protectionHits > 0 &&
    fighter.stateFrame % PROTECTION_HIT_DECAY_INTERVAL_FRAMES === 0
  ) {
    fighter.protectionHits = Math.max(0, fighter.protectionHits - 1);
  }
  if (fighter.protectionDamage === 0) {
    fighter.protectionHits = 0;
    fighter.airHitsTaken = 0;
  }
}

function tryTriggerScroll(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  opponentConfig: NinjaConfig,
  bits: number,
  pendingScrollHits?: PendingScrollHit[]
): boolean {
  // Casting runs alongside movement and attacks. Only completed casts spend cooldown.
  if (fighter.state !== 'IDLE' && fighter.state !== 'MOVE' && fighter.state !== 'ATTACK') {
    fighter.scrollWindupFrames = 0;
    return false;
  }
  if (fighter.scrollWindupFrames === 0) {
    if (fighter.scrollCooldownFrames > 0 || !isJustPressed(bits, fighter.prevInputBits, InputBit.SCROLL)) return false;
    fighter.scrollWindupFrames = SCROLL_WINDUP_FRAMES;
    return false;
  }
  if (--fighter.scrollWindupFrames > 0) return false;
  fighter.scrollCooldownFrames = getScrollDef(fighter.scrollId).cooldownFrames;

  const emitScrollHit = (opts: ScrollHitOptions): void => {
    if (pendingScrollHits) {
      pendingScrollHits.push({
        attackerSlot: fighter.slot,
        defenderSlot: opponent.slot,
        opts,
      });
    } else {
      applyScrollHit(world, fighter, opponent, opponentConfig, opts);
    }
  };

  let targetX = clampInt(fighter.x + fighter.facing * toFp(150), ARENA_MIN_X, ARENA_MAX_X);
  let targetZ = fighter.z;

  switch (fighter.scrollId) {
    case 'SUPER_ARMOR': {
      fighter.scrollArmorFrames = Math.max(fighter.scrollArmorFrames, Math.round(3.5 * FIXED_FPS));
      targetX = fighter.x;
      targetZ = fighter.z;
      break;
    }

    case 'LIGHTNING_STRIKE': {
      const dx = opponent.x - fighter.x;
      if (dx !== 0) fighter.facing = dx > 0 ? 1 : -1;
      const clampedOffset = Math.min(toFp(340), Math.max(toFp(65), Math.abs(dx)));
      targetX = clampInt(fighter.x + fighter.facing * clampedOffset, ARENA_MIN_X, ARENA_MAX_X);
      targetZ = clampInt(
        fighter.z + Math.max(-toFp(64), Math.min(toFp(64), opponent.z - fighter.z)),
        ARENA_MIN_Z,
        ARENA_MAX_Z
      );
      if (
        Math.abs(opponent.x - targetX) <= toFp(68) &&
        Math.abs(opponent.z - targetZ) <= toFp(42)
      ) {
        emitScrollHit({
          damage: 880,
          hitstunFrames: 32,
          hitstopFrames: 5,
          knockbackX: 3.4,
          launchY: 5.5,
          hitsGrounded: true,
        });
      }
      break;
    }

    case 'FROST_SNOW': {
      targetX = clampInt(fighter.x + fighter.facing * toFp(145), ARENA_MIN_X, ARENA_MAX_X);
      targetZ = fighter.z;
      if (
        Math.abs(opponent.x - targetX) <= toFp(110) &&
        Math.abs(opponent.z - targetZ) <= toFp(56)
      ) {
        emitScrollHit({
          damage: 800,
          hitstunFrames: 28,
          hitstopFrames: 5,
          knockbackX: 4.5,
          launchY: 8.6,
          hitsGrounded: true,
          applySlowFrames: 4 * FIXED_FPS,
        });
      }
      break;
    }

    case 'WIND_VORTEX': {
      targetX = clampInt(fighter.x + fighter.facing * toFp(165), ARENA_MIN_X, ARENA_MAX_X);
      targetZ = fighter.z;
      world.hazardZones.push({
        id: world.nextEntityId++,
        ownerSlot: fighter.slot,
        kind: 'WIND_VORTEX',
        x: targetX,
        z: targetZ,
        width: toFp(180),
        zHalfWidth: toFp(68),
        remainingFrames: Math.round(3.5 * FIXED_FPS),
        tickCooldownFrames: 0,
        tickIntervalFrames: 14,
        damagePerTick: 175,
        pullStrength: toFp(3.4),
      });
      break;
    }

    case 'CYCLONE': {
      targetX = fighter.x;
      targetZ = fighter.z;
      fighter.speedBoostFrames = Math.max(fighter.speedBoostFrames, 3 * FIXED_FPS);
      if (
        Math.abs(opponent.x - fighter.x) <= toFp(138) &&
        Math.abs(opponent.z - fighter.z) <= toFp(64)
      ) {
        const pushDir: 1 | -1 =
          opponent.x === fighter.x ? fighter.facing : opponent.x > fighter.x ? 1 : -1;
        emitScrollHit({
          damage: 700,
          hitstunFrames: 28,
          hitstopFrames: 5,
          knockbackX: 10.6,
          launchY: 9.8,
          hitsGrounded: true,
          attackerFacing: pushDir,
        });
      }
      break;
    }

    case 'CHAKRA_SURGE': {
      targetX = fighter.x;
      targetZ = fighter.z;
      fighter.chakra = Math.min(MAX_CHAKRA, fighter.chakra + 2);
      if (
        Math.abs(opponent.x - fighter.x) <= toFp(115) &&
        Math.abs(opponent.z - fighter.z) <= toFp(52)
      ) {
        const pushDir: 1 | -1 =
          opponent.x === fighter.x ? fighter.facing : opponent.x > fighter.x ? 1 : -1;
        emitScrollHit({
          damage: 320,
          hitstunFrames: 20,
          hitstopFrames: 3,
          knockbackX: 8.8,
          launchY: 4.5,
          hitsGrounded: true,
          attackerFacing: pushDir,
        });
      }
      break;
    }
  }

  world.events.push({
    type: 'SCROLL_CAST',
    slot: fighter.slot,
    scrollId: fighter.scrollId,
    x: fighter.x,
    z: fighter.z,
    targetX,
    targetZ,
  });
  return true;
}

/**
 * 忍者有限状态机单帧更新
 */
export function stepFighterFSM(
  world: WorldState,
  fighter: FighterEntity,
  opponent: FighterEntity,
  config: NinjaConfig,
  bits: number,
  opponentConfig: NinjaConfig = config,
  pendingScrollHits?: PendingScrollHit[]
): void {
  // 倒计时递减（红眼狂暴期间技能 CD 翻倍加快冷却；无限火力 URF 模式全场 CD 再减半 + 每 2.5s 自动回 1 豆！）
  const isUrf = world.matchRule === 'URF';
  if (fighter.invulnFrames > 0) fighter.invulnFrames -= 1;
  if (fighter.subCooldownFrames > 0) {
    const subTick = isUrf && world.frame % 2 === 0 ? 2 : 1;
    fighter.subCooldownFrames = Math.max(0, fighter.subCooldownFrames - subTick);
  }
  // Awakening never shortens its own ultimate. URF retains its global haste.
  if (fighter.ultimateCooldownFrames > 0) {
    fighter.ultimateCooldownFrames = Math.max(0, fighter.ultimateCooldownFrames - (isUrf ? 2 : 1));
  }
  const cdTick = (fighter.berserkFrames > 0 ? 2 : 1) * (isUrf ? 2 : 1);
  if (fighter.skill1CooldownFrames > 0) {
    fighter.skill1CooldownFrames = Math.max(0, fighter.skill1CooldownFrames - cdTick);
  }
  if (fighter.skill2CooldownFrames > 0) {
    fighter.skill2CooldownFrames = Math.max(0, fighter.skill2CooldownFrames - cdTick);
  }
  if (fighter.scrollCooldownFrames > 0) {
    fighter.scrollCooldownFrames = Math.max(0, fighter.scrollCooldownFrames - cdTick);
  }
  if (isUrf && world.frame > 0 && world.frame % 150 === 0 && fighter.state !== 'KO' && fighter.chakra < MAX_CHAKRA) {
    fighter.chakra += 1;
  }
  if (fighter.scrollArmorFrames > 0) fighter.scrollArmorFrames -= 1;
  if (fighter.skill2Stage2Frames > 0) fighter.skill2Stage2Frames -= 1;
  if (fighter.empoweredBasicFrames > 0) fighter.empoweredBasicFrames -= 1;
  if (fighter.ultEmpoweredBasicFrames > 0) fighter.ultEmpoweredBasicFrames -= 1;
  if (fighter.berserkFrames > 0) fighter.berserkFrames -= 1;
  if (fighter.grabbedByTailFrames > 0) fighter.grabbedByTailFrames -= 1;
  if (fighter.bambooTrapFrames > 0) fighter.bambooTrapFrames -= 1;
  if(fighter.jingen)tickMirror(fighter,config);
  if (fighter.prince) tickPrinceState(fighter);
  if (fighter.speedBoostFrames > 0) fighter.speedBoostFrames -= 1;
  if (fighter.slowFrames > 0) fighter.slowFrames -= 1;

  if (fighter.state === 'KO') {
    fighter.scrollWindupFrames = 0;
    fighter.stateFrame += 1;
    fighter.prevInputBits = bits;
    return;
  }

  if(fighter.kun) fighter.kun.idle=fighter.state==='IDLE' && !bits ? fighter.kun.idle+1 : 0;
  // 优先检查替身术（受击/浮空/倒地均可瞬间触发）
  if (tryTriggerSubstitution(world, fighter, opponent, bits)) {
    fighter.scrollWindupFrames = 0;
    fighter.prevInputBits = bits;
    return;
  }

  if(fighter.kun && (bits & InputBit.SKILL2) && !(fighter.prevInputBits & InputBit.SKILL2)
      && (fighter.state==='IDLE'||fighter.state==='MOVE'||fighter.state==='ATTACK')){
    const ball=outbound(world,fighter);
    if(ball){
      ball.ballMode='return';
      ball.remainingFrames+=72; // Whole bounce cycles preserve the current height.
      bits &= ~InputBit.SKILL2;
    }
  }
  // 检查通用秘卷释放（自由态或攻击态均可蓄力，不打断动作连贯性）
  tryTriggerScroll(world, fighter, opponent, opponentConfig, bits, pendingScrollHits);

  if (!(bits & InputBit.HOLD_ATTACK)) fighter.autoRepeatDelay = 0;
  else if (fighter.autoRepeatDelay > 0) fighter.autoRepeatDelay--;
  fighter.stateFrame += 1;
  tickProtectionDecay(fighter);

  switch (fighter.state) {
    case 'IDLE':
    case 'MOVE': {
      resetComboStreak(fighter);

      // 允许在自由态发起普攻/技能/奥义
      const requested = pickRequestedAttack(fighter, config, bits, undefined, fighter.autoRepeatDelay === 0);
      if (requested) {
        fighter.facing=getHorizontalAxis(bits)||fighter.stopFacing||fighter.facing;
        startMove(world, fighter, opponent, config, requested,bits);
        break;
      }

      if(tryDaggerThrust(world,fighter,opponent,config,bits))break;
      walk(fighter,config,bits);
      break;
    }

    case 'ATTACK': {
      const moveSlot = fighter.currentMove;
      if (!moveSlot) {
        fighter.state = 'IDLE';
        break;
      }
      const move = config.moves[moveSlot];
      if (!move) {
        fighter.state = 'IDLE';
        break;
      }

      // 1. 施放招式自带的位移脉冲（抓取起手类奥义一旦成功锁敌后停止继续前冲，避免穿身打空后续斩击）
      const grabLocked =
        moveSlot === 'ULTIMATE' &&
        move.hitboxes.some((h) => h.isGrab && fighter.moveHitIds.includes(h.id));
      for (const m of move.motions) {
        if (m.frame === fighter.stateFrame) {
          if (grabLocked && m.vx > 0) continue;
          fighter.vx = fighter.facing * toFp(m.vx);
          if (m.vy !== undefined) {
            fighter.vy = toFp(m.vy);
          }
        }
      }
      if (grabLocked && fighter.vx * fighter.facing > 0) {
        fighter.vx = Math.trunc(fighter.vx / 2);
      }

      if(fighter.jingen && isSlash(moveSlot)){
        // Stop short on contact; free space still permits a full dash.
        const ahead=(opponent.x-fighter.x)*fighter.facing;
        if(ahead>=0 && Math.abs(opponent.z-fighter.z)<toFp(53) && fighter.vx*fighter.facing>0)
          fighter.vx=fighter.facing*Math.min(Math.abs(fighter.vx),Math.max(0,ahead-toFp(44)));
      }
      if(move.visualStyle==='FROG_LAUGH'){
        const wave=move.hitboxes.findIndex(h=>h.startFrame===fighter.stateFrame)
        if(wave>=0)world.events.push({type:'LAUGH_WAVE',wave})
      }
      if (fighter.ninjaId === 'maodie' && moveSlot === 'SKILL2') {
        if (fighter.moveGrantedGuardChakra && fighter.stateFrame >= 16 && fighter.stateFrame <= 18) {
          const gapX = (opponent.x - fighter.x) * fighter.facing;
          if (gapX > toFp(56) && gapX <= toFp(260)) {
            fighter.vx = fighter.facing * clampInt(gapX - toFp(56), 0, toFp(16));
            fighter.vz = clampInt(opponent.z - fighter.z, -toFp(4), toFp(4));
          } else if (fighter.stateFrame === 17) {
            fighter.vx = fighter.facing * toFp(6.5);
          }
        } else if (!fighter.moveGrantedGuardChakra && fighter.stateFrame === 36) {
          const healAmt = Math.min(fighter.maxHp - fighter.hp, 1400);
          if (healAmt > 0) {
            fighter.hp += healAmt;
            world.events.push({
              type: 'HEAL',
              slot: fighter.slot,
              x: fighter.x,
              z: fighter.z,
              y: fighter.y + toFp(72),
              amount: healAmt,
            });
          }
          const refund = 3 * FIXED_FPS;
          fighter.skill1CooldownFrames = Math.max(0, fighter.skill1CooldownFrames - refund);
          fighter.ultimateCooldownFrames = Math.max(
            0,
            fighter.ultimateCooldownFrames - refund
          );
        }
      }

      // Brake on contact so the follow-up remains in front. Only spend
      // forward momentum, never turn or follow a substitution across the stage.
      const thrust = move.visualStyle === 'DAGGER_EMPOWERED';
      const connected = thrust && fighter.moveHitIds.length > 0;
      const gap = (opponent.x - fighter.x) * fighter.facing;
      const canClose = connected && gap <= toFp(150) && opponent.state === 'AIRBORNE';
      const activeEnd = thrust ? move.hitboxes[0].endFrame : 0;
      if (connected && fighter.stateFrame <= activeEnd+5) {
        const advance = canClose ? clampInt(gap-toFp(46),0,toFp(15)) : 0;
        fighter.vx = fighter.facing * advance;
        fighter.vz = 0;
      }

      // 1.5 招式期间可自由操控方向移动（如狗爷 1 技能团成一个球滚撞）
      if (
        move.steerable &&
        fighter.stateFrame >= move.steerable.startFrame &&
        fighter.stateFrame <= move.steerable.endFrame
      ) {
        // Keep Bohe charging when the player steers only along the depth axis.
        const sdx = getHorizontalAxis(bits) || (config.appearance === 'BOHE_CAT' && move.steerable.defaultForward ? fighter.facing : 0);
        const sdz = getDepthAxis(bits);
        if (sdx !== 0) {
          fighter.facing = sdx;
        }
        if (sdx !== 0 || sdz !== 0) {
          const diagPct = sdx !== 0 && sdz !== 0 ? 71 : 100;
          fighter.vx = Math.trunc((sdx * toFp(move.steerable.speedX) * diagPct) / 100);
          fighter.vz = Math.trunc((sdz * toFp(move.steerable.speedZ) * diagPct) / 100);
        } else if (move.steerable.defaultForward) {
          fighter.vx = fighter.facing * toFp(move.steerable.speedX);
          fighter.vz = 0;
        } else {
          fighter.vx = fighter.vz = 0;
        }
      }

      // 1.8 在地面生成持续伤害裂痕区域（如狗爷 3 技能结束留下的小裂痕）
      if (move.spawnHazard && move.spawnHazard.frame === fighter.stateFrame) {
        const hz = move.spawnHazard;
        const hzX = clampInt(
          fighter.x + fighter.facing * toFp(hz.offsetX),
          ARENA_MIN_X,
          ARENA_MAX_X
        );
        world.hazardZones.push({
          id: world.nextEntityId++,
          ownerSlot: fighter.slot,
          kind: hz.kind,
          x: hzX,
          z: fighter.z,
          width: toFp(hz.width),
          zHalfWidth: toFp(hz.zHalfWidth),
          remainingFrames: hz.lifetimeFrames,
          tickCooldownFrames: 0,
          tickIntervalFrames: hz.tickIntervalFrames,
          damagePerTick: hz.damagePerTick,
        });
      }

      // 1.9 召唤驻场 AI 助战小队（单方最多同时存在 3 只，防止叠满场地）
      if (move.spawnMinions) {
        for (const m of move.spawnMinions) {
          if (m.frame !== fighter.stateFrame) continue;
          const ownedCount = world.minions.filter((x) => x.ownerSlot === fighter.slot).length;
          if (ownedCount >= 3) {
            const oldestIdx = world.minions.findIndex((x) => x.ownerSlot === fighter.slot);
            if (oldestIdx >= 0) world.minions.splice(oldestIdx, 1);
          }
          const spawnX = clampInt(
            fighter.x + fighter.facing * toFp(m.offsetX),
            ARENA_MIN_X,
            ARENA_MAX_X
          );
          const spawnZ = clampInt(
            fighter.z + toFp(m.offsetZ),
            ARENA_MIN_Z,
            ARENA_MAX_Z
          );
          world.minions.push({
            id: world.nextEntityId++,
            ownerSlot: fighter.slot,
            kind: m.kind,
            x: spawnX,
            z: spawnZ,
            y: 0,
            vx: 0,
            vz: 0,
            vy: 0,
            facing: fighter.facing,
            hp: m.hp,
            maxHp: m.hp,
            remainingFrames: m.lifetimeFrames,
            maxLifetimeFrames: m.lifetimeFrames,
            moveSpeedX: toFp(m.moveSpeedX),
            moveSpeedZ: toFp(m.moveSpeedZ),
            damage: m.damage,
            flankOffsetZ: toFp(m.flankOffsetZ),
            aiState: 'CHASE',
            stateFrame: 0,
            hasHitCurrentPounce: false,
            hurtCooldownFrames: 0,
          });
        }
      }

      // 2. 生成飞行道具
      if (move.projectiles) {
        for (const p of move.projectiles) {
          if (p.frame === fighter.stateFrame) {
            const linked = fighter.linkedSkill;
            const closeRoll=linked && p.kind==='SNOWBALL';
            const flank=linked && (p.kind==='PUPPY_WAIGUA'||p.kind==='PUPPY_WANZI');
            const origin = fighter.x + fighter.facing * toFp(closeRoll?18:p.offsetX);
            // Runners enter from behind the caster, even with their back against a wall.
            const spawnX = p.kind === 'DOG_ARMY_PUPPY'
              ? clampInt(origin, ARENA_MIN_X, ARENA_MAX_X) : origin;
            const spawnZ = clampInt(
              fighter.z + toFp(flank?(p.offsetZ??0)/2:p.offsetZ??0),
              ARENA_MIN_Z,
              ARENA_MAX_Z
            );
            const spawnY = fighter.y + toFp(p.offsetY);
            if (p.isWeaponThrow) {
              fighter.weaponDropped = true;
            }
            world.projectiles.push({
              id: world.nextEntityId++,
              castId: fighter.moveCastId,
              ownerSlot: fighter.slot,
              kind: p.kind,
              x: spawnX,
              z: spawnZ,
              y: spawnY,
              vx: fighter.facing * toFp(closeRoll?7:linked && p.kind==='ICE_BREATH'?10.6:p.speedX),
              facing: fighter.facing,
              width: toFp(p.width),
              height: toFp(p.height),
              zHalfWidth: toFp(p.zHalfWidth),
              remainingFrames: p.lifetimeFrames,
              hitsRemaining: p.maxHits,
              hitCooldownFrames: 0,
              hitIntervalFrames: p.hitIntervalFrames,
              grantedChakra: fighter.moveGrantedChakra,
              damage: p.damage,
              hitstunFrames: p.hitstunFrames,
              hitstopFrames: p.hitstopFrames,
              knockbackX: p.knockbackX,
              launchY: p.launchY,
              hitsGrounded: p.hitsGrounded,
              forceKnockdown: Boolean(p.forceKnockdown),
              chakraGain: p.chakraGain,
              isWeaponThrow: Boolean(p.isWeaponThrow),
              isUltimate: Boolean(p.isUltimate),
              hasHitAnyTarget: false,
              applySlowFrames: p.applySlowFrames ?? 0,
              applyTrapFrames: p.applyTrapFrames ?? 0,
            });
            world.events.push({
              type: 'PROJECTILE_SPAWN',
              kind: p.kind,
              x: spawnX,
              z: spawnZ,
              y: spawnY,
            });
          }
        }
      }

      const activeCancelWindow =
        move.mealCancelWindow && !fighter.moveGrantedGuardChakra
          ? move.mealCancelWindow
          : move.cancelWindow;
      const slash = fighter.jingen && isSlash(moveSlot) ? fighter.jingen : undefined;
      const missDelay = slash && !fighter.moveHitIds.length ? 5 : 0;
      const endFrame = move.totalFrames + missDelay;
      const cancelStart = (activeCancelWindow?.startFrame ?? move.totalFrames) + missDelay;
      if(slash && slash.stage<3 && !slash.window && fighter.stateFrame>=cancelStart)slash.window=FOLLOW_UP;

      // 3. 输入缓冲与取消派生（如 1A->2A->3A->4A 或普攻取消接螺旋丸/千鸟）
      const extra = extraRecovery(move,fighter);
      const recoveryEnd = endFrame + extra;
      if (activeCancelWindow) {
        // Shift just the normal-chain window on a miss. Explicit skill cancels
        // keep their authored window, including buffered and hitstop inputs.
        const normalFrame = fighter.stateFrame - extra;
        // Never enqueue a future auto attack. Read the live hold only on a legal cancel frame.
        // Keep a buffered follow-up until the tip hit has closed to sword range.
        const closing = canClose && gap > toFp(69) &&
          fighter.stateFrame <= activeEnd+5;
        // A chase pickup remains cancellable through the very last recovery tick.
        const hasBlade = fighter.linkedSkill && fighter.ninjaId==='shiqi_young' &&
          moveSlot==='SKILL2' && fighter.empoweredBasicFrames>0;
        const inWindow = !closing && fighter.stateFrame >= cancelStart && (fighter.stateFrame <= activeCancelWindow.endFrame + missDelay || hasBlade);
        const normalWindow = !closing && normalFrame >= activeCancelWindow.startFrame &&
          normalFrame <= activeCancelWindow.endFrame;
        const queued = pickRequestedAttack(
          fighter,
          config,
          bits,
          activeCancelWindow.nextMoves,
          (inWindow && hasBlade) ||
          normalWindow && (!thrust || connected || fighter.stateFrame>activeEnd) && isNormalMoveSlot(moveSlot) &&
          normalFrame >= Math.min(activeCancelWindow.endFrame, activeCancelWindow.startFrame + (move.autoLinkDelay ?? AUTO_LINK_DELAY))
        );
        if (queued) {
          queueMove(fighter,queued,bits);
        } else if(slash && slash.stage<3 && inWindow && !fighter.bufferedMove && (bits & InputBit.SKILL1)){
          queueMove(fighter,'SKILL1',bits);
        }

        const link = fighter.bufferedMove ? readyLink(world, fighter, opponent) : undefined;
        const chainWindow = (fighter.ninjaId !== 'jingen' || moveSlot === 'SKILL2') && link && link.to===fighter.bufferedMove && fighter.stateFrame>=link.earliest;
        const normalToNormal =
          fighter.bufferedMove !== null &&
          isNormalMoveSlot(moveSlot) &&
          isNormalMoveSlot(fighter.bufferedMove) &&
          fighter.bufferedMove !== 'A_EMPOWERED';
        const normalReady =
          !normalToNormal ||
          normalFrame >=
            Math.min(activeCancelWindow.endFrame, activeCancelWindow.startFrame + (move.normalLinkDelay ?? 0));
        if (
          fighter.bufferedMove &&
          (((normalToNormal ? normalWindow : inWindow) && normalReady) || chainWindow) &&
          canUseMove(fighter, config, fighter.bufferedMove)
        ) {
          fighter.facing=getHorizontalAxis(bits)||fighter.bufferedFacing||fighter.facing;
          startMove(world, fighter, opponent, config, fighter.bufferedMove,bits);
          break;
        }
      }

      // A live hold can extend a chase only after the knife is picked up.
      // Explicit taps still work inside the usual manual pickup radius.
      if (!fighter.bufferedMove && moveSlot==='SKILL2' &&
          tryDaggerThrust(world,fighter,opponent,config,fighter.linkedSkill ? bits & ~InputBit.HOLD_ATTACK : bits))break;

      // Buffer a new opener during the final five recovery frames.
      if (fighter.stateFrame > recoveryEnd - 5 && !fighter.bufferedMove) {
        const next = pickRequestedAttack(fighter, config, bits);
        if (next) queueMove(fighter,next,bits);
      }

      // 4. 招式结束回到待机（若配置了未命中解锁二段，且本次招式未命中任何敌人，则解锁 SKILL2_B）
      if (fighter.stateFrame >= recoveryEnd) {
        if(slash?.stage===3)finishSlashes(fighter,config);
        if(fighter.jingen)fighter.jingen.echo=false;
        if (
          moveSlot === 'SKILL2' &&
          move.unlockStage2OnMissFrames &&
          fighter.moveHitIds.length === 0
        ) {
          fighter.skill2Stage2Frames = move.unlockStage2OnMissFrames;
        }
        const repeating = isNormalMoveSlot(moveSlot) && (bits & InputBit.HOLD_ATTACK) !== 0;
        const next = fighter.bufferedMove ??
          pickRequestedAttack(fighter,config,bits,undefined,!repeating);
        if(next && canUseMove(fighter,config,next)){
          fighter.facing=getHorizontalAxis(bits)||fighter.bufferedFacing||fighter.facing;
          startMove(world,fighter,opponent,config,next,bits);
          break;
        }
        if (repeating) fighter.autoRepeatDelay = AUTO_RESTART_DELAY;
        walk(fighter,config,bits);
        fighter.stateFrame = 0;
        fighter.currentMove = null;
        fighter.linkedSkill = false;
        fighter.bufferedMove = null;
        fighter.bufferedFacing = 0;
      }
      break;
    }

    case 'HITSTUN': {
      if (fighter.stateFrame >= fighter.hitstunFrames) {
        fighter.state = 'IDLE';
        fighter.stateFrame = 0;
        resetComboStreak(fighter);
        if (fighter.protectionDamage > 0 || fighter.protectionHits > 0) {
          fighter.protectionHoldFrames = Math.max(
            fighter.protectionHoldFrames,
            PROTECTION_DECAY_DELAY_FRAMES
          );
        }
      }
      break;
    }

    case 'AIRBORNE': {
      // 浮空状态的落地转换由 stepFighterPhysics 负责
      break;
    }

    case 'KNOCKDOWN': {
      if (fighter.stateFrame >= fighter.knockdownFrames) {
        fighter.state = 'WAKEUP';
        fighter.stateFrame = 0;
        fighter.invulnFrames = Math.max(fighter.invulnFrames, WAKEUP_INVULN_FRAMES);
        if (fighter.protectionActive) {
          resetAllProtection(fighter);
        } else {
          resetComboStreak(fighter);
          if (fighter.protectionDamage > 0 || fighter.protectionHits > 0) {
            fighter.protectionHoldFrames = Math.max(
              fighter.protectionHoldFrames,
              PROTECTION_DECAY_DELAY_FRAMES
            );
          }
        }
      }
      break;
    }

    case 'WAKEUP': {
      if (fighter.stateFrame >= WAKEUP_FRAMES) {
        fighter.state = 'IDLE';
        fighter.stateFrame = 0;
      }
      break;
    }

    case 'SUBSTITUTION': {
      // 替身术落地极短硬直后即可取消反打
      if (fighter.stateFrame >= 3) {
        const requested = pickRequestedAttack(fighter, config, bits);
        if (requested) {
          startMove(world, fighter, opponent, config, requested,bits);
          break;
        }
      }
      if (fighter.stateFrame >= SUB_STATE_FRAMES) {
        fighter.state = 'IDLE';
        fighter.stateFrame = 0;
      }
      break;
    }
  }

  if (
    fighter.goudieAdult &&
    fighter.state === 'ATTACK' &&
    fighter.currentMove === 'ULTIMATE' &&
    fighter.stateFrame === config.moves.ULTIMATE.hitboxes.at(-1)?.startFrame
  ) {
    fighter.x = clampInt(
      fighter.goudieAdult.ultCenterX - fighter.facing * toFp(96),
      ARENA_MIN_X,
      ARENA_MAX_X
    );
    fighter.z = fighter.goudieAdult.ultCenterZ;
  }

  attackFootwork(fighter,config,bits);
  stepLink(world,fighter,opponent);
  fighter.prevInputBits = bits;
}