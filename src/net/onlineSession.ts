import type { EmoteId } from '../content/emotes';
import { getNinjaConfig } from '../content/registry';
import type { ScrollId } from '../core/scrolls';
import type { MatchRule, NinjaConfig, PlayerSlot, WorldState } from '../core/types';
import type { StageId } from '../render/stages';
import { LockstepDriver } from './lockstepDriver';
import type { ClientMessage, ServerMessage } from './protocol';
import type { ISession, SessionStatusInfo, SessionTickResult } from './types';

export interface OnlineSessionCallbacks {
  onStatusText: (text: string) => void;
  onRoomCreated: (roomCode: string) => void;
  onMatchStart: (session: OnlineRoomSession, stageId?: StageId) => void;
  onEmote?: (slot: PlayerSlot, emoteId: EmoteId) => void;
  onOpponentLeft: (reason: string) => void;
  onError: (message: string) => void;
}

/**
 * 好友房间 WebSocket 联机会话（确定性帧同步）
 */
export class OnlineRoomSession implements ISession {
  public readonly mode = 'online' as const;

  private ws: WebSocket;
  private driver: LockstepDriver;
  private localSlot: PlayerSlot = 0;
  private roomCode: string | null = null;
  private connected = false;
  private waitingForFrame = false;
  private pingMs: number | null = null;
  private desyncCount = 0;
  private pingTimer: number | null = null;
  private retryTimer: number | null = null;
  private retryCount = 0;
  private disposed = false;
  private readonly maxRetries = 4;
  private readonly serverUrl: string;
  private readonly initialAction:
    | { kind: 'create'; ninjaId: string; team?: string[]; scrollId?: ScrollId; stageId?: StageId; matchRule?: MatchRule }
    | { kind: 'join'; roomCode: string; ninjaId: string; team?: string[]; scrollId?: ScrollId };
  private readonly callbacks: OnlineSessionCallbacks;

  constructor(
    serverUrl: string,
    initialAction:
      | { kind: 'create'; ninjaId: string; team?: string[]; scrollId?: ScrollId; stageId?: StageId; matchRule?: MatchRule }
      | { kind: 'join'; roomCode: string; ninjaId: string; team?: string[]; scrollId?: ScrollId },
    callbacks: OnlineSessionCallbacks
  ) {
    this.serverUrl = serverUrl;
    this.initialAction = initialAction;
    this.callbacks = callbacks;
    const defaultTeam = (initialAction.team ?? [initialAction.ninjaId]).map(getNinjaConfig);
    this.driver = new LockstepDriver([defaultTeam, defaultTeam], 2);

    this.ws = this.connectSocket();
  }

  public get configs(): [NinjaConfig, NinjaConfig] {
    return this.driver.configs;
  }

