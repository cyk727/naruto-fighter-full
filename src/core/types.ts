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
  | 'SKILL1'
  | 'SKILL2'
  | 'ULTIMATE';

export type ProjectileKind = 'FIREBALL' | 'SHURIKEN' | 'WIND_WAVE' | 'LIGHTNING';

export type MoveVisualStyle =
  | 'PUNCH'
  | 'KICK'
  | 'DASH'
  | 'RASENGAN'
  | 'CHIDORI'
  | 'FIREBALL'
  | 'ULTIMATE';

export interface HitboxDef {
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
}

export interface FrameWindow {
  startFrame: number;
  endFrame: number;
}

export interface CancelWindow extends FrameWindow {
  nextMoves: MoveSlot[];
}

export interface MoveDef {
  id: MoveSlot;
  name: string;
  totalFrames: number;
  cooldownFrames: number;
  chakraCost: number;
  visualStyle: MoveVisualStyle;
  cancelWindow?: CancelWindow;
  invulnWindow?: FrameWindow;
  superArmorWindow?: FrameWindow;
  motions: MotionImpulseDef[];
  hitboxes: HitboxDef[];
  projectiles?: ProjectileSpawnDef[];
}

export interface NinjaConfig {
  id: string;
  name: string;
  title: string;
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
  moves: Record<MoveSlot, MoveDef>;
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
  bufferedMove: MoveSlot | null;
  hitstunFrames: number;
  knockdownFrames: number;
  invulnFrames: number;
  protectionActive: boolean;
  subCooldownFrames: number;
  skill1CooldownFrames: number;
  skill2CooldownFrames: number;
  /** 当前承受的连击统计 */
  comboCount: number;
  comboDamage: number;
  airHitsTaken: number;
  prevInputBits: number;
}

export interface ProjectileEntity {
  id: number;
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
      type: 'KO';
      winnerSlot: PlayerSlot | -1;
    };

export interface WorldState {
  frame: number;
  roundTimerFrames: number;
  hitstopFrames: number;
  nextEntityId: number;
  winnerSlot: PlayerSlot | -1 | null;
  fighters: [FighterEntity, FighterEntity];
  projectiles: ProjectileEntity[];
  decoys: DecoyEntity[];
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
