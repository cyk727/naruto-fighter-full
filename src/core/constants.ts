/**
 * 确定性 2.5D 格斗内核全局常量
 * 所有坐标与速度均采用 1/100 像素的整数定点数，保证跨浏览器/跨平台零浮点漂移。
 */

export const FIXED_FPS = 60;
export const OPENING_FRAMES = 3 * FIXED_FPS;
export const FIXED_DT_MS = 1000 / FIXED_FPS;

/** 定点数倍率：1 逻辑像素 = 100 定点单位 */
export const FP = 100;

export function toFp(px: number): number {
  return Math.round(px * FP);
}

export function fromFp(fpVal: number): number {
  return fpVal / FP;
}

/** 决斗场 2.5D 逻辑空间尺寸（像素） */
export const ARENA_WIDTH_PX = 1400;
export const ARENA_MIN_X_PX = 70;
export const ARENA_MAX_X_PX = 1330;
export const ARENA_MIN_Z_PX = 0;
export const ARENA_MAX_Z_PX = 250;

export const ARENA_MIN_X = toFp(ARENA_MIN_X_PX);
export const ARENA_MAX_X = toFp(ARENA_MAX_X_PX);
export const ARENA_MIN_Z = toFp(ARENA_MIN_Z_PX);
export const ARENA_MAX_Z = toFp(ARENA_MAX_Z_PX);

/** 2.5D 物理参数（定点单位 / 帧） */
export const GRAVITY_FP = 76; // 0.76 px/frame^2
export const AIR_COMBO_EXTRA_GRAVITY_FP = 12; // 浮空每多挨一下增加的下坠重力
export const PROTECTION_FALL_GRAVITY_FP = 145; // 触发红保后的强制加速下坠
export const GROUND_FRICTION_PCT = 84; // 地面滑行每帧保留速度百分比

/** 火影手游核心战斗规则常量（20000 血量基准版：拉开技能与普攻收益差距） */
export const DEFAULT_MAX_HP = 20000;
export const MAX_CHAKRA = 4;
export const ULTIMATE_COOLDOWN_FRAMES = 20 * FIXED_FPS;
export const ROUND_TIME_FRAMES = 60 * FIXED_FPS; // 每小局 60 秒决斗场倒计时
export const ROUND_TRANSITION_FRAMES = 90; // 3v3 换人过渡演出 1.5 秒（90 帧）
export const ROUND_WIN_HEAL_PCT = 15; // 3v3 胜方存活角色进入下一小局时回复 15% 最大血量
export const ULTIMATE_KO_CHAKRA_GAIN = 1; // 全角色使用大招击杀对手时奖励 1 颗奥义豆
export const JINGEN_EXECUTE_EXTRA_CHAKRA_GAIN = 1; // 金根大招触发斩杀额外再奖 1 颗奥义豆（合计 2 颗）
export const JINGEN_EXECUTE_BONUS_HEAL_PCT = 5; // 金根大招触发斩杀后，下一回合额外多回复 5% 最大血量（总回血 20%）

export const SUB_COOLDOWN_FRAMES = 15 * FIXED_FPS; // 替身术 15 秒 CD (900 帧)
export const SUB_CHAKRA_COST = 1; // 替身术消耗 1 颗奥义豆（无豆不可替身）
export const SUB_STATE_FRAMES = 6; // 替身硬直极短，便于反手起手
export const SUB_INVULN_FRAMES = 38; // 替身后无敌帧
export const SUB_TELEPORT_OFFSET_PX = 105; // 替身瞬移到对手身后的距离
export const SUB_LOG_LIFETIME_FRAMES = 54; // 替身木桩留场帧数

export const KNOCKDOWN_BASE_FRAMES = 32;
export const WAKEUP_FRAMES = 18;
/** 起身保护无敌总帧数：18 帧起身硬直 + 66 帧（1.1 秒）可自由走位无敌，足够倒地一方彻底拉开安全距离 */
export const WAKEUP_INVULN_FRAMES = 84;