  private connectSocket(): WebSocket {
    const attemptHint =
      this.retryCount > 0 ? `（第 ${this.retryCount} 次重连，正在唤醒云端服务...）` : '';
    this.callbacks.onStatusText(`正在连接房间服务器...${attemptHint}`);

    const ws = new WebSocket(this.serverUrl);
    let opened = false;

    ws.addEventListener('open', () => {
      if (this.disposed) {
        ws.close();
        return;
      }
      opened = true;
      this.connected = true;
      this.retryCount = 0;
      if (this.initialAction.kind === 'create') {
        this.send({
          type: 'CREATE_ROOM',
          ninjaId: this.initialAction.ninjaId,
          team: this.initialAction.team,
          scrollId: this.initialAction.scrollId,
          stageId: this.initialAction.stageId,
          matchRule: this.initialAction.matchRule,
        });
      } else {
        this.send({
          type: 'JOIN_ROOM',
          roomCode: this.initialAction.roomCode.toUpperCase(),
          ninjaId: this.initialAction.ninjaId,
          team: this.initialAction.team,
          scrollId: this.initialAction.scrollId,
        });
      }
      if (this.pingTimer !== null) clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.send({ type: 'PING', sentAt: performance.now() });
        }
      }, 2000);
    });

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMessage;
        this.handleServerMessage(msg);
      } catch {
        // 忽略非法数据包
      }
    });

    ws.addEventListener('error', () => {
      if (!opened && !this.disposed && this.retryCount < this.maxRetries) {
        return;
      }
      if (!this.disposed) {
        this.callbacks.onError('无法连接到联机服务器，请稍后重试或检查服务是否已启动。');
      }
    });

    ws.addEventListener('close', () => {
      this.connected = false;
      if (this.pingTimer !== null) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (!opened && !this.disposed && this.retryCount < this.maxRetries) {
        this.retryCount += 1;
        this.callbacks.onStatusText(
          `免费云端服务正在唤醒中，2.5 秒后自动重连（${this.retryCount}/${this.maxRetries}）...`
        );
        this.retryTimer = window.setTimeout(() => {
          if (!this.disposed) {
            this.ws = this.connectSocket();
          }
        }, 2500);
      }
    });

    return ws;
  }

  private send(msg: ClientMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private handleServerMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'ROOM_CREATED':
        this.roomCode = msg.roomCode;
        this.localSlot = msg.slot;
        this.callbacks.onRoomCreated(msg.roomCode);
        this.callbacks.onStatusText(
          `房间已创建！把房间码 [${msg.roomCode}] 发给朋友即可加入开战。`
        );
        break;

      case 'MATCH_START': {
        this.roomCode = msg.roomCode;
        this.localSlot = msg.slot;
        const p1Team = (msg.teams?.[0] ?? [msg.ninjas[0]]).map(getNinjaConfig);
        const p2Team = (msg.teams?.[1] ?? [msg.ninjas[1]]).map(getNinjaConfig);
        this.driver = new LockstepDriver([p1Team, p2Team], msg.inputDelay, msg.scrolls, msg.matchRule ?? 'STANDARD', true);
        this.desyncCount = 0;
        this.callbacks.onStatusText(
          `匹配成功！房间 [${msg.roomCode}] · 你是 ${msg.slot === 0 ? '1P' : '2P'}`
        );
        this.callbacks.onMatchStart(this, msg.stageId);
        break;
      }

      case 'EMOTE_BROADCAST':
        this.callbacks.onEmote?.(msg.slot, msg.emoteId);
        break;

      case 'FRAME_BUNDLE':
        this.driver.receiveBundle(msg.frame, { p1: msg.p1, p2: msg.p2 });
        break;

      case 'DESYNC_WARNING':
        this.desyncCount += 1;
        break;

      case 'PONG':
        this.pingMs = Math.round(performance.now() - msg.sentAt);
        break;

      case 'OPPONENT_LEFT':
        this.callbacks.onOpponentLeft(msg.reason);
        break;

      case 'ERROR':
        this.callbacks.onError(msg.message);
        break;
    }
  }

  public getWorld(): WorldState {
    return this.driver.world;
  }

  public getStatus(): SessionStatusInfo {
    return {
      mode: 'online',
      connected: this.connected,
      waitingForFrame: this.waitingForFrame,
      pingMs: this.pingMs,
      roomCode: this.roomCode,
      localSlot: this.localSlot,
      desyncCount: this.desyncCount,
      lastHash: this.driver.lastHash,
    };
  }

  // Avoid sending an unbounded stream of stale commands while the peer is stalled.
  public canSample(): boolean {
    const budget = Math.ceil((this.pingMs ?? 90) * .06) + 3;
    return this.driver.inputLead < Math.min(24,Math.max(6,budget));
  }

  public canCatchUp(): boolean { return this.driver.canCatchUp; }

  public tick(localP1Bits: number, _localP2Bits: number): SessionTickResult {
    // 联机模式下，每位玩家都用 1P 键位操作自己的角色
    const targetFrame = this.driver.allocateLocalInputFrame();
    this.send({
      type: 'INPUT_FRAME',
      frame: targetFrame,
      // A future bundle may land after GO even while the player still sees 1.
      bits: this.driver.world.frame < this.driver.world.openingFrames ? 0 : localP1Bits,
    });

    return this.consumeFrame();
  }

  public consumeFrame(): SessionTickResult {
    const res = this.driver.stepIfReady();
    this.waitingForFrame = !res.stepped;

    if (res.checksum) {
      // 上报确定性校验和（由房间服比对双方是否完全同步）
      this.send({
        type: 'INPUT_FRAME',
        frame: res.checksum.frame,
        bits: -1,
        checksum: res.checksum.hash,
      });
    }

    return {
      stepped: res.stepped,
      events: res.events,
    };
  }

  public sendEmote(emoteId: EmoteId): void {
    this.send({ type: 'EMOTE', emoteId });
  }

  public requestRematch(): void {
    this.send({ type: 'REMATCH_REQUEST' });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
      this.ws.close();
    }
  }
}
