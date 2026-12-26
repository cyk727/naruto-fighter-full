import './style.css';
import {
  DEFAULT_P1_FIGHTER_ID,
  DEFAULT_P2_FIGHTER_ID,
  getNinjaConfig,
  listNinjas,
} from '../content/registry';
import { FIXED_DT_MS } from '../core/constants';
import { LocalSession } from '../net/localSession';
import { OnlineRoomSession } from '../net/onlineSession';
import type { ISession } from '../net/types';
import { CanvasRenderer } from '../render/canvasRenderer';
import { InputManager } from './inputManager';
import { TouchControls } from './touchControls';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const touchLayer = document.getElementById('touch-layer') as HTMLElement;
const toastBanner = document.getElementById('toast-banner') as HTMLElement;
const onlineModal = document.getElementById('online-modal') as HTMLElement;
const rosterModal = document.getElementById('roster-modal') as HTMLElement;
const p1RosterList = document.getElementById('p1-roster-list') as HTMLElement;
const p2RosterList = document.getElementById('p2-roster-list') as HTMLElement;
const btnOpenRoster = document.getElementById('btn-open-roster') as HTMLButtonElement;
const btnCloseRoster = document.getElementById('btn-close-roster') as HTMLButtonElement;
const btnApplyRoster = document.getElementById('btn-apply-roster') as HTMLButtonElement;
const resultOverlay = document.getElementById('result-overlay') as HTMLElement;
const resultTitle = document.getElementById('result-title') as HTMLElement;
const resultSubtitle = document.getElementById('result-subtitle') as HTMLElement;

const modePill = document.getElementById('mode-pill') as HTMLElement;
const btnSwitchMode = document.getElementById('btn-switch-mode') as HTMLButtonElement;
const btnQuickReset = document.getElementById('btn-quick-reset') as HTMLButtonElement;
const btnOpenOnline = document.getElementById('btn-open-online') as HTMLButtonElement;
const btnCloseOnline = document.getElementById('btn-close-online') as HTMLButtonElement;
const btnToggleBoxes = document.getElementById('btn-toggle-boxes') as HTMLButtonElement;
const btnToggleTouch = document.getElementById('btn-toggle-touch') as HTMLButtonElement;
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;

const inviteBox = document.getElementById('invite-box') as HTMLElement;
const inviteLinkInput = document.getElementById('invite-link-input') as HTMLInputElement;
const btnCopyInvite = document.getElementById('btn-copy-invite') as HTMLButtonElement;
const btnShareInvite = document.getElementById('btn-share-invite') as HTMLButtonElement;
const roomCodeInput = document.getElementById('room-code-input') as HTMLInputElement;
const serverUrlInput = document.getElementById('server-url') as HTMLInputElement;
const onlineStatusEl = document.getElementById('online-status') as HTMLElement;

const renderer = new CanvasRenderer(canvas);
const touchControls = new TouchControls(touchLayer);
const inputManager = new InputManager(touchControls);

let selectedP1Id = DEFAULT_P1_FIGHTER_ID;
let selectedP2Id = DEFAULT_P2_FIGHTER_ID;
let activeSession: ISession;
let pendingOnline: OnlineRoomSession | null = null;
let accumulatorMs = 0;
let lastTimestamp = performance.now();
let resultShown = false;
let toastTimer: number | null = null;

function resolveDefaultWsUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const customWs = params.get('ws');
  if (customWs) return customWs;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function buildInviteUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  return url.toString();
}

function showToast(text: string, durationMs = 3500): void {
  toastBanner.textContent = text;
  toastBanner.classList.remove('hidden');
  if (toastTimer !== null) clearTimeout(toastTimer);
  if (durationMs > 0) {
    toastTimer = window.setTimeout(() => {
      toastBanner.classList.add('hidden');
    }, durationMs);
  }
}

function setOnlineStatus(text: string, isError = false): void {
  onlineStatusEl.textContent = text;
  onlineStatusEl.classList.toggle('error', isError);
}

function syncToolbarState(): void {
  const status = activeSession.getStatus();
  if (status.mode === 'online') {
    modePill.textContent = `联机 ${status.roomCode ?? ''}`;
    btnSwitchMode.textContent = '退联机';
  } else if (status.mode === 'local2p') {
    modePill.textContent = '本地 2P';
    btnSwitchMode.textContent = '切单人';
  } else {
    modePill.textContent = '单人实战';
    btnSwitchMode.textContent = '切2P';
  }
  btnToggleTouch.classList.toggle('active', touchControls.isEnabled());
  btnToggleBoxes.classList.toggle('active', renderer.showDebugBoxes);
}

function activateSession(session: ISession): void {
  if (activeSession && activeSession !== session) {
    activeSession.dispose();
  }
  activeSession = session;
  pendingOnline = null;
  resultShown = false;
  accumulatorMs = 0;
  resultOverlay.classList.add('hidden');
  onlineModal.classList.add('hidden');
  syncToolbarState();
}

