import { describe, expect, it } from 'vitest';
import { getNinjaConfig } from '../src/content/registry';
import { getIntroBanter, getVictoryBanter } from '../src/content/fighterBanter';
import { sampleGdaMotion } from '../src/render/fighters/goudieAdult';
import {
  ARENA_WIDTH_PX,
  cloneWorldState,
  computeWorldHash,
  createInitialWorld,
  InputBit as B,
  stepWorld,
  toFp,
} from '../src/core';

const gda = getNinjaConfig('goudie_adult');
const foe = getNinjaConfig('shiqi_young');

function setup(gap = 100) {
  const w = createInitialWorld(gda, foe);
  const [a, b] = w.fighters;
  a.x = toFp(420);
  b.x = a.x + toFp(gap);
  a.chakra = 4;
  const tick = (p1 = 0, p2 = 0) => stepWorld(w, { p1, p2 }, [gda, foe]);
  return { w, a, b, tick };
}

describe('狗爹（成年）（苍狼刀影）专属机制', () => {
  it('1技能·折返突袭：先高速向前冲锋命中，随后自动原路折返回到起手身位附近', () => {
    const { a, b, tick } = setup(130);
    const startX = a.x;
    let peakForwardX = startX;
    tick(B.SKILL1);
    expect(a.currentMove).toBe('SKILL1');
    for (let i = 0; i < 34; i++) {
      tick();
      if (a.x > peakForwardX) peakForwardX = a.x;
    }
    // 去程确实大幅向前冲锋
    expect(peakForwardX - startX).toBeGreaterThan(toFp(110));
    // 回程自动折返，终局落点明显退回到起手附近（远小于冲锋峰值）
    expect(peakForwardX - a.x).toBeGreaterThan(toFp(90));
    expect(Math.abs(a.x - startX)).toBeLessThan(toFp(48));
    // 命中目标造成伤害并回豆
    expect(b.hp).toBeLessThan(b.maxHp - 900);
  });

  it('2技能·狂岚乱舞：向前冲锋切入后连续触发多段高速乱舞斩击', () => {
    const { w, a, b, tick } = setup(120);
    const startX = a.x;
    let hits = 0;
    tick(B.SKILL2);
    expect(a.currentMove).toBe('SKILL2');
    for (let i = 0; i < 40; i++) {
      tick();
      hits += w.events.filter((e) => e.type === 'HIT' && e.attackerSlot === 0).length;
    }
    expect(a.x - startX).toBeGreaterThan(toFp(95));
    expect(hits).toBeGreaterThanOrEqual(4);
    expect(b.hp).toBeLessThan(b.maxHp - 1500);
  });

  it('3技能（奥义）·绕敌绝影阵：以敌人为中心锁定圆心画圈连斩，中距离破霸体多段命中', () => {
    const { w, a, b, tick } = setup(240);
    const targetStartX = b.x;
    let ultHits = 0;
    tick(B.ULTIMATE);
    expect(a.currentMove).toBe('ULTIMATE');
    expect(a.chakra).toBe(0);
    // 圆心锁定在敌方位置（以敌人为中心画圈）
    expect(a.goudieAdult?.ultCenterX).toBe(targetStartX);
    for (let i = 0; i < 100; i++) {
      tick();
      ultHits += w.events.filter((e) => e.type === 'HIT' && e.attackerSlot === 0 && e.isUltimate).length;
    }
    expect(ultHits).toBe(6);
    expect(b.hp).toBeLessThan(b.maxHp - 3500);
  });

  it('同帧镜像奥义对拼严格保持 P1/P2 对称，且状态参与深拷贝与哈希校验', () => {
    const w = createInitialWorld(gda, gda);
    w.fighters[0].chakra = 4;
    w.fighters[1].chakra = 4;
    w.fighters[0].x = toFp(560);
    w.fighters[1].x = toFp(840);
    stepWorld(w, { p1: B.ULTIMATE, p2: B.ULTIMATE }, [gda, gda]);
    const snap = cloneWorldState(w);
    expect(computeWorldHash(snap)).toBe(computeWorldHash(w));
    snap.fighters[0].goudieAdult!.ultCenterX += 100;
    expect(computeWorldHash(snap)).not.toBe(computeWorldHash(w));

    for (let i = 0; i < 100; i++) {
      stepWorld(w, { p1: 0, p2: 0 }, [gda, gda]);
    }
    expect(w.fighters[0].hp).toBe(w.fighters[1].hp);
    expect(w.fighters[0].x).toBe(toFp(ARENA_WIDTH_PX) - w.fighters[1].x);

    const [l1, l2] = getIntroBanter('goudie_adult', 'goudie_puppy');
    expect(l1).toContain('火候');
    expect(l2).toContain('红眼');
    expect(getVictoryBanter('goudie_adult', 'goudie_puppy')).toContain('狗爹');
  });

  it('32 帧动作曲线在 120Hz 半帧插值下严格平滑单调连续且覆盖扩展过渡帧', () => {
    const usedPoses = new Set<number>();
    for (const id of ['A1', 'A2', 'A3', 'A4', 'A5', 'SKILL1', 'SKILL2', 'ULTIMATE'] as const) {
      const move = gda.moves[id]!;
      for (let t = 0; t < move.totalFrames; t++) {
        const a = sampleGdaMotion(id, t);
        const mid = sampleGdaMotion(id, t + 0.5);
        const b = sampleGdaMotion(id, t + 1);
        usedPoses.add(a.pose);
        for (const k of ['x', 'lift', 'tilt', 'height'] as const) {
          expect(mid[k]).toBeGreaterThanOrEqual(Math.min(a[k], b[k]) - 1e-6);
          expect(mid[k]).toBeLessThanOrEqual(Math.max(a[k], b[k]) + 1e-6);
        }
      }
    }
    expect([...usedPoses].filter((p) => p >= 16).length).toBeGreaterThanOrEqual(10);
  });
});
