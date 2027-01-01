import { isExecuting } from '../core/jingen';
import { prepareActors } from '../render/actors';
import {soundEngine} from '../audio/soundEngine';
const soundButton = document.getElementById('sound-toggle')!;
const bgmButton = document.getElementById('bgm-toggle')!;
function syncSound(){
  const muted=soundEngine.isMuted();
  soundButton.textContent=muted?'音效关':'音效开';
  soundButton.setAttribute('aria-pressed',String(!muted));
  const bgmOn=soundEngine.isBgmEnabled() && !muted;
  bgmButton.textContent=bgmOn?'BGM开':'BGM关';
  bgmButton.setAttribute('aria-pressed',String(bgmOn));
}
syncSound();
soundButton.onclick=()=>{soundEngine.toggleMuted();syncSound()};
bgmButton.onclick=()=>{soundEngine.toggleBgm();syncSound()};
for(const event of ['pointerdown','keydown']){
  window.addEventListener(event,()=>soundEngine.unlock(),{once:true,capture:true});
}
document.addEventListener('click',e=>{
  if(e.target instanceof Element && e.target.closest('button:not(#sound-toggle):not(.action-btn)'))soundEngine.playUiClick();
});
import './style.css';
import './arena.css';
import { EMOTE_LIST, getEmoteDef, type EmoteId } from '../content/emotes';
import {
  DEFAULT_P1_TEAM_IDS,
  DEFAULT_P2_TEAM_IDS,
  getNinjaConfig,
  listNinjas,
} from '../content/registry';
import { chains } from '../core/skillChains';
import {getFighterSkillCard,formatDifficultyStars} from '../content/fighterSkillCards';
import {
  DEFAULT_AI_DIFFICULTY,
  getAiDifficultyMeta,
  getNextAiDifficulty,
  isAiDifficulty,
} from '../core/aiController';
import type { AiDifficulty } from '../core/aiController';
import { FIXED_DT_MS, ROUND_TIME_FRAMES } from '../core/constants';
import {
  DEFAULT_P1_SCROLL,
  DEFAULT_P2_SCROLL,
  SCROLL_LIST,
  getNextScrollId,
  getScrollDef,
  isScrollId,
} from '../core/scrolls';
import type { ScrollId } from '../core/scrolls';
import type { MatchRule, PlayerSlot } from '../core/types';
import { DEFAULT_PRACTICE_OPTIONS, LocalSession } from '../net/localSession';
import { MatchStatsTracker, renderMatchPosterBlob, type MatchSummary } from '../net/matchStats';
import { OnlineRoomSession } from '../net/onlineSession';
import type { ISession, PracticeDummyMode, PracticeOptions } from '../net/types';
import { CanvasRenderer } from '../render/canvasRenderer';
import {
  STAGE_CHOICE_ORDER,
  getStageChoiceLabel,
  getStageDef,
  resolveStageId,
  type StageChoice,
} from '../render/stages';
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
const resultMvpBadge = document.getElementById('result-mvp-badge') as HTMLElement;
const resultMvpDesc = document.getElementById('result-mvp-desc') as HTMLElement;
const resultStatsGrid = document.getElementById('result-stats-grid') as HTMLElement;
const btnSavePoster = document.getElementById('btn-save-poster') as HTMLButtonElement;

const modePill = document.getElementById('mode-pill') as HTMLElement;
const btnAiTier = document.getElementById('btn-ai-tier') as HTMLButtonElement;
const btnRosterAiTier = document.getElementById('btn-roster-ai-tier') as HTMLButtonElement;
const btnP1Scroll = document.getElementById('btn-p1-scroll') as HTMLButtonElement;
const btnP2Scroll = document.getElementById('btn-p2-scroll') as HTMLButtonElement;
const btnStagePick = document.getElementById('btn-stage-pick') as HTMLButtonElement;
const btnUrfToggle = document.getElementById('btn-urf-toggle') as HTMLButtonElement;
const btnBlindRandom = document.getElementById('btn-blind-random') as HTMLButtonElement;
const btnEmoteToggle = document.getElementById('btn-emote-toggle') as HTMLButtonElement;
const emoteDock = document.getElementById('emote-dock') as HTMLElement;
const practicePanel = document.getElementById('practice-panel') as HTMLElement;
const btnPracHp = document.getElementById('prac-hp') as HTMLButtonElement;
const btnPracChakra = document.getElementById('prac-chakra') as HTMLButtonElement;
const btnPracCd = document.getElementById('prac-cd') as HTMLButtonElement;
const btnPracDummy = document.getElementById('prac-dummy') as HTMLButtonElement;
const btnPracResetPos = document.getElementById('prac-reset-pos') as HTMLButtonElement;
const btnSwitchMode = document.getElementById('btn-switch-mode') as HTMLButtonElement;
const btnQuickReset = document.getElementById('btn-quick-reset') as HTMLButtonElement;
const btnOpenOnline = document.getElementById('btn-open-online') as HTMLButtonElement;
const btnCloseOnline = document.getElementById('btn-close-online') as HTMLButtonElement;
const btnToggleBoxes = document.getElementById('btn-toggle-boxes') as HTMLButtonElement;
const btnFpsMode = document.getElementById('btn-fps-mode') as HTMLButtonElement;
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

