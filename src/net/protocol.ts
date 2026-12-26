import type { ScrollId } from '../core/scrolls';
import type { PlayerSlot } from '../core/types';

export type ClientMessage =
  | { type: 'CREATE_ROOM'; ninjaId: string; team?: string[]; scrollId?: ScrollId }
  | { type: 'JOIN_ROOM'; roomCode: string; ninjaId: string; team?: string[]; scrollId?: ScrollId }
  | { type: 'INPUT_FRAME'; frame: number; bits: number; checksum?: number }
  | { type: 'PING'; sentAt: number }
  | { type: 'REMATCH_REQUEST' };

export type ServerMessage =
  | { type: 'ROOM_CREATED'; roomCode: string; slot: 0 }
  | {
      type: 'MATCH_START';
      roomCode: string;
      slot: PlayerSlot;
      ninjas: [string, string];
      /** 3v3 决斗场双方完整出战队列（兼容旧版 1v1 客户端） */
      teams?: [string[], string[]];
      /** 双方携带的通用秘卷 */
      scrolls?: [ScrollId, ScrollId];
      inputDelay: number;
    }
  | { type: 'FRAME_BUNDLE'; frame: number; p1: number; p2: number }
  | { type: 'DESYNC_WARNING'; frame: number }
  | { type: 'PONG'; sentAt: number }
  | { type: 'OPPONENT_LEFT'; reason: string }
  | { type: 'ERROR'; message: string };
