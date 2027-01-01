import { outbound } from '../core/basketball';
import {
  FIXED_FPS,
  MAX_CHAKRA,
  OPENING_FRAMES,
  PROTECTION_DAMAGE_THRESHOLD,
  RED_PROTECTION_WARN_DAMAGE_THRESHOLD,
  SUB_CHAKRA_COST,
  YELLOW_PROTECTION_DAMAGE_THRESHOLD,
} from '../core/constants';
import { readyLink } from '../core/skillChains';
import { reachableDagger } from '../core/dagger';
import { getScrollDef } from '../core/scrolls';
import type { FighterEntity, NinjaConfig, WorldState } from '../core/types';
import type { SessionStatusInfo } from '../net/types';

// Source rectangles in the 1536 by 1024 transparent portrait atlas.
const portraits:Record<string,number[]> = {
  shiqi_young:[100,136,348], goudie_puppy:[545,263,325], waigua_puppy:[1040,285,337]
};
const newcomers:Record<string,HTMLImageElement>={}
if(typeof Image!=='undefined'){
  for(const [id,url] of Object.entries({goudie_prince:'/assets/fighters/goudie-prince-bust.png',goudie_adult:'/assets/fighters/goudie-adult-bust.png',ck_sword:'/assets/fighters/ck-sword-bust.png',maodie:'/assets/MAODIE.png',jingen:'/assets/fighters/jingen-scythe.png',taidi_panda:'/assets/fighters/taidi_panda.png',sikong_thunder:'/assets/fighters/sikong_thunder.png',bohe_cat:'/assets/BOHE_CAT.png',xiaoheizi_kun:'/assets/XIAOHEIZI_KUN.png',naiwa_frog:'/assets/NAIWA_FROG.png',goujun_bear:'/assets/GOUJUN_BEAR.png',haha_puppy:'/assets/haha.png',gouye_puppy:'/assets/gouye.png'})){
    const img=new Image()
    img.src=url
    newcomers[id]=img
  }
}
const snow = typeof Image!=='undefined' ? new Image() : null;
if(snow) snow.src='/assets/wanzi.png';
const atlas = typeof Image!=='undefined' ? new Image() : null;
if(atlas) atlas.src='/assets/roster.png';
export function drawPortrait(ctx:CanvasRenderingContext2D,id:string,x:number,y:number,size:number){
  const portrait=newcomers[id]
  if(portrait?.naturalWidth){
    if(id==='sikong_thunder'){
      const w=portrait.naturalWidth,h=portrait.naturalHeight
      ctx.drawImage(portrait,w*.08,h*.04,w*.84,h*.84,x,y,size,size)
      return
    }
    if(id==='ck_sword'){
      const s=portrait.naturalWidth*.47;
      ctx.drawImage(portrait,portrait.naturalWidth*.302,0,s,s,x,y,size,size);
      return
    }
    if(id==='goudie_adult'){
      const s=portrait.naturalWidth*.53;
      ctx.drawImage(portrait,(portrait.naturalWidth-s)/2,0,s,s,x,y,size,size);
      return
    }
    if(id==='goudie_prince'){
      const s=portrait.naturalWidth*.49;
      ctx.drawImage(portrait,(portrait.naturalWidth-s)/2,0,s,s,x,y,size,size);
      return
    }
    if(id==='jingen'){
      const s=portrait.naturalWidth*.47;
      ctx.drawImage(portrait,portrait.naturalWidth*.207,0,s,s,x,y,size,size);
      return
    }
    if(id==='maodie'){ctx.drawImage(portrait,88,335,198,198,x,y,size,size);return;}
    if(id==='taidi_panda'){
      const w=portrait.naturalWidth,h=portrait.naturalHeight
      ctx.drawImage(portrait,w*.18,h*.08,w*.64,h*.64,x,y,size,size)
      return
    }
    if(id==='bohe_cat'){
      ctx.drawImage(portrait,63,295,136,136,x,y,size,size)
      return
    }
    if(id==='xiaoheizi_kun'){
      ctx.drawImage(portrait,53,281,152,152,x,y,size,size)
      return
    }
    if(id==='naiwa_frog'){
      ctx.drawImage(portrait,45,10,224,224,x,y,size,size)
      return
    }
    if(id==='goujun_bear'){
      ctx.drawImage(portrait,108,15,200,200,x,y,size,size)
      return
    }
    const d=portrait.naturalWidth*.65
    ctx.drawImage(portrait,0,0,d,d,x,y,size,size)
    return
  }
  if(id==='wanzi_puppy' && snow?.naturalWidth){
    ctx.drawImage(snow,80,0,815,815,x,y,size,size);
    return;
  }
  if(!atlas?.naturalWidth || !portraits[id])return;
  const [sx,sy,w]=portraits[id];
  ctx.drawImage(atlas,sx,sy,w,w,x,y,size,size);
}

const hudGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  {
    width: number;
    shade: CanvasGradient;
    hpLeftOk: CanvasGradient;
    hpLeftLow: CanvasGradient;
    hpRightOk: CanvasGradient;
    hpRightLow: CanvasGradient;
  }
>();

function getHudGradients(ctx: CanvasRenderingContext2D, canvasWidth: number) {
  const cached = hudGradientCache.get(ctx);
  if (cached && cached.width === canvasWidth) return cached;
  const shade = ctx.createLinearGradient(0, 0, 0, 99);
  shade.addColorStop(0, '#041325ee');
  shade.addColorStop(1, '#04132500');
  const barW = 312;
  const leftX = 18 + 48 + 10;
  const rightX = canvasWidth - 18 - 48 - 10 - barW;
  const makeHpGrad = (x0: number, ok: boolean) => {
    const g = ctx.createLinearGradient(x0, 26, x0 + barW, 26);
    if (ok) {
      g.addColorStop(0, '#0f9586');
      g.addColorStop(1, '#5de6c1');
    } else {
      g.addColorStop(0, '#ef4444');
      g.addColorStop(1, '#f97316');
    }
    return g;
  };
  const entry = {
    width: canvasWidth,
    shade,
    hpLeftOk: makeHpGrad(leftX, true),
    hpLeftLow: makeHpGrad(leftX, false),
    hpRightOk: makeHpGrad(rightX, true),
    hpRightLow: makeHpGrad(rightX, false),
  };
  hudGradientCache.set(ctx, entry);
  return entry;
}