const AI_TIER_STORAGE_KEY = 'naruto_fighter_ai_tier';
const P1_SCROLL_KEY = 'naruto_fighter_p1_scroll';
const P2_SCROLL_KEY = 'naruto_fighter_p2_scroll';
const STAGE_STORAGE_KEY = 'naruto_fighter_stage_choice';
const FPS_MODE_STORAGE_KEY = 'naruto_fighter_fps_mode';
let aiDifficulty: AiDifficulty = DEFAULT_AI_DIFFICULTY;
let selectedScrolls: [ScrollId, ScrollId] = [DEFAULT_P1_SCROLL, DEFAULT_P2_SCROLL];
let stageChoice: StageChoice = 'HOME';
let matchRule: MatchRule = 'STANDARD';
let draftStageChoice: StageChoice = 'HOME';
let draftMatchRule: MatchRule = 'STANDARD';
let fpsCapMode: '120' | '60' = '120';
let practiceOptions: PracticeOptions = { ...DEFAULT_PRACTICE_OPTIONS };
const matchStats = new MatchStatsTracker();
let latestSummary: MatchSummary | null = null;
try {
  const saved = window.localStorage.getItem(AI_TIER_STORAGE_KEY);
  if (isAiDifficulty(saved)) aiDifficulty = saved;
  const s1 = window.localStorage.getItem(P1_SCROLL_KEY);
  if (isScrollId(s1)) selectedScrolls[0] = s1;
  const s2 = window.localStorage.getItem(P2_SCROLL_KEY);
  if (isScrollId(s2)) selectedScrolls[1] = s2;
  const st = window.localStorage.getItem(STAGE_STORAGE_KEY) as StageChoice | null;
  if (st && STAGE_CHOICE_ORDER.includes(st)) {
    stageChoice = st;
    draftStageChoice = st;
  }
  const fm = window.localStorage.getItem(FPS_MODE_STORAGE_KEY);
  if (fm === '60' || fm === '120') fpsCapMode = fm;
} catch {
  // 忽略隐私模式存储限制
}

let teams:string[][] = [[...DEFAULT_P1_TEAM_IDS],[...DEFAULT_P2_TEAM_IDS]];
const urlParams=new URLSearchParams(location.search);
let teamSize=urlParams.has('room') && urlParams.get('format')!=='3' ? 1 : 3;
const lineup=(side:number)=>teams[side].slice(0,teamSize).map(getNinjaConfig);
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

function buildInviteUrl(roomCode: string, size:number): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  url.searchParams.set('format',String(size));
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

const DUMMY_LABELS: Record<PracticeDummyMode, string> = {
  STAND: '木桩:站立',
  AUTO_SUB: '木桩:自动替身',
  GUARD_TEST: '木桩:防反测试',
  AI_LIVE: '木桩:AI实战',
};
const DUMMY_ORDER: PracticeDummyMode[] = ['STAND', 'AUTO_SUB', 'GUARD_TEST', 'AI_LIVE'];

function syncPracticePanel(): void {
  const inPractice = activeSession.mode === 'practice';
  practicePanel.classList.toggle('hidden', !inPractice);
  if (!inPractice) return;
  btnPracHp.classList.toggle('active', practiceOptions.infiniteHp);
  btnPracChakra.classList.toggle('active', practiceOptions.infiniteChakra);
  btnPracCd.classList.toggle('active', practiceOptions.noCooldown);
  btnPracDummy.textContent = DUMMY_LABELS[practiceOptions.dummyMode];
  btnPracDummy.classList.toggle('active', practiceOptions.dummyMode !== 'STAND');
}

function syncToolbarState(): void {
  const status = activeSession.getStatus();
  const aiMeta = getAiDifficultyMeta(aiDifficulty);
  const urfTag = activeSession.getWorld().matchRule === 'URF' ? '·无限火力' : '';
  if (status.mode === 'online') {
    modePill.textContent = `联机 ${status.roomCode ?? ''}${urfTag}`;
    btnSwitchMode.textContent = '退联机';
    btnAiTier.classList.add('hidden');
  } else if (status.mode === 'local2p') {
    modePill.textContent = `本地 2P${urfTag}`;
    btnSwitchMode.textContent = '练功房';
    btnAiTier.classList.add('hidden');
  } else if (status.mode === 'practice') {
    modePill.textContent = '练功房';
    btnSwitchMode.textContent = '切单人';
    btnAiTier.classList.toggle('hidden', practiceOptions.dummyMode !== 'AI_LIVE');
    btnAiTier.textContent = `AI:${aiMeta.shortName}`;
    btnAiTier.style.setProperty('--ai-color', aiMeta.color);
  } else {
    modePill.textContent = `单人实战${urfTag}`;
    btnSwitchMode.textContent = '切2P';
    btnAiTier.classList.remove('hidden');
    btnAiTier.textContent = `AI:${aiMeta.shortName}`;
    btnAiTier.style.setProperty('--ai-color', aiMeta.color);
    btnAiTier.title = `${aiMeta.name} · ${aiMeta.tagline}（点击切换下一档）`;
  }
  btnToggleTouch.classList.toggle('active', touchControls.isEnabled());
  btnToggleBoxes.classList.toggle('active', renderer.showDebugBoxes);
  btnFpsMode.textContent = fpsCapMode === '60' ? '60Hz' : '120Hz';
  btnFpsMode.classList.toggle('active', fpsCapMode === '120');
  syncPracticePanel();
}

