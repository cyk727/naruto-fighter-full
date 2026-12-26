/**
 * 局内快捷嘲讽 / 表情气泡定义（支持联机 WebSocket 实时双端同步 + 专属音效）
 */
export type EmoteId = 'LAUGH' | 'ELBOW' | 'KUN' | 'TAUNT' | 'GG' | 'SWEAT';

export interface EmoteDef {
  id: EmoteId;
  icon: string;
  label: string;
  text: string;
  color: string;
  sound: 'laugh' | 'thunder' | 'kun' | 'taunt' | 'gg' | 'sweat';
}

export const EMOTE_LIST: readonly EmoteDef[] = [
  {
    id: 'LAUGH',
    icon: '😂',
    label: '魔性笑',
    text: '哈哈哈哈哈!!',
    color: '#facc15',
    sound: 'laugh',
  },
  {
    id: 'ELBOW',
    icon: '⚡',
    label: '罚肘',
    text: '敬肘不吃吃罚肘!',
    color: '#38bdf8',
    sound: 'thunder',
  },
  {
    id: 'KUN',
    icon: '🏀',
    label: '你干嘛',
    text: '你干嘛~ 哎哟!',
    color: '#fb923c',
    sound: 'kun',
  },
  {
    id: 'TAUNT',
    icon: '🐶',
    label: '就这?',
    text: '就这？再来一局!',
    color: '#f472b6',
    sound: 'taunt',
  },
  {
    id: 'GG',
    icon: '🔥',
    label: '厉害',
    text: '操作拉满，服了!',
    color: '#4ade80',
    sound: 'gg',
  },
  {
    id: 'SWEAT',
    icon: '💦',
    label: '替身CD',
    text: '别打了我替身CD呢!',
    color: '#93c5fd',
    sound: 'sweat',
  },
];

const EMOTE_MAP = new Map<EmoteId, EmoteDef>(EMOTE_LIST.map((e) => [e.id, e]));

export function isEmoteId(v: unknown): v is EmoteId {
  return typeof v === 'string' && EMOTE_MAP.has(v as EmoteId);
}

export function getEmoteDef(id: EmoteId): EmoteDef {
  return EMOTE_MAP.get(id) ?? EMOTE_LIST[0];
}