function startLocal(mode: 'training' | 'local2p'): void {
  if (pendingOnline) {
    pendingOnline.dispose();
    pendingOnline = null;
  }
  activateSession(
    new LocalSession(mode, [
      getNinjaConfig(selectedP1Id),
      getNinjaConfig(selectedP2Id),
    ])
  );
}

function renderRosterGrid(
  container: HTMLElement,
  selectedId: string,
  onSelect: (id: string) => void
): void {
  container.innerHTML = '';
  for (const cfg of listNinjas()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `roster-card${cfg.id === selectedId ? ' selected' : ''}`;
    const avatarHtml = cfg.portraitUrl
      ? `<img class="roster-avatar" src="${cfg.portraitUrl}" alt="${cfg.name}" />`
      : `<div class="roster-avatar placeholder">白盒</div>`;
    btn.innerHTML = `${avatarHtml}<span class="roster-name">${cfg.name}</span><span class="roster-sub">${cfg.title}</span>`;
    btn.addEventListener('click', () => {
      onSelect(cfg.id);
      refreshRosterModal();
    });
    container.appendChild(btn);
  }
}

function refreshRosterModal(): void {
  renderRosterGrid(p1RosterList, selectedP1Id, (id) => {
    selectedP1Id = id;
  });
  renderRosterGrid(p2RosterList, selectedP2Id, (id) => {
    selectedP2Id = id;
  });
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    inviteLinkInput.focus();
    inviteLinkInput.select();
    return document.execCommand('copy');
  }
}

function startOnline(kind: 'create' | 'join', explicitCode?: string): void {
  if (pendingOnline) {
    pendingOnline.dispose();
    pendingOnline = null;
  }

  const serverUrl = serverUrlInput.value.trim() || resolveDefaultWsUrl();
  const roomCode = (explicitCode ?? roomCodeInput.value).trim().toUpperCase();

  if (kind === 'join' && roomCode.length < 4) {
    setOnlineStatus('请输入有效的 6 位好友房间码！', true);
    return;
  }

  const action =
    kind === 'create'
      ? ({ kind: 'create', ninjaId: selectedP1Id } as const)
      : ({ kind: 'join', roomCode, ninjaId: selectedP1Id } as const);

  pendingOnline = new OnlineRoomSession(serverUrl, action, {
    onStatusText: (text) => setOnlineStatus(text, false),
    onRoomCreated: async (code) => {
      roomCodeInput.value = code;
      const inviteUrl = buildInviteUrl(code);
      inviteLinkInput.value = inviteUrl;
      inviteBox.classList.remove('hidden');
      if (typeof navigator.share === 'function') {
        btnShareInvite.classList.remove('hidden');
      }
      const copied = await copyText(inviteUrl);
      const tip = copied
        ? `房间 [${code}] 已建好，邀请链接已复制！发给朋友点开即可开战。`
        : `房间 [${code}] 已建好！点击上方“复制”把链接发给朋友。`;
      setOnlineStatus(tip, false);
      showToast(`等待好友加入房间 ${code}...`, 0);
    },
    onMatchStart: (session) => {
      // 清理 URL 中的 room 参数，避免刷新误重进旧房间
      const cleanUrl = new URL(window.location.href);
      if (cleanUrl.searchParams.has('room')) {
        cleanUrl.searchParams.delete('room');
        window.history.replaceState({}, '', cleanUrl.toString());
      }
      activateSession(session);
      const slot = session.getStatus().localSlot;
      showToast(`好友已进房！你是 P${slot + 1}，开始决斗！`, 2600);
    },
    onOpponentLeft: (reason) => {
      showToast(`${reason}，已切回单人实战`, 3200);
      startLocal('training');
    },
    onError: (message) => {
      setOnlineStatus(message, true);
      showToast(message, 3600);
    },
  });
}

// 1. 即开即玩：打开页面立刻进入「拾柒（小时候） vs 狗爹（小时候）」实战！
activeSession = new LocalSession('training', [
  getNinjaConfig(selectedP1Id),
  getNinjaConfig(selectedP2Id),
]);
syncToolbarState();
refreshRosterModal();

// 2. 如果是从好友邀请链接 (?room=XXXXXX) 打开，后台直接自动加入房间！
const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom && urlRoom.trim().length >= 4) {
  const code = urlRoom.trim().toUpperCase();
  roomCodeInput.value = code;
  showToast(`正在自动加入好友房间 ${code}...`, 0);
  startOnline('join', code);
}

// ================= 按钮事件绑定 =================
btnSwitchMode.addEventListener('click', () => {
  const mode = activeSession.getStatus().mode;
  if (mode === 'online') {
    startLocal('training');
    showToast('已退出联机，回到单人实战', 2000);
  } else if (mode === 'training') {
    startLocal('local2p');
    showToast('已切换本地双人 2P 同屏模式', 2000);
  } else {
    startLocal('training');
    showToast('已切换单人陪练模式', 2000);
  }
});