function cycleAiDifficulty(announce: boolean): void {
  aiDifficulty = getNextAiDifficulty(aiDifficulty);
  try {
    window.localStorage.setItem(AI_TIER_STORAGE_KEY, aiDifficulty);
  } catch {
    // 忽略隐私模式存储限制
  }
  if (activeSession instanceof LocalSession) {
    activeSession.setAiDifficulty(aiDifficulty);
  }
  syncToolbarState();
  refreshRosterModal();
  if (announce) {
    const meta = getAiDifficultyMeta(aiDifficulty);
    showToast(`AI 强度：${meta.name}（${meta.tagline}）`, 2600);
  }
}

function activateSession(session: ISession): void {
  if (activeSession && activeSession !== session) {
    activeSession.dispose();
  }
  touchControls.resetAllInputs();
  activeSession = session;
  matchStats.reset();
  latestSummary = null;
  renderer.clearEmotes();
  emoteDock.classList.add('hidden');
  started=true; closeRoster();
  pendingOnline = null;
  resultShown = false;
  accumulatorMs = 0;
  resultOverlay.classList.add('hidden');
  onlineModal.classList.add('hidden');
  syncToolbarState();
}

function startLocal(mode: 'training' | 'local2p' | 'practice'): void {
  if (pendingOnline) {
    pendingOnline.dispose();
    pendingOnline = null;
  }
  const p1Lead = teams[0][0];
  renderer.stageId = resolveStageId(stageChoice, p1Lead, Date.now());
  activateSession(
    new LocalSession(mode,[lineup(0),lineup(1)],aiDifficulty,selectedScrolls,practiceOptions,matchRule)
  );
}

