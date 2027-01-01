import { describe, expect, it } from 'vitest';
import { getNinjaConfig } from '../src/content/registry';
import { getIntroBanter, getVictoryBanter } from '../src/content/fighterBanter';
import { sampleCkMotion } from '../src/render/fighters/ckSword';
import {
  cloneWorldState,
  computeWorldHash,
  createInitialWorld,
  InputBit as B,
  stepWorld,
  toFp,
} from '../src/core';

const ck = getNinjaConfig('ck_sword');
const foe = getNinjaConfig('shiqi_young');

function setup(gap = 100) {
  const w = createInitialWorld(ck, foe);
  const [a, b] = w.fighters;
  a.x = toFp(420);
  b.x = a.x + toFp(gap);
  a.chakra = 4;
  const tick = (p1 = 0, p2 = 0) => stepWorld(w, { p1, p2 }, [ck, foe]);
  return { w, a, b, tick };
}

describe('ck设计稿（御剑双形态）专属机制', () => {
  it('一技能御剑环身开启 7 秒御剑态，贴身环绕飞剑持续造成剑气刮伤', () => {
    const { a, b, tick } = setup(65);
    expect(a.ck?.swordFormFrames).toBe(0);
    tick(B.SKILL1);
    expect(a.ck?.swordFormFrames).toBeGreaterThan(400);
    for (let i = 0; i < 40; i++) tick();
    const hpAfterRing = b.hp;
    expect(hpAfterRing).toBeLessThan(b.maxHp);
    // 贴近后环绕飞剑继续周期性刮伤
    b.x = a.x + toFp(50);
    b.invulnFrames = 0;
    for (let i = 0; i < 30; i++) tick();
    expect(b.hp).toBeLessThan(hpAfterRing);
  });

  it('二技能双形态：常态握剑劈出剑气，御剑态自动切换为远程大剑气冲锋（御剑冲霄）', () => {
    // 1. 常态握剑：发射 SWORD_QI 飞行道具
    const s1 = setup(240);
    s1.tick(B.SKILL2);
    expect(s1.a.currentMove).toBe('SKILL2');
    let spawnedQi = false;
    let sawKnockdown = false;
    for (let i = 0; i < 45; i++) {
      s1.tick();
      if (s1.w.projectiles.some((p) => p.kind === 'SWORD_QI')) spawnedQi = true;
      if (s1.b.state === 'KNOCKDOWN') sawKnockdown = true;
    }
    expect(spawnedQi).toBe(true);
    expect(s1.b.hp).toBeLessThan(s1.b.maxHp);
    expect(sawKnockdown).toBe(false);

    // 2. 御剑态：自动执行 SKILL2_B 高速远距冲锋并携带巨大剑气两段命中
    const s2 = setup(230);
    s2.a.ck!.swordFormFrames = 300;
    const startX = s2.a.x;
    let rushHits = 0;
    s2.tick(B.SKILL2);
    expect(s2.a.currentMove).toBe('SKILL2_B');
    for (let i = 0; i < 40; i++) {
      s2.tick();
      rushHits += s2.w.events.filter((e) => e.type === 'HIT' && e.attackerSlot === 0).length;
    }
    expect(s2.a.x - startX).toBeGreaterThan(toFp(140));
    expect(rushHits).toBeGreaterThanOrEqual(2);
  });

  it('常态握剑奥义·太虚巨剑：长前摇长后摇、超高单发伤害且远距容易躲避', () => {
    const { a, b, tick } = setup(115);
    tick(B.ULTIMATE);
    expect(a.currentMove).toBe('ULTIMATE');
    expect(a.chakra).toBe(0);
    // 前摇足够长（第 20 帧时尚未命中，可躲避）
    for (let i = 0; i < 20; i++) tick();
    expect(b.hp).toBe(b.maxHp);
    // 巨剑落下爆发单发高伤
    let maxHit = 0;
    for (let i = 0; i < 90; i++) {
      tick();
      if (b.maxHp - b.hp > maxHit) maxHit = b.maxHp - b.hp;
    }
    expect(maxHit).toBeGreaterThanOrEqual(6000);

    // 走出落点范围可轻松躲掉太虚巨剑
    const dodge = setup(115);
    dodge.tick(B.ULTIMATE);
    for (let i = 0; i < 110; i++) dodge.tick(0, B.RIGHT);
    expect(dodge.b.hp).toBe(dodge.b.maxHp);
  });

  it('御剑奥义·四剑诛仙阵：零后摇瞬发且本体可立即普攻/走位，四剑持续自动打击', () => {
    const { w, a, b, tick } = setup(160);
    a.ck!.swordFormFrames = 300;
    tick(B.ULTIMATE);
    // 零后摇：立刻回到自由态，无任何僵直！
    expect(a.chakra).toBe(0);
    expect(a.state).toBe('IDLE');
    expect(a.currentMove).toBeNull();
    expect(a.ck!.arrayFrames).toBeGreaterThanOrEqual(295);

    // 下一帧即可立即移动/普攻，完全无后摇
    tick(B.RIGHT);
    expect(a.state).toBe('MOVE');

    // 四剑剑阵持续多次打击对手
    let arrayHits = 0;
    for (let i = 0; i < 160; i++) {
      tick();
      arrayHits += w.events.filter((e) => e.type === 'HIT' && e.attackerSlot === 0 && e.isUltimate).length;
    }
    expect(arrayHits).toBeGreaterThanOrEqual(4);
    expect(b.hp).toBeLessThan(b.maxHp - 1500);
  });

  it('一技能可随时手动取消（零后摇立即收剑，不重置冷却），且立即切回常态技能组', () => {
    const { a, tick } = setup(160);
    tick(B.SKILL1);
    expect(a.ck?.swordFormFrames).toBeGreaterThan(400);
    // 施放仅 8 帧（即使仍在施法动作且技能冷却中），再次按一技能可立刻手动取消御剑态！
    for (let i = 0; i < 8; i++) tick();
    const cdBeforeCancel = a.skill1CooldownFrames;
    expect(cdBeforeCancel).toBeGreaterThan(300);

    tick(B.SKILL1);
    expect(a.ck?.swordFormFrames).toBe(0);
    expect(a.state).toBe('IDLE');
    expect(a.currentMove).toBeNull();
    // 取消不会重置冷却
    expect(a.skill1CooldownFrames).toBeLessThanOrEqual(cdBeforeCancel);
    expect(a.skill1CooldownFrames).toBeGreaterThan(250);

    // 取消后下一帧即可零后摇使用常态二技能（裂空剑气，非冲霄）
    tick(B.SKILL2);
    expect(a.currentMove).toBe('SKILL2');
  });

  it('一技能得豆严格封顶为 1 颗：剑环命中或环绕飞剑命中均最多提供 1 颗奥义点', () => {
    // 场景 A：贴脸开启，初始剑环爆发先命中得 1 豆 → 后续环绕飞剑再多段刮伤绝不再额外得豆
    const sA = setup(65);
    sA.a.chakra = 0;
    sA.tick(B.SKILL1);
    for (let i = 0; i < 18; i++) sA.tick();
    expect(sA.a.chakra).toBe(1);
    expect(sA.a.ck?.swordFormPaid).toBe(true);
    sA.b.x = sA.a.x + toFp(48);
    sA.b.invulnFrames = 0;
    const hpBeforeOrbit = sA.b.hp;
    for (let i = 0; i < 80; i++) sA.tick();
    expect(sA.b.hp).toBeLessThan(hpBeforeOrbit);
    expect(sA.a.chakra).toBe(1);

    // 场景 B：远距空开（初始剑环未命中，0 豆）→ 走近由环绕飞剑刮伤触发 1 豆，后续继续刮伤仍封顶 1 豆
    const sB = setup(260);
    sB.a.chakra = 0;
    sB.tick(B.SKILL1);
    for (let i = 0; i < 24; i++) sB.tick();
    expect(sB.a.chakra).toBe(0);
    expect(sB.a.ck?.swordFormPaid).toBe(false);
    sB.b.x = sB.a.x + toFp(48);
    sB.b.invulnFrames = 0;
    for (let i = 0; i < 90; i++) sB.tick();
    expect(sB.a.chakra).toBe(1);
    expect(sB.a.ck?.swordFormPaid).toBe(true);
  });

  it('ck状态参与深拷贝与确定性哈希校验，专属宿敌台词生效', () => {
    const { w, tick } = setup(120);
    tick(B.SKILL1);
    const snap = cloneWorldState(w);
    expect(computeWorldHash(snap)).toBe(computeWorldHash(w));
    snap.fighters[0].ck!.swordFormFrames += 1;
    expect(computeWorldHash(snap)).not.toBe(computeWorldHash(w));
    const snap2 = cloneWorldState(w);
    snap2.fighters[0].ck!.swordFormPaid = !snap2.fighters[0].ck!.swordFormPaid;
    expect(computeWorldHash(snap2)).not.toBe(computeWorldHash(w));

    const [l1, l2] = getIntroBanter('ck_sword', 'jingen');
    expect(l1).toContain('御剑');
    expect(l2).toContain('斩');
    expect(getVictoryBanter('ck_sword', 'shiqi_young')).toContain('剑阵');
  });

  it('32 帧动作曲线在 120Hz 半帧插值下平滑单调连续且覆盖扩展过渡帧', () => {
    const usedPoses = new Set<number>();
    for (const id of ['A1', 'A2', 'A3', 'A4', 'SKILL1', 'SKILL2', 'SKILL2_B', 'ULTIMATE'] as const) {
      const move = ck.moves[id]!;
      for (let t = 0; t < move.totalFrames; t++) {
        const a = sampleCkMotion(id, t);
        const mid = sampleCkMotion(id, t + 0.5);
        const b = sampleCkMotion(id, t + 1);
        usedPoses.add(a.pose);
        for (const k of ['x', 'lift', 'tilt', 'height'] as const) {
          expect(mid[k]).toBeGreaterThanOrEqual(Math.min(a[k], b[k]) - 1e-6);
          expect(mid[k]).toBeLessThanOrEqual(Math.max(a[k], b[k]) + 1e-6);
        }
      }
    }
    // 确认真正播放了扩展过渡图集（索引 >= 16）中的过渡帧
    expect([...usedPoses].filter((p) => p >= 16).length).toBeGreaterThanOrEqual(10);
  });

  it('御剑态奥义「四剑诛仙阵」击杀敌人返还 1 颗奥义豆', () => {
    const pair: [typeof ck, typeof foe] = [ck, foe];
    const world = createInitialWorld(...pair);
    const [a, b] = world.fighters;
    a.x = toFp(400);
    b.x = toFp(500);
    a.chakra = 4;
    // 先开 1 技能进入御剑态
    stepWorld(world, { p1: B.SKILL1, p2: 0 }, pair);
    for (let i = 0; i < 16; i++) {
      stepWorld(world, { p1: 0, p2: 0 }, pair);
    }
    expect(a.ck!.swordFormFrames).toBeGreaterThan(0);
    a.chakra = 4;
    b.hp = 600;
    // 瞬发四剑诛仙阵，消耗 4 豆 -> 0 豆，剑阵击杀后返还 1 豆
    stepWorld(world, { p1: B.ULTIMATE, p2: 0 }, pair);
    expect(a.chakra).toBe(0);
    for (let i = 0; i < 40 && b.state !== 'KO'; i++) {
      stepWorld(world, { p1: 0, p2: 0 }, pair);
    }
    expect(b.state).toBe('KO');
    expect(a.chakra).toBe(1);
  });
});
