import type { ScrollId } from './scrolls';

/**
 * 核心类型定义（纯数据结构，无任何平台/DOM依赖，支持 JSON 序列化与快照回滚）
 */

export const enum InputBit {
  NONE = 0,
  LEFT = 1 << 0,
  RIGHT = 1 << 1,
  UP = 1 << 2,
  DOWN = 1 << 3,
  ATTACK = 1 << 4,
  SKILL1 = 1 << 5,
  SKILL2 = 1 << 6,
  ULTIMATE = 1 << 7,
  SUBSTITUTE = 1 << 8,
  HOLD_ATTACK = 1 << 9, // Level input, never latched during hitstop.
  SCROLL = 1 << 10, // 通用秘卷按键
}

export type PlayerSlot = 0 | 1;
export type Facing = 1 | -1;

export type FighterState =
  | 'IDLE'
  | 'MOVE'
  | 'ATTACK'
  | 'HITSTUN'
  | 'AIRBORNE'
  | 'KNOCKDOWN'
  | 'WAKEUP'
  | 'SUBSTITUTION'
  | 'KO';

export type MoveSlot =
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A_EMPOWERED'
  | 'SKILL1'
  | 'SKILL1_B'
  | 'SKILL1_C'
  | 'SKILL2'
  | 'SKILL2_B'
  | 'ULTIMATE';

export type ProjectileKind =
  | 'FIREBALL'
  | 'SHURIKEN'
  | 'WIND_WAVE'
  | 'LIGHTNING'
  | 'DAGGER'
  | 'SPIRIT_DAGGER'
  | 'PUPPY_WAIGUA'
  | 'PUPPY_WANZI'
  | 'ICE_BREATH'
  | 'SNOWBALL'
  | 'DROOL_SHOT'
  | 'DOG_ARMY_PUPPY'
  | 'BASKETBALL'
  | 'THUNDER_ORB'
  | 'BAMBOO_SPEAR'
  | 'SWORD_QI'
  | 'PRINCE_SWORD'
  | 'PRINCE_SCAR';

export type MoveVisualStyle =
  | 'PUNCH'
  | 'KICK'
  | 'DASH'
  | 'RASENGAN'
  | 'CHIDORI'
  | 'FIREBALL'
  | 'DAGGER_THRUST'
  | 'DAGGER_UPSLASH'
  | 'DAGGER_DOWNSLASH'
  | 'DAGGER_EMPOWERED'
  | 'DAGGER_THROW'
  | 'PUPPY_POUNCE'
  | 'TAIL_SWEEP'
  | 'CLAW_FLURRY'
  | 'TAIL_GRAB'
  | 'BERSERK_ROAR'
  | 'WAIGUA_CHEAT'
  | 'ICE_BREATH'
  | 'ICE_PILLAR'
  | 'PUSH_SNOWBALL'
  | 'BROTHERS_BRAWL'
  | 'SPIN_ATTACK'
  | 'DIZZY_ARMOR'
  | 'SPIT_DROOL'
  | 'POUNCE_GRAB'
  | 'DROOL_CANNON'
  | 'SKY_GRAB'
  | 'GROUND_SLAM'
  | 'ROLL_BALL'
  | 'RIFT_BLAST'
  | 'BURROW_HIDE'
  | 'BURROW_ERUPT'
  | 'CAP_SUCTION'
  | 'CAP_GUARD'
  | 'FROG_PALM'
  | 'BELLY_BUMP'
  | 'FROG_STOMP'
  | 'BELLY_BOUNCE'
  | 'TONGUE_PULL'
  | 'MINT_CLAW'
  | 'MINT_DASH_RUSH'
  | 'CAT_SPIN_CHARGE'
  | 'MINT_TORNADO'
  | 'KUN_DRIBBLE'
  | 'KUN_SPIN'
  | 'IRON_SHOULDER'
  | 'BASKETBALL_THROW'
  | 'CHICKEN_BEAUTIFUL'
  | 'FROG_LAUGH'
  | 'DOG_ARMY_CALL'
  | 'THUNDER_PALM'
  | 'THUNDER_ELBOW'
  | 'THUNDER_EMPOWERED'
  | 'THUNDER_DASH'
  | 'THUNDER_ORB_CAST'
  | 'THUNDER_ASCEND'
  | 'MOON_SCYTHE' | 'MIRROR_STEP' | 'MOON_REAPER'
  | 'PANDA_PALM'
  | 'PANDA_UPPER_PALM'
  | 'PANDA_RAM'
  | 'PANDA_SLAM'
  | 'PANDA_UPPERCUT'
  | 'BAMBOO_THROW'
  | 'PANDA_KI_BURST'
  | 'BAMBOO_FOREST_SLASH'
  | 'CK_SLASH'
  | 'CK_SWORD_SEAL'
  | 'CK_SWORD_QI'
  | 'CK_SWORD_RUSH'
  | 'CK_GIANT_SWORD'
  | 'GDA_SLASH'
  | 'GDA_CROSS'
  | 'GDA_RETURN_DASH'
  | 'GDA_FLURRY'
  | 'GDA_CIRCLE_ULT'
  | 'GDP_SLASH'
  | 'GDP_SEAL'
  | 'GDP_SCAR'
  | 'GDP_ULT'
  | 'ULTIMATE';

