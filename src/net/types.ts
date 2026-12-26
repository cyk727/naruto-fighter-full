import type { GameEvent, NinjaConfig, PlayerSlot, WorldState } from '../core/types';

export type SessionMode = 'training' | 'local2p' | 'online';

export interface SessionStatusInfo {
  mode: SessionMode;
  connected: boolean;
  waitingForFrame: boolean;
  pingMs: number | null;
  roomCode: string | null;
  localSlot: PlayerSlot;
  desyncCount: number;
  lastHash: number;
}

export interface SessionTickResult {
  stepped: boolean;
  events: GameEvent[];
}

/**
 * 统一对局会话接口：
 * 渲染层与主循环只依赖 ISession，完全无感底层是本地双人、AI训练还是好友联机。
 */
export interface ISession {
  readonly mode: SessionMode;
  readonly configs: [NinjaConfig, NinjaConfig];
  getWorld(): WorldState;
  getStatus(): SessionStatusInfo;
  /** 每逻辑帧调用一次，传入本地采集的输入位掩码 */
  tick(localP1Bits: number, localP2Bits: number): SessionTickResult;
  /** 请求重开对局 */
  requestRematch(): void;
  /** 释放资源 / 断开连接 */
  dispose(): void;
}