function drawPlayerBar(
  ctx: CanvasRenderingContext2D,
  fighter: FighterEntity,
  config: NinjaConfig,
  side: 'left' | 'right',
  canvasWidth: number,
  isLocal: boolean,
  world: WorldState
): void {
  const avatarSize = 48;
  const barW = 312;
  const barH = 20;
  const margin = 18;
  const y = 26;

  const avatarX = side === 'left' ? margin : canvasWidth - margin - avatarSize;
  const avatarY = 14;
  const barX =
    side === 'left'
      ? avatarX + avatarSize + 10
      : avatarX - 10 - barW;
  const hpRatio = Math.max(0, fighter.hp / fighter.maxHp);

  ctx.save();

  // 角色头像框（接入立绘）
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 10);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.clip();

  drawPortrait(ctx,config.id,avatarX,avatarY,avatarSize);
  ctx.restore();

  const isThunderAwaken = config.id === 'sikong_thunder' && fighter.berserkFrames > 0;
  const isRedProt =
    fighter.protectionActive || fighter.protectionDamage >= RED_PROTECTION_WARN_DAMAGE_THRESHOLD;
  const isYellowProt =
    !isRedProt && fighter.protectionDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD;

  // 火影式头像框黄保/红保闪烁预警光圈（零 shadowBlur，120Hz 轻量绘制）
  if (isRedProt || isYellowProt) {
    const pulse = 0.55 + 0.45 * Math.sin(world.frame * (isRedProt ? 0.34 : 0.22));
    ctx.strokeStyle = isRedProt
      ? `rgba(239, 68, 68, ${(0.35 + pulse * 0.55).toFixed(2)})`
      : `rgba(250, 204, 21, ${(0.32 + pulse * 0.52).toFixed(2)})`;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(avatarX - 3, avatarY - 3, avatarSize + 6, avatarSize + 6, 12);
    ctx.stroke();
  }

  ctx.strokeStyle = isRedProt
    ? '#ef4444'
    : isYellowProt
      ? '#facc15'
      : isThunderAwaken
        ? '#38bdf8'
        : fighter.berserkFrames > 0
          ? '#ef4444'
          : fighter.empoweredBasicFrames > 0
            ? '#facc15'
            : fighter.slot === 0
              ? '#f97316'
              : '#38bdf8';
  ctx.lineWidth = isRedProt || isYellowProt || fighter.berserkFrames > 0 ? 3 : 2.5;
  ctx.beginPath();
  ctx.roundRect(avatarX, avatarY, avatarSize, avatarSize, 10);
  ctx.stroke();

  // 名称与状态提示（无刀 / 强化平A / 雷霆之力 / 红眼狂暴 / 加速 / 减速）
  ctx.font = 'bold 13px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = isThunderAwaken
    ? '#7dd3fc'
    : fighter.berserkFrames > 0
      ? '#fca5a5'
      : fighter.slowFrames > 0
        ? '#7dd3fc'
        : '#f8fafc';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  const tag = isLocal ? ' [你]' : '';
  const thrust=!!reachableDagger(fighter,world.groundItems);
  const statusTag = thrust ? ' · ★瞬刺就绪' : fighter.ck && fighter.ck.arrayFrames > 0 ? ` · ✦四剑阵 ${Math.ceil(fighter.ck.arrayFrames / FIXED_FPS)}s` : fighter.ck && fighter.ck.swordFormFrames > 0 ? ` · ⚔御剑态 ${Math.ceil(fighter.ck.swordFormFrames / FIXED_FPS)}s` : fighter.empoweredBasicFrames > 0 && fighter.ultEmpoweredBasicFrames > 0 ? ` · ★★双雷强化A叠加 ${Math.ceil(fighter.ultEmpoweredBasicFrames / FIXED_FPS)}s` : fighter.berserkFrames > 0
    ? (isThunderAwaken
        ? ` · ⚡雷霆之力 ${Math.ceil(fighter.berserkFrames / FIXED_FPS)}s`
        : ` · ★红眼狂暴 ${Math.ceil(fighter.berserkFrames / FIXED_FPS)}s`)
    : fighter.speedBoostFrames > 0
      ? ` · ⚡外挂加速 ${Math.ceil(fighter.speedBoostFrames / FIXED_FPS)}s`
      : fighter.slowFrames > 0
        ? ` · ❄寒气减速 ${Math.ceil(fighter.slowFrames / FIXED_FPS)}s`
        : fighter.weaponDropped
          ? ' · 靠近短刀按A'
          : fighter.empoweredBasicFrames > 0
            ? ' · ★强化平A就绪'
            : '';
  ctx.fillText(
    `${config.name}（${config.title}）${tag}${statusTag}`,
    side === 'left' ? barX : barX + barW,
    y - 7
  );

  // 血条背景
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(barX - 2, y - 2, barW + 4, barH + 4);

  // 血条填充（复用预缓存渐变，零每帧对象分配）
  const grads = getHudGradients(ctx, canvasWidth);
  ctx.fillStyle =
    side === 'left'
      ? hpRatio > 0.35
        ? grads.hpLeftOk
        : grads.hpLeftLow
      : hpRatio > 0.35
        ? grads.hpRightOk
        : grads.hpRightLow;
  const fillW = Math.round(barW * hpRatio);
  if (side === 'left') {
    ctx.fillRect(barX, y, fillW, barH);
  } else {
    ctx.fillRect(barX + (barW - fillW), y, fillW, barH);
  }

  // 血量数字（使用轻量深色描边替代高耗 shadowBlur，移动端 120Hz 零卡顿）
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#001828';
  ctx.textAlign = side === 'left' ? 'right' : 'left';
  const hpText = `${fighter.hp} / ${fighter.maxHp}`;
  const hpTextX = side === 'left' ? barX + barW - 6 : barX + 6;
  ctx.fillText(hpText, hpTextX + 1, y + 15);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(hpText, hpTextX, y + 14);

  // 血条下方细保护进度条（白 → 黄保 5200 → 临红 6600 → 红保 7800）
  if (fighter.protectionActive || fighter.protectionDamage > 0) {
    const protY = y + barH + 3;
    const protH = 3;
    const protRatio = fighter.protectionActive
      ? 1
      : Math.min(1, fighter.protectionDamage / PROTECTION_DAMAGE_THRESHOLD);
    const protFillW = Math.round(barW * protRatio);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(barX, protY, barW, protH);
    ctx.fillStyle = isRedProt ? '#ef4444' : isYellowProt ? '#facc15' : '#e2e8f0';
    if (side === 'left') {
      ctx.fillRect(barX, protY, protFillW, protH);
    } else {
      ctx.fillRect(barX + (barW - protFillW), protY, protFillW, protH);
    }
    const yellowTickRatio = YELLOW_PROTECTION_DAMAGE_THRESHOLD / PROTECTION_DAMAGE_THRESHOLD;
    const tickX =
      side === 'left'
        ? barX + Math.round(barW * yellowTickRatio)
        : barX + barW - Math.round(barW * yellowTickRatio);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.fillRect(tickX, protY - 1, 1, protH + 2);
  }

  // 4 颗奥义豆（查克拉豆）
  const beanY = y + barH + 14;
  for (let i = 0; i < MAX_CHAKRA; i++) {
    const bx = side === 'left' ? barX + 10 + i * 22 : barX + barW - 10 - i * 22;
    ctx.beginPath();
    ctx.arc(bx, beanY, 6.5, 0, Math.PI * 2);
    if (i < fighter.chakra) {
      ctx.fillStyle = fighter.chakra >= MAX_CHAKRA && !fighter.ultimateCooldownFrames ? '#38bdf8' : '#facc15';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // 技能、替身与秘卷 CD 徽章
  const scrollDef = getScrollDef(fighter.scrollId);
  const badges = [
    {
      label: fighter.weaponDropped ? '无刀' : '1技',
      cd: fighter.skill1CooldownFrames,
      color: fighter.weaponDropped ? '#64748b' : '#38bdf8',
    },
    fighter.skill2Stage2Frames>0 ? {label:'扫尾'+(fighter.skill2Stage2Frames/60).toFixed(1),cd:0,color:'#ffda64'} : { label: '2技', cd: fighter.skill2CooldownFrames, color: '#a855f7' },
    { label: fighter.subCooldownFrames === 0 && fighter.chakra < SUB_CHAKRA_COST ? '缺豆' : '替身', cd: fighter.subCooldownFrames, color: fighter.subCooldownFrames === 0 && fighter.chakra < SUB_CHAKRA_COST ? '#657288' : '#f97316' },
    { label: scrollDef.shortName, cd: fighter.scrollCooldownFrames, color: scrollDef.color },
    { label: '奥义', cd: fighter.ultimateCooldownFrames, color: fighter.chakra >= MAX_CHAKRA ? '#ffcf58' : '#657288' },
  ];

  const route=readyLink(world,fighter);
  if(route){
    const next=badges[route.to==='SKILL1'?0:1];
    next.color='#ffda64';
    next.label=route.label;
  }
  if(fighter.jingen){
    const j=fighter.jingen;
    const gainAge=world.frame-j.gainAt;
    const prompt=j.swapFrames?'勾月 '+(j.swapFrames/FIXED_FPS).toFixed(1):
      fighter.currentMove==='A3' && j.bodyHit?'接挑月':'';
    if(prompt || (gainAge>=0 && gainAge<34)){
      ctx.save();
      const x=side==='left'?barX+43:barX+barW-43;
      ctx.textAlign='center';ctx.font='bold 12px sans-serif';
      ctx.lineWidth=3;ctx.strokeStyle='#07152a';
      ctx.fillStyle=prompt?'#8beaff':'#ffe58c';
      const msg=prompt || j.gainSource+' +1豆';
      ctx.strokeText(msg,x,beanY+25);ctx.fillText(msg,x,beanY+25);
      ctx.restore();
    }
    if(j.window)badges[0].label=(j.stage+1)+'段 '+(j.window/60).toFixed(1);
    if(j.life)badges[1]={label:'换影 '+(j.life/60).toFixed(1),cd:0,color:'#8deaff'};
  }
  if(world.fighters[1-fighter.slot].jingen && fighter.hp>0 && fighter.hp*5<fighter.maxHp){
    ctx.save();ctx.fillStyle='#ffca6b';ctx.font='bold 13px serif';ctx.textAlign='center';
    ctx.fillText('斩',avatarX+24,avatarY+62);ctx.restore();
  }
  if(outbound(world,fighter))badges[1]={label:'召回',cd:0,color:'#67e8f9'};
  if(fighter.ck && fighter.ck.swordFormFrames>0){
    badges[0]={label:'收剑 '+(fighter.ck.swordFormFrames/FIXED_FPS).toFixed(0)+'s',cd:0,color:'#fde047'};
    if(fighter.skill2CooldownFrames===0)badges[1]={label:'冲霄',cd:0,color:'#38bdf8'};
  }
  badges.forEach((b, idx) => {
    const bw = 39;
    const bh = 20;
    const gap = 3;
    const bx =
      side === 'left'
        ? barX + 102 + idx * (bw + gap)
        : barX + barW - 102 - (idx + 1) * bw - idx * gap;
    const by = y + barH + 4;

    ctx.fillStyle = '#051427be';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = b.cd>0?'#657288':b.color;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.font = 'bold 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = b.cd > 0 ? '#f4b79c' : b.label === '缺豆' ? '#94a3b8' : '#ecf9ff';
    const text = b.cd > 0 ? `${Math.ceil(b.cd / FIXED_FPS)}s` : b.label;
    ctx.fillText(text, bx + bw / 2, by + 14);
  });

  ctx.restore();
}

export function renderHud(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  configs: [NinjaConfig, NinjaConfig],
  status: SessionStatusInfo,
  canvasWidth: number,
  canvasHeight: number,
  liveFps = 60
): void {
  const { shade } = getHudGradients(ctx, canvasWidth);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, canvasWidth, 99);
  drawPlayerBar(ctx, world.fighters[0], configs[0], 'left', canvasWidth, status.localSlot === 0, world);
  drawPlayerBar(
    ctx,
    world.fighters[1],
    configs[1],
    'right',
    canvasWidth,
    status.mode === 'online' && status.localSlot === 1,
    world
  );

  // 练功房实时连招与单套伤害统计浮板
  if (status.mode === 'practice' && status.comboStats) {
    const cs = status.comboStats;
    const px = 18;
    const py = 118;
    const pw = 186;
    const ph = 78;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 17, 34, 0.82)';
    ctx.strokeStyle = 'rgba(237, 198, 138, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('练功房 · 实时连招统计', px + 10, py + 17);

    const activeHits = cs.currentHits > 0 ? cs.currentHits : cs.lastComboHits;
    const activeDmg = cs.currentHits > 0 ? cs.currentDamage : cs.lastComboDamage;
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = cs.currentHits > 0 ? '#38bdf8' : '#cbd5e1';
    ctx.fillText(`本套: ${activeHits} 连 / ${activeDmg} 伤`, px + 10, py + 39);
    ctx.fillStyle = '#86efac';
    ctx.fillText(`最高: ${cs.maxHits} 连 / ${cs.maxComboDamage} 伤`, px + 10, py + 58);
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('按 O 放秘卷 · 顶部可切木桩/无CD', px + 10, py + 72);
    ctx.restore();
  }

  // 中央回合倒计时
  const seconds = Math.ceil(world.roundTimerFrames / FIXED_FPS);
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.beginPath();ctx.moveTo(436,0);ctx.lineTo(524,0);ctx.lineTo(508,48);ctx.lineTo(480,56);ctx.lineTo(452,48);ctx.closePath();ctx.fill();
  ctx.strokeStyle = '#e6ba75';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = 'italic 900 29px Georgia';
  ctx.fillStyle = seconds <= 10 ? '#f87171' : '#fef08a';
  ctx.textAlign = 'center';
  ctx.fillText(String(seconds).padStart(2, '0'), canvasWidth / 2, 35);
  if (world.matchRule === 'URF') {
    ctx.font = '900 10px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText('⚡无限火力', canvasWidth / 2, 51);
  }
  ctx.restore();

  if(world.teams[0].rosterIds.length>1){
    ctx.save();
    for(const side of [0,1] as const){
      const team=world.teams[side];
      team.rosterIds.forEach((id,i)=>{
        const x=side?canvasWidth-48-i*36:18+i*36;
        const y=80;
        const out=i<team.defeatedCount;
        ctx.fillStyle='#071525eb';ctx.fillRect(x,y,30,30);
        ctx.globalAlpha=out?.3:1;
        drawPortrait(ctx,id,x,y,30);
        ctx.globalAlpha=1;
        ctx.strokeStyle=i===team.activeIndex&&!out?'#ffdb79':'#8294aa';
        ctx.lineWidth=i===team.activeIndex?2:1;
        ctx.strokeRect(x,y,30,30);
        if(out){
          ctx.strokeStyle='#ff614b';ctx.lineWidth=3;ctx.beginPath();
          ctx.moveTo(x+6,y+6);ctx.lineTo(x+24,y+24);
          ctx.moveTo(x+6,y+24);ctx.lineTo(x+24,y+6);ctx.stroke();
        }
      });
    }
    ctx.textAlign='center';ctx.fillStyle='#ffe9ba';ctx.font='bold 15px sans-serif';
    ctx.fillText('第 '+world.roundNumber+' 局',canvasWidth/2,75);
    if(world.roundTransitionFrames){
      const winner=world.pendingRoundWinner;
      const bg=ctx.createLinearGradient(120,0,840,0);
      bg.addColorStop(0,'#06102000');bg.addColorStop(.24,'#061020ef');
      bg.addColorStop(.76,'#061020ef');bg.addColorStop(1,'#06102000');
      ctx.fillStyle=bg;ctx.fillRect(120,166,720,105);
      ctx.fillStyle='#ffdd95';ctx.font='900 32px KaiTi,serif';
      ctx.fillText(winner===-1?'本局平手':'P'+(Number(winner)+1)+' 拿下第 '+world.roundNumber+' 局',480,209);
      ctx.font='bold 18px sans-serif';ctx.fillStyle='white';
      ctx.fillText(winner===-1?'双方换人 · 下位登场':'胜者留场回复 15% 生命  ·  下位登场',480,247);
    }
    ctx.restore();
  }

  // 连击大字
  const p2Combo = world.fighters[1].comboCount;
  if (p2Combo >= 2) {
    drawComboBanner(
      ctx,
      44,
      130,
      p2Combo,
      world.fighters[1].protectionActive,
      world.fighters[1].protectionDamage,
      'left'
    );
  }
  const p1Combo = world.fighters[0].comboCount;
  if (p1Combo >= 2) {
    drawComboBanner(
      ctx,
      canvasWidth - 44,
      130,
      p1Combo,
      world.fighters[0].protectionActive,
      world.fighters[0].protectionDamage,
      'right'
    );
  }

  // 右下角实时刷新率徽标（120Hz 高刷屏自动亮绿显标）
  const roundedFps = Math.max(1, Math.round(liveFps));
  ctx.save();
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'right';
  const fpsTag = roundedFps >= 95 ? `${roundedFps} FPS · 120Hz` : `${roundedFps} FPS`;
  const fpsY = status.mode === 'online' ? canvasHeight - 28 : canvasHeight - 10;
  ctx.fillStyle = 'rgba(7, 23, 40, 0.62)';
  const tw = ctx.measureText(fpsTag).width + 12;
  ctx.beginPath();
  ctx.roundRect(canvasWidth - tw - 10, fpsY - 11, tw, 15, 4);
  ctx.fill();
  ctx.fillStyle = roundedFps >= 95 ? '#4ade80' : '#7dd3fc';
  ctx.fillText(fpsTag, canvasWidth - 16, fpsY);
  ctx.restore();

  if (world.openingFrames) drawOpening(ctx, world, canvasWidth, canvasHeight);
  if(status.mode!=='online')return;
  ctx.save();
  ctx.fillStyle='#071728bf';ctx.fillRect(0,canvasHeight-23,canvasWidth,23);
  ctx.fillStyle='#fff';ctx.font='12px sans-serif';ctx.textAlign='left';
  ctx.fillText('房间 '+status.roomCode+'  ·  '+(status.pingMs??'—')+' ms',14,canvasHeight-7);
  if (status.waitingForFrame) {
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'right';
    ctx.fillText('等待远端输入帧同步...', canvasWidth - 12, canvasHeight - 8);
  }
  ctx.restore();
}

function drawComboBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hits: number,
  protection: boolean,
  comboDamage: number,
  align: 'left' | 'right'
): void {
  const redWarn = !protection && comboDamage >= RED_PROTECTION_WARN_DAMAGE_THRESHOLD;
  const yellowProt = !protection && !redWarn && comboDamage >= YELLOW_PROTECTION_DAMAGE_THRESHOLD;
  ctx.save();
  ctx.textAlign = align;
  ctx.font = '900 34px "Segoe UI", sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  const label = `${hits} HIT`;
  ctx.strokeText(label, x, y);
  ctx.fillStyle = protection || redWarn ? '#f87171' : '#facc15';
  ctx.fillText(label, x, y);

  if (protection || redWarn || yellowProt) {
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = protection || redWarn ? '#fca5a5' : '#fde047';
    ctx.fillText(protection ? '红保触发' : redWarn ? '临近红保' : '黄保减伤', x, y + 18);
  }
  ctx.restore();
}

function drawOpening(ctx: CanvasRenderingContext2D, world: WorldState, w: number, h: number) {
  const left = world.openingFrames - world.frame;
  const live = left <= 0;
  if (left <= -24) return;
  const elapsed = OPENING_FRAMES - left;
  const age = live ? -left : ((elapsed % FIXED_FPS) + FIXED_FPS) % FIXED_FPS;
  const scale = 1 + .2 * Math.max(0, 1 - age / 10) ** 2;
  ctx.save();
  ctx.translate(w / 2, h * .41);
  ctx.scale(scale, scale);
  ctx.globalAlpha = live ? Math.min(1, (24 - age) / 12) : 1;
  if (!live) {
    ctx.fillStyle = 'rgba(7,15,32,.78)';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffce76';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 56, -Math.PI / 2, Math.PI * (1.5 - 2 * age / FIXED_FPS));
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = live ? 'italic 900 56px sans-serif' : '900 80px sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#151528';
  const label = live ? 'FIGHT!' : String(Math.ceil(left / FIXED_FPS));
  const gold = ctx.createLinearGradient(0, -30, 0, 32);
  gold.addColorStop(0, '#fff9df');
  gold.addColorStop(1, '#ffad40');
  ctx.fillStyle = gold;
  ctx.strokeText(label, 0, 3);
  ctx.fillText(label, 0, 3);
  ctx.restore();
}