export interface HitboxDef {
  echoOnly?: boolean;
  centeredOnUltTarget?: boolean;
  princeEmpoweredOnly?: boolean;
  executeBelowPct?: number;
  id: string;
  startFrame: number;
  endFrame: number;
  /** 相对角色中心点（朝向为正）的 X 偏移（像素） */
  offsetX: number;
  /** 相对角色脚底 Y 的高度偏移（像素） */
  offsetY: number;
  width: number;
  height: number;
  /** Z 轴纵深判定半宽（像素） */
  zHalfWidth: number;
  damage: number;
  hitstunFrames: number;
  hitstopFrames: number;
  /** 水平击退初速度（像素/帧，朝攻击者面向） */
  knockbackX: number;
  /** 浮空击飞初速度（像素/帧，0 表示平地硬直） */
  launchY: number;
  /** 是否具备扫地判定（可命中倒地目标） */
  hitsGrounded: boolean;
  forceKnockdown?: boolean;
  /** 是否为抓取技（可破霸体并触发尾巴/束缚缠绕控制） */
  isGrab?: boolean;
  breaksArmor?: boolean;
  healOnHit?: number;
  /** 命中后给敌人施加的减速帧数（如歪瓜寒冰哈气 / 冰柱） */
  applySlowFrames?: number;
  /** 命中后将敌人吸附拉向攻击者身前指定偏移（如狗狗君帽子吸入） */
  pullToOffsetX?: number;
  /** 命中获得的奥义豆数量（同一技能释放最多加一次） */
  chakraGain: number;
}

export interface MotionImpulseDef {
  frame: number;
  /** 前进速度（像素/帧，按角色朝向计算） */
  vx: number;
  /** 垂直起跳速度（像素/帧） */
  vy?: number;
}

export interface ProjectileSpawnDef {
  frame: number;
  kind: ProjectileKind;
  offsetX: number;
  offsetY: number;
  /** 可选 Z 轴偏移（用于多刀扇形/排阵分裂齐射） */
  offsetZ?: number;
  speedX: number;
  width: number;
  height: number;
  zHalfWidth: number;
  lifetimeFrames: number;
  maxHits: number;
  hitIntervalFrames: number;
  damage: number;
  hitstunFrames: number;
  hitstopFrames: number;
  knockbackX: number;
  launchY: number;
  hitsGrounded: boolean;
  forceKnockdown?: boolean;
  chakraGain: number;
  /** 若为 true，代表投掷自身主武器：飞行中丢刀，命中立刻收回，未命中则落地插在地上等待拾取 */
  isWeaponThrow?: boolean;
  isUltimate?: boolean;
  applySlowFrames?: number;
  /** 命中后在原地生出翠竹牢笼困住敌人的定身帧数（如泰迪 1 技能） */
  applyTrapFrames?: number;
}

export interface FrameWindow {
  startFrame: number;
  endFrame: number;
}

export interface CancelWindow extends FrameWindow {
  nextMoves: MoveSlot[];
}

export interface SteerableWindow {
  startFrame: number;
  endFrame: number;
  speedX: number;
  speedZ: number;
  /** 不按方向时是否保持当前朝向继续滚动 */
  defaultForward?: boolean;
}

export interface HazardSpawnDef {
  frame: number;
  kind: 'GROUND_CRACK';
  offsetX: number;
  width: number;
  zHalfWidth: number;
  lifetimeFrames: number;
  tickIntervalFrames: number;
  damagePerTick: number;
}

