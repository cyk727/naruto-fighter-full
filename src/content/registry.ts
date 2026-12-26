import type { NinjaConfig } from '../core/types';
import { PROTOTYPE_FIGHTER } from './fighterTemplate';

/**
 * 角色配置注册表（数据驱动扩展点）：
 * 当前仅内置一个通用白盒测试骨架，后续所有角色通过 registerFighter() 插件式注册，
 * 无需修改任何 core / net / render 代码。
 */
const REGISTRY = new Map<string, NinjaConfig>([
  [PROTOTYPE_FIGHTER.id, PROTOTYPE_FIGHTER],
]);

export function registerFighter(config: NinjaConfig): void {
  REGISTRY.set(config.id, config);
}

export function getNinjaConfig(id: string): NinjaConfig {
  return REGISTRY.get(id) ?? PROTOTYPE_FIGHTER;
}

export function listNinjas(): NinjaConfig[] {
  return Array.from(REGISTRY.values());
}
