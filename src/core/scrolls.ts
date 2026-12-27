import { FIXED_FPS } from './constants';

/**
 * 6 大通用秘卷自由搭配系统（纯数据定义，零 DOM 依赖）：
 * 选人时每方任选 1 个秘卷带入决斗场（3v3 整队共享同一秘卷，小局换人刷新 CD）
 */
export const SCROLL_WINDUP_FRAMES = 9;

export type ScrollId =
  | 'SUPER_ARMOR'
  | 'LIGHTNING_STRIKE'
  | 'FROST_SNOW'
  | 'WIND_VORTEX'
  | 'CYCLONE'
  | 'CHAKRA_SURGE';

export interface ScrollDef {
  id: ScrollId;
  name: string;
  shortName: string;
  tag: string;
  color: string;
  cooldownFrames: number;
  desc: string;
}

export const SCROLL_LIST: readonly ScrollDef[] = [
  {
    id: 'SUPER_ARMOR',
    name: '霸体',
    shortName: '霸体',
    tag: '顶招强攻',
    color: '#f59e0b',
    cooldownFrames: 18 * FIXED_FPS,
    desc: '前摇0.15秒，可打断。开启 3.5 秒全身金光霸体，硬扛非抓取攻击强行起手（可被抓取破防）',
  },
  {
    id: 'LIGHTNING_STRIKE',
    name: '雷电击',
    shortName: '雷电',
    tag: '远距先手',
    color: '#38bdf8',
    cooldownFrames: 12 * FIXED_FPS,
    desc: '前摇0.15秒，可打断。锁定前方敌人精准劈下追踪天雷，880 伤 + 超长硬直扫地，短手起手神技',
  },
  {
    id: 'FROST_SNOW',
    name: '冻雪',
    shortName: '冻雪',
    tag: '寒冰减速',
    color: '#67e8f9',
    cooldownFrames: 14 * FIXED_FPS,
    desc: '前摇0.15秒，可打断。前方召唤暴风雪爆发，800 伤浮空扫地并施加 4 秒强力冰冻减速',
  },
  {
    id: 'WIND_VORTEX',
    name: '风杀阵',
    shortName: '风杀',
    tag: '吸附压场',
    color: '#34d399',
    cooldownFrames: 15 * FIXED_FPS,
    desc: '前摇0.15秒，可打断。前方展开 3.5 秒青色风杀阵，持续把周围敌人吸进风眼并造成多段风刃伤害',
  },
  {
    id: 'CYCLONE',
    name: '气旋',
    shortName: '气旋',
    tag: '保命加速',
    color: '#a78bfa',
    cooldownFrames: 12 * FIXED_FPS,
    desc: '前摇0.15秒，可打断。周身 360° 气旋震飞贴脸敌人（700 伤）并赋予自身 3 秒疾风加速，脆皮保命神技',
  },
  {
    id: 'CHAKRA_SURGE',
    name: '查克拉',
    shortName: '查豆',
    tag: '极速开大',
    color: '#facc15',
    cooldownFrames: 18 * FIXED_FPS,
    desc: '前摇0.15秒，可打断。回复 2 颗奥义豆，并释放金色查克拉脉冲震退身边敌人',
  },
];

export const DEFAULT_P1_SCROLL: ScrollId = 'SUPER_ARMOR';
export const DEFAULT_P2_SCROLL: ScrollId = 'LIGHTNING_STRIKE';

const SCROLL_MAP = new Map<ScrollId, ScrollDef>(SCROLL_LIST.map((s) => [s.id, s]));

export function getScrollDef(id: ScrollId): ScrollDef {
  return SCROLL_MAP.get(id) ?? SCROLL_MAP.get(DEFAULT_P1_SCROLL)!;
}

export function getNextScrollId(id: ScrollId): ScrollId {
  const idx = SCROLL_LIST.findIndex((s) => s.id === id);
  return SCROLL_LIST[(idx + 1) % SCROLL_LIST.length].id;
}

export function isScrollId(val: unknown): val is ScrollId {
  return typeof val === 'string' && SCROLL_MAP.has(val as ScrollId);
}