/** 黄/红保（防无限连保护）阈值：适配 20000 基准血量，4600 进入黄保（去弹地+加重力+非奥义10%减伤），7200 触发红保 */
export const YELLOW_PROTECTION_DAMAGE_THRESHOLD = 4600; // 单套连击累计保护值 4600 进入黄保（约 22% 血量）
export const YELLOW_PROTECTION_EXTRA_GRAVITY_FP = 28; // 黄保浮空额外加重下坠重力
export const YELLOW_PROTECTION_DAMAGE_PCT = 90; // 黄保阶段非奥义受击 10% 减伤（奥义无视黄保减伤）
export const RED_PROTECTION_WARN_DAMAGE_THRESHOLD = 6100; // 临近红保（约 85%）头像红光预警阈值
export const PROTECTION_DAMAGE_THRESHOLD = 7200; // 单套连击累计保护值 7200 触发红保
/** 大招期间累计保护值达到红保阈值的 140%（超过红保 40%，即 10080，约半血）时直接触发红保，防止卡红保接满伤奥义秒杀 */
export const ULTIMATE_PROTECTION_DAMAGE_THRESHOLD = Math.trunc(
  (PROTECTION_DAMAGE_THRESHOLD * 140) / 100
);
export const PROTECTION_OVERFLOW_DAMAGE_PCT = 50; // 触发红保/大招红保那一击，超出阈值的溢出伤害按 50% 折算
export const GROUND_GRAB_PROTECTION_WEIGHT_PCT = 75; // 平地僵直/抓取命中按 75% 计入保护值（实际扣血仍 100%）
export const PROTECTION_HIT_THRESHOLD = 17; // 单套/短窗累计受击达到 17 Hit 触发红保（匹配 7200 红保）
export const PROTECTION_INVULN_FRAMES = 84; // 保护落地无敌帧
export const PROTECTION_DECAY_DELAY_FRAMES = 150; // 脱离受击且无敌结束后，保护值继续锁定 2.5 秒（防断连/放落地洗保护）
export const PROTECTION_DECAY_PER_FRAME = 40; // 锁定期结束后每帧衰减 40 保护值（2400/秒），平稳回落至 0
export const PROTECTION_HIT_DECAY_INTERVAL_FRAMES = 12; // 衰减期每 12 帧衰减 1 次保护连击计数

/** 地面掉落武器（如拾柒掷出的短刀）机制常量 */
export const GROUND_WEAPON_LIFETIME_FRAMES = 12 * FIXED_FPS; // 12 秒未捡起自动飞回，避免死锁
export const GROUND_WEAPON_PICKUP_X_FP = toFp(56);
export const GROUND_WEAPON_PICKUP_Z_FP = toFp(42);
export const EMPOWERED_BASIC_DURATION_FRAMES = 5 * FIXED_FPS; // 捡刀后强化平A持续 5 秒

/** 红眼狂暴 / 觉醒变身强化参数（加成性大招核心收益） */
export const BERSERK_SPEED_PCT = 128; // 狂暴/觉醒移速 128%
export const BERSERK_DAMAGE_PCT = 125; // 狂暴/觉醒全伤害 125%（搭配 2x 技能冷却，强化加成大招持续战力）
export const EMPOWERED_STACK_BONUS_PCT = 145; // 牢大大招强化普攻 + 技能强化普攻双层叠加时造成 145% 伤害！

/** 外挂加速 / 寒冰哈气减速参数 */
export const SPEED_BOOST_PCT = 145; // 加速 5s 移速 145%
export const SLOW_SPEED_PCT = 55; // 寒气减速移速 55%
export const CHEAT_INVULN_FRAMES = 132; // 外挂无敌微调：2.2s（132 帧），保留节目效果同时更公平
export const CHEAT_SPEED_FRAMES = 5 * FIXED_FPS; // 外挂：加速 5s