export interface MinionSpawnDef {
  frame: number;
  kind: 'DOG_ARMY_ALLY';
  offsetX: number;
  offsetZ: number;
  hp: number;
  lifetimeFrames: number;
  moveSpeedX: number;
  moveSpeedZ: number;
  damage: number;
  /** Z 轴包抄偏移（像素），让多只驻场小狗自然分散夹击 */
  flankOffsetZ: number;
}

export interface MoveDef {
  id: MoveSlot;
  name: string;
  totalFrames: number;
  cooldownFrames: number;
  chakraCost: number;
  visualStyle: MoveVisualStyle;
  /** Extra ticks before a manual normal-to-normal link fires (keeps skill cancels instant). */
  normalLinkDelay?: number;
  /** Extra ticks before a held attack links. Taps and skills use the original cancel window. */
  autoLinkDelay?: number;
  /** Full walking speed can return before the last recovery drawing. */
  footworkEndFrame?: number;
  cancelWindow?: CancelWindow;
  /** 耄耋 2 技能干饭分支专属取消窗口（吃到饭后方可取消，格挡反击仍走 cancelWindow） */
  mealCancelWindow?: CancelWindow;
  invulnWindow?: FrameWindow;
  superArmorWindow?: FrameWindow;
  /** 格挡窗口（如狗狗君 2 技能用帽子格挡：免疫非抓取伤害并回豆反震） */
  guardWindow?: FrameWindow;
  /** 施放招式时赋予角色红眼狂暴/觉醒变身帧数 */
  grantBerserkFrames?: number;
  /** 施放招式时赋予角色持续主动霸体帧数（如泰迪 2 技能主动炸气开霸体） */
  grantSuperArmorFrames?: number;
  /** 施放招式时赋予角色强化普攻（A_EMPOWERED）有效帧数（如牢大被动天雷引） */
  grantEmpoweredBasicFrames?: number;
  /** 施放招式时触发确定性三选一外挂效果（无敌2.2s / 瞬身敌人身后 / 加速5s） */
  randomCheatEffect?: boolean;
  /** 若该 SKILL2 未命中任何敌人，收招时解锁 SKILL2_B 二段技能的窗口帧数 */
  unlockStage2OnMissFrames?: number;
  /** 招式期间可自由用方向键/摇杆控制移动（如狗爷 1 技能团成球撞击） */
  steerable?: SteerableWindow;
  /** 招式在指定帧于地面留下持续伤害区域（如狗爷 3 技能地面小裂痕） */
  spawnHazard?: HazardSpawnDef;
  /** 招式在指定帧召唤驻场 AI 助战单位（如狗狗君 3 技能留场狗家军） */
  spawnMinions?: MinionSpawnDef[];
  motions: MotionImpulseDef[];
  hitboxes: HitboxDef[];
  projectiles?: ProjectileSpawnDef[];
}

export interface NinjaConfig {
  id: string;
  name: string;
  title: string;
  /** 角色专属外观样式标识 */
  appearance?:
    | 'PROTOTYPE'
    | 'SHIQI_YOUNG'
    | 'GOUDIE_PUPPY'
    | 'WAIGUA_PUPPY'
    | 'WANZI_PUPPY'
    | 'HAHA_PUPPY'
    | 'GOUYE_PUPPY'
    | 'GOUJUN_BEAR'
    | 'NAIWA_FROG'
    | 'XIAOHEIZI_KUN'
    | 'BOHE_CAT'
    | 'SIKONG_THUNDER'
    | 'JINGEN'
    | 'MAODIE'
    | 'TAIDI_PANDA'
    | 'CK_SWORD'
    | 'GOUDIE_ADULT'
    | 'GOUDIE_PRINCE';
  /** 角色立绘/头像路径（供 HUD 与奥义演出使用） */
  portraitUrl?: string;
  /** 头像裁剪区域（归一化 0~1，用于精确聚焦面部） */
  portraitCrop?: { x: number; y: number; size: number };
  /** 丢刀/无武器期间是否禁用普攻 */
  disableNormalWithoutWeapon?: boolean;
  primaryColor: string;
  accentColor: string;
  headbandColor: string;
  maxHp: number;
  moveSpeedX: number;
  moveSpeedZ: number;
  hurtbox: {
    width: number;
    height: number;
    zHalfWidth: number;
  };
  moves: Partial<Record<MoveSlot, MoveDef>> & {
    A1: MoveDef;
    SKILL1: MoveDef;
    SKILL2: MoveDef;
    ULTIMATE: MoveDef;
  };
}

