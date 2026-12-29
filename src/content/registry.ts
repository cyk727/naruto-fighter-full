import { ULTIMATE_COOLDOWN_FRAMES } from '../core/constants';
import { JINGEN_CONFIG } from './fighters/jingen';
import { CK_SWORD_CONFIG } from './fighters/ckSword';
import { GOUDIE_ADULT_CONFIG } from './fighters/goudieAdult';
import { GOUDIE_PRINCE_CONFIG } from './fighters/goudiePrince';
import { BOHE_CAT_CONFIG } from './fighters/boheCat';
import { SIKONG_THUNDER_CONFIG } from './fighters/sikongThunder';
import { MAODIE_CONFIG } from './fighters/maodie';
import { TAIDI_PANDA_CONFIG } from './fighters/taidiPanda';
import { XIAOHEIZI_KUN_CONFIG } from './fighters/xiaoheiziKun';
import { NAIWA_FROG_CONFIG } from './fighters/naiwaFrog';
import { GOUJUN_BEAR_CONFIG } from './fighters/goujunBear';
import type { NinjaConfig } from '../core/types';
import { PROTOTYPE_FIGHTER } from './fighterTemplate';
import { GOUDIE_PUPPY_CONFIG } from './fighters/goudiePuppy';
import { GOUYE_PUPPY_CONFIG } from './fighters/gouyePuppy';
import { HAHA_PUPPY_CONFIG } from './fighters/hahaPuppy';
import { SHIQI_YOUNG_CONFIG } from './fighters/shiqiYoung';
import { WAIGUA_PUPPY_CONFIG } from './fighters/waiguaPuppy';
import { WANZI_PUPPY_CONFIG } from './fighters/wanziPuppy';

/**
 * 角色配置注册表（数据驱动扩展点）：
 * 已实装 17 名正式角色：拾柒、狗爹、歪瓜、丸子、哈哈、狗爷、狗狗君、奶蛙、小黑子、薄荷、牢大、泰迪、金根、耄耋、ck设计稿、狗爹（成年）、狗爹（太子），保留白盒测试体。
 */
const REGISTRY = new Map<string, NinjaConfig>([
  [SHIQI_YOUNG_CONFIG.id, SHIQI_YOUNG_CONFIG],
  [GOUDIE_PUPPY_CONFIG.id, GOUDIE_PUPPY_CONFIG],
  [WAIGUA_PUPPY_CONFIG.id, WAIGUA_PUPPY_CONFIG],
  [WANZI_PUPPY_CONFIG.id, WANZI_PUPPY_CONFIG],
  [HAHA_PUPPY_CONFIG.id, HAHA_PUPPY_CONFIG],
  [GOUYE_PUPPY_CONFIG.id, GOUYE_PUPPY_CONFIG],
  [GOUJUN_BEAR_CONFIG.id, GOUJUN_BEAR_CONFIG],
  [NAIWA_FROG_CONFIG.id, NAIWA_FROG_CONFIG],
  [XIAOHEIZI_KUN_CONFIG.id, XIAOHEIZI_KUN_CONFIG],
  [BOHE_CAT_CONFIG.id, BOHE_CAT_CONFIG],
  [SIKONG_THUNDER_CONFIG.id, SIKONG_THUNDER_CONFIG],
  [TAIDI_PANDA_CONFIG.id, TAIDI_PANDA_CONFIG],
  [JINGEN_CONFIG.id, JINGEN_CONFIG],
  [MAODIE_CONFIG.id, MAODIE_CONFIG],
  [CK_SWORD_CONFIG.id, CK_SWORD_CONFIG],
  [GOUDIE_ADULT_CONFIG.id, GOUDIE_ADULT_CONFIG],
  [GOUDIE_PRINCE_CONFIG.id, GOUDIE_PRINCE_CONFIG],
  [PROTOTYPE_FIGHTER.id, PROTOTYPE_FIGHTER],
]);

// Keep the original MoveDef identity used by the animation timing tracks.
for (const config of REGISTRY.values()) {
  config.moves.ULTIMATE.cooldownFrames = ULTIMATE_COOLDOWN_FRAMES;
}

export const DEFAULT_P1_FIGHTER_ID = SHIQI_YOUNG_CONFIG.id;
export const DEFAULT_P2_FIGHTER_ID = GOUDIE_PUPPY_CONFIG.id;

export const DEFAULT_P1_TEAM_IDS: [string, string, string] = [
  SHIQI_YOUNG_CONFIG.id,
  GOUDIE_PUPPY_CONFIG.id,
  NAIWA_FROG_CONFIG.id,
];
export const DEFAULT_P2_TEAM_IDS: [string, string, string] = [
  GOUYE_PUPPY_CONFIG.id,
  WAIGUA_PUPPY_CONFIG.id,
  GOUJUN_BEAR_CONFIG.id,
];

export function registerFighter(config: NinjaConfig): void {
  config.moves.ULTIMATE.cooldownFrames = ULTIMATE_COOLDOWN_FRAMES;
  REGISTRY.set(config.id, config);
}

export function getNinjaConfig(id: string): NinjaConfig {
  return REGISTRY.get(id) ?? SHIQI_YOUNG_CONFIG;
}

export function listNinjas(): NinjaConfig[] {
  return Array.from(REGISTRY.values());
}