type Mode = 'training' | 'local2p' | 'practice';
let mode: Mode = 'training';
let draft=teams.map(ids=>ids.slice());
let draftScrolls:[ScrollId,ScrollId]=[selectedScrolls[0],selectedScrolls[1]];
let size=teamSize;
const positions=[0,0];
const skillCard=document.getElementById('roster-skill-card')!;
function choose(side:number,id:string){
  const ids=draft[side], index=positions[side], old=ids.indexOf(id);
  if(old>=0)ids[old]=ids[index];
  ids[index]=id;
  refreshRosterModal();
}
function showCard(id:string,button:HTMLButtonElement){
  const c=getFighterSkillCard(id);
  const rowClasses=['row-normal','row-s1','row-s2','row-ult','row-tip'];
  const rowLabels=['普攻','一技','二技','奥义','联动'];
  skillCard.innerHTML=
    '<header><div class="card-title-wrap"><strong>'+getNinjaConfig(id).name+'</strong>'+
    '<span class="card-role">'+c.roleTag+'</span>'+
    '<span class="card-stars">'+formatDifficultyStars(c.difficulty)+'</span></div>'+
    '<button aria-label="关闭技能速查">关闭 ×</button></header>'+
    '<div class="card-rows">'+
    [c.normal,c.skill1,c.skill2,c.skill3,chains[id]?.tip??c.tip].map((text,i)=>
      '<p class="'+rowClasses[i]+'"><b>'+rowLabels[i]+'</b><span>'+text.replace(/^(?:[123]技·|[345]A：)/,'')+'</span></p>'
    ).join('')+'</div>';
  skillCard.hidden=false;
  skillCard.scrollTop=0;
  for(const node of rosterModal.querySelectorAll<HTMLElement>('.select-top,article,.deck'))node.inert=true;
  const close=skillCard.querySelector('button')!;
  close.onclick=()=>{
    skillCard.hidden=true;
    for(const node of rosterModal.querySelectorAll<HTMLElement>('.select-top,article,.deck'))node.inert=false;
    button.focus();
  };
  close.focus();
}
let started = false;
const byId = (id:string) => document.getElementById(id)!;
const cast = listNinjas().filter(c => c.id !== 'prototype' || location.search.includes('debug=1'));
const styles:Record<string,string> = {goudie_prince:'御剑 · 强化',goudie_adult:'折返 · 乱舞',ck_sword:'御剑 · 双态',maodie:'护食 · 反击',jingen:'镜影 · 斩杀',taidi_panda:'翠竹 · 霸体',sikong_thunder:'雷霆 · 觉醒',bohe_cat:'疾风 · 追击',xiaoheizi_kun:'运球 · 突进',naiwa_frog:'太极 · 回复',goujun_bear:'遁地 · 召唤',haha_puppy:'水炮 · 连抓',gouye_puppy:'滚撞 · 裂地',wanzi_puppy:'雪球 · 抓取',shiqi_young:'短刃 · 突进',goudie_puppy:'近战 · 狂暴',waigua_puppy:'冰系 · 控制'};
const modes = document.querySelectorAll<HTMLButtonElement>('[data-mode]');
function refreshRosterModal(){
  const live = activeSession.mode === 'online';
  if(!skillCard.hidden)skillCard.querySelector('button')?.click();
  for(const n of [1,3]){
    const format=byId('btn-format-'+n+'v'+n);
    format.setAttribute('aria-pressed',String(size===n));
    format.onclick=()=>{size=n;positions.fill(0);refreshRosterModal()};
  }
  if(!live)prepareActors(draft.map((ids,i)=>getNinjaConfig(ids[positions[i]]).appearance??''));
  for(const b of modes){
    b.disabled = live;
    b.setAttribute('aria-pressed',String(b.dataset.mode===mode && !live));
  }
  const aiMeta = getAiDifficultyMeta(aiDifficulty);
  const aiWrap = btnRosterAiTier.parentElement as HTMLElement;
  aiWrap.hidden = live || mode === 'local2p';
  aiWrap.style.setProperty('--ai-color', aiMeta.color);
  btnRosterAiTier.textContent = `AI · ${aiMeta.name}`;
  btnRosterAiTier.title = `${aiMeta.tagline}（点击切换下一档）`;
  const s1Def = getScrollDef(draftScrolls[0]);
  const s2Def = getScrollDef(draftScrolls[1]);
  btnP1Scroll.textContent = `秘卷·${s1Def.name}`;
  btnP1Scroll.style.setProperty('--scroll-color', s1Def.color);
  btnP1Scroll.title = `${s1Def.name}（${s1Def.tag}）：${s1Def.desc}`;
  btnP2Scroll.textContent = `秘卷·${s2Def.name}`;
  btnP2Scroll.style.setProperty('--scroll-color', s2Def.color);
  btnP2Scroll.title = `${s2Def.name}（${s2Def.tag}）：${s2Def.desc}`;
  btnStagePick.textContent = getStageChoiceLabel(draftStageChoice, draft[0][0]);
  btnUrfToggle.setAttribute('aria-pressed', String(draftMatchRule === 'URF'));
  btnUrfToggle.textContent = draftMatchRule === 'URF' ? '⚡ 无限火力:开' : '⚡ 无限火力';
  btnBlindRandom.hidden = live;
  byId('tag1').textContent = '1P  /  '+(live?'下局角色':'我方')+'　 A · D';
  byId('tag2').textContent = live?'本地对手':mode==='practice'?'木桩  /  练功靶　 ← · →':mode==='training'?`AI(${aiMeta.shortName})  /  陪练　 ← · →`:'2P  /  对手　 ← · →';
  btnApplyRoster.textContent = live?'保存选择':'开始对战';
  byId('room-entry').hidden = live || location.protocol === 'file:';
  [p1RosterList,p2RosterList].forEach((list,side)=>{
    const c=getNinjaConfig(draft[side][positions[side]]);
    const panel=byId(side?'two':'one');
    if(panel.dataset.id!==c.id){
      panel.dataset.id=c.id;
      const moves = [c.moves.SKILL1,c.moves.SKILL2,c.moves.ULTIMATE];
      panel.innerHTML = '<div class="art '+c.id+'"></div><div class="profile"><small>'+ (styles[c.id]??c.title)+'</small><h2>'+c.name+'</h2><div class="skills">'+moves.map((m,i)=>'<span><b>'+['一技','二技','奥义'][i]+'</b>'+ (m?.name.split('·').pop()??'—')+'</span>').join('')+'</div></div>';
      if(!styles[c.id] && c.portraitUrl) panel.querySelector<HTMLElement>('.art')!.style.background='center / contain no-repeat url('+c.portraitUrl+')';
    }
    let slots=panel.querySelector<HTMLElement>('.lineup');
    if(!slots){
      slots=document.createElement('div');slots.className='lineup';panel.append(slots);
    }
    slots.replaceChildren();
    if(size===3)draft[side].forEach((id,pos)=>{
      const b=document.createElement('button');
      b.innerHTML='<small>'+['首发','中坚','压轴'][pos]+'</small>'+getNinjaConfig(id).name;
      b.setAttribute('aria-pressed',String(positions[side]===pos));
      b.onclick=()=>{positions[side]=pos;refreshRosterModal()};
      slots.append(b);
    });
    const card=document.createElement('button');
    card.className='details';card.textContent='技能速查';
    card.onclick=()=>showCard(c.id,card);
    slots.append(card);
    if(!list.childElementCount){
      for(const n of cast){
        const b=document.createElement('button');
        b.title=n.name;
        b.setAttribute('aria-label',(side?'对手':'我方')+'选择'+n.name);
        b.innerHTML='<i class="face '+n.id+'"></i><span>'+n.name+'</span>';
        b.onclick=()=>choose(side,n.id);
        list.append(b);
      }
    }
    Array.from(list.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(cast[i].id===c.id)));
  });
}
function openRoster(){
  touchControls.resetAllInputs();
  mode=activeSession.mode==='local2p'?'local2p':activeSession.mode==='practice'?'practice':'training';
  draft=teams.map(ids=>ids.slice());draftScrolls=[selectedScrolls[0],selectedScrolls[1]];
  draftStageChoice=stageChoice;draftMatchRule=matchRule;
  size=teamSize;positions.fill(0);
  btnCloseRoster.style.visibility=started?'visible':'hidden';
  rosterModal.classList.remove('hidden');
  document.querySelectorAll<HTMLElement>('.floating-toolbar,main').forEach(el=>el.inert=true);
  refreshRosterModal();
  btnApplyRoster.focus();
}
function closeRoster(){
  prepareActors(activeSession.configs.map(c=>c.appearance??''));
  rosterModal.classList.add('hidden');
  document.querySelectorAll<HTMLElement>('.floating-toolbar,main').forEach(el=>el.inert=false);
  (document.activeElement as HTMLElement)?.blur();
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

  const picking=!rosterModal.classList.contains('hidden');
  const team=picking?draft[0].slice(0,size):teams[0].slice(0,teamSize);
  const scrollId=picking?draftScrolls[0]:selectedScrolls[0];
  const chosenStage=resolveStageId(picking?draftStageChoice:stageChoice,team[0],Date.now());
  const chosenRule=picking?draftMatchRule:matchRule;
  const ninjaId=team[0];
  const action=kind==='create'
    ? {kind,ninjaId,team,scrollId,stageId:chosenStage,matchRule:chosenRule} as const
    : {kind,ninjaId,team,scrollId,roomCode} as const;

  pendingOnline = new OnlineRoomSession(serverUrl, action, {
    onStatusText: (text) => setOnlineStatus(text, false),
    onRoomCreated: async (code) => {
      roomCodeInput.value = code;
      const inviteUrl = buildInviteUrl(code,team.length);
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
    onMatchStart: (session, syncedStage) => {
      // 清理 URL 中的 room 参数，避免刷新误重进旧房间
      const cleanUrl = new URL(window.location.href);
      if (cleanUrl.searchParams.has('room')) {
        cleanUrl.searchParams.delete('room');
        cleanUrl.searchParams.delete('format');
        window.history.replaceState({}, '', cleanUrl.toString());
      }
      renderer.stageId = syncedStage ?? resolveStageId('HOME', session.configs[0].id, 0);
      activateSession(session);
      const slot = session.getStatus().localSlot;
      const stName = getStageDef(renderer.stageId).name;
      const ruleTag = session.getWorld().matchRule === 'URF' ? ' · ⚡无限火力' : '';
      showToast(`好友已进房！你是 P${slot + 1} · ${stName}${ruleTag}`, 2800);
    },
    onEmote: (slot: PlayerSlot, emoteId: EmoteId) => {
      renderer.triggerEmote(slot, emoteId);
      soundEngine.playEmoteSound(getEmoteDef(emoteId).sound);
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

// 初始阵容与选角页保持一致。
renderer.stageId = resolveStageId(stageChoice, teams[0][0], Date.now());
activeSession = new LocalSession('training',[lineup(0),lineup(1)],aiDifficulty,selectedScrolls,practiceOptions,matchRule);
syncToolbarState();
refreshRosterModal();
if(location.protocol==='file:')btnOpenOnline.hidden=true;

// 初始化快捷嘲讽 / 表情轮盘按钮
const fireEmote = (emoteId: EmoteId) => {
  emoteDock.classList.add('hidden');
  if (activeSession instanceof OnlineRoomSession) {
    activeSession.sendEmote(emoteId);
  } else {
    renderer.triggerEmote(activeSession.getStatus().localSlot, emoteId);
    soundEngine.playEmoteSound(getEmoteDef(emoteId).sound);
  }
};
for (const em of EMOTE_LIST) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'emote-btn';
  b.style.borderColor = `${em.color}66`;
  b.textContent = `${em.icon} ${em.label}`;
  b.title = em.text;
  b.onclick = () => fireEmote(em.id);
  emoteDock.append(b);
}
btnEmoteToggle.addEventListener('click', () => {
  emoteDock.classList.toggle('hidden');
});
window.addEventListener('keydown', (e) => {
  if (
    e.code === 'KeyT' &&
    rosterModal.classList.contains('hidden') &&
    onlineModal.classList.contains('hidden') &&
    resultOverlay.classList.contains('hidden') &&
    !(e.target instanceof HTMLInputElement)
  ) {
    e.preventDefault();
    emoteDock.classList.toggle('hidden');
  }
});

// 2. 如果是从好友邀请链接 (?room=XXXXXX) 打开，后台直接自动加入房间！
const urlRoom = new URLSearchParams(window.location.search).get('room');
if (location.protocol!=="file:" && urlRoom && urlRoom.trim().length >= 4) {
  const code = urlRoom.trim().toUpperCase();
  roomCodeInput.value = code;
  showToast(`正在自动加入好友房间 ${code}...`, 0);
  startOnline('join', code);
} else openRoster();

// ================= 按钮事件绑定 =================
btnAiTier.addEventListener('click', () => cycleAiDifficulty(true));
btnRosterAiTier.addEventListener('click', () => cycleAiDifficulty(true));

const cycleDraftScroll = (side: 0 | 1) => {
  draftScrolls[side] = getNextScrollId(draftScrolls[side]);
  const def = getScrollDef(draftScrolls[side]);
  refreshRosterModal();
  showToast(`${side === 0 ? '1P' : '2P'} 秘卷：${def.name}（${def.desc}）`, 2400);
};
btnP1Scroll.addEventListener('click', () => cycleDraftScroll(0));
btnP2Scroll.addEventListener('click', () => cycleDraftScroll(1));

btnStagePick.addEventListener('click', () => {
  const idx = STAGE_CHOICE_ORDER.indexOf(draftStageChoice);
  draftStageChoice = STAGE_CHOICE_ORDER[(idx + 1) % STAGE_CHOICE_ORDER.length];
  refreshRosterModal();
  const label = getStageChoiceLabel(draftStageChoice, draft[0][0]);
  showToast(`已切换决斗场：${label}`, 1800);
});

btnUrfToggle.addEventListener('click', () => {
  draftMatchRule = draftMatchRule === 'URF' ? 'STANDARD' : 'URF';
  refreshRosterModal();
  showToast(
    draftMatchRule === 'URF'
      ? '⚡ 无限火力已开启：技能/秘卷 CD 减半 + 每 2.5 秒自动回豆！'
      : '已切回标准决斗场赛制',
    2400
  );
});

const pickDistinctRandom = (pool: string[], count: number): string[] => {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
};

btnBlindRandom.addEventListener('click', () => {
  void enterLandscape();
  const pool = cast.map((c) => c.id);
  const p1Rand = pickDistinctRandom(pool, 3);
  const p2Rand = pickDistinctRandom(pool, 3);
  teams = [p1Rand, p2Rand];
  teamSize = size;
  selectedScrolls = [
    SCROLL_LIST[Math.floor(Math.random() * SCROLL_LIST.length)].id,
    SCROLL_LIST[Math.floor(Math.random() * SCROLL_LIST.length)].id,
  ];
  stageChoice = 'RANDOM';
  matchRule = draftMatchRule;
  closeRoster();
  startLocal(mode);
  const st = getStageDef(renderer.stageId).name;
  showToast(
    `🎲 随机盲选开战！${st} · P1首发[${getNinjaConfig(p1Rand[0]).name}] VS P2首发[${getNinjaConfig(p2Rand[0]).name}]`,
    3200
  );
});

const updatePracticeOpt = (patch: Partial<PracticeOptions>) => {
  practiceOptions = { ...practiceOptions, ...patch };
  if (activeSession instanceof LocalSession) {
    activeSession.setPracticeOptions(practiceOptions);
  }
  syncToolbarState();
};
btnPracHp.addEventListener('click', () => updatePracticeOpt({ infiniteHp: !practiceOptions.infiniteHp }));
btnPracChakra.addEventListener('click', () => updatePracticeOpt({ infiniteChakra: !practiceOptions.infiniteChakra }));
btnPracCd.addEventListener('click', () => updatePracticeOpt({ noCooldown: !practiceOptions.noCooldown }));
btnPracDummy.addEventListener('click', () => {
  const next = DUMMY_ORDER[(DUMMY_ORDER.indexOf(practiceOptions.dummyMode) + 1) % DUMMY_ORDER.length];
  updatePracticeOpt({ dummyMode: next });
});
btnPracResetPos.addEventListener('click', () => {
  if (activeSession instanceof LocalSession) {
    activeSession.resetPositions();
    showToast('已复位双方站位与血量', 1200);
  }
});

btnSwitchMode.addEventListener('click', () => {
  const mode = activeSession.getStatus().mode;
  if (mode === 'online') {
    startLocal('training');
    showToast('已退出联机，回到单人实战', 2000);
  } else if (mode === 'training') {
    startLocal('local2p');
    showToast('已切换本地双人 2P 同屏模式', 2000);
  } else if (mode === 'local2p') {
    startLocal('practice');
    showToast('已进入练功房模式（无限血/4豆/无CD + 实时连招统计）', 2400);
  } else {
    startLocal('training');
    showToast('已切换单人实战模式', 2000);
  }
});

btnQuickReset.addEventListener('click', () => {
  touchControls.resetAllInputs();
  matchStats.reset();
  latestSummary = null;
  renderer.clearEmotes();
  activeSession.requestRematch();
  if (activeSession.mode !== 'online') {
    resultOverlay.classList.add('hidden');
    resultShown = false;
    showToast('已重置对局', 1200);
  } else {
    showToast('已发送重开请求，等待好友确认', 2000);
  }
});

btnOpenRoster.onclick=openRoster;
btnCloseRoster.onclick=closeRoster;
for(const b of modes) b.onclick=()=>{mode=b.dataset.mode as Mode;refreshRosterModal()};
async function enterLandscape(){
  if(!navigator.maxTouchPoints || document.fullscreenElement)return;
  try{
    await document.documentElement.requestFullscreen({navigationUI:'hide'});
    const o=screen.orientation as ScreenOrientation & {lock?:(mode:string)=>Promise<void>};
    await o?.lock?.('landscape');
  }catch{ /* Portrait-only browsers use CSS rotation. */ }
}
btnApplyRoster.onclick=()=>{
  void enterLandscape();
  teams=draft.map(ids=>ids.slice());teamSize=size;
  selectedScrolls=[draftScrolls[0],draftScrolls[1]];
  stageChoice=draftStageChoice;
  matchRule=draftMatchRule;
  try {
    window.localStorage.setItem(P1_SCROLL_KEY, selectedScrolls[0]);
    window.localStorage.setItem(P2_SCROLL_KEY, selectedScrolls[1]);
    window.localStorage.setItem(STAGE_STORAGE_KEY, stageChoice);
  } catch { /* ignore */ }
  closeRoster();
  if(activeSession.mode==='online') showToast('下次建房或加入时使用新角色、秘卷与地图');
  else startLocal(mode);
};
byId('room-entry').onclick=()=>{
  // Use the draft for this invitation only.
  onlineModal.classList.remove('hidden');
};
window.addEventListener('keydown',e=>{
  if(rosterModal.classList.contains('hidden')||!onlineModal.classList.contains('hidden'))return;
  if(!skillCard.hidden){
    if(e.key==='Escape')skillCard.querySelector('button')!.click();
    return;
  }
  const side=e.code.startsWith('Arrow')?1:0;
  if(['KeyA','KeyD','ArrowLeft','ArrowRight'].includes(e.code)){
    const shift=e.code==='KeyA'||e.code==='ArrowLeft'?-1:1;
    const index=cast.findIndex(c=>c.id===draft[side][positions[side]]);
    choose(side,cast[(index+shift+cast.length)%cast.length].id);
    btnApplyRoster.focus();
  }else if(e.code==='Escape'&&started) closeRoster();
  else if(e.key==='Enter'&&!(e.target instanceof HTMLButtonElement))btnApplyRoster.click();
  else return;
  e.preventDefault();e.stopImmediatePropagation();
},true);

btnOpenOnline.addEventListener('click', () => {
  if(location.protocol==='file:'){showToast('离线版仅支持单人和同屏对战');return;}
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

btnFpsMode.addEventListener('click', () => {
  fpsCapMode = fpsCapMode === '120' ? '60' : '120';
  try {
    window.localStorage.setItem(FPS_MODE_STORAGE_KEY, fpsCapMode);
  } catch { /* ignore */ }
  syncToolbarState();
  showToast(
    fpsCapMode === '60'
      ? '已切换 60Hz 原生锁帧模式（招式 1:1 帧感最扎实）'
      : '已切换 120Hz 同相高刷模式（节拍器锁相 + 丝滑插值）',
    2200
  );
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
  touchControls.resetAllInputs();
  matchStats.reset();
  latestSummary = null;
  renderer.clearEmotes();
  activeSession.requestRematch();
  if (activeSession.mode !== 'online') {
    resultOverlay.classList.add('hidden');
    resultShown = false;
  } else {
    resultSubtitle.textContent = '已发送再来一局请求，等待好友确认...';
  }
});

btnSavePoster.addEventListener('click', async () => {
  if (!latestSummary) return;
  const blob = await renderMatchPosterBlob(latestSummary, (id) => getNinjaConfig(id).name);
  if (!blob) {
    showToast('战报图生成失败，请重试', 2000);
    return;
  }
  const fileName = `naruto-fighter-mvp-${Date.now()}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files?: File[] }) => boolean };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        title: `忍界决斗场战报 · ${latestSummary.mvpTitle}`,
        text: latestSummary.mvpSubtitle,
        files: [file],
      });
      return;
    } catch {
      // 用户取消系统分享则自动回落到本地下载
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  showToast('📸 战报图已保存！快发群里炫耀吧', 2400);
});

document.getElementById('btn-result-solo')?.addEventListener('click', () => {
  startLocal('training');openRoster();
});

// ================= 60Hz 固定步长主循环 =================
function advanceMatch(session:ISession){
  const world=session.getWorld();
  if(world.roundTransitionFrames && world.events.some(e=>e.type==='ROUND_END')){
    const ids=world.teams.flatMap(t=>[t.rosterIds[t.activeIndex],t.rosterIds[t.defeatedCount]]);
    prepareActors(ids.map(id=>getNinjaConfig(id).appearance??''));
    touchControls.resetAllInputs();
  }
  if(world.frame===1 || (world.roundTimerFrames===ROUND_TIME_FRAMES && world.roundNumber>1)){
    prepareActors(session.configs.map(c=>c.appearance??''));
  }
  soundEngine.consumeFrame(world,session.configs);
  matchStats.consumeFrame(world);
  renderer.advance(world);
}
let liveFps = 60;
function loop(now: number): void {
  const rawDelta = now - lastTimestamp;
  // 限制单帧增量 <= 50ms，防止切后台或手机瞬时 GC 触发连环追帧卡死！
  const deltaMs = Math.min(50, Math.max(0, rawDelta));
  lastTimestamp = now;
  if (rawDelta > 1 && rawDelta < 100) {
    const instFps = Math.min(240, 1000 / rawDelta);
    liveFps = liveFps * 0.9 + instFps * 0.1;
  }

  if(activeSession.mode!=='online' && (!rosterModal.classList.contains('hidden')||!onlineModal.classList.contains('hidden'))){
    inputManager.sampleP1Bits();inputManager.sampleP2Bits();
    requestAnimationFrame(loop);
    return;
  }
  accumulatorMs += deltaMs;
  // 120Hz 节拍器容差（+0.8ms）：消除 8.33ms×2=16.66ms < 16.667ms 的浮点微差，确保严格 1-0-1-0 均匀出帧！
  const rawDue = Math.floor((accumulatorMs + 0.8) / FIXED_DT_MS);
  const due = Math.min(2, rawDue);
  if (rawDue > 2) accumulatorMs = due * FIXED_DT_MS;
  if (fpsCapMode === '60' && due < 1) {
    requestAnimationFrame(loop);
    return;
  }
  for(let stepIndex=0; stepIndex<due; stepIndex++){
    renderer.captureSnapshot(activeSession.getWorld());
    const online = activeSession instanceof OnlineRoomSession ? activeSession : null;
    const step = online && !online.canSample()
      ? online.consumeFrame()
      : activeSession.tick(inputManager.sampleP1Bits(),inputManager.sampleP2Bits());
    if (step.stepped) advanceMatch(activeSession);
    // Drain at most one extra confirmed frame. Preserve both frames' hit effects.
    if (online?.canCatchUp()) {
      renderer.captureSnapshot(online.getWorld());
      if (online.consumeFrame().stepped) advanceMatch(online);
    }
    accumulatorMs = Math.max(0, accumulatorMs - FIXED_DT_MS);
  }

  const world = activeSession.getWorld();
  const status = activeSession.getStatus();
  const renderAlpha = fpsCapMode === '60' ? 1 : Math.max(0, Math.min(1, accumulatorMs / FIXED_DT_MS));
  renderer.render(world, activeSession.configs, status, renderAlpha, fpsCapMode === '60' ? Math.min(60, liveFps) : liveFps);

  if (due > 0) {
    // 实时同步手机端按键 CD / 奥义豆 / 受击替身高亮状态
    touchControls.syncFighterUi(world.fighters[status.localSlot], world);
  }
  if (!touchControls.isEnabled()) {
    touchControls.syncKeyboardVisual(inputManager.peekP1KeyboardBits());
  }

  if (world.winnerSlot !== null && !resultShown && !world.fighters.some(f=>isExecuting(f,world.frame) || (f.kun && world.frame-f.kun.victory<72))) {
    resultShown = true;
    const summary = matchStats.buildSummary(
      world,
      activeSession.configs,
      getStageDef(renderer.stageId).name
    );
    latestSummary = summary;
    resultOverlay.classList.remove('hidden');
    if (world.winnerSlot === -1) {
      resultTitle.textContent = '平局 DRAW';
      resultSubtitle.textContent = `${summary.stageName} · 历时 ${summary.durationSec} 秒`;
    } else {
      resultTitle.textContent = `P${world.winnerSlot + 1} 胜出!`;
      resultSubtitle.textContent = `${summary.isTeam3v3 ? '3v3 车轮战' : '1v1 单挑'}${summary.isUrf ? ' · ⚡无限火力' : ''} · ${summary.stageName} · ${summary.durationSec} 秒`;
    }
    resultMvpBadge.textContent = `P${summary.mvpSlot + 1} · ${summary.mvpTitle}`;
    resultMvpDesc.textContent = summary.mvpSubtitle;

    const [s1, s2] = summary.players;
    const rows: Array<[string, number, number]> = [
      ['总输出伤害', s1.totalDamage, s2.totalDamage],
      ['最高连击 HIT', s1.maxComboHits, s2.maxComboHits],
      ['单套最高伤害', s1.maxComboDamage, s2.maxComboDamage],
      ['奥义施放次数', s1.ultimatesCast, s2.ultimatesCast],
      ['完美格挡 / 替身', s1.perfectGuards + s1.substitutionsUsed, s2.perfectGuards + s2.substitutionsUsed],
    ];
    resultStatsGrid.innerHTML = rows
      .map(([label, v1, v2]) => {
        const total = Math.max(1, v1 + v2);
        const p1Pct = v1 === 0 && v2 === 0 ? 50 : Math.round((v1 / total) * 100);
        const p2Pct = 100 - p1Pct;
        return (
          `<div class="stat-row">` +
          `<div class="stat-values">` +
          `<span class="stat-p1${v1 >= v2 && v1 > 0 ? ' stat-win' : ''}">${v1}</span>` +
          `<span class="stat-label">${label}</span>` +
          `<span class="stat-p2${v2 >= v1 && v2 > 0 ? ' stat-win' : ''}">${v2}</span>` +
          `</div>` +
          `<div class="stat-bar">` +
          `<i class="stat-fill-p1" style="width:${p1Pct}%"></i>` +
          `<i class="stat-fill-p2" style="width:${p2Pct}%"></i>` +
          `</div>` +
          `</div>`
        );
      })
      .join('');
  } else if (world.winnerSlot === null && resultShown) {
    resultShown = false;
    resultOverlay.classList.add('hidden');
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