export interface CkSwordState {
  swordFormFrames: number;
  swordFormPaid: boolean;
  orbitTickFrames: number;
  arrayFrames: number;
  arrayX: number;
  arrayZ: number;
  arrayTickFrames: number;
  arraySwordIdx: number;
}

export interface GoudieAdultState {
  ultCenterX: number;
  ultCenterZ: number;
}

export interface GoudiePrinceState {
  /** 被动充能层数 0..3（使用 3 次技能蓄满 3 层，下次技能自动消耗 3 层释放强化版） */
  charge: number;
  /** 1 技能环绕自身的御剑数量（常态 3 把 / 强化 5 把，点平A自动发射） */
  swords: number;
  /** 环绕飞剑剩余存续帧数 */
  swordTimer: number;
  /** 平A发射飞剑的内部冷却帧（防止同帧连射） */
  swordFireCd: number;
  /** 强化 1 技能赋予的皇室防御护盾帧数（减伤 35%） */
  defenseFrames: number;
  /** 当前正在释放的技能/奥义是否为强化形态（用于渲染与判定分身/强化特效） */
  empoweredCast: boolean;
}

export interface FighterEntity {
  slot: PlayerSlot;
  ninjaId: string;
  /** 2.5D 定点数坐标（1/100 像素） */
  x: number;
  z: number;
  y: number;
  /** 定点数速度（1/100 像素/帧） */
  vx: number;
  vz: number;
  vy: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  chakra: number;
  state: FighterState;
  stateFrame: number;
  currentMove: MoveSlot | null;
  moveHitIds: string[];
  moveGrantedChakra: boolean;
  moveGrantedGuardChakra: boolean;
  linkedSkill: boolean;
  kun?: {caught:number; idle:number; fire:number; good:number; feathers:number; low:number; victory:number; dunk:number; rimX:number; rimZ:number};
  jingen?: {
    x:number; z:number; facing:Facing; life:number; echo:boolean;
    stage:number; window:number; executionAt:number; executeBonusHeal:boolean;
    bodyHit:boolean; hooked:boolean; slashPaid:boolean; mirrorPaid:boolean;
    swapFrames:number; gainAt:number; gainSource:'勾月'|'三斩'|'双镰'|'';
  };
  ck?: CkSwordState;
  goudieAdult?: GoudieAdultState;
  prince?: GoudiePrinceState;
  bufferedMove: MoveSlot | null;
  bufferedFacing: Facing | 0;
  stopFacing: Facing | 0;
  hitstunFrames: number;
  knockdownFrames: number;
  invulnFrames: number;
  protectionActive: boolean;
  subCooldownFrames: number;
  skill1CooldownFrames: number;
  skill2CooldownFrames: number;
  ultimateCooldownFrames: number;
  /** 通用秘卷 ID 与冷却/霸体持续帧 */
  scrollId: ScrollId;
  scrollWindupFrames: number;
  scrollCooldownFrames: number;
  scrollArmorFrames: number;
  /** 二技能二段（SKILL2_B）可用剩余窗口帧数（如哈哈 2 技能扑空后解锁甩尾横扫） */
  skill2Stage2Frames: number;
  /** 当前是否处于丢刀/无武器状态（如拾柒 1 技能飞刀未回收） */
  weaponDropped: boolean;
  /** 捡起掉落武器或释放技能后获得的强化平A剩余有效帧数 */
  empoweredBasicFrames: number;
  /** 奥义赋予的持续强化平A剩余有效帧数（如牢大雷霆觉醒，可与技能强化平A叠加增伤） */
  ultEmpoweredBasicFrames: number;
  /** 当前正在释放的强化平A是否处于双层叠加增伤态 */
  stackedEmpoweredActive: boolean;
  /** 红眼狂暴/觉醒状态剩余帧数 */
  berserkFrames: number;
  /** 被抓取/尾巴缠绕控制的剩余帧数 */
  grabbedByTailFrames: number;
  /** 被翠竹牢笼困住定身的剩余帧数（泰迪 1 技能） */
  bambooTrapFrames: number;
  /** 加速 Buff 剩余帧数（如歪瓜 1 技能抽中加速 5s） */
  speedBoostFrames: number;
  /** 减速 Debuff 剩余帧数（如被歪瓜 2 技能寒气命中） */
  slowFrames: number;
  /** 当前承受的连击统计 */
  comboCount: number;
  comboDamage: number;
  /** 保护值累计（平地僵直/抓取按 75% 计入，浮空/奥义按 100% 计入；断连后延迟衰减，防洗保护） */
  protectionDamage: number;
  /** 防断连洗保护累计受击段数（与 protectionDamage 同步锁定与衰减） */
  protectionHits: number;
  /** 保护值锁定剩余帧数（脱离受击且无敌结束后归零前不衰减） */
  protectionHoldFrames: number;
  airHitsTaken: number;
  prevInputBits: number;
  stopPresses: number;
  autoRepeatDelay: number;
  /** 本次施放招式的唯一确定性编号（供多发飞行道具共享单次最多回 1 豆上限） */
  moveCastId?: number;
}