btnQuickReset.addEventListener('click', () => {
  activeSession.requestRematch();
  if (activeSession.mode !== 'online') {
    resultOverlay.classList.add('hidden');
    resultShown = false;
    showToast('已重置对局', 1200);
  } else {
    showToast('已发送重开请求，等待好友确认', 2000);
  }
});

btnOpenRoster.addEventListener('click', () => {
  refreshRosterModal();
  rosterModal.classList.remove('hidden');
});

btnCloseRoster.addEventListener('click', () => {
  rosterModal.classList.add('hidden');
});

rosterModal.addEventListener('click', (e) => {
  if (e.target === rosterModal) {
    rosterModal.classList.add('hidden');
  }
});

btnApplyRoster.addEventListener('click', () => {
  rosterModal.classList.add('hidden');
  const currentMode = activeSession.getStatus().mode;
  if (currentMode === 'online') {
    showToast('已更新出战角色，下次建房/进房时生效', 2200);
  } else {
    startLocal(currentMode === 'local2p' ? 'local2p' : 'training');
    const c1 = getNinjaConfig(selectedP1Id);
    const c2 = getNinjaConfig(selectedP2Id);
    showToast(`${c1.name} vs ${c2.name}，开打！`, 2000);
  }
});

btnOpenOnline.addEventListener('click', () => {
  onlineModal.classList.remove('hidden');
});

btnCloseOnline.addEventListener('click', () => {
  onlineModal.classList.add('hidden');
});

onlineModal.addEventListener('click', (e) => {
  if (e.target === onlineModal) {
    onlineModal.classList.add('hidden');
  }
});

document.getElementById('btn-create-room')?.addEventListener('click', () => startOnline('create'));
document.getElementById('btn-join-room')?.addEventListener('click', () => startOnline('join'));

btnCopyInvite.addEventListener('click', async () => {
  if (!inviteLinkInput.value) return;
  const ok = await copyText(inviteLinkInput.value);
  setOnlineStatus(ok ? '邀请链接已复制到剪贴板，发给朋友点开就能打！' : '请手动全选复制上方链接。');
});

btnShareInvite.addEventListener('click', async () => {
  if (!inviteLinkInput.value || typeof navigator.share !== 'function') return;
  try {
    await navigator.share({
      title: '来打一局忍界决斗场！',
      text: '点开链接直接进我的房间开战，不用输房间号：',
      url: inviteLinkInput.value,
    });
  } catch {
    // 用户取消系统分享弹窗
  }
});

btnToggleBoxes.addEventListener('click', () => {
  renderer.showDebugBoxes = !renderer.showDebugBoxes;
  syncToolbarState();
});

btnToggleTouch.addEventListener('click', () => {
  touchControls.setEnabled(!touchControls.isEnabled());
  syncToolbarState();
});

btnFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      const orientation = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
      await orientation.lock?.('landscape').catch(() => undefined);
    } else {
      await document.exitFullscreen();
    }
  } catch {
    showToast('当前浏览器不支持自动全屏，请旋转手机横屏游玩', 2400);
  }
});

document.getElementById('btn-rematch')?.addEventListener('click', () => {
  activeSession.requestRematch();
  if (activeSession.mode !== 'online') {
    resultOverlay.classList.add('hidden');
    resultShown = false;
  } else {
    resultSubtitle.textContent = '已发送再来一局请求，等待好友确认...';
  }
});

document.getElementById('btn-result-solo')?.addEventListener('click', () => {
  startLocal('training');
});

// ================= 60Hz 固定步长主循环 =================
function loop(now: number): void {
  const deltaMs = Math.min(100, now - lastTimestamp);
  lastTimestamp = now;

  accumulatorMs += deltaMs;
  while (accumulatorMs >= FIXED_DT_MS) {
    const p1Bits = inputManager.sampleP1Bits();
    const p2Bits = inputManager.sampleP2Bits();
    activeSession.tick(p1Bits, p2Bits);
    accumulatorMs -= FIXED_DT_MS;
  }

  const world = activeSession.getWorld();
  const status = activeSession.getStatus();
  renderer.render(world, activeSession.configs, status);

  // 实时同步手机端按键 CD / 奥义豆 / 受击替身高亮状态
  touchControls.syncFighterUi(world.fighters[status.localSlot]);

  if (world.winnerSlot !== null && !resultShown) {
    resultShown = true;
    resultOverlay.classList.remove('hidden');
    if (world.winnerSlot === -1) {
      resultTitle.textContent = '平局 DRAW';
      resultSubtitle.textContent = '时间到，双方剩余血量相同！';
    } else {
      resultTitle.textContent = `P${world.winnerSlot + 1} 胜出!`;
      resultSubtitle.textContent = `本局共历时 ${Math.round(world.frame / 60)} 秒（${world.frame} 帧）`;
    }
  } else if (world.winnerSlot === null && resultShown) {
    resultShown = false;
    resultOverlay.classList.add('hidden');
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
