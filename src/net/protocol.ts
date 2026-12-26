import type { EmoteId } from '../content/emotes';
import type { ScrollId } from '../core/scrolls';
import type { MatchRule, PlayerSlot } from '../core/types';
import type { StageId } from '../render/stages';

export type ClientMessage =
  | {
      type: 'CREATE_ROOM';
      ninjaId: string;
      team?: string[];
      scrollId?: ScrollId;
      stageId?: StageId;
      matchRule?: MatchRule;
    }
  | { type: 'JOIN_ROOM'; roomCode: string; ninjaId: string; team?: string[]; scrollId?: ScrollId }
  | { type: 'INPUT_FRAME'; frame: number; bits: number; checksum?: number }
  | { type: 'EMOTE'; emoteId: EmoteId }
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
      /** 房主选定的决斗场地图 */
      stageId?: StageId;
      /** 房主选定的赛制规则（标准 / 无限火力） */
      matchRule?: MatchRule;
      inputDelay: number;
    }
  | { type: 'FRAME_BUNDLE'; frame: number; p1: number; p2: number }
  | { type: 'EMOTE_BROADCAST'; slot: PlayerSlot; emoteId: EmoteId }
  | { type: 'DESYNC_WARNING'; frame: number }
  | { type: 'PONG'; sentAt: number }
  | { type: 'OPPONENT_LEFT'; reason: string }
  | { type: 'ERROR'; message: string };