export interface ProjectileEntity {
  ballMode?: 'return'|'fire';
  id: number;
  castId?: number;
  ownerSlot: PlayerSlot;
  kind: ProjectileKind;
  x: number;
  z: number;
  y: number;
  vx: number;
  facing: Facing;
  width: number;
  height: number;
  zHalfWidth: number;
  remainingFrames: number;
  hitsRemaining: number;
  hitCooldownFrames: number;
  hitIntervalFrames: number;
  grantedChakra: boolean;
  damage: number;
  hitstunFrames: number;
  hitstopFrames: number;
  knockbackX: number;
  launchY: number;
  hitsGrounded: boolean;
  forceKnockdown: boolean;
  chakraGain: number;
  isWeaponThrow: boolean;
  isUltimate: boolean;
  hasHitAnyTarget: boolean;
  applySlowFrames: number;
  applyTrapFrames: number;
}

export interface GroundItemEntity {
  id: number;
  ownerSlot: PlayerSlot;
  kind: 'DAGGER';
  x: number;
  z: number;
  y: number;
  remainingFrames: number;
  ageFrames: number;
}

export interface HazardZoneEntity {
  id: number;
  ownerSlot: PlayerSlot;
  kind: 'GROUND_CRACK' | 'WIND_VORTEX';
  x: number;
  z: number;
  width: number;
  zHalfWidth: number;
  remainingFrames: number;
  tickCooldownFrames: number;
  tickIntervalFrames: number;
  damagePerTick: number;
  /** 吸附力度（定点像素/帧，如风杀阵持续把敌人吸进风眼） */
  pullStrength?: number;
}

export type MinionAiState = 'CHASE' | 'WINDUP' | 'POUNCE' | 'COOLDOWN';

export interface MinionEntity {
  id: number;
  ownerSlot: PlayerSlot;
  kind: 'DOG_ARMY_ALLY';
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  remainingFrames: number;
  maxLifetimeFrames: number;
  moveSpeedX: number;
  moveSpeedZ: number;
  damage: number;
  flankOffsetZ: number;
  aiState: MinionAiState;
  stateFrame: number;
  hasHitCurrentPounce: boolean;
  hurtCooldownFrames: number;
}

export interface DecoyEntity {
  id: number;
  ownerSlot: PlayerSlot;
  x: number;
  z: number;
  y: number;
  remainingFrames: number;
}

