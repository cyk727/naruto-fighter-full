import type { NinjaConfig } from '../core/types';
import { PROTOTYPE_FIGHTER } from './fighterTemplate';
import { GOUDIE_PUPPY_CONFIG } from './fighters/goudiePuppy';
import { SHIQI_YOUNG_CONFIG } from './fighters/shiqiYoung';
import { WAIGUA_PUPPY_CONFIG } from './fighters/waiguaPuppy';
import { WANZI_PUPPY_CONFIG } from './fighters/wanziPuppy';

/**
 * 角色配置注册表（数据驱动扩展点）：
 * 已实装角色：拾柒（小时候）、狗爹（小时候）、歪瓜（小时候）、丸子（小时候），保留白盒测试体。
 */
const REGISTRY = new Map<string, NinjaConfig>([
  [SHIQI_YOUNG_CONFIG.id, SHIQI_YOUNG_CONFIG],
  [GOUDIE_PUPPY_CONFIG.id, GOUDIE_PUPPY_CONFIG],
  [WAIGUA_PUPPY_CONFIG.id, WAIGUA_PUPPY_CONFIG],
  [WANZI_PUPPY_CONFIG.id, WANZI_PUPPY_CONFIG],
  [PROTOTYPE_FIGHTER.id, PROTOTYPE_FIGHTER],
]);

export const DEFAULT_P1_FIGHTER_ID = SHIQI_YOUNG_CONFIG.id;
export const DEFAULT_P2_FIGHTER_ID = GOUDIE_PUPPY_CONFIG.id;

export function registerFighter(config: NinjaConfig): void {
  REGISTRY.set(config.id, config);
}

export function getNinjaConfig(id: string): NinjaConfig {
  return REGISTRY.get(id) ?? SHIQI_YOUNG_CONFIG;
}

export function listNinjas(): NinjaConfig[] {
  return Array.from(REGISTRY.values());
}
