import { describe, expect, it } from 'vitest';
import { getNinjaConfig } from '../src/content/registry';
import { getIntroBanter, getVictoryBanter } from '../src/content/fighterBanter';
import { sampleGdpMotion } from '../src/render/fighters/goudiePrince';
import {
  ARENA_WIDTH_PX,
  cloneWorldState,
  computeWorldHash,
  createInitialWorld,
  InputBit as B,
  stepWorld,
  toFp,
} from '../src/core';

const gdp = getNinjaConfig('goudie_prince');
const foe = getNinjaConfig('shiqi_young');

function setup(gap = 120) {
  const w = createInitialWorld(gdp, foe);
  const [a, b] = w.fighters;
  a.x = toFp(420);
  b.x = a.x + toFp(gap);
  a.chakra = 4;
  const tick = (p1 = 0, p2 = 0) => stepWorld(w, { p1, p2 }, [gdp, foe]);
  return { w, a, b, tick };
}

describe('狗爹（太子）（龙纹御剑）专属机制', () => {
  it('1技能·三剑护驾：召唤 3 把御剑环绕自身，点平A自动发射御剑命中敌人', () => {
    const { w, a, b, tick } = setup(210);
    tick(B.SKILL1);
    expect(a.prince?.swords).toBe(3);
    expect(a.prince?.charge).toBe(1);
    // 等待收招后点平A，自动发射 1 把御剑飞行道具并扣减剩余御剑数
    for (let i = 0; i < 24; i++) tick();
    tick(B.ATTACK);
    expect(a.prince?.swords).toBe(2);
    expect(w.projectiles.some((p) => p.kind === 'PRINCE_SWORD')).toBe(true);
    let maxAirY = 0;
    let sawHitstun = false;
    let sawKnockdown = false;
    for (let i = 0; i < 40; i++) {
      tick();
      if (b.y > maxAirY) maxAirY = b.y;
      if (b.state === 'HITSTUN') sawHitstun = true;
      if (b.state === 'KNOCKDOWN') sawKnockdown = true;
    }
    expect(b.hp).toBeLessThan(b.maxHp);
    // 防回归：飞剑命中地面敌人只触发硬直，绝不击飞上天，也绝不立即倒地
    expect(maxAirY).toBe(0);
    expect(sawHitstun).toBe(true);
    expect(sawKnockdown).toBe(false);
    expect(b.y).toBe(0);
  });

  it('被动蓄满 3 层强化 1 技·五剑御守：召唤 5 把御剑并开启皇室防御护盾（减伤 35%）', () => {
    const sNorm = setup(60);
    sNorm.b.x = sNorm.a.x + toFp(55);
    // 先测无护盾承受对手 A1 的伤害
    sNorm.tick(0, B.ATTACK);
    for (let i = 0; i < 12; i++) sNorm.tick();
    const dmgNormal = sNorm.a.maxHp - sNorm.a.hp;

    // 再测 3 层蓄满后施放强化 1 技：获得 5 把御剑 + 护盾，承受同款 A1 伤害显著降低约 35%
    const sDef = setup(60);
    sDef.a.prince!.charge = 3;
    sDef.tick(B.SKILL1);
    expect(sDef.a.currentMove).toBe('SKILL1_B');
    expect(sDef.a.prince?.charge).toBe(0);
    expect(sDef.a.prince?.swords).toBe(5);
    expect(sDef.a.prince?.defenseFrames).toBeGreaterThanOrEqual(350);
    for (let i = 0; i < 26; i++) sDef.tick();
    sDef.b.x = sDef.a.x + toFp(55);
    sDef.b.state = 'IDLE';
    sDef.b.hitstunFrames = 0;
    sDef.b.invulnFrames = 0;
    sDef.tick(0, B.ATTACK);
    for (let i = 0; i < 12; i++) sDef.tick();
    const dmgShielded = sDef.a.maxHp - sDef.a.hp;
    expect(dmgNormal).toBeGreaterThan(0);
    expect(dmgShielded).toBeLessThan(Math.trunc((dmgNormal * 75) / 100));
  });

  it('2技能·镇地剑痕：常态发射 1 道剑痕，强化版发射上中下 3 道并行剑痕', () => {
    // 常态：1 道剑痕
    const s1 = setup(240);
    s1.tick(B.SKILL2);
    expect(s1.a.currentMove).toBe('SKILL2');
    for (let i = 0; i < 12; i++) s1.tick();
    expect(s1.w.projectiles.filter((p) => p.kind === 'PRINCE_SCAR').length).toBe(1);

    // 强化：3 道剑痕（上中下覆盖 Z 轴）
    const s2 = setup(240);
    s2.a.prince!.charge = 3;
    s2.tick(B.SKILL2);
    expect(s2.a.currentMove).toBe('SKILL2_B');
    expect(s2.a.prince?.charge).toBe(0);
    for (let i = 0; i < 12; i++) s2.tick();
    const scars = s2.w.projectiles.filter((p) => p.kind === 'PRINCE_SCAR');
    expect(scars.length).toBe(3);
    // 即使敌人在偏上 Z 轴（-50px）也能被三道剑痕命中
    s2.b.z = s2.a.z - toFp(50);
    for (let i = 0; i < 35; i++) s2.tick();
    expect(s2.b.hp).toBeLessThan(s2.b.maxHp);
  });

  it('3技能·御龙拔剑斩：破霸体抓取 + 拔剑终结；强化版分出 2 分身一起进攻大幅增伤', () => {
    // 常态 3 技
    const sNorm = setup(130);
    sNorm.b.scrollArmorFrames = 60; // 给对手挂霸体，验证抓取可破霸体！
    sNorm.tick(B.ULTIMATE);
    expect(sNorm.a.prince?.empoweredCast).toBe(false);
    for (let i = 0; i < 190; i++) sNorm.tick();
    const dmgNorm = sNorm.b.maxHp - sNorm.b.hp;
    expect(dmgNorm).toBe(4800);

    // 强化 3 技（2 分身协同抓取 + 拔剑，无连击衰减全额 6450）
    const sEmp = setup(130);
    sEmp.a.prince!.charge = 3;
    sEmp.tick(B.ULTIMATE);
    expect(sEmp.a.prince?.empoweredCast).toBe(true);
    expect(sEmp.a.prince?.charge).toBe(0);
    for (let i = 0; i < 210; i++) sEmp.tick();
    const dmgEmp = sEmp.b.maxHp - sEmp.b.hp;
    expect(dmgEmp).toBe(6450);
  });

  it('镜像对称、哈希校验、三代狗爹宿敌台词与 120Hz 单调曲线全部通过', () => {
    const w = createInitialWorld(gdp, gdp);
    w.fighters[0].prince!.charge = 3;
    w.fighters[1].prince!.charge = 3;
    stepWorld(w, { p1: B.SKILL1, p2: B.SKILL1 }, [gdp, gdp]);
    const snap = cloneWorldState(w);
    expect(computeWorldHash(snap)).toBe(computeWorldHash(w));
    snap.fighters[0].prince!.swords -= 1;
    expect(computeWorldHash(snap)).not.toBe(computeWorldHash(w));

    for (let i = 0; i < 24; i++) stepWorld(w, { p1: 0, p2: 0 }, [gdp, gdp]);
    expect(w.fighters[0].prince?.swords).toBe(w.fighters[1].prince?.swords);
    expect(w.fighters[0].x).toBe(toFp(ARENA_WIDTH_PX) - w.fighters[1].x);

    const [l1, l2] = getIntroBanter('goudie_prince', 'goudie_adult');
    expect(l1).toContain('五剑');
    expect(l2).toContain('太子');
    expect(getVictoryBanter('goudie_prince', 'goudie_adult')).toContain('御剑');

    const usedPoses = new Set<number>();
    for (const id of ['A1', 'A2', 'A3', 'A4', 'A5', 'SKILL1', 'SKILL1_B', 'SKILL2', 'SKILL2_B', 'ULTIMATE'] as const) {
      const move = gdp.moves[id]!;
      for (let t = 0; t < move.totalFrames; t++) {
        const a = sampleGdpMotion(id, t);
        const mid = sampleGdpMotion(id, t + 0.5);
        const b = sampleGdpMotion(id, t + 1);
        usedPoses.add(a.pose);
        for (const k of ['x', 'lift', 'tilt', 'height'] as const) {
          expect(mid[k]).toBeGreaterThanOrEqual(Math.min(a[k], b[k]) - 1e-6);
          expect(mid[k]).toBeLessThanOrEqual(Math.max(a[k], b[k]) + 1e-6);
        }
      }
    }
    expect([...usedPoses].filter((p) => p >= 16).length).toBeGreaterThanOrEqual(8);
  });
});