export type GameEvent =
  | {type:'BALL_BOUNCE';pitch:number}
  | {type:'SKILL_LINK';slot:PlayerSlot;x:number;z:number;label:string}
  | { type:'LAUGH_WAVE'; wave:number }
  | { type: 'HEAL'; slot: PlayerSlot; x: number; z: number; y: number; amount: number }
  | { type: 'CK_STANCE'; slot: PlayerSlot; mode: 'SWORD_FORM' | 'SWORD_ARRAY' | 'SHEATHE'; x: number; z: number }
  | { type: 'PRINCE_EMPOWER'; slot: PlayerSlot; kind: 'READY' | 'S1' | 'S2' | 'ULT'; x: number; z: number }
  | {
      type: 'HIT';
      attackerSlot: PlayerSlot;
      defenderSlot: PlayerSlot;
      x: number;
      z: number;
      y: number;
      damage: number;
      comboCount: number;
      isAir: boolean;
      isUltimate: boolean;
      blockedByArmor: boolean;
      heavyContact?: boolean;
      skillImpactFacing?: Facing;
      chargeFacing?: Facing;
    }
  | {
      type: 'SUBSTITUTION';
      slot: PlayerSlot;
      fromX: number;
      fromZ: number;
      toX: number;
      toZ: number;
    }
  | {
      type: 'YELLOW_PROTECTION_TRIGGERED';
      slot: PlayerSlot;
      x: number;
      z: number;
      y: number;
    }
  | {
      type: 'PROTECTION_TRIGGERED';
      slot: PlayerSlot;
      x: number;
      z: number;
      y: number;
    }
  | {
      type: 'ULTIMATE_CAST';
      slot: PlayerSlot;
      moveName: string;
    }
  | {
      type: 'PROJECTILE_SPAWN';
      kind: ProjectileKind;
      x: number;
      z: number;
      y: number;
    }
  | {
      type: 'WEAPON_DROP';
      slot: PlayerSlot;
      x: number;
      z: number;
    }
  | {
      type: 'WEAPON_PICKUP';
      slot: PlayerSlot;
      x: number;
      z: number;
      empowered: boolean;
    }
  | {
      type: 'TAIL_GRAB_HIT';
      attackerSlot: PlayerSlot;
      defenderSlot: PlayerSlot;
      x: number;
      z: number;
    }
  | {
      type: 'BERSERK_START';
      slot: PlayerSlot;
      x: number;
      z: number;
    }
  | {
      type: 'CHEAT_TRIGGERED';
      slot: PlayerSlot;
      effect: 'INVULN_3S' | 'TELEPORT_BEHIND' | 'SPEED_5S';
      x: number;
      z: number;
    }
  | {
      type: 'SCROLL_CAST';
      slot: PlayerSlot;
      scrollId: ScrollId;
      x: number;
      z: number;
      targetX: number;
      targetZ: number;
    }
  | {
      type: 'GUARD_SUCCESS';
      slot: PlayerSlot;
      x: number;
      z: number;
      y: number;
    }
  | {
      type: 'ROUND_END';
      winnerSlot: PlayerSlot | -1;
      roundNumber: number;
      nextP1NinjaId: string;
      nextP2NinjaId: string;
    }
  | {
      type: 'KO';
      winnerSlot: PlayerSlot | -1;
    };

export interface TeamRosterState {
  /** 本方出战队列（1v1 为 1 人，火影决斗场 3v3 为 3 人） */
  rosterIds: string[];
  /** 当前正在场上战斗的角色索引（0 ~ rosterIds.length - 1） */
  activeIndex: number;
  /** 已被淘汰的人数 */
  defeatedCount: number;
  /** 本队携带的通用秘卷 */
  scrollId: ScrollId;
}

export type MatchRule = 'STANDARD' | 'URF';

export interface WorldState {
  frame: number;
  roundNumber: number;
  openingFrames: number; // Fixed duration; elapsed ticks come from the shared frame clock.
  roundTimerFrames: number;
  /** 对局规则：STANDARD 标准决斗场 / URF 无限火力（CD减半+自动回豆） */
  matchRule: MatchRule;
  /** 3v3 决斗场小局换人过渡倒计时（> 0 时冻结战斗，结束后切换下位角色） */
  roundTransitionFrames: number;
  /** 刚刚结束的小局胜者（供换人结算与横幅展示使用） */
  pendingRoundWinner: PlayerSlot | -1 | null;
  hitstopFrames: number;
  nextEntityId: number;
  /** 确定性 xorshift32 伪随机种子（保证联机双方随机技能结果完全一致） */
  rngState: number;
  winnerSlot: PlayerSlot | -1 | null;
  teams: [TeamRosterState, TeamRosterState];
  fighters: [FighterEntity, FighterEntity];
  projectiles: ProjectileEntity[];
  decoys: DecoyEntity[];
  groundItems: GroundItemEntity[];
  hazardZones: HazardZoneEntity[];
  minions: MinionEntity[];
  /** 当前逻辑帧产生的表现层事件（每帧清空） */
  events: GameEvent[];
}

export interface FrameInputs {
  p1: number;
  p2: number;
}

export interface Box3D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}